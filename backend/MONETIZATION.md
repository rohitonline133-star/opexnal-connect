# Multi-monetization core

This module introduces a real PostgreSQL double-entry accounting foundation for creator earnings. It is not a payment processor and does not claim that money has moved.

## Included
- Creator balances are derived from immutable debit/credit ledger entries, not client-editable wallet fields.
- Each accounting transaction requires equal debit and credit postings in one database transaction.
- Idempotency keys and provider-event uniqueness prevent duplicate accounting imports.
- Authenticated creator summary and ledger endpoints.
- Admin-only, audited transaction-import endpoint.
- Subscription and payout-request data models with explicit states.

## API
- GET /api/v1/monetization/summary
- GET /api/v1/monetization/ledger?limit=25
- POST /api/v1/monetization/admin/transactions (admin only; two balanced postings)

All amounts are integer minor units (INR uses paise). Never use floating-point money values.

## Important production boundary
No live checkout, payment-provider webhook, ad-network integration, affiliate attribution, refund execution, KYC, tax calculation, or bank payout is enabled by this change. Provider adapters must verify webhook signatures, enforce provider idempotency, and write ledger entries only after confirmed provider events. Payouts must remain disabled until an eligible adult-owned merchant/payout account, required identity/business checks, tax/legal review, and provider approval are complete. For users under 18, do not collect payment credentials or enable direct payouts; use age-appropriate guardian-managed arrangements only where the provider and applicable law permit.

## Migration
The API migration runner applies `20261214_multi_monetization_core` after the event outbox migration.
