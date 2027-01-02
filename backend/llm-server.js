import "dotenv/config";
import express from "express";
import jwt from "jsonwebtoken";
import pg from "pg";
import { buildOpexnalSystemPrompt, validateChatInput } from "./opexnal-llm-core.js";

const { Pool } = pg;
const app = express();
const port = Number(process.env.PORT || 4100);
const jwtSecret = process.env.OPEXNAL_JWT_SECRET || process.env.JWT_SECRET || "";
const databaseUrl = process.env.DATABASE_URL || "";
const modelBaseUrl = process.env.OPEXNAL_LLM_BASE_URL || "http://127.0.0.1:11434";
const modelName = process.env.OPEXNAL_LLM_MODEL || "qwen3:4b";
const modelTimeoutMs = Math.max(
  5000,
  Math.min(Number(process.env.OPEXNAL_LLM_TIMEOUT_MS || 60000), 120000),
);
const allowedOrigins = new Set(
  (process.env.OPEXNAL_LLM_CORS_ORIGINS || "https://opexnal.com,https://www.opexnal.com")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
      max: 3,
      connectionTimeoutMillis: 10000,
    })
  : null;
const rateBuckets = new Map();

if (jwtSecret.length < 32) throw new Error("A JWT secret of at least 32 characters is required.");
if (!pool) throw new Error("DATABASE_URL is required.");
const modelUrl = new URL(modelBaseUrl);
if (!["http:", "https:"].includes(modelUrl.protocol)) throw new Error("OPEXNAL_LLM_BASE_URL must use HTTP or HTTPS.");

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  return next();
});

function allowRequest(userId) {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(key);
  }
  if (rateBuckets.size > 20000 && !rateBuckets.has(userId)) return false;
  const bucket = rateBuckets.get(userId);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(userId, { count: 1, resetAt: now + 60000 });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= 10;
}

async function authenticate(req, res, next) {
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
    return res.status(401).json({ error: "Invalid access token." });
  }
  try {
    const session = await pool.query(
      "SELECT 1 FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.id=$1 AND s.user_id=$2 AND s.revoked_at IS NULL AND s.expires_at>NOW() AND u.is_deactivated=FALSE LIMIT 1",
      [claims.jti, claims.sub],
    );
    if (!session.rowCount) {
      return res.status(401).json({ error: "Session has been revoked or expired." });
    }
    req.userId = claims.sub;
    return next();
  } catch (error) {
    return next(error);
  }
}

app.get("/health", (_req, res) => {
  res.json({
    service: "opex-llm",
    status: "ok",
    modelConfigured: Boolean(modelName),
    provider: "private-ollama",
  });
});

app.post("/api/v1/ai/chat", authenticate, async (req, res) => {
  const validation = validateChatInput(req.body);
  if (!validation.ok) return res.status(400).json({ error: validation.error });
  if (!allowRequest(req.userId)) {
    return res.status(429).json({ error: "AI request limit reached. Try again in a minute." });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), modelTimeoutMs);
  try {
    const response = await fetch(new URL("/api/chat", modelUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: modelName,
        stream: false,
        messages: [{ role: "system", content: buildOpexnalSystemPrompt() }, ...validation.messages],
        options: { temperature: 0.4, num_predict: 500 },
      }),
    });
    if (!response.ok) {
      return res.status(503).json({ error: "Opexnal AI is temporarily unavailable." });
    }
    const result = await response.json();
    const answer = typeof result?.message?.content === "string" ? result.message.content.trim() : "";
    if (!answer) return res.status(503).json({ error: "Opexnal AI returned an empty response." });
    return res.json({
      answer,
      model: "Opex LLM",
      baseModel: modelName,
      provider: "private-ollama",
    });
  } catch (error) {
    const timedOut = error?.name === "AbortError";
    return res.status(503).json({
      error: timedOut ? "Opexnal AI response timed out." : "Opexnal AI is temporarily unavailable.",
    });
  } finally {
    clearTimeout(timeout);
  }
});

app.use((error, _req, res, _next) => {
  if (error?.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body is too large." });
  }
  res.status(500).json({ error: "Internal server error." });
});

const server = app.listen(port, () =>
  console.log("Opex LLM private gateway listening on :" + port),
);
async function shutdown() {
  server.close();
  await pool.end();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
