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


## Independent earning channels registered in the program catalog
- Reels/video performance rewards
- Gifts and live audience support
- Recurring subscriptions
- Paid posts and exclusive content
- Advertising revenue share
- Creator marketplace and brand partnerships
- Affiliate referrals and verified conversions
- Tips
- Content licensing
- Digital products and courses
- Paid events and workshops

Each channel has its own program code, eligibility state, provider requirements, and separate event records. All programs default to disabled until country availability, provider contracts, policy review, and production verification are completed. The catalog sets a minimum age of 18 for monetization enrollment and payouts; it must not be bypassed. Users below the applicable age can see educational/read-only information only, not payment collection or payout activation.

The program catalog and tracking tables are accounting/operations foundations. They do not represent a live earning offer or guarantee earnings.

## Creator-facing status
The Professional Creator Dashboard separates Insights, Earning programs, and Bonuses. Insights do not display placeholder metrics while the analytics service is disconnected. The earning-program and bonus screens are informational catalogs only: programs and bonuses remain planned until their rules, funding, regional availability, and eligibility have been reviewed and published. These screens do not collect payment details, link bank accounts, or submit payout requests. The dashboard links to the full 20-program and 8-bonus catalogs without implying that any offer is currently payable.


## Test-only revenue waterfall and commission policy

This is a planning/accounting policy only. It does not activate a payment processor, collect money, approve a payout, or promise creator income.

For each settled revenue source, attribute gross receipts to its own channel first (ads, gifts/live support, subscriptions/exclusive content, tips, brand campaigns, affiliate, licensing, commerce, or events). Exclude indirect taxes collected on behalf of a tax authority from platform revenue. Then calculate the monthly distributable pool using this order:

1. Reconcile settled gross receipts and source events; exclude uncollected estimates.
2. Deduct verified, attributable direct costs once only: payment/app-store fees, refunds actually issued, chargeback losses, content delivery/CDN/storage, moderation/support and other approved operating costs. Shared costs must use a documented allocation method.
3. Keep a separately identified refund/chargeback reserve as restricted funds/liability until its release date; do not also record the same reserve as an expense. Do not distribute unsettled or disputed amounts.
4. Calculate Net Revenue after the verified costs and required restricted reserves.
5. Set aside an approved, funded reward pool capped at 3.5% of Net Revenue and a separate bonus pool capped at 1.5% of Net Revenue. These are maximum planning caps, not automatic spending or promised rewards. Unused budget remains with the company.
6. Split the remaining distributable amount: 60% Opexnal platform commission and 40% creator allocation.

Formula (integer paise only):
- `net_revenue = settled_gross_revenue - verified_costs - restricted_reserves`
- `reward_budget_cap = net_revenue * 350 / 10000`
- `bonus_budget_cap = net_revenue * 150 / 10000`
- `distributable = net_revenue - approved_reward_spend - approved_bonus_spend`
- `opexnal_commission = distributable * 60 / 100`
- `creator_allocation = distributable - opexnal_commission` (the remainder avoids rounding loss)

The reward/bonus amounts actually approved and spent must never exceed their respective caps. Do not subtract a budget cap as if it were spent: only approved, funded campaign allocations reduce the distributable pool. A campaign with no approved funding remains disabled.

Company commission is not the same as company net profit. The company must still account for corporate overhead not already allocated, income taxes, statutory liabilities, and future obligations from its retained commission. Never deduct the same cost twice or classify tax collected for a government as company revenue.

All rates are versioned, disclosed before a program starts, and applied prospectively. Corrections and refunds use compensating ledger entries; historical entries are never edited. This calculation remains in test/read-only accounting until an eligible adult-owned business and provider arrangements receive independent legal, tax, and provider approval.
