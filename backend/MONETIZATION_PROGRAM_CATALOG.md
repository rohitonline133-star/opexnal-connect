# Opexnal Creator Earnings Program Catalog

This catalog defines product concepts only. Listing a program does not mean it is active,
funded, available in a user's region, or guaranteed to produce earnings. Every program is
disabled until Opexnal publishes its rules, funding source, eligibility checks, moderation
requirements, and accounting treatment.

## Creator earning programs

| # | Program | Potential funding source | Measurement basis |
|---:|---|---|---|
| 1 | Reels Performance Rewards | Approved Opexnal campaign budget | Eligible original reel performance |
| 2 | Video Views Rewards | Approved Opexnal campaign budget | Validated, non-manipulated views |
| 3 | Gifts | Purchaser-funded gift revenue | Settled gift value after refunds and fees |
| 4 | Live Support | Purchaser-funded support | Settled support after refunds and fees |
| 5 | Creator Subscriptions | Subscriber payments | Settled subscription revenue |
| 6 | Paid Exclusive Content | Buyer payments | Settled content purchases |
| 7 | Ads Revenue Share | Advertiser payments | Collected ad revenue allocated by published policy |
| 8 | Brand Deals | Brand campaign funding | Contracted and confirmed campaign milestones |
| 9 | Creator Marketplace | Brand campaign funding | Completed marketplace contract |
| 10 | Affiliate Earnings | Merchant commission | Confirmed commission after returns/chargebacks |
| 11 | Tips | Supporter payments | Settled tip value after refunds and fees |
| 12 | Content Licensing | Licensee payments | Settled license fees under the license |
| 13 | Digital Products | Buyer payments | Settled product sales |
| 14 | Paid Events | Ticket or registration payments | Settled event revenue after refunds |
| 15 | Opexnal Creator Challenge | Ring-fenced Opexnal campaign budget | Published challenge scoring |
| 16 | Weekly Creator Performance | Ring-fenced Opexnal reward budget | Published weekly performance rubric |
| 17 | Monthly Creator Awards | Sponsored or approved Opexnal budget | Published judging criteria |
| 18 | Original Content Rewards | Ring-fenced Opexnal reward budget | Originality and rights review |
| 19 | Community Engagement Rewards | Ring-fenced Opexnal reward budget | Authentic, policy-compliant engagement |
| 20 | Opexnal Campaign Rewards | Sponsor or approved campaign budget | Campaign-specific milestones |

## Bonus programs

These are optional campaign overlays, not guaranteed payments:

- Welcome Bonus
- First Post Bonus
- First Reel Bonus
- Consistency Bonus
- Originality Bonus
- Milestone Bonus
- Seasonal Bonus
- Community Bonus

Each bonus must have a published start/end date, eligible regions and accounts, objective
criteria, per-user and total budget caps, funding source, fraud controls, review process,
and a ledger reference. A bonus must never be represented as available funds before approval
and settlement.

## Shared eligibility and calculation rules

1. Programs start disabled. Enabling one requires an approved policy and a funded budget or
   a verified settled-revenue source.
2. Eligibility is checked at enrollment and again when each earning event is reviewed.
   The production policy requires the creator and payout account to meet the applicable
   minimum legal age and provider terms; this implementation defaults to age 18 or older.
3. Only original or properly licensed content may qualify. Copyright, safety, community,
   advertiser, and campaign rules apply.
4. Views and engagement must be validated. Automated, purchased, coordinated, duplicate,
   or otherwise inauthentic activity is excluded.
5. Earnings are estimates until reviewed. Pending, approved, reversed, and paid states must
   remain distinct.
6. Calculations use integer minor currency units, a recorded currency, a versioned rule,
   and a traceable source event. Never use floating-point arithmetic for money.
7. Refunds, disputes, returns, chargebacks, cancellations, and corrections require
   auditable reversing entries; historical ledger entries are not edited in place.
8. Idempotency keys prevent the same provider or campaign event from being credited twice.
9. No fixed rate, reward amount, or income is promised by this catalog. Each program must
   disclose its formula and funding before activation.
10. Actual collection or payout requires an eligible adult-owned merchant/provider account,
    provider approval, applicable identity/business/tax checks, and jurisdictional review.
    This catalog does not enable payment collection, KYC, or bank payouts.

## Creator dashboard requirements

The creator-facing dashboard should show:

- Estimated earnings, clearly labeled as estimates
- Pending review, approved, reversed, and paid totals
- Per-program eligibility and disabled/active status
- Earnings history with event date, program, currency, rule version, and status
- Performance metrics and the published calculation explanation
- Bonus campaign terms, budget status where public, and review outcome
- A clear notice when a program is unavailable in the creator's region or account type

The admin view should additionally show budget authorization, source-event verification,
moderation outcome, reviewer identity, idempotency key, ledger transaction ID, and
reconciliation status.

## Implementation status

The accounting-core pull request adds database structures and API foundations for a subset
of these channels. This catalog does not claim that all 20 programs, bonus campaigns,
creator-facing screens, provider integrations, or payouts are implemented. Those require
separate reviewed work and passing tests. No live payment processor or payout adapter is
enabled by this document.


## Test-only shared financial waterfall

All channels use source-level reconciliation before a shared monthly allocation. Record each channel's settled gross receipts separately, then deduct verified channel fees, actual refunds/chargebacks, and documented allocated operating costs once only. Hold unsettled/disputed receipts and a separately tracked refund/chargeback reserve outside distributable funds. Indirect taxes collected for authorities are excluded from platform revenue; corporate tax and unallocated overhead remain company obligations and must not be silently double-counted as creator costs.

Planning caps (not guaranteed or automatically spent):
- Creator challenge/performance/originality/community/campaign rewards: up to 3.5% of Net Revenue in total.
- Eight bonus categories: up to 1.5% of Net Revenue in total.
- Campaigns remain disabled until a real budget is approved and ring-fenced. Actual approved spend, not the cap, is deducted from the distributable pool. Unused amounts remain with the company.

After verified costs, restricted reserves, and actual approved reward/bonus spend, the proposed test allocation is 60% Opexnal platform commission and 40% creator allocation. Use integer minor units (paise) and assign rounding remainder to the creator allocation so totals reconcile exactly. The platform commission is not net profit; corporate overhead, taxes, and statutory obligations still need accounting. This waterfall is test-only and does not enable collection, KYC, or payouts.
