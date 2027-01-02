import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { createHash, createHmac, randomUUID } from "node:crypto";
import pg from "pg";
import jwt from "jsonwebtoken";
import { hashPassword } from "../backend/password.js";

const { Pool } = pg;
const databaseUrl = process.env.TEST_DATABASE_URL || "";
const testSecret = process.env.JWT_SECRET || "test-only-secret-for-local-auth-integration-2026";

async function reservePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("Could not reserve a test port.");
  await new Promise((resolve, reject) => {
    listener.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

async function waitForHealthyApi(child, baseUrl) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (child.exitCode !== null) throw new Error("Opexnal API exited before becoming healthy.");
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) {
        const body = await response.json();
        if (body.database === "connected") return;
      }
    } catch {
      // The API may still be starting; retry within the bounded startup window.
    }
    await delay(250);
  }
  throw new Error("Opexnal API did not become healthy within 10 seconds.");
}

test(
  "first-party login, session persistence, expiry, and revocation work against isolated PostgreSQL",
  { skip: !databaseUrl },
  async () => {
    const pool = new Pool({ connectionString: databaseUrl });
    const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
    const verifiedId = randomUUID();
    const unverifiedId = randomUUID();
    const attackerId = randomUUID();
    const adminId = randomUUID();
    const reportId = randomUUID();
    const managedUserId = randomUUID();
    const otpLockedId = randomUUID();
    const otpSuccessId = randomUUID();
    const verifiedUsername = `auth_ok_${suffix}`;
    const unverifiedUsername = `auth_wait_${suffix}`;
    const attackerUsername = `auth_attacker_${suffix}`;
    const verifiedEmail = `auth-ok-${suffix}@opexnal.test`;
    const unverifiedEmail = `auth-wait-${suffix}@opexnal.test`;
    const attackerEmail = `auth-attacker-${suffix}@opexnal.test`;
    const adminUsername = `auth_admin_${suffix}`;
    const adminEmail = `auth-admin-${suffix}@opexnal.test`;
    const managedUsername = `auth_managed_${suffix}`;
    const managedEmail = `auth-managed-${suffix}@opexnal.test`;
    const otpLockedEmail = `auth-otp-lock-${suffix}@opexnal.test`;
    const otpSuccessEmail = `auth-otp-success-${suffix}@opexnal.test`;
    const password = "Opexnal-Integration-Password-2026!";
    let child;
    let secondChild;

    try {
      const verifiedHash = await hashPassword(password);
      const unverifiedHash = await hashPassword(password);
      const attackerHash = await hashPassword(password);
      await pool.query(
        "INSERT INTO users (id,username,email,password_hash,display_name,email_verified) VALUES ($1,$2,$3,$4,$5,TRUE),($6,$7,$8,$9,$10,FALSE)",
        [
          verifiedId,
          verifiedUsername,
          verifiedEmail,
          verifiedHash,
          "Verified Integration User",
          unverifiedId,
          unverifiedUsername,
          unverifiedEmail,
          unverifiedHash,
          "Unverified Integration User",
        ],
      );
      await pool.query(
        "INSERT INTO users (id,username,email,password_hash,display_name,email_verified) VALUES ($1,$2,$3,$4,$5,TRUE)",
        [attackerId, attackerUsername, attackerEmail, attackerHash, "Session Security Test User"],
      );
      await pool.query(
        "INSERT INTO users (id,username,email,password_hash,display_name,role,email_verified) VALUES ($1,$2,$3,$4,$5,'admin',TRUE)",
        [adminId, adminUsername, adminEmail, verifiedHash, "Admin Integration User"],
      );
      await pool.query(
        "INSERT INTO users (id,username,email,password_hash,display_name,email_verified) VALUES ($1,$2,$3,$4,$5,TRUE)",
        [managedUserId, managedUsername, managedEmail, verifiedHash, "Managed Integration User"],
      );
      await pool.query(
        "INSERT INTO content_reports (id,reporter_id,target_type,target_id,reason,details) VALUES ($1,$2,'user',$3,'spam','Admin integration report')",
        [reportId, verifiedId, attackerId],
      );
      await pool.query(
        "INSERT INTO users (id,username,email,password_hash,display_name,email_verified) VALUES ($1,$2,$3,$4,$5,FALSE),($6,$7,$8,$9,$10,FALSE)",
        [
          otpLockedId,
          `auth_otp_lock_${suffix}`,
          otpLockedEmail,
          verifiedHash,
          "OTP Lockout Test User",
          otpSuccessId,
          `auth_otp_success_${suffix}`,
          otpSuccessEmail,
          verifiedHash,
          "OTP Single Use Test User",
        ],
      );
      const otpLockedCode = "123456";
      const otpSuccessCode = "654321";
      const otpLockedHash = createHmac("sha256", testSecret)
        .update(`${otpLockedId}:${otpLockedCode}`)
        .digest("hex");
      const otpSuccessHash = createHmac("sha256", testSecret)
        .update(`${otpSuccessId}:${otpSuccessCode}`)
        .digest("hex");
      await pool.query(
        "INSERT INTO email_signup_otps (id,user_id,otp_hash,expires_at) VALUES ($1,$2,$3,NOW()+INTERVAL '5 minutes'),($4,$5,$6,NOW()+INTERVAL '5 minutes')",
        [randomUUID(), otpLockedId, otpLockedHash, randomUUID(), otpSuccessId, otpSuccessHash],
      );

      const trustedDeviceToken = "a".repeat(64);
      const trustedDeviceHash = createHash("sha256").update(trustedDeviceToken).digest("hex");
      await pool.query(
        "INSERT INTO trusted_auth_devices (id,user_id,device_token_hash,device_label,expires_at) VALUES ($1,$2,$3,'CI trusted device',NOW()+INTERVAL '180 days')",
        [randomUUID(), verifiedId, trustedDeviceHash],
      );
      await pool.query(
        "INSERT INTO trusted_auth_devices (id,user_id,device_token_hash,device_label,expires_at) VALUES ($1,$2,$3,'CI admin trusted device',NOW()+INTERVAL '180 days')",
        [randomUUID(), adminId, trustedDeviceHash],
      );
      await pool.query(
        "INSERT INTO trusted_auth_devices (id,user_id,device_token_hash,device_label,expires_at) VALUES ($1,$2,$3,'CI managed-user trusted device',NOW()+INTERVAL '180 days')",
        [randomUUID(), managedUserId, trustedDeviceHash],
      );
      await pool.query(
        "INSERT INTO trusted_auth_devices (id,user_id,device_token_hash,device_label,expires_at) VALUES ($1,$2,$3,'CI attacker trusted device',NOW()+INTERVAL '180 days')",
        [randomUUID(), attackerId, trustedDeviceHash],
      );

      const port = await reservePort();
      const baseUrl = `http://127.0.0.1:${port}`;
      child = spawn(process.execPath, ["backend/server.js"], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          DATABASE_URL: databaseUrl,
          JWT_SECRET: testSecret,
          OTP_PEPPER: testSecret,
          NODE_ENV: "test",
          PORT: String(port),
        },
        stdio: "ignore",
      });
      await waitForHealthyApi(child, baseUrl);

      const login = async (identity, suppliedPassword) =>
        fetch(`${baseUrl}/api/v1/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identity,
            password: suppliedPassword,
            deviceToken: trustedDeviceToken,
          }),
        });

      const invalidPassword = await login(verifiedEmail, "Wrong-Integration-Password-2026!");
      assert.strictEqual(invalidPassword.status, 401);

      const unverifiedLogin = await login(unverifiedEmail, password);
      assert.strictEqual(unverifiedLogin.status, 403);

      const verifySignupOtp = (email, code) =>
        fetch(`${baseUrl}/api/v1/auth/verify-signup-otp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, code }),
        });
      const malformedOtpRequests = await Promise.all([
        verifySignupOtp("", otpLockedCode),
        verifySignupOtp("not-an-email", otpLockedCode),
        verifySignupOtp(otpLockedEmail, "12345"),
        verifySignupOtp(otpLockedEmail, "1234567"),
      ]);
      for (const malformedOtp of malformedOtpRequests) {
        assert.strictEqual(malformedOtp.status, 400);
      }
      const otpStateAfterMalformedInput = await pool.query(
        "SELECT attempts, used_at FROM email_signup_otps WHERE user_id=$1",
        [otpLockedId],
      );
      assert.strictEqual(Number(otpStateAfterMalformedInput.rows[0].attempts), 0);
      assert.strictEqual(otpStateAfterMalformedInput.rows[0].used_at, null);
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const invalidOtp = await verifySignupOtp(otpLockedEmail, "000000");
        assert.strictEqual(invalidOtp.status, 400);
      }
      const lockedOtpState = await pool.query(
        "SELECT attempts, used_at FROM email_signup_otps WHERE user_id=$1",
        [otpLockedId],
      );
      assert.strictEqual(Number(lockedOtpState.rows[0].attempts), 3);
      assert.ok(lockedOtpState.rows[0].used_at);
      const lockedCorrectCode = await verifySignupOtp(otpLockedEmail, otpLockedCode);
      assert.strictEqual(lockedCorrectCode.status, 400);
      const fifthOtpAttempt = await verifySignupOtp(otpLockedEmail, "000000");
      assert.strictEqual(fifthOtpAttempt.status, 400);
      const rateLimitedOtpAttempt = await verifySignupOtp(otpLockedEmail, "000000");
      assert.strictEqual(rateLimitedOtpAttempt.status, 429);

      const validOtp = await verifySignupOtp(otpSuccessEmail, otpSuccessCode);
      assert.strictEqual(validOtp.status, 200);
      assert.strictEqual((await validOtp.json()).success, true);
      const replayedOtp = await verifySignupOtp(otpSuccessEmail, otpSuccessCode);
      assert.strictEqual(replayedOtp.status, 400);
      const firstIpQuotaAttempt = await verifySignupOtp(
        `ip-quota-a-${suffix}@opexnal.test`,
        "000000",
      );
      const secondIpQuotaAttempt = await verifySignupOtp(
        `ip-quota-b-${suffix}@opexnal.test`,
        "000000",
      );
      const thirdIpQuotaAttempt = await verifySignupOtp(
        `ip-quota-c-${suffix}@opexnal.test`,
        "000000",
      );
      assert.strictEqual(firstIpQuotaAttempt.status, 400);
      assert.strictEqual(secondIpQuotaAttempt.status, 400);
      assert.strictEqual(thirdIpQuotaAttempt.status, 429);
      const verifiedOtpUser = await pool.query("SELECT email_verified FROM users WHERE id=$1", [
        otpSuccessId,
      ]);
      assert.strictEqual(verifiedOtpUser.rows[0].email_verified, true);

      const successfulLogin = await login(verifiedUsername, password);
      assert.strictEqual(successfulLogin.status, 200);
      const sessionPayload = await successfulLogin.json();
      assert.strictEqual(sessionPayload.user.username, verifiedUsername);
      assert.strictEqual(sessionPayload.tokenType, "Bearer");
      assert.strictEqual(sessionPayload.expiresIn, 3600);
      const accessToken = sessionPayload.accessToken;
      assert.ok(typeof accessToken === "string" && accessToken.length > 20);

      // A second API process must share the same PostgreSQL-backed user-search quota.
      const secondPort = await reservePort();
      const secondBaseUrl = `http://127.0.0.1:${secondPort}`;
      secondChild = spawn(process.execPath, ["backend/server.js"], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          DATABASE_URL: databaseUrl,
          JWT_SECRET: testSecret,
          OTP_PEPPER: testSecret,
          NODE_ENV: "test",
          PORT: String(secondPort),
        },
        stdio: "ignore",
      });
      await waitForHealthyApi(secondChild, secondBaseUrl);
      for (let index = 0; index < 58; index += 1) {
        const origin = index % 2 === 0 ? baseUrl : secondBaseUrl;
        const searchResponse = await fetch(`${origin}/api/v1/users/search?limit=1`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        assert.strictEqual(searchResponse.status, 200);
      }
      const concurrentSearches = await Promise.all(
        [baseUrl, secondBaseUrl, baseUrl, secondBaseUrl].map((origin) =>
          fetch(`${origin}/api/v1/users/search?limit=1`, {
            headers: { Authorization: `Bearer ${accessToken}` },
          }),
        ),
      );
      assert.deepStrictEqual(
        concurrentSearches.map((response) => response.status).sort((a, b) => a - b),
        [200, 200, 429, 429],
      );
      const searchLimitKeyHash = createHmac("sha256", testSecret)
        .update(`user-search:${verifiedId}`)
        .digest("hex");
      await pool.query(
        "UPDATE auth_rate_limits SET reset_at=NOW()-INTERVAL '1 second' WHERE key_hash=$1",
        [searchLimitKeyHash],
      );
      const searchAfterWindowReset = await fetch(`${secondBaseUrl}/api/v1/users/search?limit=1`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(searchAfterWindowReset.status, 200);

      const unauthenticatedAdminUsers = await fetch(`${baseUrl}/api/v1/admin/users`);
      assert.strictEqual(unauthenticatedAdminUsers.status, 401);
      const regularUserAdminUsers = await fetch(`${baseUrl}/api/v1/admin/users`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(regularUserAdminUsers.status, 403);
      const adminLogin = await login(adminUsername, password);
      assert.strictEqual(adminLogin.status, 200);
      const adminPayload = await adminLogin.json();
      const adminUsers = await fetch(`${baseUrl}/api/v1/admin/users`, {
        headers: { Authorization: `Bearer ${adminPayload.accessToken}` },
      });
      assert.strictEqual(adminUsers.status, 200);
      assert.ok(Array.isArray((await adminUsers.json()).users));
      const adminSecurityLogs = await fetch(`${baseUrl}/api/v1/admin/security-logs`, {
        headers: { Authorization: `Bearer ${adminPayload.accessToken}` },
      });
      assert.strictEqual(adminSecurityLogs.status, 200);
      assert.ok(Array.isArray((await adminSecurityLogs.json()).logs));
      const regularUserReportAction = await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "reviewed", actionNotes: "must be denied" }),
      });
      assert.strictEqual(regularUserReportAction.status, 403);
      const invalidAdminReportAction = await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminPayload.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "invalid", actionNotes: "invalid action" }),
      });
      assert.strictEqual(invalidAdminReportAction.status, 400);
      const adminReportAction = await fetch(`${baseUrl}/api/v1/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminPayload.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "reviewed", actionNotes: "Reviewed in integration test." }),
      });
      assert.strictEqual(adminReportAction.status, 200);
      assert.deepStrictEqual((await adminReportAction.json()).report, {
        id: reportId,
        status: "reviewed",
      });
      const persistedReportReview = await pool.query(
        "SELECT status,reviewed_by,reviewed_at,action_notes FROM content_reports WHERE id=$1",
        [reportId],
      );
      assert.strictEqual(persistedReportReview.rows[0].status, "reviewed");
      assert.strictEqual(persistedReportReview.rows[0].reviewed_by, adminId);
      assert.ok(persistedReportReview.rows[0].reviewed_at);
      assert.strictEqual(
        persistedReportReview.rows[0].action_notes,
        "Reviewed in integration test.",
      );
      const reportAudit = await pool.query(
        "SELECT actor_id,action,target_type,target_id,metadata->>'status' AS status FROM audit_logs WHERE target_id=$1 AND action='report.reviewed'",
        [reportId],
      );
      assert.strictEqual(reportAudit.rowCount, 1);
      assert.strictEqual(reportAudit.rows[0].actor_id, adminId);
      assert.strictEqual(reportAudit.rows[0].target_type, "report");
      assert.strictEqual(reportAudit.rows[0].status, "reviewed");
      const selfDeactivation = await fetch(`${baseUrl}/api/v1/admin/users/${adminId}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminPayload.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ isDeactivated: true }),
      });
      assert.strictEqual(selfDeactivation.status, 400);
      const managedLogin = await login(managedEmail, password);
      assert.strictEqual(managedLogin.status, 200);
      const managedPayload = await managedLogin.json();
      const managedClaims = jwt.decode(managedPayload.accessToken);
      assert.ok(
        managedClaims && typeof managedClaims === "object" && typeof managedClaims.jti === "string",
      );
      const managedDeactivation = await fetch(
        `${baseUrl}/api/v1/admin/users/${managedUserId}/status`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${adminPayload.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ isDeactivated: true }),
        },
      );
      assert.strictEqual(managedDeactivation.status, 200);
      assert.strictEqual((await managedDeactivation.json()).user.is_deactivated, true);
      const managedState = await pool.query("SELECT is_deactivated FROM users WHERE id=$1", [
        managedUserId,
      ]);
      assert.strictEqual(managedState.rows[0].is_deactivated, true);
      const revokedManagedSession = await pool.query(
        "SELECT revoked_at FROM auth_sessions WHERE id=$1 AND user_id=$2",
        [managedClaims.jti, managedUserId],
      );
      assert.ok(revokedManagedSession.rows[0].revoked_at);
      const deactivatedUserRequest = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${managedPayload.accessToken}` },
      });
      assert.strictEqual(deactivatedUserRequest.status, 401);
      const deactivationAudit = await pool.query(
        "SELECT actor_id,action,target_type,target_id,metadata->>'isDeactivated' AS is_deactivated FROM audit_logs WHERE target_id=$1 AND action='user.deactivate'",
        [managedUserId],
      );
      assert.strictEqual(deactivationAudit.rowCount, 1);
      assert.strictEqual(deactivationAudit.rows[0].actor_id, adminId);
      assert.strictEqual(deactivationAudit.rows[0].target_type, "user");
      assert.strictEqual(deactivationAudit.rows[0].is_deactivated, "true");
      const managedReactivation = await fetch(
        `${baseUrl}/api/v1/admin/users/${managedUserId}/status`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${adminPayload.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ isDeactivated: false }),
        },
      );
      assert.strictEqual(managedReactivation.status, 200);
      assert.strictEqual((await managedReactivation.json()).user.is_deactivated, false);
      const managedStateAfterReactivation = await pool.query(
        "SELECT is_deactivated FROM users WHERE id=$1",
        [managedUserId],
      );
      assert.strictEqual(managedStateAfterReactivation.rows[0].is_deactivated, false);
      const reactivationAudit = await pool.query(
        "SELECT actor_id,action,metadata->>'isDeactivated' AS is_deactivated FROM audit_logs WHERE target_id=$1 AND action='user.reactivate'",
        [managedUserId],
      );
      assert.strictEqual(reactivationAudit.rowCount, 1);
      assert.strictEqual(reactivationAudit.rows[0].actor_id, adminId);
      assert.strictEqual(reactivationAudit.rows[0].is_deactivated, "false");
      const managedRelogin = await login(managedEmail, password);
      assert.strictEqual(managedRelogin.status, 200);
      const invalidAdminReportFilter = await fetch(
        `${baseUrl}/api/v1/admin/reports?status=invalid`,
        { headers: { Authorization: `Bearer ${adminPayload.accessToken}` } },
      );
      assert.strictEqual(invalidAdminReportFilter.status, 400);
      await pool.query("UPDATE users SET is_deactivated=TRUE WHERE id=$1", [adminId]);
      const deactivatedAdminAccess = await fetch(`${baseUrl}/api/v1/admin/users`, {
        headers: { Authorization: `Bearer ${adminPayload.accessToken}` },
      });
      assert.strictEqual(deactivatedAdminAccess.status, 401);

      const claims = jwt.decode(accessToken);
      assert.ok(claims && typeof claims === "object" && typeof claims.jti === "string");
      const persistedSession = await pool.query(
        "SELECT id, revoked_at, expires_at FROM auth_sessions WHERE id=$1 AND user_id=$2",
        [claims.jti, verifiedId],
      );
      assert.strictEqual(persistedSession.rowCount, 1);
      assert.strictEqual(persistedSession.rows[0].revoked_at, null);

      const me = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(me.status, 200);

      const sessions = await fetch(`${baseUrl}/api/v1/auth/sessions`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(sessions.status, 200);
      const sessionList = await sessions.json();
      assert.ok(
        sessionList.sessions.some((session) => session.id === claims.jti && session.current),
      );

      const attackerLogin = await login(attackerEmail, password);
      assert.strictEqual(attackerLogin.status, 200);
      const attackerPayload = await attackerLogin.json();
      const crossAccountRevoke = await fetch(
        `${baseUrl}/api/v1/auth/sessions/${encodeURIComponent(claims.jti)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${attackerPayload.accessToken}` },
        },
      );
      assert.strictEqual(crossAccountRevoke.status, 404);
      const ownerSessionAfterDeniedRevoke = await pool.query(
        "SELECT revoked_at FROM auth_sessions WHERE id=$1 AND user_id=$2",
        [claims.jti, verifiedId],
      );
      assert.strictEqual(ownerSessionAfterDeniedRevoke.rows[0].revoked_at, null);
      const ownerStillAuthenticated = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(ownerStillAuthenticated.status, 200);

      const attackerLogoutAll = await fetch(`${baseUrl}/api/v1/auth/logout-all`, {
        method: "POST",
        headers: { Authorization: `Bearer ${attackerPayload.accessToken}` },
      });
      assert.strictEqual(attackerLogoutAll.status, 200);
      const ownerAfterAttackerLogoutAll = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(ownerAfterAttackerLogoutAll.status, 200);
      const ownerSessionAfterAttackerLogoutAll = await pool.query(
        "SELECT revoked_at FROM auth_sessions WHERE id=$1 AND user_id=$2",
        [claims.jti, verifiedId],
      );
      assert.strictEqual(ownerSessionAfterAttackerLogoutAll.rows[0].revoked_at, null);

      const unauthenticatedLogoutAll = await fetch(`${baseUrl}/api/v1/auth/logout-all`, {
        method: "POST",
      });
      assert.strictEqual(unauthenticatedLogoutAll.status, 401);

      const secondaryLogin = await login(verifiedEmail, password);
      assert.strictEqual(secondaryLogin.status, 200);
      const secondaryPayload = await secondaryLogin.json();
      const secondaryClaims = jwt.decode(secondaryPayload.accessToken);
      assert.ok(
        secondaryClaims &&
          typeof secondaryClaims === "object" &&
          typeof secondaryClaims.jti === "string",
      );

      const logoutAll = await fetch(`${baseUrl}/api/v1/auth/logout-all`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(logoutAll.status, 200);
      const logoutAllPayload = await logoutAll.json();
      assert.strictEqual(logoutAllPayload.success, true);
      assert.ok(logoutAllPayload.revokedCount >= 1);

      const secondaryAfterLogoutAll = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${secondaryPayload.accessToken}` },
      });
      assert.strictEqual(secondaryAfterLogoutAll.status, 401);
      const currentAfterLogoutAll = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(currentAfterLogoutAll.status, 200);

      const logoutAllSessionState = await pool.query(
        "SELECT id, revoked_at FROM auth_sessions WHERE id = ANY($1::uuid[]) AND user_id=$2",
        [[claims.jti, secondaryClaims.jti], verifiedId],
      );
      const logoutAllRows = new Map(
        logoutAllSessionState.rows.map((row) => [row.id, row.revoked_at]),
      );
      assert.strictEqual(logoutAllRows.get(claims.jti), null);
      assert.ok(logoutAllRows.get(secondaryClaims.jti));

      const logout = await fetch(`${baseUrl}/api/v1/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(logout.status, 200);
      const afterLogout = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      assert.strictEqual(afterLogout.status, 401);

      const secondLogin = await login(verifiedEmail, password);
      assert.strictEqual(secondLogin.status, 200);
      const secondPayload = await secondLogin.json();
      const secondClaims = jwt.decode(secondPayload.accessToken);
      assert.ok(
        secondClaims && typeof secondClaims === "object" && typeof secondClaims.jti === "string",
      );
      await pool.query(
        "UPDATE auth_sessions SET expires_at=NOW()-INTERVAL '1 second' WHERE id=$1 AND user_id=$2",
        [secondClaims.jti, verifiedId],
      );
      const afterExpiry = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${secondPayload.accessToken}` },
      });
      assert.strictEqual(afterExpiry.status, 401);
    } finally {
      if (child && child.exitCode === null) {
        child.kill("SIGTERM");
        await Promise.race([once(child, "exit"), delay(3000)]);
      }
      if (secondChild && secondChild.exitCode === null) {
        secondChild.kill("SIGTERM");
        await Promise.race([once(secondChild, "exit"), delay(3000)]);
      }
      const searchLimitKeyHash = createHmac("sha256", testSecret)
        .update(`user-search:${verifiedId}`)
        .digest("hex");
      await pool.query("DELETE FROM auth_rate_limits WHERE key_hash=$1", [searchLimitKeyHash]);
      await pool.query("DELETE FROM audit_logs WHERE target_id = ANY($1::text[]) OR actor_id=$2", [
        [reportId, managedUserId],
        adminId,
      ]);
      await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
        [verifiedId, unverifiedId, attackerId, adminId, otpLockedId, otpSuccessId],
      ]);
      await pool.end();
    }
  },
);
