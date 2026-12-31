import {
  createCipheriv, createDecipheriv, createHash, createHmac, randomBytes,
  randomInt, randomUUID, timingSafeEqual,
} from "node:crypto";

export function normalizePhone(value) {
  if (typeof value !== "string") return "";
  const phone = value.trim().replace(/[()\s-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(phone)) return phone;
  if (/^0[1-9]\d{9}$/.test(phone)) return "+91" + phone.slice(1);
  if (/^[6-9]\d{9}$/.test(phone)) return "+91" + phone;
  return "";
}
function otpKey(pepper) {
  if (pepper.length < 32) throw new Error("OTP encryption is not configured.");
  return createHash("sha256").update("opexnal-sms-bridge:" + pepper).digest();
}
function encryptOtp(otp, pepper) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", otpKey(pepper), iv);
  const ciphertext = Buffer.concat([cipher.update(otp, "utf8"), cipher.final()]);
  return { ciphertext: ciphertext.toString("base64url"), iv: iv.toString("hex"), tag: cipher.getAuthTag().toString("hex") };
}
function decryptOtp(row, pepper) {
  const decipher = createDecipheriv("aes-256-gcm", otpKey(pepper), Buffer.from(row.otp_iv, "hex"));
  decipher.setAuthTag(Buffer.from(row.otp_tag, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(row.otp_ciphertext, "base64url")), decipher.final()]).toString("utf8");
}
export async function enqueuePhoneOtp(client, phone, pepper) {
  const otp = String(randomInt(0, 1000000)).padStart(6, "0");
  const otpId = randomUUID();
  const hash = createHmac("sha256", pepper).update(phone + ":" + otp).digest("hex");
  const encrypted = encryptOtp(otp, pepper);
  await client.query("UPDATE phone_signup_otps SET used_at=NOW() WHERE phone_e164=$1 AND used_at IS NULL", [phone]);
  await client.query("INSERT INTO phone_signup_otps (id,phone_e164,otp_hash,expires_at) VALUES ($1,$2,$3,NOW()+INTERVAL '5 minutes')", [otpId, phone, hash]);
  await client.query("INSERT INTO sms_bridge_jobs (id,otp_id,phone_e164,otp_ciphertext,otp_iv,otp_tag) VALUES ($1,$2,$3,$4,$5,$6)", [randomUUID(), otpId, phone, encrypted.ciphertext, encrypted.iv, encrypted.tag]);
}
export function registerSmsBridgeRoutes({ app, pool, dbRequired, rateLimit, otpPepper }) {
  function deviceRequired(req, res, next) {
    const raw = (req.headers.authorization || "").startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
    if (!/^[A-Za-z0-9_-]{40,80}$/.test(raw)) return res.status(401).json({ error: "Bridge device authentication required." });
    const hash = createHash("sha256").update(raw).digest("hex");
    pool.query("SELECT id FROM sms_bridge_devices WHERE token_hash=$1 AND revoked_at IS NULL LIMIT 1", [hash])
      .then((r) => {
        if (!r.rowCount) return res.status(401).json({ error: "Bridge device is not paired or was revoked." });
        req.bridgeDeviceId = r.rows[0].id;
        return next();
      }).catch(next);
  }

  app.post("/api/v1/sms-bridge/pair", dbRequired, async (req, res, next) => {
    const expected = process.env.OPEXNAL_SMS_BRIDGE_ENROLLMENT_SECRET || "";
    const supplied = typeof req.body?.enrollmentSecret === "string" ? req.body.enrollmentSecret : "";
    const a = createHash("sha256").update(expected).digest();
    const b = createHash("sha256").update(supplied).digest();
    if (expected.length < 32 || !timingSafeEqual(a, b)) return res.status(403).json({ error: "Device enrollment is not authorized." });
    if (!rateLimit("sms-bridge-pair:" + String(req.ip || "unknown"), 3, 3600000)) return res.status(429).json({ error: "Too many pairing attempts." });
    const name = typeof req.body?.deviceName === "string" ? req.body.deviceName.trim().slice(0, 80) : "";
    if (!name) return res.status(400).json({ error: "Device name is required." });
    try {
      const token = randomBytes(36).toString("base64url");
      await pool.query("INSERT INTO sms_bridge_devices (id,device_name,token_hash) VALUES ($1,$2,$3)", [randomUUID(), name, createHash("sha256").update(token).digest("hex")]);
      res.setHeader("Cache-Control", "no-store");
      return res.status(201).json({ deviceToken: token, message: "Paired. Save this token; it is shown once." });
    } catch (e) { return next(e); }
  });

  app.post("/api/v1/sms-bridge/jobs/claim", dbRequired, deviceRequired, async (req, res, next) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const r = await client.query("SELECT id,phone_e164,otp_ciphertext,otp_iv,otp_tag FROM sms_bridge_jobs WHERE attempts<3 AND (status='pending' OR (status='leased' AND lease_until<NOW())) AND EXISTS (SELECT 1 FROM phone_signup_otps o WHERE o.id=sms_bridge_jobs.otp_id AND o.used_at IS NULL AND o.expires_at>NOW() AND o.attempts<3) ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED");
      if (!r.rowCount) {
        await client.query("UPDATE sms_bridge_devices SET last_seen_at=NOW() WHERE id=$1", [req.bridgeDeviceId]);
        await client.query("COMMIT");
        return res.json({ job: null });
      }
      const row = r.rows[0];
      await client.query("UPDATE sms_bridge_jobs SET status='leased',device_id=$2,lease_until=NOW()+INTERVAL '45 seconds',attempts=attempts+1 WHERE id=$1", [row.id, req.bridgeDeviceId]);
      await client.query("UPDATE sms_bridge_devices SET last_seen_at=NOW() WHERE id=$1", [req.bridgeDeviceId]);
      const otp = decryptOtp(row, otpPepper);
      await client.query("COMMIT");
      res.setHeader("Cache-Control", "no-store");
      return res.json({ job: { id: row.id, destination: row.phone_e164, message: "Your Opexnal verification code is " + otp + ". It expires in 5 minutes. Do not share this code." } });
    } catch (e) { await client.query("ROLLBACK").catch(() => {}); return next(e); }
    finally { client.release(); }
  });

  app.post("/api/v1/sms-bridge/jobs/:jobId/ack", dbRequired, deviceRequired, async (req, res, next) => {
    const status = req.body?.status;
    if (!["sent", "failed"].includes(status)) return res.status(400).json({ error: "Valid delivery status required." });
    try {
      const r = await pool.query("UPDATE sms_bridge_jobs SET status=$1,sent_at=CASE WHEN $1='sent' THEN NOW() ELSE sent_at END,lease_until=NULL WHERE id=$2 AND device_id=$3 AND status='leased' AND lease_until>NOW() RETURNING id", [status, req.params.jobId, req.bridgeDeviceId]);
      if (!r.rowCount) return res.status(409).json({ error: "Job lease expired or is not assigned to this device." });
      return res.json({ success: true });
    } catch (e) { return next(e); }
  });

  app.post("/api/v1/auth/phone-otp/request", dbRequired, async (req, res, next) => {
    if (otpPepper.length < 32) return res.status(503).json({ error: "OTP security is not configured." });
    const phone = normalizePhone(req.body?.phone);
    if (!phone) return res.status(400).json({ error: "Enter a valid phone number with country code." });
    const phoneKey = createHmac("sha256", otpPepper).update(phone).digest("hex");
    if (!rateLimit("phone-otp-ip:" + String(req.ip || "unknown"), 5, 3600000) || !rateLimit("phone-otp-number:" + phoneKey, 3, 3600000)) return res.status(429).json({ error: "Too many code requests. Try again later." });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const recent = await client.query("SELECT created_at FROM phone_signup_otps WHERE phone_e164=$1 ORDER BY created_at DESC LIMIT 1", [phone]);
      if (recent.rowCount && Date.now() - new Date(recent.rows[0].created_at).getTime() < 60000) {
        await client.query("ROLLBACK");
        return res.status(429).json({ error: "Please wait before requesting another code." });
      }
      const otp = String(randomInt(0, 1000000)).padStart(6, "0");
      const otpId = randomUUID();
      const hash = createHmac("sha256", otpPepper).update(phone + ":" + otp).digest("hex");
      const encrypted = encryptOtp(otp, otpPepper);
      await client.query("UPDATE phone_signup_otps SET used_at=NOW() WHERE phone_e164=$1 AND used_at IS NULL", [phone]);
      await client.query("INSERT INTO phone_signup_otps (id,phone_e164,otp_hash,expires_at) VALUES ($1,$2,$3,NOW()+INTERVAL '5 minutes')", [otpId, phone, hash]);
      await client.query("INSERT INTO sms_bridge_jobs (id,otp_id,phone_e164,otp_ciphertext,otp_iv,otp_tag) VALUES ($1,$2,$3,$4,$5,$6)", [randomUUID(), otpId, phone, encrypted.ciphertext, encrypted.iv, encrypted.tag]);
      await client.query("COMMIT");
      return res.status(202).json({ success: true, verificationMethod: "jio_sim_sms_bridge", message: "If the paired Opexnal SMS Bridge phone is online, your code will be sent shortly. It expires in 5 minutes." });
    } catch (e) { await client.query("ROLLBACK").catch(() => {}); return next(e); }
    finally { client.release(); }
  });

  app.post("/api/v1/auth/phone-otp/resend", dbRequired, async (req, res, next) => {
    if (otpPepper.length < 32) return res.status(503).json({ error: "OTP security is not configured." });
    const phone = normalizePhone(req.body?.phone);
    if (!phone) return res.status(400).json({ error: "Enter a valid phone number." });
    const key = createHmac("sha256", otpPepper).update(phone).digest("hex");
    if (!rateLimit("phone-resend-ip:" + String(req.ip || "unknown"), 5, 3600000) ||
        !rateLimit("phone-resend-number:" + key, 3, 3600000)) {
      return res.status(429).json({ error: "Too many code requests. Try again later." });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const account = await client.query("SELECT id FROM users WHERE phone_e164=$1 AND phone_verified=FALSE FOR UPDATE", [phone]);
      if (!account.rowCount) {
        await client.query("COMMIT");
        return res.json({ success: true, message: "If an unverified account exists for this number, a new code will be queued." });
      }
      const recent = await client.query("SELECT created_at FROM phone_signup_otps WHERE phone_e164=$1 ORDER BY created_at DESC LIMIT 1", [phone]);
      if (recent.rowCount && Date.now() - new Date(recent.rows[0].created_at).getTime() < 60000) {
        await client.query("ROLLBACK");
        return res.status(429).json({ error: "Please wait before requesting another code." });
      }
      await enqueuePhoneOtp(client, phone, otpPepper);
      await client.query("COMMIT");
      return res.json({ success: true, message: "If an unverified account exists for this number, a new code will be queued." });
    } catch (e) { await client.query("ROLLBACK").catch(() => {}); return next(e); }
    finally { client.release(); }
  });

  app.post("/api/v1/auth/phone-otp/verify", dbRequired, async (req, res, next) => {
    if (otpPepper.length < 32) return res.status(503).json({ error: "OTP security is not configured." });
    const phone = normalizePhone(req.body?.phone);
    const code = typeof req.body?.code === "string" ? req.body.code : "";
    if (!phone || !/^\d{6}$/.test(code)) return res.status(400).json({ error: "Enter a valid phone number and 6-digit code." });
    const key = createHmac("sha256", otpPepper).update(phone).digest("hex");
    if (!rateLimit("phone-verify-ip:" + String(req.ip || "unknown"), 10, 600000) || !rateLimit("phone-verify-number:" + key, 5, 600000)) return res.status(429).json({ error: "Too many verification attempts." });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const r = await client.query("SELECT id,otp_hash,attempts FROM phone_signup_otps WHERE phone_e164=$1 AND used_at IS NULL AND expires_at>NOW() ORDER BY created_at DESC LIMIT 1 FOR UPDATE", [phone]);
      if (!r.rowCount || Number(r.rows[0].attempts) >= 3) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: "Invalid or expired verification code." });
      }
      const row = r.rows[0];
      const supplied = createHmac("sha256", otpPepper).update(phone + ":" + code).digest();
      const stored = Buffer.from(row.otp_hash, "hex");
      if (stored.length !== supplied.length || !timingSafeEqual(stored, supplied)) {
        await client.query("UPDATE phone_signup_otps SET attempts=attempts+1,used_at=CASE WHEN attempts+1>=3 THEN NOW() ELSE used_at END WHERE id=$1", [row.id]);
        await client.query("COMMIT");
        return res.status(400).json({ error: "Invalid or expired verification code." });
      }
      await client.query("UPDATE phone_signup_otps SET used_at=NOW() WHERE id=$1", [row.id]);
      await client.query("UPDATE users SET phone_verified=TRUE WHERE phone_e164=$1", [phone]);
      await client.query("COMMIT");
      return res.json({ success: true, phoneVerified: true, phone });
    } catch (e) { await client.query("ROLLBACK").catch(() => {}); return next(e); }
    finally { client.release(); }
  });
}
