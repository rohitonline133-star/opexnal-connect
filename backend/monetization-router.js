import express from "express";
import { randomUUID } from "node:crypto";

const currencies = new Set(["INR", "USD", "EUR", "GBP"]);
const sources = new Set([
  "subscription",
  "gift",
  "tip",
  "paid_content",
  "advertising",
  "affiliate",
  "refund",
  "adjustment",
  "payout",
]);

export function createMonetizationRouter({ pool, authRequired, adminRequired }) {
  const router = express.Router();

  router.get("/summary", authRequired, async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT a.currency, a.account_type,
          COALESCE(SUM(CASE WHEN e.direction='credit' THEN e.amount_minor ELSE -e.amount_minor END),0)::text AS balance_minor
         FROM monetization_accounts a
         LEFT JOIN monetization_entries e ON e.account_id=a.id
         WHERE a.owner_user_id=$1 AND a.account_type='creator'
         GROUP BY a.currency,a.account_type ORDER BY a.currency`,
        [req.user.id],
      );
      const subscriptions = await pool.query(
        "SELECT COUNT(*)::int AS active_subscribers FROM creator_subscriptions WHERE creator_id=$1 AND status='active'",
        [req.user.id],
      );
      res.setHeader("Cache-Control", "no-store");
      return res.json({
        balances: result.rows,
        activeSubscribers: subscriptions.rows[0].active_subscribers,
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get("/ledger", authRequired, async (req, res, next) => {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
    try {
      const result = await pool.query(
        `SELECT t.id,t.source,t.description,t.status,t.created_at,e.direction,e.amount_minor::text,e.currency
         FROM monetization_entries e
         JOIN monetization_accounts a ON a.id=e.account_id
         JOIN monetization_transactions t ON t.id=e.transaction_id
         WHERE a.owner_user_id=$1 AND a.account_type='creator'
         ORDER BY e.created_at DESC LIMIT $2`,
        [req.user.id, limit],
      );
      res.setHeader("Cache-Control", "no-store");
      return res.json({ entries: result.rows });
    } catch (error) {
      return next(error);
    }
  });

  // Audited accounting import only. Provider webhooks must be signature-verified before calling this core.
  router.post("/admin/transactions", authRequired, adminRequired, async (req, res, next) => {
    const {
      idempotencyKey,
      source,
      description,
      currency,
      postings,
      externalEventId = null,
      metadata = {},
    } = req.body || {};
    if (
      typeof idempotencyKey !== "string" ||
      !/^[A-Za-z0-9:_-]{8,160}$/.test(idempotencyKey) ||
      !sources.has(source) ||
      typeof description !== "string" ||
      !description.trim() ||
      description.length > 240 ||
      !currencies.has(currency) ||
      !Array.isArray(postings) ||
      postings.length !== 2 ||
      !postings.every(
        (p) =>
          ["debit", "credit"].includes(p.direction) &&
          typeof p.accountId === "string" &&
          /^[0-9a-f-]{36}$/i.test(p.accountId) &&
          Number.isSafeInteger(p.amountMinor) &&
          p.amountMinor > 0,
      )
    ) {
      return res.status(400).json({ error: "Invalid balanced transaction payload." });
    }
    if (
      postings[0].accountId === postings[1].accountId ||
      postings[0].direction === postings[1].direction ||
      postings[0].amountMinor !== postings[1].amountMinor
    ) {
      return res
        .status(400)
        .json({ error: "A transaction must have equal debit and credit postings." });
    }
    if (
      externalEventId !== null &&
      (typeof externalEventId !== "string" || externalEventId.length > 200)
    ) {
      return res.status(400).json({ error: "Invalid external event identifier." });
    }
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
      return res.status(400).json({ error: "Metadata must be an object." });
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const accounts = await client.query(
        "SELECT id,currency FROM monetization_accounts WHERE id=ANY($1::uuid[]) FOR UPDATE",
        [postings.map((p) => p.accountId)],
      );
      if (accounts.rowCount !== 2 || accounts.rows.some((a) => a.currency !== currency)) {
        await client.query("ROLLBACK");
        return res
          .status(400)
          .json({ error: "Both ledger accounts must exist and use the transaction currency." });
      }
      const id = randomUUID();
      const inserted = await client.query(
        `INSERT INTO monetization_transactions
          (id,idempotency_key,source,external_event_id,description,metadata,created_by)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)
         ON CONFLICT DO NOTHING RETURNING id`,
        [
          id,
          idempotencyKey,
          source,
          externalEventId,
          description.trim(),
          JSON.stringify(metadata),
          req.user.id,
        ],
      );
      if (!inserted.rowCount) {
        const existing = await client.query(
          "SELECT id FROM monetization_transactions WHERE idempotency_key=$1 OR (source=$2 AND external_event_id=$3) LIMIT 1",
          [idempotencyKey, source, externalEventId],
        );
        await client.query("ROLLBACK");
        return res.status(200).json({ transactionId: existing.rows[0]?.id, duplicate: true });
      }
      for (const posting of postings) {
        await client.query(
          "INSERT INTO monetization_entries (id,transaction_id,account_id,direction,amount_minor,currency) VALUES ($1,$2,$3,$4,$5,$6)",
          [randomUUID(), id, posting.accountId, posting.direction, posting.amountMinor, currency],
        );
      }
      await client.query("COMMIT");
      return res.status(201).json({ transactionId: id, status: "posted", duplicate: false });
    } catch (error) {
      await client.query("ROLLBACK");
      return next(error);
    } finally {
      client.release();
    }
  });

  return router;
}
