# DIAGNOSIS · NWP-102 — Merchants say yesterday's totals are wrong

> Written before any fix, as the ticket asks. The fix happens in a separate session, from this document.
> Load it as context when you fix: `@docs/specs/NWP-102-diagnosis.md`

**Ticket:** [NWP-102](../tickets/NWP-102.md)
**Status:** reviewed, ready to fix
**Evidence:**
- a throwaway probe test run against the seed data (deleted after use; numbers below);
- an independent read-only investigation following `.claude/agents/bug-investigator.md`;
- the regression tests in `build-battle/merchant-console/src/data/metrics.test.ts`.

All paths below are under `build-battle/merchant-console/`.

## Problem

Three merchants say the dashboard's daily volume doesn't match their settlement statement:
- two are a few cents off on high-volume days;
- one, in Berlin, sees volume on the wrong date;
- one with heavy refunds sees totals that are too high.

Support can't reproduce it reliably. Nobody has compared the payouts screen with the payments screen.

## Summary

These are **separate causes, not one bug**. All the confirmed ones are in `src/data/metrics.ts`, the dashboard's metrics module.

| Report | Cause | Confirmed? |
| --- | --- | --- |
| Berlin, volume on the wrong date | **A.** Days are bucketed in the server's local timezone, not UTC | Yes. Wrong on any non-UTC server |
| Heavy refunds, totals too high | **B.** Refunded payments are added to gross volume, at the full payment amount | Yes. +8.4% platform-wide |
| North American merchants, a few cents off | Not explained by the code. The suspected decimal-drift cause is ruled out by measurement | No. See "Still unknown" |
| Payouts vs payments | Payouts are correct. The dashboard disagrees with them because of **B** and **C** and because the two screens use different time windows | Yes |
| *(not reported)* | **C.** USD, EUR and GBP are added into one figure labelled USD | Yes |

**Which reports share a cause:** none of the three reports share a cause. A explains Berlin, B explains heavy refunds, and the cents report is still open. B and C together explain why payouts and the dashboard disagree.

## Current state

- `src/data/metrics.ts:17-46` (`dailyVolume`) builds UTC day keys with `lastUtcDays` (`:18`).
  - It then buckets each payment by `new Date(payment.createdAt).toLocaleDateString("en-CA")` (`:25`).
  - It adds `payment.amount / 100` in dollars (`:31`, `:34`) and converts back with `Math.round(x * 100)` (`:42-43`).
- `src/data/metrics.ts:48-75` (`headlineMetrics`) sets gross volume to captured plus refunded payments' `amount` (`:53-55`). Disputed amount adds across currencies (`:73`).
- `src/app/overview/page.tsx:29,40` shows gross volume and disputed amount with currency `"USD"`.
- `src/app/overview/volume-chart.tsx:17-18` shows chart values in whole dollars (`maximumFractionDigits: 0`).
- `src/data/generate.ts:154-193` (`generatePayouts`) builds weekly payouts per merchant:
  - in the merchant's own currency;
  - from **captured payments only** (`:168`), in UTC windows (`:169-170`);
  - with integer sums (`:174`), and fees of 2.9% plus 30 per payment (`:175`).
- `src/lib/dates.ts:7-9` already has `utcDayKey`, which gives the right day key. `src/lib/money.ts:41-43` has `sumMinorUnits` for integer sums.
- `store.refunds` is never read by `metrics.ts`. Refund amounts and dates exist in `generate.ts:107-123` but aren't used for the dashboard.

## Root causes

### A. Daily volume is bucketed in the server's timezone (`src/data/metrics.ts:25`)

`toLocaleDateString("en-CA")` has no `timeZone` option, so it formats in the Node process's local timezone. The keys it is matched against are UTC (`:18`, `src/lib/dates.ts:39-46`).
- **Server east of UTC** (Berlin, Singapore): payments late in the UTC day move to the next day. On the last day of the window they fall off the end entirely (`:27`).
- **Server west of UTC** (New York): payments early in the UTC day move to the previous day.

Measured against the seed data (1,658 payments, dashboard window of 30 days):

| Server timezone | Payments on a different day | Days wrong (of 30) | 30-day captured total shown | True total |
| --- | --- | --- | --- | --- |
| UTC | 0 | 0 | 8,171,145 | 8,171,145 |
| Europe/Berlin | 147 | 24 | 8,133,866 | 8,171,145 |
| America/New_York | 255 | 28 | 8,171,145 | 8,171,145 |
| Asia/Singapore | 555 | 30 | 8,087,628 | 8,171,145 |

- **Why support can't reproduce it:** the result depends on where the server runs. On a UTC server the dashboard is correct, and on any other it's wrong.
- **What moves:** payment times are spread evenly across the day (`generate.ts:86`), so roughly *offset ÷ 24* of every day moves. That is part of each day, not a literal whole day. See "Still unknown".
- **Singapore is the timezone of the machine this was diagnosed on.** All 30 days are wrong there, so the bug is visible on a local dev server right now.

### B. Refunds are added to gross volume, at the full amount (`src/data/metrics.ts:53-55`)

Gross volume is captured payments plus refunded payments. Refunded money is added where it should be left out, so the more a merchant refunds, the more the figure is overstated. On top of that:
- it uses `payment.amount`, but 33 of 107 refunds are partial, at half the payment (`generate.ts:108,112`);
- the daily refunded series (`:33-34`) is dated by the payment's date, not the refund's date, which is 1–6 days later (`generate.ts:119-121`).

Measured:

| Figure | Minor units |
| --- | --- |
| Gross volume shown | 34,889,409 |
| Captured only (what payouts count) | 32,178,802 |
| Overstatement: refunded payments' full amounts | 2,710,607 (+8.4%) |
| Money actually refunded (`store.refunds`) | 2,292,050 |

By merchant, the overstatement runs from 3.8% (mch_02) to 13.7% (mch_08) and 13.4% (mch_04). These are the heavy-refund merchants.

### C. Currencies are added together (`src/data/metrics.ts:31,34,54-55,73`; `src/data/analytics.ts:52-54,72-73`)

Captured volume by currency is USD 19,536,955, EUR 6,459,140 and GBP 6,182,707 minor units. The dashboard adds all three and labels the total USD (`overview/page.tsx:29,40`). Disputed amount (402,983) is mixed the same way. The merchants tab ranks merchants by mixed-currency volume (`analytics.ts:119,126`).

### Payouts vs payments

- **Payouts are internally correct.** All 80 payouts match the captured payments in their merchant and UTC window exactly; the probe found 0 mismatches.
- **The dashboard disagrees with them because:**
  - it adds refunds (B);
  - it mixes currencies (C);
  - it buckets in server time (A);
  - it covers a different window: 120 days including 2026-08-13 (`overview/page.tsx:30`, `dates.ts:41-44`), while payouts cover 8 weeks ending before 2026-08-13 (`generate.ts:159-163`).
- **Payouts are built once at start-up** (`src/data/store.ts:30`), so refunds recorded later won't update them.

## Not the cause

**Decimal drift in `dailyVolume` (`metrics.ts:31,34,42-43`)** is a real breach of the integer-minor-units rule, but it does not lose a cent:
- Across all 120 days of seed data (at most 19 payments a day), 0 days differ from the integer sum.
- The largest decimal error before rounding was 1.16e-10 minor units.
- The `Math.round` at `:42-43` would need an error of 0.5 minor units to go wrong, about 10⁹ times larger than this data produces.
- The test "adds a day's amounts exactly, in integer minor units" passes today. It guards the rule after the fix.

Also ruled out:
- **The chart** (`volume-chart.tsx:17-18`) shows whole dollars, so a cent-level gap couldn't be seen on it at all.
- **`MetricsCards.tsx`** shows counts and rates only, no money.
- **The date helpers.** `utcDayKey` and `lastUtcDays` are correct; `metrics.ts:25` just doesn't use them.

## Fix approach (for the fix session)

Change only `src/data/metrics.ts`, reusing existing helpers. Don't change seed data.

1. **A:** bucket with `utcDayKey(payment.createdAt)` from `src/lib/dates.ts`.
2. **Integer sums:** accumulate `payment.amount` directly, as `sumMinorUnits` in `src/lib/money.ts` does, and drop the `/ 100` and `* 100`.
   - `src/app/overview/page.tsx:16-17` still divides by 100 for the chart. That is the display edge and can stay.
3. **B:** gross volume is captured payments only, matching how payouts define it.
   - The daily "Refunded" series should come from `store.refunds`, by refund amount and refund date (`utcDayKey(refund.createdAt)`), not from refunded payments.
4. Flip the four `it.fails` cases in `src/data/metrics.test.ts` to `it`. Add a test for the refunded series reading refund amounts. Then run `npm test`, `npx tsc --noEmit` and `npm run lint`.

Considered and rejected: bucketing by each merchant's own timezone (`dayKeyInZone`). CLAUDE.md says storage and bucketing are UTC and only display converts. The overview is platform-wide, so there is no single merchant timezone to use.

## Out of scope

- **C, multi-currency totals.** Fixing it needs a product decision: separate figures per currency, convert at a rate, or filter to one currency. It belongs in its own ticket. Until then the overview's USD label is wrong for 39% of captured volume (12,641,847 of 32,178,802 minor units).
- **`sortPayments` sorts amounts as text** (`src/data/queries.ts:81`). This affects order, not totals.
- **Payouts being built at start-up.** That is a persistence concern, ticket NWP-203.

## Still unknown

- **The cents report.** Nothing in the code produces a cent-level gap that grows with transaction count. Two candidates, neither confirmed:
  - Merchants may be comparing dashboard *gross* with payout *net*. Net is gross minus 2.9% minus 30 per payment (`generate.ts:175`), a gap that grows with transaction count, though it is larger than "a few cents".
  - Their statement may cover a different period from the dashboard (see "Payouts vs payments").
  - What would settle it: one merchant's statement line and the dashboard figure it was compared against.
- **"An entire day" for Berlin.** Cause A moves part of every day, not a whole day. What would settle it: the production server's timezone and the date the merchant reported.
- **The production server's timezone.** It sets the direction and size of A.
