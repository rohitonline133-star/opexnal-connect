import "dotenv/config";
import express from "express";
import http from "node:http";
import path from "node:path";
import { mkdirSync, unlinkSync } from "node:fs";
import {
  createHash,
  createHmac,
  randomUUID,
  scrypt as scryptCallback,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import jwt from "jsonwebtoken";
import pg from "pg";
import { WebSocketServer } from "ws";
import nodemailer from "nodemailer";
import multer from "multer";
import { fileTypeFromFile } from "file-type";
import { enqueueEvent } from "./event-outbox.js";
import { classifyAgeBand } from "./age-policy.js";
import { normalizeMessageRequestText } from "./message-request-policy.js";

const { Pool } = pg;
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });
const port = Number(process.env.PORT || process.env.API_PORT || 4000);
const jwtSecret = process.env.OPEXNAL_JWT_SECRET || process.env.JWT_SECRET || "";
const databaseUrl = process.env.DATABASE_URL || "";
const allowedOrigins = new Set([
  ...(process.env.CORS_ORIGINS || "http://localhost:3000")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean),
  "https://opexnal.com",
  "https://www.opexnal.com",
  "https://opexnal-connect.rohitonline133.workers.dev",
  "https://aistudio.google.com",
  "https://opexnal.ai.studio",
]);
const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
      max: Number(process.env.DB_POOL_MAX || 10),
    })
  : null;
const smtpHost = process.env.SMTP_HOST || "";
const smtpUser = process.env.SMTP_USER || "";
const smtpPass = process.env.SMTP_PASS || "";
const smtpFrom = process.env.SMTP_FROM || "";
const smtpFromAddress = smtpFrom.match(/<([^>]+)>/)?.[1] || smtpFrom;
const smtpSender = { name: "Opexnal", address: smtpFromAddress };
const otpPepper = process.env.OPEXNAL_OTP_PEPPER || process.env.OTP_PEPPER || "";
const publicWebUrl = process.env.PUBLIC_WEB_URL || "";
const emailTransport =
  smtpHost && smtpUser && smtpPass && smtpFrom
    ? nodemailer.createTransport({
        host: smtpHost,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: { user: smtpUser, pass: smtpPass },
      })
    : null;
const resendApiKey = process.env.RESEND_API_KEY || "";
const resendFrom = process.env.RESEND_FROM || "";
const emailConfigured = Boolean(emailTransport || (resendApiKey && resendFrom));
async function sendEmail({ to, subject, text, html }) {
  if (resendApiKey && resendFrom) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from: resendFrom, to: [to], subject, text, html }),
    });
    if (!response.ok) {
      throw new Error(`Transactional email provider returned HTTP ${response.status}.`);
    }
    return response.json();
  }
  if (emailTransport) return emailTransport.sendMail({ from: smtpSender, to, subject, text, html });
  throw new Error("Email delivery is not configured.");
}
const mediaRoot = process.env.MEDIA_STORAGE_DIR || path.join(process.cwd(), "media");
const allowedMediaTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
const mediaExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};
const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => {
      mkdirSync(mediaRoot, { recursive: true });
      callback(null, mediaRoot);
    },
    filename: (_req, file, callback) => {
      const extension = mediaExtensions[file.mimetype];
      if (!extension) return callback(new Error("Unsupported media type."));
      return callback(null, `${randomUUID()}.${extension}`);
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!allowedMediaTypes.has(file.mimetype))
      return callback(new Error("Unsupported media type."));
    return callback(null, true);
  },
});
const mediaKeyPattern = /^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm|mov)$/i;
function signMediaUrl(objectKey, expires) {
  return createHmac("sha256", jwtSecret).update(`${objectKey}:${expires}`).digest("hex");
}
const socketsByUser = new Map();
const attempts = new Map();
const scrypt = promisify(scryptCallback);

if (jwtSecret.length < 32) {
  console.warn("JWT_SECRET must be a unique random value of at least 32 characters.");
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to start in production without a JWT_SECRET of at least 32 characters.",
    );
  }
}
if (!pool) console.warn("DATABASE_URL is missing; API will return 503 for database-backed routes.");

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
function dbRequired(_req, res, next) {
  if (!pool)
    return res.status(503).json({ error: "Database is not configured on this deployment." });
  next();
}
async function rateLimit(key, max = 10, windowMs = 60_000) {
  const now = Date.now();
  // Persist hashed buckets in PostgreSQL so limits are shared across API instances.
  // The raw key may contain an email, user ID, or IP and is never stored.
  if (pool) {
    const bucketKey = createHash("sha256").update(key).digest("hex");
    const result = await pool.query(
      `INSERT INTO api_rate_limits (bucket_key, window_started_at, hit_count, expires_at)
       VALUES ($1, NOW(), 1, NOW() + ($2::double precision * INTERVAL '1 millisecond'))
       ON CONFLICT (bucket_key) DO UPDATE SET
         hit_count = CASE
           WHEN api_rate_limits.window_started_at <= NOW() - ($2::double precision * INTERVAL '1 millisecond')
             THEN 1
           ELSE api_rate_limits.hit_count + 1
         END,
         window_started_at = CASE
           WHEN api_rate_limits.window_started_at <= NOW() - ($2::double precision * INTERVAL '1 millisecond')
             THEN NOW()
           ELSE api_rate_limits.window_started_at
         END,
         expires_at = CASE
           WHEN api_rate_limits.window_started_at <= NOW() - ($2::double precision * INTERVAL '1 millisecond')
             THEN NOW() + ($2::double precision * INTERVAL '1 millisecond')
           ELSE api_rate_limits.expires_at
         END
       RETURNING hit_count`,
      [bucketKey, windowMs],
    );
    return Number(result.rows[0]?.hit_count || 0) <= max;
  }

  // Bounded local fallback is used only when the API has no database configured.
  if (attempts.size > 10_000) {
    for (const [attemptKey, record] of attempts) {
      if (record.resetAt <= now) attempts.delete(attemptKey);
    }
  }
  if (attempts.size >= 20_000 && !attempts.has(key)) return false;
  const old = attempts.get(key);
  if (!old || old.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  old.count += 1;
  return old.count <= max;
}
async function authRequired(req, res, next) {
  if (!pool) return res.status(503).json({ error: "Database is not configured." });
  if (!jwtSecret || jwtSecret.length < 32) {
    return res.status(503).json({ error: "JWT_SECRET is not configured securely." });
  }
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Authentication required." });

  let claims;
  try {
    claims = jwt.verify(token, jwtSecret, {
      algorithms: ["HS256"],
      issuer: "opexnal-api",
      audience: "opexnal-app",
    });
  } catch {
    return res.status(401).json({ error: "Invalid or expired access token." });
  }
  if (
    !claims ||
    typeof claims !== "object" ||
    typeof claims.sub !== "string" ||
    typeof claims.jti !== "string"
  ) {
    return res.status(401).json({ error: "Invalid or expired access token." });
  }

  try {
    const activeSession = await pool.query(
      "SELECT s.id FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.id=$1 AND s.user_id=$2 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.is_deactivated=FALSE",
      [claims.jti, claims.sub],
    );
    if (!activeSession.rowCount) {
      return res.status(401).json({ error: "Session has been revoked or expired." });
    }
    req.authSessionId = claims.jti;
    req.user = {
      id: claims.sub,
      username: typeof claims.username === "string" ? claims.username : "",
    };
    return next();
  } catch (error) {
    return next(error);
  }
}
async function hashPassword(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return "scrypt:" + salt.toString("hex") + ":" + Buffer.from(derived).toString("hex");
}
async function verifyPassword(password, stored) {
  const parts = String(stored).split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  try {
    const actual = Buffer.from(await scrypt(password, Buffer.from(parts[1], "hex"), 64));
    const expected = Buffer.from(parts[2], "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
async function issueToken(user, req) {
  if (jwtSecret.length < 32) throw new Error("JWT_SECRET is not configured securely.");
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await pool.query(
    "INSERT INTO auth_sessions (id, user_id, expires_at, user_agent, ip_address) VALUES ($1,$2,$3,$4,$5)",
    [
      sessionId,
      user.id,
      expiresAt,
      String(req.headers["user-agent"] || "").slice(0, 512) || null,
      req.ip || null,
    ],
  );
  return jwt.sign({ username: user.username }, jwtSecret, {
    subject: user.id,
    jwtid: sessionId,
    expiresIn: "1h",
    issuer: "opexnal-api",
    audience: "opexnal-app",
    algorithm: "HS256",
  });
}
async function notifyUser(
  recipientId,
  actorId,
  type,
  targetType = null,
  targetId = null,
  metadata = {},
) {
  if (!recipientId || recipientId === actorId) return;
  try {
    await pool.query(
      "INSERT INTO notifications (id,recipient_id,actor_id,notification_type,target_type,target_id,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)",
      [
        randomUUID(),
        recipientId,
        actorId || null,
        type,
        targetType,
        targetId,
        JSON.stringify(metadata),
      ],
    );
  } catch (error) {
    // A notification failure must not turn a successful post/message action into a client-visible failure.
    console.error("Notification write failed", error?.message || "unknown error");
  }
}

async function adminRequired(req, res, next) {
  try {
    const result = await pool.query(
      "SELECT role FROM users WHERE id=$1 AND is_deactivated=FALSE LIMIT 1",
      [req.user.id],
    );
    const role = result.rows[0]?.role;
    if (!["admin", "moderator"].includes(role)) {
      return res.status(403).json({ error: "Administrator permission is required." });
    }
    req.user.role = role;
    return next();
  } catch (error) {
    return next(error);
  }
}

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
  };
}
function publicProfile(row) {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    bio: row.bio || "",
    avatar_url: row.avatar_url || null,
    posts_count: Number(row.posts_count || 0),
    followers_count: Number(row.followers_count || 0),
    following_count: Number(row.following_count || 0),
    is_verified: false,
    is_private: Boolean(row.is_private),
    is_deactivated: Boolean(row.is_deactivated),
    website: row.website || null,
    location: row.location || null,
    locale: row.locale || "en",
    timezone: row.timezone || "UTC",
    account_type: row.account_type || "personal",
    allow_mentions_from: row.allow_mentions_from || "everyone",
    allow_tags_from: row.allow_tags_from || "everyone",
    show_activity_status: Boolean(row.show_activity_status),
    country_code: row.country_code || null,
    last_active_at: row.last_active_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
function validUsername(value) {
  return typeof value === "string" && /^[a-zA-Z0-9._]{3,30}$/.test(value);
}
function validEmail(value) {
  return (
    typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}
function validPassword(value) {
  return (
    typeof value === "string" &&
    value.length >= 12 &&
    value.length <= 128 &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /[0-9]/.test(value) &&
    /[^a-zA-Z0-9]/.test(value)
  );
}

// Public account recovery intake. Ticket IDs are bearer secrets; only their hashes are stored.
const recoveryReasons = new Set([
  "account_takeover",
  "lost_email",
  "lost_phone",
  "suspicious_login",
  "forgot_password",
  "other",
]);
app.post("/api/auth/recovery/request", dbRequired, async (req, res, next) => {
  const identity =
    typeof req.body?.identityInput === "string" ? req.body.identityInput.trim().toLowerCase() : "";
  const reason = typeof req.body?.reason === "string" ? req.body.reason : "";
  const details =
    typeof req.body?.additionalDetails === "string"
      ? req.body.additionalDetails.trim().slice(0, 1000)
      : "";
  if (!(validEmail(identity) || validUsername(identity))) {
    return res.status(400).json({ error: "Enter a valid Opexnal username or account email." });
  }
  if (!recoveryReasons.has(reason)) {
    return res.status(400).json({ error: "Choose a valid recovery reason." });
  }
  const ipKey = "recovery-request:" + String(req.ip || "unknown");
  const identityKey =
    "recovery-identity:" + createHmac("sha256", jwtSecret).update(identity).digest("hex");
  if (
    !(await rateLimit(ipKey, 5, 60 * 60 * 1000)) ||
    !(await rateLimit(identityKey, 3, 60 * 60 * 1000))
  ) {
    return res.status(429).json({ error: "Too many recovery requests. Try again later." });
  }
  try {
    const account = await pool.query("SELECT id FROM users WHERE username=$1 OR email=$1 LIMIT 1", [
      identity,
    ]);
    const ticketId = "rec_" + randomBytes(24).toString("base64url");
    const ticketHash = createHash("sha256").update(ticketId).digest("hex");
    const identityHash = createHmac("sha256", jwtSecret).update(identity).digest("hex");
    await pool.query(
      "INSERT INTO account_recovery_requests (id,account_user_id,identity_hash,ticket_token_hash,reason,details) VALUES ($1,$2,$3,$4,$5,$6)",
      [
        randomUUID(),
        account.rows[0]?.id || null,
        identityHash,
        ticketHash,
        reason,
        details || null,
      ],
    );
    res.setHeader("Cache-Control", "no-store");
    return res.status(201).json({
      ticket: { id: ticketId, status: "received", createdAt: Date.now() },
      message:
        "Your request was received. Keep the tracking ID private. This request does not itself restore account access.",
    });
  } catch (error) {
    return next(error);
  }
});
app.post("/api/auth/recovery/status", dbRequired, async (req, res, next) => {
  const ticketId = typeof req.body?.ticketId === "string" ? req.body.ticketId.trim() : "";
  if (!/^rec_[A-Za-z0-9_-]{30,50}$/.test(ticketId)) {
    return res.status(400).json({ error: "Enter a valid recovery tracking ID." });
  }
  if (!(await rateLimit("recovery-status:" + String(req.ip || "unknown"), 20, 60 * 60 * 1000))) {
    return res.status(429).json({ error: "Too many status checks. Try again later." });
  }
  const ticketHash = createHash("sha256").update(ticketId).digest("hex");
  try {
    const result = await pool.query(
      "SELECT reason,status,created_at FROM account_recovery_requests WHERE ticket_token_hash=$1 AND expires_at>NOW() LIMIT 1",
      [ticketHash],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Tracking ID not found." });
    const ticket = result.rows[0];
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      ticket: {
        id: ticketId,
        reason: ticket.reason,
        status: ticket.status,
        createdAt: new Date(ticket.created_at).getTime(),
      },
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/health", async (_req, res) => {
  if (!pool)
    return res
      .status(503)
      .json({ status: "not_ready", service: "opexnal-api", reason: "database_not_configured" });
  try {
    await pool.query("SELECT 1");
    return res.json({
      status: "ok",
      service: "opexnal-api",
      database: "connected",
      websocket: true,
    });
  } catch {
    return res
      .status(503)
      .json({ status: "not_ready", service: "opexnal-api", reason: "database_unavailable" });
  }
});

app.get("/api/v1/auth/username-availability", dbRequired, async (req, res, next) => {
  const username =
    typeof req.query.username === "string" ? req.query.username.trim().toLowerCase() : "";
  if (!validUsername(username)) {
    return res.status(400).json({
      available: false,
      error: "Username must be 3–30 characters using letters, numbers, dots, or underscores.",
    });
  }
  if (!(await rateLimit("username-check:" + String(req.ip || "unknown"), 30))) {
    return res
      .status(429)
      .json({ available: false, error: "Too many username checks. Try again shortly." });
  }
  if (["admin", "system", "root", "instagram", "meta", "support", "security"].includes(username)) {
    return res.json({ username, available: false });
  }
  try {
    // Usernames are case-insensitive across signup and availability checks.
    // This also catches accounts created before lowercase normalization was enforced.
    const result = await pool.query("SELECT 1 FROM users WHERE lower(username)=lower($1) LIMIT 1", [
      username,
    ]);
    return res.json({ username, available: result.rowCount === 0 });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/auth/signup", dbRequired, async (req, res, next) => {
  if (!emailConfigured || otpPepper.length < 32) {
    return res.status(503).json({
      error: "Email verification is not securely configured. No account was created.",
    });
  }
  const { username, email, password, displayName, dateOfBirth } = req.body || {};
  const accountPurpose = ["personal", "business", "creator"].includes(req.body?.accountPurpose)
    ? req.body.accountPurpose
    : "personal";
  const isPrivate = typeof req.body?.isPrivate === "boolean" ? req.body.isPrivate : true;
  if (!(await rateLimit("signup:" + String(req.ip || "unknown"), 5))) {
    return res.status(429).json({ error: "Too many signup attempts. Try again later." });
  }
  if (!validUsername(username) || !validEmail(email) || !validPassword(password)) {
    return res.status(400).json({
      error:
        "Use a 3–30 character username, valid email, and password of 12–128 characters with mixed character classes.",
    });
  }
  if (
    !(await rateLimit("signup-email:" + email.toLowerCase(), 3)) ||
    !(await rateLimit("signup-username:" + username.toLowerCase(), 3))
  ) {
    return res.status(429).json({ error: "Too many signup attempts for this email or username." });
  }
  const ageBand = classifyAgeBand(dateOfBirth);
  if (!ageBand) {
    return res.status(400).json({ error: "Enter a valid date of birth." });
  }
  if (ageBand === "underage") {
    return res
      .status(400)
      .json({ error: "You must be at least 13 years old to create an account." });
  }
  // Teen accounts are private by default. Their mention and tag permissions
  // are limited to followers; exact birth dates are not persisted.
  const effectiveIsPrivate = ageBand === "teen" ? true : isPrivate;
  const effectiveMentionPolicy = ageBand === "teen" ? "followers" : "everyone";
  const effectiveTagPolicy = ageBand === "teen" ? "followers" : "everyone";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Recheck inside the signup transaction so an existing username is never
    // accepted just because its stored casing differs from the submitted value.
    const existingUsername = await client.query(
      "SELECT 1 FROM users WHERE lower(username)=lower($1) LIMIT 1",
      [username],
    );
    if (existingUsername.rowCount > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        error: "Username not available. This username is already registered.",
      });
    }
    const passwordHash = await hashPassword(password);
    const result = await client.query(
      "INSERT INTO users (id, username, email, password_hash, display_name, account_type, age_band, is_private, allow_mentions_from, allow_tags_from, email_verified) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,FALSE) RETURNING id, username, email, display_name, avatar_url, created_at",
      [
        randomUUID(),
        username.toLowerCase(),
        email.toLowerCase(),
        passwordHash,
        typeof displayName === "string" ? displayName.slice(0, 80) : username,
        accountPurpose,
        ageBand,
        effectiveIsPrivate,
        effectiveMentionPolicy,
        effectiveTagPolicy,
      ],
    );
    const user = result.rows[0];
    const otp = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const otpHash = createHmac("sha256", otpPepper)
      .update(user.id + ":" + otp)
      .digest("hex");
    await client.query(
      "UPDATE email_signup_otps SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL",
      [user.id],
    );
    await client.query(
      "INSERT INTO email_signup_otps (id,user_id,otp_hash,expires_at) VALUES ($1,$2,$3,NOW()+INTERVAL '5 minutes')",
      [randomUUID(), user.id, otpHash],
    );
    await sendEmail({
      to: user.email,
      subject: "Your Opexnal verification code",
      text:
        "Your Opexnal verification code is " +
        otp +
        ". It expires in 5 minutes and can be used once. If you did not request this code, ignore this message.",
      html:
        '<p>Your Opexnal verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">' +
        otp +
        "</p><p>This code expires in 5 minutes and can be used once.</p><p>If you did not request this code, ignore this message.</p>",
    });
    await client.query("COMMIT");
    return res.status(201).json({
      user: publicUser(user),
      emailVerificationRequired: true,
      verificationMethod: "email_otp",
      message: "Account created. Enter the 6-digit code sent to your email.",
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    if (error?.code === "23505") {
      return res.status(409).json({ error: "Username or email is already registered." });
    }
    next(error);
  } finally {
    client.release();
  }
});

app.post("/api/v1/auth/resend-signup-otp", dbRequired, async (req, res, next) => {
  if (!emailConfigured || otpPepper.length < 32)
    return res.status(503).json({ error: "Email verification is not securely configured." });
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
  const emailKey = createHmac("sha256", otpPepper).update(email).digest("hex");
  if (
    !(await rateLimit("signup-otp-resend-ip:" + String(req.ip || "unknown"), 10, 60 * 60_000)) ||
    !(await rateLimit("signup-otp-resend-email:" + emailKey, 3, 60 * 60_000))
  ) {
    return res.status(429).json({ error: "Too many code requests. Try again later." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT id,email FROM users WHERE email=$1 AND email_verified=FALSE FOR UPDATE",
      [email],
    );
    if (!result.rowCount) {
      await client.query("COMMIT");
      return res.json({
        success: true,
        message: "If an unverified account exists, a new code will be sent.",
      });
    }
    const user = result.rows[0];
    const recent = await client.query(
      "SELECT created_at FROM email_signup_otps WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1",
      [user.id],
    );
    if (recent.rowCount && Date.now() - new Date(recent.rows[0].created_at).getTime() < 60_000) {
      await client.query("ROLLBACK");
      return res.status(429).json({ error: "Please wait before requesting another code." });
    }
    const otp = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const otpHash = createHmac("sha256", otpPepper)
      .update(user.id + ":" + otp)
      .digest("hex");
    await client.query(
      "UPDATE email_signup_otps SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL",
      [user.id],
    );
    await client.query(
      "INSERT INTO email_signup_otps (id,user_id,otp_hash,expires_at) VALUES ($1,$2,$3,NOW()+INTERVAL '5 minutes')",
      [randomUUID(), user.id, otpHash],
    );
    await sendEmail({
      to: user.email,
      subject: "Your new Opexnal verification code",
      text:
        "Your new Opexnal verification code is " +
        otp +
        ". It expires in 5 minutes and can be used once.",
      html:
        '<p>Your new Opexnal verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">' +
        otp +
        "</p><p>This code expires in 5 minutes and can be used once.</p>",
    });
    await client.query("COMMIT");
    return res.json({
      success: true,
      message: "If an unverified account exists, a new code will be sent.",
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});
app.post("/api/v1/auth/verify-signup-otp", dbRequired, async (req, res, next) => {
  if (otpPepper.length < 32)
    return res.status(503).json({ error: "Email verification is not securely configured." });
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const code = typeof req.body?.code === "string" ? req.body.code : "";
  if (!validEmail(email) || !/^\d{6}$/.test(code))
    return res
      .status(400)
      .json({ error: "Enter the email address and 6-digit verification code." });
  if (
    !(await rateLimit("signup-otp-ip:" + String(req.ip || "unknown"), 10, 10 * 60_000)) ||
    !(await rateLimit(
      "signup-otp-email:" + createHmac("sha256", otpPepper).update(email).digest("hex"),
      5,
      10 * 60_000,
    ))
  ) {
    return res.status(429).json({ error: "Too many verification attempts. Try again later." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT o.id,o.user_id,o.otp_hash,o.attempts FROM email_signup_otps o JOIN users u ON u.id=o.user_id WHERE u.email=$1 AND o.used_at IS NULL AND o.expires_at>NOW() AND u.email_verified=FALSE ORDER BY o.created_at DESC LIMIT 1 FOR UPDATE OF o",
      [email],
    );
    if (!result.rowCount || Number(result.rows[0].attempts) >= 3) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Invalid or expired verification code." });
    }
    const record = result.rows[0];
    const supplied = createHmac("sha256", otpPepper)
      .update(record.user_id + ":" + code)
      .digest();
    const stored = Buffer.from(record.otp_hash, "hex");
    const valid = stored.length === supplied.length && timingSafeEqual(stored, supplied);
    if (!valid) {
      await client.query(
        "UPDATE email_signup_otps SET attempts=attempts+1, used_at=CASE WHEN attempts+1>=3 THEN NOW() ELSE used_at END WHERE id=$1",
        [record.id],
      );
      await client.query("COMMIT");
      return res.status(400).json({ error: "Invalid or expired verification code." });
    }
    await client.query("UPDATE email_signup_otps SET used_at=NOW() WHERE id=$1", [record.id]);
    await client.query("UPDATE users SET email_verified=TRUE, updated_at=NOW() WHERE id=$1", [
      record.user_id,
    ]);
    await client.query(
      "UPDATE email_verification_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL",
      [record.user_id],
    );
    await client.query("COMMIT");
    return res.json({ success: true, message: "Email verified. You can now log in." });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});
app.get("/api/v1/auth/verify-email", dbRequired, async (req, res, next) => {
  const rawToken = typeof req.query.token === "string" ? req.query.token : "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(rawToken)) {
    return res.status(400).json({ error: "Invalid or expired email verification link." });
  }
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const tokenResult = await client.query(
      "SELECT id, user_id FROM email_verification_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at > NOW() FOR UPDATE",
      [tokenHash],
    );
    if (!tokenResult.rowCount) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Invalid or expired email verification link." });
    }
    const token = tokenResult.rows[0];
    await client.query("UPDATE users SET email_verified=TRUE, updated_at=NOW() WHERE id=$1", [
      token.user_id,
    ]);
    await client.query("UPDATE email_verification_tokens SET used_at=NOW() WHERE id=$1", [
      token.id,
    ]);
    await client.query("COMMIT");
    const verifiedUrl = new URL("/auth/verify?verified=1", publicWebUrl);
    return res.redirect(303, verifiedUrl.toString());
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});
app.post("/api/v1/auth/password-reset/request", dbRequired, async (req, res, next) => {
  if (!emailConfigured || !publicWebUrl) {
    return res.status(503).json({ error: "Password reset email delivery is not configured." });
  }
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!validEmail(email))
    return res.status(400).json({ error: "A valid email address is required." });
  if (
    !(await rateLimit("password-reset:" + String(req.ip || "unknown"), 5)) ||
    !(await rateLimit("password-reset-email:" + email, 3))
  ) {
    return res.status(429).json({ error: "Too many reset requests. Try again later." });
  }

  try {
    const result = await pool.query("SELECT id, email FROM users WHERE email=$1 LIMIT 1", [email]);
    const user = result.rows[0];
    // Do not reveal whether an account exists.
    if (!user) {
      return res.json({
        success: true,
        message: "If an account exists for that email, reset instructions will be sent.",
      });
    }

    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    await pool.query(
      "UPDATE password_reset_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL",
      [user.id],
    );
    await pool.query(
      "INSERT INTO password_reset_tokens (id,user_id,token_hash,expires_at) VALUES ($1,$2,$3,NOW()+INTERVAL '30 minutes')",
      [randomUUID(), user.id, tokenHash],
    );
    const resetUrl = new URL("/auth/reset-password", publicWebUrl);
    resetUrl.searchParams.set("token", rawToken);
    try {
      await sendEmail({
        to: user.email,
        subject: "Reset your Opexnal password",
        text: `Use this secure link within 30 minutes to reset your Opexnal password: ${resetUrl.toString()}\nIf you did not request a reset, ignore this message.`,
        html: `<p>Use this secure link within 30 minutes to reset your Opexnal password:</p><p><a href="${resetUrl.toString()}">Reset password</a></p><p>If you did not request a reset, ignore this message.</p>`,
      });
    } catch {
      await pool.query(
        "UPDATE password_reset_tokens SET used_at=NOW() WHERE token_hash=$1 AND used_at IS NULL",
        [tokenHash],
      );
      return res
        .status(503)
        .json({ error: "Reset email could not be delivered. Please try again later." });
    }
    return res.json({
      success: true,
      message: "If an account exists for that email, reset instructions will be sent.",
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/auth/password-reset/confirm", dbRequired, async (req, res, next) => {
  const rawToken = typeof req.body?.token === "string" ? req.body.token : "";
  const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(rawToken)) {
    return res.status(400).json({ error: "Invalid or expired reset link." });
  }
  if (!validPassword(newPassword)) {
    return res.status(400).json({
      error:
        "Password must be 12–128 characters and include lowercase, uppercase, a number, and a symbol.",
    });
  }
  if (!(await rateLimit("password-reset-confirm:" + String(req.ip || "unknown"), 10))) {
    return res.status(429).json({ error: "Too many reset attempts. Try again later." });
  }

  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      "SELECT id, user_id FROM password_reset_tokens WHERE token_hash=$1 AND used_at IS NULL AND expires_at>NOW() FOR UPDATE",
      [tokenHash],
    );
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Invalid or expired reset link." });
    }
    const reset = result.rows[0];
    const passwordHash = await hashPassword(newPassword);
    await client.query("UPDATE users SET password_hash=$1, updated_at=NOW() WHERE id=$2", [
      passwordHash,
      reset.user_id,
    ]);
    await client.query("UPDATE password_reset_tokens SET used_at=NOW() WHERE id=$1", [reset.id]);
    await client.query(
      "UPDATE auth_sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL",
      [reset.user_id],
    );
    await client.query(
      "UPDATE password_reset_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL",
      [reset.user_id],
    );
    await client.query("COMMIT");
    return res.json({
      success: true,
      message: "Password reset successfully. Sign in again with the new password.",
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});

app.post("/api/v1/auth/login", dbRequired, async (req, res, next) => {
  try {
    const { identity, password } = req.body || {};
    if (!(await rateLimit("login:" + String(req.ip || "unknown"), 10)))
      return res.status(429).json({ error: "Too many login attempts. Try again later." });
    if (
      typeof identity !== "string" ||
      typeof password !== "string" ||
      identity.length > 254 ||
      password.length > 128
    )
      return res.status(400).json({ error: "Username/email and password are required." });
    if (!(await rateLimit("login-identity:" + identity.toLowerCase(), 10))) {
      return res
        .status(429)
        .json({ error: "Too many login attempts for this account. Try again later." });
    }
    const result = await pool.query(
      "SELECT id, username, email, password_hash, display_name, avatar_url, created_at, email_verified FROM users WHERE lower(username) = lower($1) OR lower(email) = lower($1) LIMIT 1",
      [identity.toLowerCase()],
    );
    const user = result.rows[0];
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return res.status(401).json({ error: "Invalid username/email or password." });
    }
    if (!user.email_verified) {
      return res.status(403).json({ error: "Please verify your email before signing in." });
    }
    return res.json({
      user: publicUser(user),
      accessToken: await issueToken(user, req),
      tokenType: "Bearer",
      expiresIn: 3600,
      emailVerified: true,
    });
  } catch (error) {
    next(error);
  }
});
app.get("/api/v1/auth/me", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id, username, email, display_name, avatar_url, created_at FROM users WHERE id = $1",
      [req.user.id],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Account not found." });
    return res.json({ user: publicUser(result.rows[0]) });
  } catch (error) {
    next(error);
  }
});
app.post("/api/v1/auth/logout", dbRequired, authRequired, async (req, res, next) => {
  try {
    await pool.query(
      "UPDATE auth_sessions SET revoked_at=NOW() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL",
      [req.authSessionId, req.user.id],
    );
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/auth/sessions", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id, created_at, expires_at, revoked_at, user_agent, ip_address FROM auth_sessions WHERE user_id=$1 AND expires_at > NOW() ORDER BY created_at DESC LIMIT 50",
      [req.user.id],
    );
    return res.json({
      sessions: result.rows.map((row) => ({
        id: row.id,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        revoked: Boolean(row.revoked_at),
        current: row.id === req.authSessionId,
        userAgent: row.user_agent,
        ipAddress: row.ip_address,
      })),
    });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/auth/sessions/:sessionId", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "UPDATE auth_sessions SET revoked_at=NOW() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id",
      [req.params.sessionId, req.user.id],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Active session not found." });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/auth/websocket-ticket", dbRequired, authRequired, async (req, res, next) => {
  try {
    const rawTicket = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(rawTicket).digest("hex");
    await pool.query(
      "INSERT INTO websocket_tickets (id,user_id,session_id,token_hash,expires_at) VALUES ($1,$2,$3,$4,NOW()+INTERVAL '30 seconds')",
      [randomUUID(), req.user.id, req.authSessionId, tokenHash],
    );
    return res.json({ ticket: rawTicket, expiresIn: 30 });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/auth/logout-all", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "UPDATE auth_sessions SET revoked_at=NOW() WHERE user_id=$1 AND id<>$2 AND revoked_at IS NULL RETURNING id",
      [req.user.id, req.authSessionId],
    );
    return res.json({ success: true, revokedCount: result.rowCount || 0 });
  } catch (error) {
    return next(error);
  }
});

app.post(
  "/api/v1/storage/upload",
  dbRequired,
  authRequired,
  mediaUpload.single("file"),
  async (req, res, next) => {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "A media file is required." });
    try {
      if (file.mimetype.startsWith("image/") && file.size > 20 * 1024 * 1024) {
        unlinkSync(file.path);
        return res.status(413).json({ error: "Images must be 20 MB or smaller." });
      }
      const detected = await fileTypeFromFile(file.path);
      if (!detected || detected.mime !== file.mimetype || !allowedMediaTypes.has(detected.mime)) {
        unlinkSync(file.path);
        return res
          .status(400)
          .json({ error: "The uploaded file content does not match an allowed image/video type." });
      }
      const result = await pool.query(
        "INSERT INTO media_objects (id,owner_id,object_key,mime_type,size_bytes) VALUES ($1,$2,$3,$4,$5) RETURNING object_key",
        [randomUUID(), req.user.id, file.filename, detected.mime, file.size],
      );
      return res.status(201).json({ storagePath: `/api/v1/storage/${result.rows[0].object_key}` });
    } catch (error) {
      try {
        unlinkSync(file.path);
      } catch {}
      return next(error);
    }
  },
);

app.post("/api/v1/storage/signed-url", dbRequired, authRequired, async (req, res, next) => {
  const rawPath = typeof req.body?.path === "string" ? req.body.path : "";
  const objectKey = rawPath.startsWith("/api/v1/storage/")
    ? rawPath.slice("/api/v1/storage/".length)
    : rawPath;
  if (!mediaKeyPattern.test(objectKey) || objectKey.includes("/")) {
    return res.status(400).json({ error: "Invalid media path." });
  }
  const expiresIn = Math.min(Math.max(Number(req.body?.expiresIn || 300), 60), 3600);
  const expires = Math.floor(Date.now() / 1000) + expiresIn;
  try {
    const result = await pool.query(
      `SELECT m.object_key,
        (m.owner_id=$2
          OR EXISTS (SELECT 1 FROM users avatar_owner WHERE avatar_owner.avatar_url=$3 AND (avatar_owner.id=$2 OR (avatar_owner.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=avatar_owner.id))))
          OR EXISTS (SELECT 1 FROM posts p JOIN users owner ON owner.id=p.user_id WHERE p.media_url=$3 AND (p.user_id=$2 OR (p.visibility='public' AND (owner.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=p.user_id))) OR (p.visibility='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=p.user_id))))
          OR EXISTS (SELECT 1 FROM stories s JOIN users owner ON owner.id=s.user_id WHERE s.media_url=$3 AND s.expires_at>NOW() AND (s.user_id=$2 OR (s.visibility='public' AND (owner.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=s.user_id))) OR (s.visibility='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=s.user_id)) OR (s.visibility='close_friends' AND EXISTS (SELECT 1 FROM close_friends cf WHERE cf.owner_id=s.user_id AND cf.friend_id=$2)))) AS can_access
       FROM media_objects m WHERE m.object_key=$1 AND m.deleted_at IS NULL LIMIT 1`,
      [objectKey, req.user.id, `/api/v1/storage/${objectKey}`],
    );
    if (!result.rowCount || !result.rows[0].can_access) {
      return res.status(404).json({ error: "Media not found or access denied." });
    }
    const signature = signMediaUrl(objectKey, expires);
    return res.json({
      signedUrl: `/api/v1/storage/${objectKey}?expires=${expires}&signature=${signature}`,
      expiresIn,
    });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/storage/:objectKey", dbRequired, authRequired, async (req, res, next) => {
  const objectKey = req.params.objectKey;
  if (!mediaKeyPattern.test(objectKey))
    return res.status(400).json({ error: "Invalid media path." });
  const storagePath = `/api/v1/storage/${objectKey}`;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const media = await client.query(
      "SELECT id, owner_id FROM media_objects WHERE object_key=$1 AND deleted_at IS NULL FOR UPDATE",
      [objectKey],
    );
    if (!media.rowCount || media.rows[0].owner_id !== req.user.id) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Media not found." });
    }
    const references = await client.query(
      `SELECT 1
       WHERE EXISTS (SELECT 1 FROM posts WHERE media_url=$1)
          OR EXISTS (SELECT 1 FROM post_media WHERE storage_path=$1)
          OR EXISTS (SELECT 1 FROM stories WHERE media_url=$1)
       LIMIT 1`,
      [storagePath],
    );
    if (references.rowCount) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Media is still attached to a post or story." });
    }
    await client.query("UPDATE media_objects SET deleted_at=NOW() WHERE id=$1", [media.rows[0].id]);
    await client.query("COMMIT");
    try {
      unlinkSync(path.join(mediaRoot, objectKey));
    } catch {}
    return res.json({ success: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});

app.get("/api/v1/storage/public/:objectKey", dbRequired, async (req, res, next) => {
  const objectKey = req.params.objectKey;
  if (!mediaKeyPattern.test(objectKey)) return res.status(404).json({ error: "Media not found." });
  try {
    const result = await pool.query(
      `SELECT m.object_key,m.mime_type FROM media_objects m
       WHERE m.object_key=$1 AND m.deleted_at IS NULL
       AND (EXISTS (SELECT 1 FROM posts p JOIN users owner ON owner.id=p.user_id WHERE p.media_url=$2 AND p.visibility='public' AND owner.is_private=FALSE)
         OR EXISTS (SELECT 1 FROM stories s JOIN users owner ON owner.id=s.user_id WHERE s.media_url=$2 AND s.visibility='public' AND s.expires_at>NOW() AND owner.is_private=FALSE))
       LIMIT 1`,
      [objectKey, `/api/v1/storage/${objectKey}`],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Public media not found." });
    res.type(result.rows[0].mime_type);
    res.setHeader("Cache-Control", "public, max-age=60");
    return res.sendFile(path.join(mediaRoot, result.rows[0].object_key), (error) => {
      if (error && !res.headersSent) res.status(404).json({ error: "Media file not found." });
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/storage/:objectKey", dbRequired, async (req, res, next) => {
  const objectKey = req.params.objectKey;
  const expires = Number(req.query.expires);
  const signature = typeof req.query.signature === "string" ? req.query.signature : "";
  if (
    !mediaKeyPattern.test(objectKey) ||
    !Number.isSafeInteger(expires) ||
    expires <= Math.floor(Date.now() / 1000) ||
    expires > Math.floor(Date.now() / 1000) + 3600 ||
    !/^[0-9a-f]{64}$/i.test(signature)
  ) {
    return res.status(403).json({ error: "Invalid or expired media signature." });
  }
  const expected = Buffer.from(signMediaUrl(objectKey, expires), "hex");
  const supplied = Buffer.from(signature, "hex");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return res.status(403).json({ error: "Invalid or expired media signature." });
  }
  try {
    const result = await pool.query(
      "SELECT mime_type FROM media_objects WHERE object_key=$1 AND deleted_at IS NULL LIMIT 1",
      [objectKey],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Media not found." });
    res.type(result.rows[0].mime_type);
    res.setHeader("Cache-Control", "private, max-age=60");
    return res.sendFile(path.join(mediaRoot, objectKey), (error) => {
      if (error && !res.headersSent) res.status(404).json({ error: "Media file not found." });
    });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/posts/feed", dbRequired, authRequired, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 50);
    const result = await pool.query(
      `SELECT
        p.id, p.user_id AS author_id, u.username, u.display_name, u.avatar_url,
        p.caption, p.media_url, p.media_type, p.visibility, p.location_name, p.comments_enabled, p.created_at, p.updated_at,
        (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
        (SELECT COUNT(*) FROM post_comments c WHERE c.post_id=p.id) AS comments_count,
        (SELECT COUNT(*) FROM post_saves s WHERE s.post_id=p.id) AS saves_count,
        (SELECT COUNT(*) FROM post_shares sh WHERE sh.post_id=p.id) AS shares_count,
        EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=$1) AS liked_by_me,
        EXISTS(SELECT 1 FROM post_saves s WHERE s.post_id=p.id AND s.user_id=$1) AS saved_by_me,
        COALESCE(
          (SELECT json_agg(json_build_object(
            'id', pm.id, 'post_id', pm.post_id, 'user_id', pm.user_id,
            'storage_path', pm.storage_path, 'media_type', pm.media_type,
            'width', pm.width, 'height', pm.height, 'duration_seconds', pm.duration_seconds,
            'position', pm.position, 'created_at', pm.created_at
          ) ORDER BY pm.position) FROM post_media pm WHERE pm.post_id=p.id),
          CASE WHEN p.media_url IS NOT NULL THEN json_build_array(json_build_object(
            'id', p.id::text || '-media', 'post_id', p.id, 'user_id', p.user_id,
            'storage_path', p.media_url, 'media_type', p.media_type,
            'width', NULL, 'height', NULL, 'duration_seconds', NULL,
            'position', 0, 'created_at', p.created_at
          )) ELSE '[]'::json END
        ) AS media
      FROM posts p
      JOIN users u ON u.id=p.user_id
      WHERE p.archived_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=$1))
        AND (
          p.user_id=$1
          OR (p.visibility='public' AND (u.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=p.user_id)))
          OR (p.visibility='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=p.user_id))
        )
        AND ($3::timestamptz IS NULL OR p.created_at < $3::timestamptz)
        AND (
          COALESCE($4::text, 'for_you') <> 'following'
          OR p.user_id=$1
          OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=p.user_id)
        )
      ORDER BY p.created_at DESC
      LIMIT $2`,
      [
        req.user.id,
        limit,
        typeof req.query.cursor === "string" &&
        Number.isFinite(new Date(req.query.cursor).getTime())
          ? new Date(req.query.cursor).toISOString()
          : null,
        req.query.feed === "following" ? "following" : "for_you",
      ],
    );
    res.json({ posts: result.rows });
  } catch (error) {
    next(error);
  }
});
app.get("/api/v1/posts/:postId", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT
        p.id, p.user_id AS author_id, u.username, u.display_name, u.avatar_url,
        p.caption, p.media_url, p.media_type, p.visibility, p.location_name, p.comments_enabled,
        p.created_at, p.updated_at,
        (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
        (SELECT COUNT(*) FROM post_comments c WHERE c.post_id=p.id) AS comments_count,
        (SELECT COUNT(*) FROM post_saves s WHERE s.post_id=p.id) AS saves_count,
        (SELECT COUNT(*) FROM post_shares sh WHERE sh.post_id=p.id) AS shares_count,
        EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=$2) AS liked_by_me,
        EXISTS(SELECT 1 FROM post_saves s WHERE s.post_id=p.id AND s.user_id=$2) AS saved_by_me,
        COALESCE(
          (SELECT json_agg(json_build_object(
            'id', pm.id, 'post_id', pm.post_id, 'user_id', pm.user_id,
            'storage_path', pm.storage_path, 'media_type', pm.media_type,
            'width', pm.width, 'height', pm.height, 'duration_seconds', pm.duration_seconds,
            'position', pm.position, 'created_at', pm.created_at
          ) ORDER BY pm.position) FROM post_media pm WHERE pm.post_id=p.id),
          CASE WHEN p.media_url IS NOT NULL THEN json_build_array(json_build_object(
            'id', p.id::text || '-media', 'post_id', p.id, 'user_id', p.user_id,
            'storage_path', p.media_url, 'media_type', p.media_type,
            'width', NULL, 'height', NULL, 'duration_seconds', NULL,
            'position', 0, 'created_at', p.created_at
          )) ELSE '[]'::json END
        ) AS media
      FROM posts p JOIN users u ON u.id=p.user_id
      WHERE p.id=$1
        AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=$2))
        AND (
          p.user_id=$2
          OR (p.visibility='public' AND (u.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=p.user_id)))
          OR (p.visibility='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=p.user_id))
        )
      LIMIT 1`,
      [req.params.postId, req.user.id],
    );
    if (!result.rowCount) return res.status(404).json({ error: "Post not found." });
    return res.json({ post: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

const profileSelect = `
  SELECT u.id,u.username,u.display_name,u.bio,u.avatar_url,u.website,u.location,u.locale,u.timezone,
    u.country_code,u.is_private,u.is_deactivated,u.account_type,u.allow_mentions_from,u.allow_tags_from,
    u.show_activity_status,u.last_active_at,u.created_at,u.updated_at,
    (SELECT COUNT(*) FROM posts p WHERE p.user_id=u.id) AS posts_count,
    (SELECT COUNT(*) FROM follows f WHERE f.following_id=u.id) AS followers_count,
    (SELECT COUNT(*) FROM follows f WHERE f.follower_id=u.id) AS following_count
  FROM users u
`;

app.get("/api/v1/notifications", dbRequired, authRequired, async (req, res, next) => {
  const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 100);
  try {
    const result = await pool.query(
      `SELECT n.id,n.notification_type,n.target_type,n.target_id,n.metadata,n.read_at,n.created_at,
        actor.id AS actor_id,actor.username AS actor_username,actor.display_name AS actor_display_name,actor.avatar_url AS actor_avatar_url,
        CASE n.target_type
          WHEN 'post' THEN (SELECT p.caption FROM posts p WHERE p.id=n.target_id)
          WHEN 'comment' THEN (SELECT c.body FROM post_comments c WHERE c.id=n.target_id)
          WHEN 'user' THEN (SELECT u.username FROM users u WHERE u.id=n.target_id)
          WHEN 'story' THEN (SELECT s.caption FROM stories s WHERE s.id=n.target_id)
          WHEN 'conversation' THEN (SELECT c.id::text FROM conversations c WHERE c.id=n.target_id)
        END AS target_summary
       FROM notifications n LEFT JOIN users actor ON actor.id=n.actor_id
       WHERE n.recipient_id=$1
       ORDER BY n.created_at DESC LIMIT $2`,
      [req.user.id, limit],
    );
    const unread = await pool.query(
      "SELECT COUNT(*)::int AS count FROM notifications WHERE recipient_id=$1 AND read_at IS NULL",
      [req.user.id],
    );
    return res.json({ notifications: result.rows, unreadCount: unread.rows[0].count });
  } catch (error) {
    return next(error);
  }
});

app.patch(
  "/api/v1/notifications/:notificationId/read",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        "UPDATE notifications SET read_at=NOW() WHERE id=$1 AND recipient_id=$2 RETURNING id,read_at",
        [req.params.notificationId, req.user.id],
      );
      if (!result.rowCount) return res.status(404).json({ error: "Notification not found." });
      return res.json({ notification: result.rows[0] });
    } catch (error) {
      return next(error);
    }
  },
);

app.post("/api/v1/notifications/read-all", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "UPDATE notifications SET read_at=NOW() WHERE recipient_id=$1 AND read_at IS NULL",
      [req.user.id],
    );
    return res.json({ markedRead: result.rowCount || 0 });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/reports", dbRequired, authRequired, async (req, res, next) => {
  const targetType = req.body?.targetType;
  const targetId = typeof req.body?.targetId === "string" ? req.body.targetId : "";
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  const details = typeof req.body?.details === "string" ? req.body.details.trim() : "";
  if (
    !["post", "comment", "user", "story", "message"].includes(targetType) ||
    !/^[0-9a-f-]{36}$/i.test(targetId) ||
    ![
      "spam",
      "harassment",
      "impersonation",
      "hate",
      "nudity",
      "violence",
      "scam",
      "other",
    ].includes(reason) ||
    details.length > 2000
  ) {
    return res.status(400).json({ error: "Invalid report payload." });
  }
  if (!(await rateLimit("report:" + req.user.id, 20))) {
    return res.status(429).json({ error: "Too many reports. Try again later." });
  }
  const tables = {
    post: "posts",
    comment: "post_comments",
    user: "users",
    story: "stories",
    message: "messages",
  };
  try {
    const target = await pool.query(`SELECT id FROM ${tables[targetType]} WHERE id=$1 LIMIT 1`, [
      targetId,
    ]);
    if (!target.rowCount) return res.status(404).json({ error: "Report target not found." });
    const result = await pool.query(
      "INSERT INTO content_reports (id,reporter_id,target_type,target_id,reason,details) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,status,created_at",
      [randomUUID(), req.user.id, targetType, targetId, reason, details || null],
    );
    return res.status(201).json({ report: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.get(
  "/api/v1/admin/reports",
  dbRequired,
  authRequired,
  adminRequired,
  async (req, res, next) => {
    const status = typeof req.query.status === "string" ? req.query.status : "pending";
    if (!["pending", "reviewed", "actioned", "dismissed", "all"].includes(status)) {
      return res.status(400).json({ error: "Invalid report status filter." });
    }
    try {
      const result = await pool.query(
        `SELECT r.id,r.reporter_id,r.target_type,r.target_id,r.reason,r.details,r.status,r.reviewed_by,r.reviewed_at,r.action_notes,r.created_at,
        reporter.username AS reporter_username,
        CASE r.target_type
          WHEN 'post' THEN (SELECT p.caption FROM posts p WHERE p.id=r.target_id)
          WHEN 'comment' THEN (SELECT c.body FROM post_comments c WHERE c.id=r.target_id)
          WHEN 'user' THEN (SELECT u.username FROM users u WHERE u.id=r.target_id)
          WHEN 'story' THEN (SELECT s.caption FROM stories s WHERE s.id=r.target_id)
          WHEN 'message' THEN (SELECT m.body FROM messages m WHERE m.id=r.target_id)
        END AS target_summary
       FROM content_reports r JOIN users reporter ON reporter.id=r.reporter_id
       WHERE ($1='all' OR r.status=$1)
       ORDER BY r.created_at DESC LIMIT 200`,
        [status],
      );
      return res.json({ reports: result.rows });
    } catch (error) {
      return next(error);
    }
  },
);

app.patch(
  "/api/v1/admin/reports/:reportId",
  dbRequired,
  authRequired,
  adminRequired,
  async (req, res, next) => {
    const status = req.body?.status;
    const actionNotes =
      typeof req.body?.actionNotes === "string" ? req.body.actionNotes.trim() : "";
    if (!["reviewed", "actioned", "dismissed"].includes(status) || actionNotes.length > 1000) {
      return res.status(400).json({ error: "Invalid report action." });
    }
    try {
      const result = await pool.query(
        "UPDATE content_reports SET status=$1,reviewed_by=$2,reviewed_at=NOW(),action_notes=$3 WHERE id=$4 RETURNING id,status",
        [status, req.user.id, actionNotes || null, req.params.reportId],
      );
      if (!result.rowCount) return res.status(404).json({ error: "Report not found." });
      await pool.query(
        "INSERT INTO audit_logs (id,actor_id,action,target_type,target_id,metadata,ip_address) VALUES ($1,$2,$3,'report',$4,$5::jsonb,$6)",
        [
          randomUUID(),
          req.user.id,
          "report." + status,
          req.params.reportId,
          JSON.stringify({ status }),
          req.ip || null,
        ],
      );
      return res.json({ report: result.rows[0] });
    } catch (error) {
      return next(error);
    }
  },
);

app.get("/api/v1/admin/users", dbRequired, authRequired, adminRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT u.id,u.username,u.email,u.display_name,u.role,u.is_private,u.is_deactivated,u.email_verified,u.created_at,
        (SELECT COUNT(*) FROM posts p WHERE p.user_id=u.id) AS posts_count
       FROM users u ORDER BY u.created_at DESC LIMIT 200`,
    );
    return res.json({ users: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.patch(
  "/api/v1/admin/users/:userId/status",
  dbRequired,
  authRequired,
  adminRequired,
  async (req, res, next) => {
    const isDeactivated = req.body?.isDeactivated;
    if (typeof isDeactivated !== "boolean")
      return res.status(400).json({ error: "isDeactivated must be boolean." });
    if (req.params.userId === req.user.id && isDeactivated)
      return res
        .status(400)
        .json({ error: "You cannot deactivate your own administrator account." });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        "UPDATE users SET is_deactivated=$1,updated_at=NOW() WHERE id=$2 RETURNING id,username,is_deactivated",
        [isDeactivated, req.params.userId],
      );
      if (!result.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "User not found." });
      }
      if (isDeactivated) {
        await client.query(
          "UPDATE auth_sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL",
          [req.params.userId],
        );
      }
      await client.query(
        "INSERT INTO audit_logs (id,actor_id,action,target_type,target_id,metadata,ip_address) VALUES ($1,$2,$3,'user',$4,$5::jsonb,$6)",
        [
          randomUUID(),
          req.user.id,
          isDeactivated ? "user.deactivate" : "user.reactivate",
          req.params.userId,
          JSON.stringify({ isDeactivated }),
          req.ip || null,
        ],
      );
      await client.query("COMMIT");
      return res.json({ user: result.rows[0] });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      return next(error);
    } finally {
      client.release();
    }
  },
);

app.get(
  "/api/v1/admin/security-logs",
  dbRequired,
  authRequired,
  adminRequired,
  async (req, res, next) => {
    const limit = Math.min(Math.max(Number(req.query.limit || 100), 1), 200);
    try {
      const result = await pool.query(
        "SELECT id,actor_id,action,target_type,target_id,metadata,ip_address,created_at FROM audit_logs ORDER BY created_at DESC LIMIT $1",
        [limit],
      );
      return res.json({ logs: result.rows });
    } catch (error) {
      return next(error);
    }
  },
);

app.get("/api/v1/users/me", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(profileSelect + " WHERE u.id=$1 LIMIT 1", [req.user.id]);
    if (!result.rowCount) return res.status(404).json({ error: "Profile not found." });
    await pool.query("UPDATE users SET last_active_at=NOW() WHERE id=$1", [req.user.id]);
    return res.json({ profile: publicProfile(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/users/id/:userId", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      profileSelect +
        " WHERE u.id=$1 AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$2)) LIMIT 1",
      [req.params.userId, req.user.id],
    );
    if (!result.rowCount || (result.rows[0].is_deactivated && result.rows[0].id !== req.user.id)) {
      return res.status(404).json({ error: "Profile not found." });
    }
    return res.json({ profile: publicProfile(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/users/search", dbRequired, authRequired, async (req, res, next) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 50) : "";
  const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 30);
  if (!(await rateLimit("user-search:" + req.user.id, 60))) {
    return res.status(429).json({ error: "Too many searches. Try again shortly." });
  }
  try {
    const result = query
      ? await pool.query(
          profileSelect +
            " WHERE u.is_deactivated=FALSE AND u.id<>$1 AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$1)) AND (u.username ILIKE $2 OR u.display_name ILIKE $2) ORDER BY followers_count DESC LIMIT $3",
          [req.user.id, `%${query.replace(/[\\%_]/g, "\\$&")}%`, limit],
        )
      : await pool.query(
          profileSelect +
            " WHERE u.is_deactivated=FALSE AND u.id<>$1 AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$1)) ORDER BY followers_count DESC, u.created_at DESC LIMIT $2",
          [req.user.id, limit],
        );
    return res.json({ profiles: result.rows.map(publicProfile) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/users/:username", dbRequired, authRequired, async (req, res, next) => {
  const username = String(req.params.username || "").toLowerCase();
  try {
    const result = await pool.query(
      profileSelect +
        " WHERE LOWER(u.username)=LOWER($1) AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$2)) LIMIT 1",
      [username, req.user.id],
    );
    if (!result.rowCount || (result.rows[0].is_deactivated && result.rows[0].id !== req.user.id)) {
      return res.status(404).json({ error: "Profile not found." });
    }
    return res.json({ profile: publicProfile(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/v1/users/me", dbRequired, authRequired, async (req, res, next) => {
  const body = req.body || {};
  const updates = [];
  const values = [];
  const add = (column, value) => {
    values.push(value);
    updates.push(`${column}=$${values.length}`);
  };

  if (body.username !== undefined) {
    if (!validUsername(body.username)) {
      return res.status(400).json({
        error: "Username must be 3–30 characters using letters, numbers, dots, or underscores.",
      });
    }
    const existing = await pool.query(
      "SELECT 1 FROM users WHERE LOWER(username)=LOWER($1) AND id<>$2 LIMIT 1",
      [body.username, req.user.id],
    );
    if (existing.rowCount) return res.status(409).json({ error: "Username is already taken." });
    add("username", body.username.toLowerCase());
  }
  if (body.displayName !== undefined) {
    if (
      typeof body.displayName !== "string" ||
      !body.displayName.trim() ||
      body.displayName.trim().length > 80
    ) {
      return res.status(400).json({ error: "Display name must be 1–80 characters." });
    }
    add("display_name", body.displayName.trim());
  }
  if (body.bio !== undefined) {
    if (typeof body.bio !== "string" || body.bio.length > 500)
      return res.status(400).json({ error: "Bio must be 500 characters or fewer." });
    add("bio", body.bio);
  }
  if (body.website !== undefined) {
    if (body.website !== null && body.website !== "") {
      try {
        const url = new URL(body.website);
        if (url.protocol !== "https:") throw new Error("HTTPS required");
      } catch {
        return res.status(400).json({ error: "Website must be a valid HTTPS URL." });
      }
      add("website", body.website);
    } else {
      add("website", null);
    }
  }
  if (body.location !== undefined) {
    if (body.location !== null && (typeof body.location !== "string" || body.location.length > 120))
      return res.status(400).json({ error: "Location must be 120 characters or fewer." });
    add("location", body.location || null);
  }
  if (body.isPrivate !== undefined) {
    if (typeof body.isPrivate !== "boolean")
      return res.status(400).json({ error: "isPrivate must be boolean." });
    if (body.isPrivate === false) {
      const account = await pool.query("SELECT age_band FROM users WHERE id=$1 LIMIT 1", [
        req.user.id,
      ]);
      if (account.rows[0]?.age_band !== "adult") {
        return res.status(403).json({
          error: "Private account protection is required for teen or age-unverified accounts.",
        });
      }
    }
    add("is_private", body.isPrivate);
  }
  if (body.accountType !== undefined) {
    if (!["personal", "creator", "business"].includes(body.accountType))
      return res.status(400).json({ error: "Invalid account type." });
    add("account_type", body.accountType);
  }
  const requestsOpenContact = ["allowMentionsFrom", "allowTagsFrom"].some(
    (key) => body[key] === "everyone",
  );
  if (requestsOpenContact) {
    const account = await pool.query("SELECT age_band FROM users WHERE id=$1 LIMIT 1", [
      req.user.id,
    ]);
    if (account.rows[0]?.age_band !== "adult") {
      return res.status(403).json({
        error: "Only age-verified adult accounts can allow mentions or tags from everyone.",
      });
    }
  }
  for (const [inputKey, column] of [
    ["allowMentionsFrom", "allow_mentions_from"],
    ["allowTagsFrom", "allow_tags_from"],
  ]) {
    if (body[inputKey] !== undefined) {
      if (!["everyone", "followers", "nobody"].includes(body[inputKey]))
        return res.status(400).json({ error: "Invalid mention/tag permission." });
      add(column, body[inputKey]);
    }
  }
  if (body.showActivityStatus !== undefined) {
    if (typeof body.showActivityStatus !== "boolean")
      return res.status(400).json({ error: "showActivityStatus must be boolean." });
    add("show_activity_status", body.showActivityStatus);
  }
  if (body.locale !== undefined) {
    if (typeof body.locale !== "string" || body.locale.length > 12)
      return res.status(400).json({ error: "Invalid locale." });
    add("locale", body.locale);
  }
  if (body.timezone !== undefined) {
    if (typeof body.timezone !== "string" || body.timezone.length > 80)
      return res.status(400).json({ error: "Invalid timezone." });
    add("timezone", body.timezone);
  }
  if (body.countryCode !== undefined) {
    if (
      body.countryCode !== null &&
      (typeof body.countryCode !== "string" || !/^[A-Za-z]{2}$/.test(body.countryCode))
    )
      return res.status(400).json({ error: "Country code must be a two-letter code." });
    add("country_code", body.countryCode ? body.countryCode.toUpperCase() : null);
  }
  if (body.avatarUrl !== undefined) {
    if (body.avatarUrl !== null && typeof body.avatarUrl !== "string")
      return res.status(400).json({ error: "Invalid avatar path." });
    if (body.avatarUrl) {
      const prefix = "/api/v1/storage/";
      if (!body.avatarUrl.startsWith(prefix))
        return res.status(400).json({ error: "Avatar must be uploaded to Opexnal storage." });
      const objectKey = body.avatarUrl.slice(prefix.length);
      const owned = await pool.query(
        "SELECT 1 FROM media_objects WHERE object_key=$1 AND owner_id=$2 AND deleted_at IS NULL LIMIT 1",
        [objectKey, req.user.id],
      );
      if (!owned.rowCount)
        return res.status(403).json({ error: "You can only use media you uploaded." });
    }
    add("avatar_url", body.avatarUrl || null);
  }

  if (updates.length === 0)
    return res.status(400).json({ error: "No supported profile fields were provided." });
  values.push(req.user.id);
  try {
    await pool.query(
      `UPDATE users SET ${updates.join(", ")}, updated_at=NOW() WHERE id=$${values.length}`,
      values,
    );
    const result = await pool.query(profileSelect + " WHERE u.id=$1 LIMIT 1", [req.user.id]);
    return res.json({ profile: publicProfile(result.rows[0]) });
  } catch (error) {
    if (error?.code === "23505")
      return res.status(409).json({ error: "Username is already taken." });
    return next(error);
  }
});

app.get("/api/v1/users/:username/posts", dbRequired, authRequired, async (req, res, next) => {
  const cursor = typeof req.query.cursor === "string" ? new Date(req.query.cursor) : null;
  if (cursor && !Number.isFinite(cursor.getTime()))
    return res.status(400).json({ error: "Invalid cursor." });
  const limit = Math.min(Math.max(Number(req.query.limit || 18), 1), 100);
  try {
    const result = await pool.query(
      `SELECT
        p.id, p.user_id AS author_id, u.username, u.display_name, u.avatar_url,
        p.caption, p.media_url, p.media_type, p.visibility, p.location_name, p.comments_enabled,
        p.created_at, p.updated_at,
        (SELECT COUNT(*) FROM post_likes l WHERE l.post_id=p.id) AS like_count,
        (SELECT COUNT(*) FROM post_comments c WHERE c.post_id=p.id) AS comments_count,
        (SELECT COUNT(*) FROM post_saves s WHERE s.post_id=p.id) AS saves_count,
        (SELECT COUNT(*) FROM post_shares sh WHERE sh.post_id=p.id) AS shares_count,
        EXISTS(SELECT 1 FROM post_likes l WHERE l.post_id=p.id AND l.user_id=$2) AS liked_by_me,
        EXISTS(SELECT 1 FROM post_saves s WHERE s.post_id=p.id AND s.user_id=$2) AS saved_by_me,
        COALESCE(
          (SELECT json_agg(json_build_object(
            'id', pm.id, 'post_id', pm.post_id, 'user_id', pm.user_id,
            'storage_path', pm.storage_path, 'media_type', pm.media_type,
            'width', pm.width, 'height', pm.height, 'duration_seconds', pm.duration_seconds,
            'position', pm.position, 'created_at', pm.created_at
          ) ORDER BY pm.position) FROM post_media pm WHERE pm.post_id=p.id),
          CASE WHEN p.media_url IS NOT NULL THEN json_build_array(json_build_object(
            'id', p.id::text || '-media', 'post_id', p.id, 'user_id', p.user_id,
            'storage_path', p.media_url, 'media_type', p.media_type,
            'width', NULL, 'height', NULL, 'duration_seconds', NULL,
            'position', 0, 'created_at', p.created_at
          )) ELSE '[]'::json END
        ) AS media
       FROM posts p JOIN users u ON u.id=p.user_id
       WHERE LOWER(u.username)=LOWER($1)
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=$2))
         AND (p.user_id=$2 OR (p.visibility='public' AND (u.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=u.id)))
           OR (p.visibility='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=u.id)))
         AND ($3::timestamptz IS NULL OR p.created_at < $3::timestamptz)
       ORDER BY p.created_at DESC LIMIT $4`,
      [
        String(req.params.username).toLowerCase(),
        req.user.id,
        cursor ? cursor.toISOString() : null,
        limit,
      ],
    );
    return res.json({ posts: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/users/me/followers", dbRequired, authRequired, async (req, res, next) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 50) : "";
  const limit = Math.min(Math.max(Number(req.query.limit || 50), 1), 100);
  try {
    const result = query
      ? await pool.query(
          profileSelect +
            " JOIN follows f ON f.follower_id=u.id WHERE f.following_id=$1 AND (u.username ILIKE $2 OR u.display_name ILIKE $2) ORDER BY f.created_at DESC LIMIT $3",
          [req.user.id, `%${query.replace(/[\\%_]/g, "\\$&")}%`, limit],
        )
      : await pool.query(
          profileSelect +
            " JOIN follows f ON f.follower_id=u.id WHERE f.following_id=$1 ORDER BY f.created_at DESC LIMIT $2",
          [req.user.id, limit],
        );
    return res.json({ profiles: result.rows.map(publicProfile) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/users/me/blocked", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      profileSelect +
        " JOIN user_blocks b ON b.blocked_id=u.id WHERE b.blocker_id=$1 ORDER BY b.created_at DESC LIMIT 500",
      [req.user.id],
    );
    return res.json({ profiles: result.rows.map(publicProfile) });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/users/me/close-friends", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      profileSelect +
        " JOIN close_friends cf ON cf.friend_id=u.id WHERE cf.owner_id=$1 ORDER BY cf.created_at DESC LIMIT 500",
      [req.user.id],
    );
    return res.json({ profiles: result.rows.map(publicProfile) });
  } catch (error) {
    return next(error);
  }
});

app.post(
  "/api/v1/users/me/close-friends/:friendId",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    if (req.params.friendId === req.user.id)
      return res.status(400).json({ error: "You cannot add yourself to Close Friends." });
    try {
      const friend = await pool.query(
        "SELECT id FROM users WHERE id=$1 AND is_deactivated=FALSE LIMIT 1",
        [req.params.friendId],
      );
      if (!friend.rowCount) return res.status(404).json({ error: "User not found." });
      const followsOwner = await pool.query(
        "SELECT 1 FROM follows WHERE follower_id=$1 AND following_id=$2 LIMIT 1",
        [req.params.friendId, req.user.id],
      );
      if (!followsOwner.rowCount) {
        return res
          .status(400)
          .json({ error: "Only people who follow your account can be added to Close Friends." });
      }
      await pool.query(
        "INSERT INTO close_friends (owner_id,friend_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [req.user.id, req.params.friendId],
      );
      return res.json({ added: true });
    } catch (error) {
      return next(error);
    }
  },
);

app.delete(
  "/api/v1/users/me/close-friends/:friendId",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    try {
      await pool.query("DELETE FROM close_friends WHERE owner_id=$1 AND friend_id=$2", [
        req.user.id,
        req.params.friendId,
      ]);
      return res.json({ removed: true });
    } catch (error) {
      return next(error);
    }
  },
);

app.get("/api/v1/users/:userId/following", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT following_id FROM follows WHERE follower_id=$1 ORDER BY created_at DESC LIMIT 5000",
      [req.user.id],
    );
    return res.json({ following: result.rows.map((row) => row.following_id) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/users/:userId/block", dbRequired, authRequired, async (req, res, next) => {
  if (req.params.userId === req.user.id)
    return res.status(400).json({ error: "You cannot block yourself." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const target = await client.query("SELECT id FROM users WHERE id=$1 LIMIT 1", [
      req.params.userId,
    ]);
    if (!target.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "User not found." });
    }
    await client.query(
      "INSERT INTO user_blocks (blocker_id,blocked_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [req.user.id, req.params.userId],
    );
    await client.query(
      "DELETE FROM follows WHERE (follower_id=$1 AND following_id=$2) OR (follower_id=$2 AND following_id=$1)",
      [req.user.id, req.params.userId],
    );
    await client.query(
      "DELETE FROM follow_requests WHERE (requester_id=$1 AND target_id=$2) OR (requester_id=$2 AND target_id=$1)",
      [req.user.id, req.params.userId],
    );
    await client.query("COMMIT");
    return res.json({ blocked: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});

app.delete("/api/v1/users/:userId/block", dbRequired, authRequired, async (req, res, next) => {
  try {
    await pool.query("DELETE FROM user_blocks WHERE blocker_id=$1 AND blocked_id=$2", [
      req.user.id,
      req.params.userId,
    ]);
    return res.json({ blocked: false });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/users/:userId/restrict", dbRequired, authRequired, async (req, res, next) => {
  if (req.params.userId === req.user.id)
    return res.status(400).json({ error: "You cannot restrict yourself." });
  try {
    const target = await pool.query(
      "SELECT id FROM users WHERE id=$1 AND is_deactivated=FALSE LIMIT 1",
      [req.params.userId],
    );
    if (!target.rowCount) return res.status(404).json({ error: "User not found." });
    await pool.query(
      "INSERT INTO user_restrictions (restrictor_id,restricted_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [req.user.id, req.params.userId],
    );
    return res.json({ restricted: true });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/users/:userId/restrict", dbRequired, authRequired, async (req, res, next) => {
  try {
    await pool.query("DELETE FROM user_restrictions WHERE restrictor_id=$1 AND restricted_id=$2", [
      req.user.id,
      req.params.userId,
    ]);
    return res.json({ restricted: false });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/users/:userId/follow-status", dbRequired, authRequired, async (req, res, next) => {
  try {
    const target = await pool.query("SELECT id FROM users WHERE id=$1 LIMIT 1", [
      req.params.userId,
    ]);
    if (!target.rowCount) return res.status(404).json({ error: "User not found." });
    const [following, pending, followers, own] = await Promise.all([
      pool.query("SELECT 1 FROM follows WHERE follower_id=$1 AND following_id=$2 LIMIT 1", [
        req.user.id,
        req.params.userId,
      ]),
      pool.query(
        "SELECT 1 FROM follow_requests WHERE requester_id=$1 AND target_id=$2 AND status='pending' LIMIT 1",
        [req.user.id, req.params.userId],
      ),
      pool.query("SELECT COUNT(*)::int AS count FROM follows WHERE following_id=$1", [
        req.params.userId,
      ]),
      pool.query("SELECT COUNT(*)::int AS count FROM follows WHERE follower_id=$1", [
        req.params.userId,
      ]),
    ]);
    return res.json({
      isFollowing: Boolean(following.rowCount),
      requestPending: Boolean(pending.rowCount),
      followersCount: followers.rows[0].count,
      followingCount: own.rows[0].count,
    });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/users/:userId/follow", dbRequired, authRequired, async (req, res, next) => {
  if (req.params.userId === req.user.id)
    return res.status(400).json({ error: "You cannot follow yourself." });
  try {
    const target = await pool.query(
      "SELECT id,is_private,is_deactivated FROM users WHERE id=$1 AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=users.id) OR (b.blocker_id=users.id AND b.blocked_id=$2)) LIMIT 1",
      [req.params.userId, req.user.id],
    );
    if (!target.rowCount || target.rows[0].is_deactivated)
      return res.status(404).json({ error: "User not found." });
    const alreadyFollowing = await pool.query(
      "SELECT 1 FROM follows WHERE follower_id=$1 AND following_id=$2 LIMIT 1",
      [req.user.id, req.params.userId],
    );
    if (alreadyFollowing.rowCount) return res.json({ status: "following", following: true });
    if (target.rows[0].is_private) {
      await pool.query(
        "INSERT INTO follow_requests (id,requester_id,target_id,status) VALUES ($1,$2,$3,'pending') ON CONFLICT (requester_id,target_id) DO UPDATE SET status='pending',updated_at=NOW()",
        [randomUUID(), req.user.id, req.params.userId],
      );
      await notifyUser(req.params.userId, req.user.id, "follow_request", "user", req.user.id);
      return res.json({ status: "requested", following: false });
    }
    const inserted = await pool.query(
      "INSERT INTO follows (follower_id,following_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING following_id",
      [req.user.id, req.params.userId],
    );
    if (inserted.rowCount)
      await notifyUser(req.params.userId, req.user.id, "new_follower", "user", req.user.id);
    return res.json({ status: "following", following: true });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/users/:userId/follow", dbRequired, authRequired, async (req, res, next) => {
  try {
    await pool.query("DELETE FROM follows WHERE follower_id=$1 AND following_id=$2", [
      req.user.id,
      req.params.userId,
    ]);
    return res.json({ following: false });
  } catch (error) {
    return next(error);
  }
});

app.delete(
  "/api/v1/users/:userId/follow-request",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    try {
      await pool.query(
        "DELETE FROM follow_requests WHERE requester_id=$1 AND target_id=$2 AND status='pending'",
        [req.user.id, req.params.userId],
      );
      return res.json({ requested: false });
    } catch (error) {
      return next(error);
    }
  },
);

app.get("/api/v1/follow-requests", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT fr.id,fr.requester_id,fr.created_at,u.username,u.display_name,u.avatar_url
       FROM follow_requests fr JOIN users u ON u.id=fr.requester_id
       WHERE fr.target_id=$1 AND fr.status='pending' ORDER BY fr.created_at DESC LIMIT 100`,
      [req.user.id],
    );
    return res.json({ requests: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.post(
  "/api/v1/follow-requests/:requestId/accept",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const request = await client.query(
        "SELECT id,requester_id,target_id FROM follow_requests WHERE id=$1 AND target_id=$2 AND status='pending' FOR UPDATE",
        [req.params.requestId, req.user.id],
      );
      if (!request.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "Pending follow request not found." });
      }
      const item = request.rows[0];
      await client.query(
        "INSERT INTO follows (follower_id,following_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [item.requester_id, item.target_id],
      );
      await client.query(
        "UPDATE follow_requests SET status='accepted',updated_at=NOW() WHERE id=$1",
        [item.id],
      );
      await client.query("COMMIT");
      await notifyUser(item.requester_id, req.user.id, "follow_accepted", "user", req.user.id);
      return res.json({ accepted: true });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      return next(error);
    } finally {
      client.release();
    }
  },
);

app.post(
  "/api/v1/follow-requests/:requestId/reject",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        "UPDATE follow_requests SET status='rejected',updated_at=NOW() WHERE id=$1 AND target_id=$2 AND status='pending' RETURNING id",
        [req.params.requestId, req.user.id],
      );
      if (!result.rowCount)
        return res.status(404).json({ error: "Pending follow request not found." });
      return res.json({ rejected: true });
    } catch (error) {
      return next(error);
    }
  },
);

app.post("/api/v1/posts", dbRequired, authRequired, async (req, res, next) => {
  const body = req.body || {};
  const caption = body.caption === undefined ? "" : body.caption;
  const visibility = body.visibility === undefined ? "public" : body.visibility;
  const commentsEnabled = body.commentsEnabled !== false;
  const locationName =
    typeof body.locationName === "string" ? body.locationName.trim().slice(0, 120) : null;
  let media = Array.isArray(body.media) ? body.media : [];
  if (!Array.isArray(body.media) && typeof body.mediaUrl === "string") {
    media = [{ mediaUrl: body.mediaUrl, mediaType: body.mediaType || "image" }];
  }
  if (
    typeof caption !== "string" ||
    caption.length > 2200 ||
    !["public", "followers", "private"].includes(visibility) ||
    media.length > 10
  ) {
    return res.status(400).json({ error: "Invalid post payload." });
  }
  if (
    media.some(
      (item) =>
        !item ||
        typeof item.mediaUrl !== "string" ||
        item.mediaUrl.length > 2048 ||
        !["image", "video"].includes(item.mediaType) ||
        (item.width != null &&
          (!Number.isInteger(item.width) || item.width < 1 || item.width > 30000)) ||
        (item.height != null &&
          (!Number.isInteger(item.height) || item.height < 1 || item.height > 30000)) ||
        (item.durationSeconds != null &&
          (typeof item.durationSeconds !== "number" ||
            item.durationSeconds < 0 ||
            item.durationSeconds > 3600)),
    )
  ) {
    return res.status(400).json({ error: "One or more media items are invalid." });
  }
  if (media.length === 0 && caption.trim().length === 0) {
    return res.status(400).json({ error: "A post needs a caption or at least one media item." });
  }

  try {
    for (const item of media) {
      const prefix = "/api/v1/storage/";
      if (!item.mediaUrl.startsWith(prefix)) {
        return res
          .status(400)
          .json({ error: "Post media must be uploaded to Opexnal storage first." });
      }
      const objectKey = item.mediaUrl.slice(prefix.length);
      const owned = await pool.query(
        "SELECT 1 FROM media_objects WHERE object_key=$1 AND owner_id=$2 AND deleted_at IS NULL LIMIT 1",
        [objectKey, req.user.id],
      );
      if (!owned.rowCount) {
        return res.status(403).json({ error: "You can only attach media you uploaded." });
      }
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const first = media[0];
      const result = await client.query(
        "INSERT INTO posts (id,user_id,caption,media_url,media_type,visibility,location_name,comments_enabled) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",
        [
          randomUUID(),
          req.user.id,
          caption,
          first?.mediaUrl || null,
          first?.mediaType || "text",
          visibility,
          locationName,
          commentsEnabled,
        ],
      );
      const post = result.rows[0];
      for (const [position, item] of media.entries()) {
        await client.query(
          "INSERT INTO post_media (id,post_id,user_id,storage_path,media_type,width,height,duration_seconds,position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
          [
            randomUUID(),
            post.id,
            req.user.id,
            item.mediaUrl,
            item.mediaType,
            item.width ?? null,
            item.height ?? null,
            item.durationSeconds ?? null,
            position,
          ],
        );
      }
      await client.query("COMMIT");
      return res.status(201).json({ post });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    return next(error);
  }
});
async function findVisiblePost(postId, userId) {
  const result = await pool.query(
    "SELECT p.id,p.user_id,p.visibility,p.comments_enabled FROM posts p JOIN users owner ON owner.id=p.user_id WHERE p.id=$1 AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=p.user_id) OR (b.blocker_id=p.user_id AND b.blocked_id=$2)) AND (p.user_id=$2 OR (p.visibility='public' AND (owner.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=p.user_id))) OR (p.visibility='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=p.user_id))) LIMIT 1",
    [postId, userId],
  );
  return result.rows[0] || null;
}

app.post("/api/v1/posts/:postId/like", dbRequired, authRequired, async (req, res, next) => {
  try {
    const post = await findVisiblePost(req.params.postId, req.user.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    const inserted = await pool.query(
      "INSERT INTO post_likes (user_id,post_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING post_id",
      [req.user.id, post.id],
    );
    if (inserted.rowCount)
      await notifyUser(post.user_id, req.user.id, "post_like", "post", post.id);
    const count = await pool.query(
      "SELECT COUNT(*)::int AS count FROM post_likes WHERE post_id=$1",
      [post.id],
    );
    return res.json({ liked: true, likeCount: count.rows[0].count });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/posts/:postId/like", dbRequired, authRequired, async (req, res, next) => {
  try {
    const post = await findVisiblePost(req.params.postId, req.user.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    await pool.query("DELETE FROM post_likes WHERE user_id=$1 AND post_id=$2", [
      req.user.id,
      post.id,
    ]);
    const count = await pool.query(
      "SELECT COUNT(*)::int AS count FROM post_likes WHERE post_id=$1",
      [post.id],
    );
    return res.json({ liked: false, likeCount: count.rows[0].count });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/posts/:postId/save", dbRequired, authRequired, async (req, res, next) => {
  try {
    const post = await findVisiblePost(req.params.postId, req.user.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    await pool.query(
      "INSERT INTO post_saves (user_id,post_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [req.user.id, post.id],
    );
    return res.json({ saved: true });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/posts/:postId/save", dbRequired, authRequired, async (req, res, next) => {
  try {
    const post = await findVisiblePost(req.params.postId, req.user.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    await pool.query("DELETE FROM post_saves WHERE user_id=$1 AND post_id=$2", [
      req.user.id,
      post.id,
    ]);
    return res.json({ saved: false });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/posts/:postId/share", dbRequired, authRequired, async (req, res, next) => {
  const channel = typeof req.body?.channel === "string" ? req.body.channel : "link";
  if (!["link", "story", "message", "other"].includes(channel)) {
    return res.status(400).json({ error: "Invalid share channel." });
  }
  try {
    const post = await findVisiblePost(req.params.postId, req.user.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    await pool.query("INSERT INTO post_shares (id,user_id,post_id,channel) VALUES ($1,$2,$3,$4)", [
      randomUUID(),
      req.user.id,
      post.id,
      channel,
    ]);
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/posts/:postId/comments", dbRequired, authRequired, async (req, res, next) => {
  try {
    const post = await findVisiblePost(req.params.postId, req.user.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    const result = await pool.query(
      `SELECT c.id,c.post_id,c.user_id,c.parent_id,c.body,c.likes_count,c.created_at,c.updated_at,
        u.username,u.display_name,u.avatar_url,
        EXISTS(SELECT 1 FROM comment_likes cl WHERE cl.comment_id=c.id AND cl.user_id=$2) AS liked_by_me
       FROM post_comments c
       JOIN users u ON u.id=c.user_id
       JOIN posts p ON p.id=c.post_id
       WHERE c.post_id=$1
         AND (
           $2=c.user_id OR $2=p.user_id OR NOT EXISTS (
             SELECT 1 FROM user_restrictions ur
             WHERE ur.restrictor_id=p.user_id AND ur.restricted_id=c.user_id
           )
         )
       ORDER BY c.created_at ASC LIMIT 200`,
      [post.id, req.user.id],
    );
    return res.json({ comments: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/posts/:postId/comments", dbRequired, authRequired, async (req, res, next) => {
  const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
  const parentId = typeof req.body?.parentId === "string" ? req.body.parentId : null;
  if (!body || body.length > 2000)
    return res.status(400).json({ error: "Comment must be 1–2000 characters." });
  try {
    const post = await findVisiblePost(req.params.postId, req.user.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    if (!post.comments_enabled)
      return res.status(403).json({ error: "Comments are disabled for this post." });
    if (parentId) {
      const parent = await pool.query(
        "SELECT id FROM post_comments WHERE id=$1 AND post_id=$2 LIMIT 1",
        [parentId, post.id],
      );
      if (!parent.rowCount)
        return res.status(400).json({ error: "Reply target is not part of this post." });
    }
    const id = randomUUID();
    const result = await pool.query(
      "INSERT INTO post_comments (id,post_id,user_id,parent_id,body) VALUES ($1,$2,$3,$4,$5) RETURNING id,post_id,user_id,parent_id,body,likes_count,created_at,updated_at",
      [id, post.id, req.user.id, parentId, body],
    );
    const author = await pool.query(
      "SELECT username,display_name,avatar_url FROM users WHERE id=$1",
      [req.user.id],
    );
    await notifyUser(post.user_id, req.user.id, "post_comment", "comment", id, { postId: post.id });
    return res.status(201).json({
      comment: { ...result.rows[0], ...author.rows[0], liked_by_me: false },
    });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/comments/:commentId", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `DELETE FROM post_comments c USING posts p
       WHERE c.id=$1 AND p.id=c.post_id AND (c.user_id=$2 OR p.user_id=$2)
       RETURNING c.id`,
      [req.params.commentId, req.user.id],
    );
    if (!result.rowCount)
      return res.status(404).json({ error: "Comment not found or not owned by this account." });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/comments/:commentId/like", dbRequired, authRequired, async (req, res, next) => {
  try {
    const comment = await pool.query("SELECT id FROM post_comments WHERE id=$1 LIMIT 1", [
      req.params.commentId,
    ]);
    if (!comment.rowCount) return res.status(404).json({ error: "Comment not found." });
    await pool.query(
      "INSERT INTO comment_likes (user_id,comment_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [req.user.id, req.params.commentId],
    );
    await pool.query(
      "UPDATE post_comments SET likes_count=(SELECT COUNT(*) FROM comment_likes WHERE comment_id=$1),updated_at=NOW() WHERE id=$1",
      [req.params.commentId],
    );
    return res.json({ liked: true });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/comments/:commentId/like", dbRequired, authRequired, async (req, res, next) => {
  try {
    const comment = await pool.query("SELECT id FROM post_comments WHERE id=$1 LIMIT 1", [
      req.params.commentId,
    ]);
    if (!comment.rowCount) return res.status(404).json({ error: "Comment not found." });
    await pool.query("DELETE FROM comment_likes WHERE user_id=$1 AND comment_id=$2", [
      req.user.id,
      req.params.commentId,
    ]);
    await pool.query(
      "UPDATE post_comments SET likes_count=(SELECT COUNT(*) FROM comment_likes WHERE comment_id=$1),updated_at=NOW() WHERE id=$1",
      [req.params.commentId],
    );
    return res.json({ liked: false });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/posts/archive", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT p.id, p.caption, p.media_url, p.media_type, p.created_at, p.archived_at
       FROM posts p
       WHERE p.user_id=$1 AND p.archived_at IS NOT NULL
       ORDER BY p.archived_at DESC
       LIMIT 100`,
      [req.user.id],
    );
    return res.json({ posts: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/v1/posts/:postId/archive", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE posts SET archived_at=CASE WHEN $3::boolean THEN NULL ELSE NOW() END,
       updated_at=NOW() WHERE id=$1 AND user_id=$2
       RETURNING id, archived_at`,
      [req.params.postId, req.user.id, req.body?.restore === true],
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: "Post not found or not owned by this account." });
    }
    return res.json({ post: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/v1/posts/:postId", dbRequired, authRequired, async (req, res, next) => {
  const body = req.body || {};
  const updates = [];
  const values = [req.params.postId, req.user.id];
  if (body.caption !== undefined) {
    if (typeof body.caption !== "string" || body.caption.length > 2200) {
      return res.status(400).json({ error: "Caption must be 2200 characters or fewer." });
    }
    values.push(body.caption);
    updates.push(`caption=${values.length}`);
  }
  if (body.commentsEnabled !== undefined) {
    if (typeof body.commentsEnabled !== "boolean") {
      return res.status(400).json({ error: "commentsEnabled must be a boolean." });
    }
    values.push(body.commentsEnabled);
    updates.push(`comments_enabled=${values.length}`);
  }
  if (body.hideLikesCount !== undefined) {
    if (typeof body.hideLikesCount !== "boolean") {
      return res.status(400).json({ error: "hideLikesCount must be a boolean." });
    }
    values.push(body.hideLikesCount);
    updates.push(`hide_likes_count=${values.length}`);
  }
  if (updates.length === 0) {
    return res.status(400).json({ error: "No supported post changes were provided." });
  }
  updates.push("updated_at=NOW()");
  try {
    const result = await pool.query(
      `UPDATE posts SET ${updates.join(",")} WHERE id=$1 AND user_id=$2 RETURNING id,caption,comments_enabled,hide_likes_count,updated_at`,
      values,
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: "Post not found or not owned by this account." });
    }
    return res.json({ post: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/posts/:postId", dbRequired, authRequired, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const postResult = await client.query("SELECT id,user_id FROM posts WHERE id=$1 FOR UPDATE", [
      req.params.postId,
    ]);
    if (!postResult.rowCount || postResult.rows[0].user_id !== req.user.id) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Post not found or not owned by this account." });
    }
    const media = await client.query(
      "SELECT storage_path FROM post_media WHERE post_id=$1 UNION SELECT media_url AS storage_path FROM posts WHERE id=$1 AND media_url IS NOT NULL",
      [req.params.postId],
    );
    await client.query("DELETE FROM posts WHERE id=$1 AND user_id=$2", [
      req.params.postId,
      req.user.id,
    ]);
    await client.query("COMMIT");
    for (const row of media.rows) {
      const key =
        typeof row.storage_path === "string"
          ? row.storage_path.replace("/api/v1/storage/", "")
          : "";
      if (!mediaKeyPattern.test(key)) continue;
      const references = await pool.query(
        "SELECT 1 WHERE EXISTS (SELECT 1 FROM posts WHERE media_url=$1) OR EXISTS (SELECT 1 FROM post_media WHERE storage_path=$1) OR EXISTS (SELECT 1 FROM stories WHERE media_url=$1) OR EXISTS (SELECT 1 FROM users WHERE avatar_url=$1) LIMIT 1",
        [row.storage_path],
      );
      if (!references.rowCount) {
        await pool.query(
          "UPDATE media_objects SET deleted_at=NOW() WHERE object_key=$1 AND owner_id=$2",
          [key, req.user.id],
        );
        try {
          unlinkSync(path.join(mediaRoot, key));
        } catch {}
      }
    }
    return res.json({ success: true });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});

app.get("/api/v1/stories", dbRequired, authRequired, async (req, res, next) => {
  const targetUserId = typeof req.query.userId === "string" ? req.query.userId : null;
  try {
    const result = await pool.query(
      `SELECT s.id,s.user_id AS author_id,u.username,u.display_name,u.avatar_url,
        s.media_url,s.media_type,s.visibility,s.caption,s.width,s.height,s.created_at,s.expires_at,
        EXISTS(SELECT 1 FROM story_views sv WHERE sv.story_id=s.id AND sv.viewer_id=$1) AS seen_by_me
       FROM stories s JOIN users u ON u.id=s.user_id
       WHERE s.expires_at > NOW()
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=s.user_id) OR (b.blocker_id=s.user_id AND b.blocked_id=$1))
         AND NOT EXISTS (SELECT 1 FROM story_mutes sm WHERE sm.muter_id=$1 AND sm.muted_id=s.user_id)
         AND ($2::uuid IS NULL OR s.user_id=$2)
         AND (
           s.user_id=$1
           OR (s.visibility='public' AND (u.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=s.user_id)))
           OR (s.visibility='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$1 AND f.following_id=s.user_id))
           OR (s.visibility='close_friends' AND EXISTS (SELECT 1 FROM close_friends cf WHERE cf.owner_id=s.user_id AND cf.friend_id=$1))
         )
       ORDER BY s.created_at ASC LIMIT 100`,
      [req.user.id, targetUserId],
    );
    return res.json({ stories: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/stories", dbRequired, authRequired, async (req, res, next) => {
  try {
    const {
      mediaUrl,
      mediaType = "image",
      visibility = "public",
      caption = "",
      width = null,
      height = null,
    } = req.body || {};
    if (
      typeof mediaUrl !== "string" ||
      mediaUrl.length > 2048 ||
      !["image", "video"].includes(mediaType) ||
      !["public", "followers", "close_friends", "private"].includes(visibility) ||
      typeof caption !== "string" ||
      caption.length > 500 ||
      (width !== null && (!Number.isInteger(width) || width < 1 || width > 30000)) ||
      (height !== null && (!Number.isInteger(height) || height < 1 || height > 30000))
    ) {
      return res.status(400).json({ error: "Invalid story payload." });
    }
    const prefix = "/api/v1/storage/";
    if (!mediaUrl.startsWith(prefix)) {
      return res
        .status(400)
        .json({ error: "Story media must be uploaded to Opexnal storage first." });
    }
    const objectKey = mediaUrl.slice(prefix.length);
    const media = await pool.query(
      "SELECT 1 FROM media_objects WHERE object_key=$1 AND owner_id=$2 AND deleted_at IS NULL LIMIT 1",
      [objectKey, req.user.id],
    );
    if (!media.rowCount)
      return res.status(403).json({ error: "You can only attach media you uploaded." });
    const result = await pool.query(
      "INSERT INTO stories (id,user_id,media_url,media_type,visibility,caption,width,height,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW()+INTERVAL '24 hours') RETURNING *",
      [randomUUID(), req.user.id, mediaUrl, mediaType, visibility, caption.trim(), width, height],
    );
    return res.status(201).json({ story: result.rows[0] });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/stories/:storyId", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "DELETE FROM stories WHERE id=$1 AND user_id=$2 RETURNING media_url",
      [req.params.storyId, req.user.id],
    );
    if (!result.rowCount)
      return res.status(404).json({ error: "Story not found or not owned by this account." });
    const storagePath = result.rows[0].media_url;
    const objectKey = storagePath.replace("/api/v1/storage/", "");
    if (mediaKeyPattern.test(objectKey)) {
      const references = await pool.query(
        "SELECT 1 WHERE EXISTS (SELECT 1 FROM posts WHERE media_url=$1) OR EXISTS (SELECT 1 FROM post_media WHERE storage_path=$1) OR EXISTS (SELECT 1 FROM stories WHERE media_url=$1) OR EXISTS (SELECT 1 FROM users WHERE avatar_url=$1) LIMIT 1",
        [storagePath],
      );
      if (!references.rowCount) {
        await pool.query(
          "UPDATE media_objects SET deleted_at=NOW() WHERE object_key=$1 AND owner_id=$2",
          [objectKey, req.user.id],
        );
        try {
          unlinkSync(path.join(mediaRoot, objectKey));
        } catch {}
      }
    }
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/stories/:storyId/view", dbRequired, authRequired, async (req, res, next) => {
  try {
    const story = await pool.query(
      `SELECT s.id,s.user_id,s.visibility,u.is_private
       FROM stories s JOIN users u ON u.id=s.user_id
       WHERE s.id=$1 AND s.expires_at>NOW()
         AND NOT EXISTS (SELECT 1 FROM user_blocks b WHERE (b.blocker_id=$2 AND b.blocked_id=s.user_id) OR (b.blocker_id=s.user_id AND b.blocked_id=$2))
         AND (s.user_id=$2
           OR (s.visibility='public' AND (u.is_private=FALSE OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=s.user_id)))
           OR (s.visibility='followers' AND EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=$2 AND f.following_id=s.user_id))
           OR (s.visibility='close_friends' AND EXISTS (SELECT 1 FROM close_friends cf WHERE cf.owner_id=s.user_id AND cf.friend_id=$2)))
       LIMIT 1`,
      [req.params.storyId, req.user.id],
    );
    if (!story.rowCount)
      return res.status(404).json({ error: "Story not found or not visible to this account." });
    await pool.query(
      "INSERT INTO story_views (story_id,viewer_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [req.params.storyId, req.user.id],
    );
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/stories/:storyId/viewers", dbRequired, authRequired, async (req, res, next) => {
  try {
    const story = await pool.query("SELECT id FROM stories WHERE id=$1 AND user_id=$2 LIMIT 1", [
      req.params.storyId,
      req.user.id,
    ]);
    if (!story.rowCount)
      return res.status(404).json({ error: "Story not found or not owned by this account." });
    const result = await pool.query(
      `SELECT v.viewer_id,v.created_at,u.username,u.display_name,u.avatar_url
       FROM story_views v JOIN users u ON u.id=v.viewer_id
       WHERE v.story_id=$1 ORDER BY v.created_at DESC LIMIT 500`,
      [req.params.storyId],
    );
    return res.json({ viewers: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/users/:userId/story-muted", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "SELECT 1 FROM story_mutes WHERE muter_id=$1 AND muted_id=$2 LIMIT 1",
      [req.user.id, req.params.userId],
    );
    return res.json({ muted: Boolean(result.rowCount) });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/users/:userId/story-mute", dbRequired, authRequired, async (req, res, next) => {
  if (req.user.id === req.params.userId)
    return res.status(400).json({ error: "You cannot mute your own stories." });
  try {
    await pool.query(
      "INSERT INTO story_mutes (muter_id,muted_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",
      [req.user.id, req.params.userId],
    );
    return res.json({ muted: true });
  } catch (error) {
    return next(error);
  }
});

app.delete("/api/v1/users/:userId/story-mute", dbRequired, authRequired, async (req, res, next) => {
  try {
    await pool.query("DELETE FROM story_mutes WHERE muter_id=$1 AND muted_id=$2", [
      req.user.id,
      req.params.userId,
    ]);
    return res.json({ muted: false });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/reels", dbRequired, authRequired, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 50);
    const result = await pool.query(
      "SELECT p.id,p.user_id AS author_id,u.username,u.avatar_url,p.caption,p.media_url,p.created_at FROM posts p JOIN users u ON u.id=p.user_id WHERE p.media_type='video' AND (p.visibility='public' OR p.user_id=$1) ORDER BY p.created_at DESC LIMIT $2",
      [req.user.id, limit],
    );
    res.json({ reels: result.rows });
  } catch (error) {
    next(error);
  }
});
app.get("/api/v1/messages/requests", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT r.id,r.initial_message,r.created_at,
        json_build_object('id',u.id,'username',u.username,'display_name',u.display_name,'avatar_url',u.avatar_url,'is_verified',FALSE) AS sender
       FROM message_requests r
       JOIN users u ON u.id=r.sender_id
       WHERE r.recipient_id=$1 AND r.status='pending'
       ORDER BY r.created_at DESC LIMIT 50`,
      [req.user.id],
    );
    return res.json({ requests: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/v1/messages/conversations", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT c.id,c.created_at,c.last_message_at,
        (SELECT m.body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
        EXISTS(
          SELECT 1 FROM messages m
          JOIN conversation_members cm ON cm.conversation_id=m.conversation_id AND cm.user_id=$1
          WHERE m.conversation_id=c.id AND m.sender_id<>$1 AND m.created_at>cm.last_read_at
        ) AS unread,
        COALESCE(
          (SELECT json_agg(json_build_object(
            'id',u.id,'username',u.username,'display_name',u.display_name,'avatar_url',u.avatar_url,'is_verified',FALSE
          ))
          FROM conversation_members cm JOIN users u ON u.id=cm.user_id
          WHERE cm.conversation_id=c.id AND cm.user_id<>$1),
          '[]'::json
        ) AS others
       FROM conversations c
       JOIN conversation_members mine ON mine.conversation_id=c.id AND mine.user_id=$1
       ORDER BY c.last_message_at DESC LIMIT 100`,
      [req.user.id],
    );
    return res.json({ conversations: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/messages/conversations", dbRequired, authRequired, async (req, res, next) => {
  const recipientId = typeof req.body?.recipientId === "string" ? req.body.recipientId : "";
  const initialMessage = normalizeMessageRequestText(req.body?.initialMessage);
  if (!recipientId || recipientId === req.user.id) {
    return res.status(400).json({ error: "A different recipientId is required." });
  }
  const client = await pool.connect();
  try {
    const recipient = await client.query(
      "SELECT id,age_band FROM users WHERE id=$1 AND is_deactivated=FALSE LIMIT 1",
      [recipientId],
    );
    if (!recipient.rowCount) return res.status(404).json({ error: "Recipient not found." });
    const blocked = await client.query(
      "SELECT 1 FROM user_blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1) LIMIT 1",
      [req.user.id, recipientId],
    );
    if (blocked.rowCount) {
      return res.status(403).json({ error: "Messaging is unavailable for this relationship." });
    }
    const existing = await client.query(
      `SELECT mine.conversation_id
       FROM conversation_members mine
       JOIN conversation_members other ON other.conversation_id=mine.conversation_id
       WHERE mine.user_id=$1 AND other.user_id=$2
         AND (SELECT COUNT(*) FROM conversation_members all_members WHERE all_members.conversation_id=mine.conversation_id)=2
       ORDER BY mine.joined_at DESC LIMIT 1`,
      [req.user.id, recipientId],
    );
    if (existing.rowCount) {
      return res.json({ conversation: { id: existing.rows[0].conversation_id } });
    }
    if (recipient.rows[0].age_band !== "adult") {
      const trustedRelationship = await client.query(
        "SELECT 1 FROM follows WHERE follower_id=$1 AND following_id=$2 LIMIT 1",
        [recipientId, req.user.id],
      );
      if (!trustedRelationship.rowCount) {
        return res.status(403).json({ error: "This account only accepts message requests from people it follows." });
      }
    }
    if (!(await rateLimit("message-request:" + req.user.id, 5, 60 * 60 * 1000))) {
      return res.status(429).json({ error: "Too many message requests. Try again later." });
    }
    if (!initialMessage) {
      return res.status(400).json({ error: "A message request must contain 1–500 characters." });
    }

    const previous = await client.query(
      "SELECT id,status,conversation_id FROM message_requests WHERE sender_id=$1 AND recipient_id=$2 LIMIT 1",
      [req.user.id, recipientId],
    );
    if (previous.rowCount) {
      const request = previous.rows[0];
      if (request.status === "accepted" && request.conversation_id) {
        return res.json({ conversation: { id: request.conversation_id } });
      }
      if (request.status === "pending") {
        return res.status(202).json({ request: { id: request.id, status: "pending" } });
      }
      return res.status(409).json({ error: "This account previously declined the message request." });
    }

    const requestId = randomUUID();
    const inserted = await client.query(
      "INSERT INTO message_requests (id,sender_id,recipient_id,initial_message) VALUES ($1,$2,$3,$4) ON CONFLICT (sender_id,recipient_id) DO NOTHING RETURNING id",
      [requestId, req.user.id, recipientId, initialMessage],
    );
    if (!inserted.rowCount) {
      const raced = await client.query(
        "SELECT id,status,conversation_id FROM message_requests WHERE sender_id=$1 AND recipient_id=$2 LIMIT 1",
        [req.user.id, recipientId],
      );
      const existingRequest = raced.rows[0];
      if (existingRequest?.status === "pending") {
        return res.status(202).json({ request: { id: existingRequest.id, status: "pending" } });
      }
      if (existingRequest?.status === "accepted" && existingRequest.conversation_id) {
        return res.json({ conversation: { id: existingRequest.conversation_id } });
      }
      return res.status(409).json({ error: "This account previously declined the message request." });
    }
    await notifyUser(recipientId, req.user.id, "message_request", "message_request", requestId).catch(() => {});
    return res.status(202).json({ request: { id: requestId, status: "pending" } });
  } catch (error) {
    return next(error);
  } finally {
    client.release();
  }
});

app.post("/api/v1/messages/requests/:requestId/accept", dbRequired, authRequired, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const selected = await client.query(
      "SELECT id,sender_id,recipient_id,initial_message,status,conversation_id FROM message_requests WHERE id=$1 AND recipient_id=$2 FOR UPDATE",
      [req.params.requestId, req.user.id],
    );
    if (!selected.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Message request not found." });
    }
    const request = selected.rows[0];
    if (request.status === "accepted" && request.conversation_id) {
      await client.query("COMMIT");
      return res.json({ conversation: { id: request.conversation_id } });
    }
    if (request.status !== "pending") {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "This message request is no longer pending." });
    }
    const blocked = await client.query(
      "SELECT 1 FROM user_blocks WHERE (blocker_id=$1 AND blocked_id=$2) OR (blocker_id=$2 AND blocked_id=$1) LIMIT 1",
      [request.sender_id, request.recipient_id],
    );
    if (blocked.rowCount) {
      await client.query("ROLLBACK");
      return res.status(403).json({ error: "Messaging is unavailable for this relationship." });
    }
    const recipientAge = await client.query("SELECT age_band FROM users WHERE id=$1 LIMIT 1", [
      request.recipient_id,
    ]);
    if (recipientAge.rows[0]?.age_band !== "adult") {
      const trustedRelationship = await client.query(
        "SELECT 1 FROM follows WHERE follower_id=$1 AND following_id=$2 LIMIT 1",
        [request.recipient_id, request.sender_id],
      );
      if (!trustedRelationship.rowCount) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "This account can only accept requests from people it follows." });
      }
    }
    const conversationId = randomUUID();
    await client.query("INSERT INTO conversations (id) VALUES ($1)", [conversationId]);
    await client.query(
      "INSERT INTO conversation_members (conversation_id,user_id) VALUES ($1,$2),($1,$3)",
      [conversationId, request.sender_id, request.recipient_id],
    );
    const messageId = randomUUID();
    await client.query(
      "INSERT INTO messages (id,conversation_id,sender_id,body) VALUES ($1,$2,$3,$4)",
      [messageId, conversationId, request.sender_id, request.initial_message],
    );
    await client.query("UPDATE conversations SET last_message_at=NOW() WHERE id=$1", [conversationId]);
    await client.query(
      "UPDATE message_requests SET status='accepted',conversation_id=$1,updated_at=NOW() WHERE id=$2",
      [conversationId, request.id],
    );
    await client.query("COMMIT");
    await notifyUser(request.sender_id, req.user.id, "message_request_accepted", "conversation", conversationId).catch(() => {});
    return res.json({ conversation: { id: conversationId } });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    return next(error);
  } finally {
    client.release();
  }
});

app.post("/api/v1/messages/requests/:requestId/decline", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      "UPDATE message_requests SET status='declined',updated_at=NOW() WHERE id=$1 AND recipient_id=$2 AND status='pending' RETURNING id",
      [req.params.requestId, req.user.id],
    );
    if (!result.rowCount) {
      return res.status(404).json({ error: "Pending message request not found." });
    }
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.get(
  "/api/v1/messages/:conversationId/members",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    try {
      const membership = await pool.query(
        "SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2 LIMIT 1",
        [req.params.conversationId, req.user.id],
      );
      if (!membership.rowCount) return res.status(404).json({ error: "Conversation not found." });
      const result = await pool.query(
        `SELECT u.id,u.username,u.display_name,u.avatar_url,FALSE AS is_verified
       FROM conversation_members cm JOIN users u ON u.id=cm.user_id
       WHERE cm.conversation_id=$1 AND cm.user_id<>$2`,
        [req.params.conversationId, req.user.id],
      );
      return res.json({ members: result.rows });
    } catch (error) {
      return next(error);
    }
  },
);

app.post(
  "/api/v1/messages/:conversationId/read",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        "UPDATE conversation_members SET last_read_at=NOW() WHERE conversation_id=$1 AND user_id=$2 RETURNING conversation_id",
        [req.params.conversationId, req.user.id],
      );
      if (!result.rowCount) return res.status(404).json({ error: "Conversation not found." });
      return res.json({ success: true });
    } catch (error) {
      return next(error);
    }
  },
);

app.get("/api/v1/messages/:conversationId", dbRequired, authRequired, async (req, res, next) => {
  try {
    const member = await pool.query(
      "SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2",
      [req.params.conversationId, req.user.id],
    );
    if (!member.rowCount) return res.status(404).json({ error: "Conversation not found." });
    await pool.query(
      "UPDATE conversation_members SET last_read_at=NOW() WHERE conversation_id=$1 AND user_id=$2",
      [req.params.conversationId, req.user.id],
    );
    const result = await pool.query(
      `SELECT m.id,m.conversation_id,m.sender_id,m.body,m.created_at,
        u.username AS sender_username,u.display_name AS sender_display_name,u.avatar_url AS sender_avatar_url
       FROM messages m JOIN users u ON u.id=m.sender_id
       WHERE m.conversation_id=$1 ORDER BY m.created_at ASC LIMIT 200`,
      [req.params.conversationId],
    );
    return res.json({ messages: result.rows });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/v1/messages/:conversationId", dbRequired, authRequired, async (req, res, next) => {
  const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
  const conversationId = req.params.conversationId;
  if (!body || body.length > 5000)
    return res.status(400).json({ error: "Message must contain 1–5000 characters." });
  try {
    const member = await pool.query(
      "SELECT user_id FROM conversation_members WHERE conversation_id=$1",
      [conversationId],
    );
    if (!member.rowCount || !member.rows.some((row) => row.user_id === req.user.id)) {
      return res.status(404).json({ error: "Conversation not found." });
    }
    const otherIds = member.rows.map((row) => row.user_id).filter((id) => id !== req.user.id);
    if (otherIds.length) {
      const blocked = await pool.query(
        "SELECT 1 FROM user_blocks WHERE (blocker_id=$1 AND blocked_id=ANY($2::uuid[])) OR (blocked_id=$1 AND blocker_id=ANY($2::uuid[])) LIMIT 1",
        [req.user.id, otherIds],
      );
      const restricted = await pool.query(
        "SELECT 1 FROM user_restrictions WHERE (restrictor_id=$1 AND restricted_id=ANY($2::uuid[])) OR (restricted_id=$1 AND restrictor_id=ANY($2::uuid[])) LIMIT 1",
        [req.user.id, otherIds],
      );
      if (blocked.rowCount || restricted.rowCount) {
        return res.status(403).json({ error: "Messaging is unavailable for this relationship." });
      }
    }
    const client = await pool.connect();
    let message;
    try {
      await client.query("BEGIN");
      const result = await client.query(
        "INSERT INTO messages (id,conversation_id,sender_id,body) VALUES ($1,$2,$3,$4) RETURNING id,conversation_id,sender_id,body,created_at",
        [randomUUID(), conversationId, req.user.id, body],
      );
      message = result.rows[0];
      await client.query("UPDATE conversations SET last_message_at=NOW() WHERE id=$1", [
        conversationId,
      ]);
      await enqueueEvent(
        client,
        "message.created",
        {
          messageId: message.id,
          conversationId: message.conversation_id,
          senderId: message.sender_id,
          createdAt: message.created_at,
        },
        message.id,
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    for (const recipientId of otherIds) {
      await notifyUser(recipientId, req.user.id, "message", "conversation", conversationId);
    }
    await pool.query(
      "UPDATE conversation_members SET last_read_at=NOW() WHERE conversation_id=$1 AND user_id=$2",
      [conversationId, req.user.id],
    );
    for (const row of member.rows) {
      if (row.user_id === req.user.id) continue;
      for (const socket of socketsByUser.get(row.user_id) || []) {
        if (socket.readyState === 1)
          socket.send(JSON.stringify({ type: "message.created", message }));
      }
    }
    return res.status(201).json({ message });
  } catch (error) {
    return next(error);
  }
});

app.get(
  "/api/v1/messages/:conversationId/reactions",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    try {
      const membership = await pool.query(
        "SELECT 1 FROM conversation_members WHERE conversation_id=$1 AND user_id=$2 LIMIT 1",
        [req.params.conversationId, req.user.id],
      );
      if (!membership.rowCount) return res.status(404).json({ error: "Conversation not found." });
      const result = await pool.query(
        `SELECT r.message_id,r.emoji FROM message_reactions r
       JOIN messages m ON m.id=r.message_id
       WHERE m.conversation_id=$1 AND r.user_id=$2`,
        [req.params.conversationId, req.user.id],
      );
      return res.json({ reactions: result.rows });
    } catch (error) {
      return next(error);
    }
  },
);

app.put(
  "/api/v1/messages/:messageId/reaction",
  dbRequired,
  authRequired,
  async (req, res, next) => {
    const emoji = typeof req.body?.emoji === "string" ? req.body.emoji : "";
    const allowed = new Set(["❤️", "🔥", "😂", "👏", "🙌", "✨"]);
    if (emoji && !allowed.has(emoji))
      return res.status(400).json({ error: "Unsupported reaction." });
    try {
      const message = await pool.query(
        `SELECT m.id FROM messages m JOIN conversation_members cm ON cm.conversation_id=m.conversation_id
       WHERE m.id=$1 AND cm.user_id=$2 LIMIT 1`,
        [req.params.messageId, req.user.id],
      );
      if (!message.rowCount) return res.status(404).json({ error: "Message not found." });
      if (!emoji) {
        await pool.query("DELETE FROM message_reactions WHERE message_id=$1 AND user_id=$2", [
          req.params.messageId,
          req.user.id,
        ]);
        return res.json({ reaction: null });
      }
      const result = await pool.query(
        `INSERT INTO message_reactions (message_id,user_id,emoji)
       VALUES ($1,$2,$3)
       ON CONFLICT (message_id,user_id) DO UPDATE SET emoji=EXCLUDED.emoji,updated_at=NOW()
       RETURNING message_id,emoji`,
        [req.params.messageId, req.user.id, emoji],
      );
      return res.json({ reaction: result.rows[0] });
    } catch (error) {
      return next(error);
    }
  },
);

app.delete("/api/v1/messages/:messageId", dbRequired, authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      `DELETE FROM messages m USING conversation_members cm
       WHERE m.id=$1 AND m.sender_id=$2 AND cm.conversation_id=m.conversation_id AND cm.user_id=$2
       RETURNING m.id`,
      [req.params.messageId, req.user.id],
    );
    if (!result.rowCount)
      return res.status(404).json({ error: "Message not found or not owned by this account." });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

server.on("upgrade", (req, socket, head) => {
  void (async () => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname !== "/ws" || !pool) throw new Error("Invalid WebSocket route.");
    const rawTicket = url.searchParams.get("ticket") || "";
    if (!/^[A-Za-z0-9_-]{40,60}$/.test(rawTicket)) throw new Error("Invalid WebSocket ticket.");
    const tokenHash = createHash("sha256").update(rawTicket).digest("hex");
    const result = await pool.query(
      `WITH consumed_ticket AS (
        UPDATE websocket_tickets
        SET used_at=NOW()
        WHERE token_hash=$1 AND used_at IS NULL AND expires_at>NOW()
        RETURNING user_id, session_id
      )
      SELECT consumed_ticket.user_id
      FROM consumed_ticket
      JOIN auth_sessions ON auth_sessions.id=consumed_ticket.session_id
        AND auth_sessions.user_id=consumed_ticket.user_id
      WHERE auth_sessions.revoked_at IS NULL AND auth_sessions.expires_at>NOW()`,
      [tokenHash],
    );
    if (!result.rowCount) throw new Error("Invalid or expired WebSocket ticket.");
    const userId = result.rows[0].user_id;
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.userId = userId;
      wss.emit("connection", ws, req);
    });
  })().catch(() => {
    if (!socket.destroyed) {
      socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      socket.destroy();
    }
  });
});
wss.on("connection", (ws) => {
  const userSockets = socketsByUser.get(ws.userId) || new Set();
  userSockets.add(ws);
  socketsByUser.set(ws.userId, userSockets);
  ws.send(JSON.stringify({ type: "connected" }));
  ws.on("close", () => {
    userSockets.delete(ws);
    if (!userSockets.size) socketsByUser.delete(ws.userId);
  });
});
app.use((error, _req, res, _next) => {
  console.error("API request failed", error?.message || "unknown error");
  if (res.headersSent) return;
  if (error?.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "Uploaded file exceeds the allowed size." });
  }
  if (error?.code === "LIMIT_UNEXPECTED_FILE" || error?.message === "Unsupported media type.") {
    return res.status(415).json({ error: "Unsupported media type or upload field." });
  }
  if (error?.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body exceeds the allowed size." });
  }
  return res.status(500).json({ error: "Internal server error." });
});
app.use((_req, res) => res.status(404).json({ error: "Route not found." }));
server.listen(port, () => console.log("Opexnal API listening on :" + port));
async function shutdown() {
  server.close();
  wss.close();
  if (pool) await pool.end();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
