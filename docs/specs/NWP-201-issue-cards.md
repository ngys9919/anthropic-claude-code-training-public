# SPEC · NWP-201 — Issue virtual cards from the console

> Written before any code. Generated with `/spec`, then edited by a human.
> Load it as context when you build: `@docs/specs/NWP-201-issue-cards.md`

**Ticket:** [NWP-201](../tickets/NWP-201.md)
**Author:** ngys9919 (with Claude Code)
**Status:** done

## Problem

Merchant Ops issue virtual cards by messaging the platform team, who create them by hand. It takes hours, it happens twelve to twenty times a week, and last month two cards went out with the wrong spend limit because the request lived in a Slack thread. Ops need to issue, list and inspect cards themselves, with the limit and currency checked by the system rather than by a person reading a thread.

## Current state

All paths are under `build-battle/merchant-console/`.

- `src/data/store.ts` — the single in-memory `Store` held on `globalThis`. It holds merchants, payments, refunds, disputes and payouts. There are no cards.
- `src/data/types.ts` — `Currency = "USD" | "EUR" | "GBP"`. Each `Merchant` has one settlement `currency` and an IANA `timezone`. There is no card type.
- `src/data/merchants.ts` — ten fictional merchants plus `merchantById`, the natural allowlist for `merchantId`.
- `src/lib/money.ts` — `formatMoney` for display and `parseAmountToMinorUnits` for parsing user input at the boundary.
- `src/lib/dates.ts` — `formatDate` (UTC, for tables) and `formatInZone` (merchant timezone, for detail pages).
- `src/data/queries.ts` — the payment query builder and `paginate`. Cards are not payments, so the builder is not involved.
- `src/components/Drawer.tsx` — a Radix Dialog wrapper with a focus trap, Escape to close, focus return, and Title/Description for the accessible name.
- `src/components/` — `Button`, `Input`, `Select`, `Table`, `Badge`, `Divider`. `src/components/ui/payments/StatusBadge.tsx` maps statuses to badges.
- `src/app/payments/page.tsx` and `src/app/payments/[id]/page.tsx` — the server-component patterns for a list table with an empty state and for a detail page with a timeline.
- `src/app/siteConfig.ts` and `src/components/ui/navigation/AppSidebar.tsx` — the navigation. There is no Cards entry.
- **Mismatch:** `.claude/rules/components.md` lists a `Dialog` primitive, but `main` has none. Only `Drawer.tsx` exists, so the issue dialog uses Drawer.
- **Mismatch:** there is no existing API error shape. `/api/payments` routes never return errors. This change defines `{ error, fields? }` for the card routes.

## Domain rules

| Rule | Source | What breaks if ignored |
| --- | --- | --- |
| "Money is integer minor units. A `$250.00` limit is `25000`." | ticket, `CLAUDE.md` | Limits drift; `5,000,000` check becomes ambiguous |
| "Every generated number starts `4242` and carries a valid Luhn check digit." | `rules/cards.md` | Something in the repo could resemble a real PAN |
| "Generate on the server. A card number produced in the browser is a bug." | `rules/cards.md` | The client controls the number |
| "The full number appears in the creation response and nowhere else" | `rules/cards.md`, `rules/api-routes.md` | PAN leaks through list/detail payloads or client state |
| "`active ⇄ frozen`, either to `cancelled`, and `cancelled` is terminal. Guard the transition on the server" | `rules/cards.md` | A cancelled card comes back to life via a crafted request |
| "Validate everything from the client against an allowlist" | `rules/api-routes.md` | Unknown merchant, currency or status reaches the store |
| "Storage and bucketing are UTC. Display converts to the merchant's timezone." | `CLAUDE.md` | Timeline times disagree with other pages |
| "Format at the edge, in the component that renders it" | `rules/money.md`, `rules/components.md` | Two formatters disagree |
| "Dialogs and forms must be operable" | `rules/components.md` | Keyboard and screen-reader users cannot issue cards |

## Approach

Cards get a server-side domain module, `src/data/cards.ts`, beside the existing store. It holds the allowlists, the status state machine, input validation, issuance, the public (masked) projection and a little seed data. Pure number math (Luhn, generation, masking) lives in `src/lib/cardNumber.ts` so it is unit-testable without the store.

Four thin route handlers under `src/app/api/cards/` call into the domain module and return one error shape. The UI follows the payments pages: a server-component `/cards` table, a `/cards/[id]` detail page, a client issue dialog built on `Drawer`, and client freeze/unfreeze/cancel actions that call the API and `router.refresh()`.

The card record stores only `last4` and an opaque `numberRef`. The full number exists only in the `POST` response and the success screen, which clears it on close.

Beyond the ticket:
- an idempotency key per dialog open, so a double click cannot issue two cards or reveal a number twice;
- a server check that the card currency matches the merchant's settlement currency;
- confirmation before the irreversible cancel;
- an activity timeline (issued, frozen, unfrozen, cancelled, with UTC timestamps) so ops can answer "what happened to this card last Tuesday".

**Considered and rejected:**
- *Next.js Server Actions instead of route handlers.* The ticket and the rules talk about route handlers and responses. Explicit JSON routes are also curl-testable and keep one validation path for any client.
- *Adding a centered `Dialog` primitive.* It exists only on the NWP-101 branch. Adding a second copy here would conflict at merge. `Drawer` is already a Radix Dialog and meets every accessibility requirement.
- *Storing a hash of the full number for uniqueness checks.* Even a hash is derived PAN data. The ticket says to store the last four and a reference. Random 11-digit bodies make collisions negligible for a demo store.

## File map

| File | Add or change | Why |
| --- | --- | --- |
| `src/lib/cardNumber.ts` | Add | Luhn check digit and validation, 4242 generator, masking |
| `src/lib/cardNumber.test.ts` | Add | Luhn vectors, prefix/length, 1,000-run validity, mask |
| `src/lib/cardDisplay.ts` | Add | Client-safe `maskCardNumber` and `MAX_SPEND_LIMIT`, so the dialog never imports the server-only generator |
| `src/lib/http.ts` | Add | The one API error shape, `{ error, fields? }`, and safe JSON parsing |
| `src/data/types.ts` | Change | `Card`, `CardStatus`, `CardEvent`, `MerchantCategory` |
| `src/data/cards.ts` | Add | Allowlists, transitions, validation, issue, public shape, seed |
| `src/data/cards.test.ts` | Add | Transitions, every validation rejection, reveal-once, idempotency |
| `src/data/cardSeed.ts` | Add | Four seed cards (last4 only), kept apart from `cards.ts` to avoid a store import cycle |
| `src/data/store.ts` | Change | `cards` and `cardIdempotency` on the existing store |
| `src/app/api/cards/route.ts` | Add | `GET` list, `POST` issue |
| `src/app/api/cards/[id]/route.ts` | Add | `GET` masked detail |
| `src/app/api/cards/[id]/status/route.ts` | Add | `POST` status change, guarded |
| `src/components/ui/payments/StatusBadge.tsx` | Change | `active` / `frozen` / `cancelled` |
| `src/components/ui/cards/SpendBar.tsx` | Add | Spend vs. limit, amber > 80%, red at 100% |
| `src/app/cards/page.tsx` | Add | List with empty state |
| `src/app/cards/issue-card-dialog.tsx` | Add | Accessible issue form plus one-time reveal |
| `src/app/cards/card-actions.tsx` | Add | Freeze / unfreeze / cancel without a reload |
| `src/app/cards/[id]/page.tsx` | Add | Detail, spend bar, timeline |
| `src/app/cards/[id]/not-found.tsx` | Add | Written not-found state |
| `src/app/siteConfig.ts`, `src/components/ui/navigation/AppSidebar.tsx` | Change | Cards nav entry |

## Plan

1. **Card number library** — done when: `cardNumber.test.ts` passes (known Luhn vectors, `4242` prefix, 16 digits, 1,000 generated numbers all valid).
2. **Domain and store** — done when: `cards.test.ts` passes. It covers:
   - the full transition table;
   - each rejection case;
   - that the full number appears only in the `issueCard` result;
   - that a repeated idempotency key returns a conflict without a number.
3. **API routes** — done when: curl shows 201/400/404/409 as designed, and no list or detail body matches `4242\d{12}`.
4. **UI** — done when: a card can be issued, seen once, listed masked, frozen/unfrozen/cancelled without a reload, and opened to a detail page with a spend bar and timeline.
5. **Ship** — done when: `npm test`, `npx tsc --noEmit` and `npm run lint` are clean, and `/ship-ready` raises nothing outstanding.

## Verification

| Acceptance criterion | How it is proven |
| --- | --- |
| Issue a card | Browser click-through; `POST /api/cards` → 201 |
| Card list | `/cards` shows nickname, merchant, masked number, limit, status, created |
| Card detail | `/cards/[id]` shows the full record and spend vs. limit |
| Generated numbers | `cardNumber.test.ts`; Luhn check on a curl-issued number |
| Reveal once, mask forever | `cards.test.ts`; grep list/detail JSON for `4242\d{12}`; success screen cleared on close |
| Server-side validation | `cards.test.ts`; curl with missing merchant, `0`, `-1`, `5000001`, `JPY`, fractional limit → 400 |
| Freeze/unfreeze (stretch) | Browser: status changes without a full reload; curl cancelled→active → 409 |
| Spend progress (stretch) | Seeded card above 80% renders amber |
| Category lock (stretch) | Chosen in the dialog, validated against an allowlist, shown on list/detail |
| Tests (stretch) | `npm test` summary line |
| Empty/error states (stretch) | Written empty table, inline field and action errors, not-found page |

## Risks

- **The full number lingers in client state.** The success view keeps it in component state only. Closing the drawer clears it before `router.refresh()`.
- **Double submit.** The button is disabled while the request is pending, and the server rejects a repeated idempotency key.
- **Merge friction with NWP-101 and NWP-102.** Neither branch touches cards. The only shared files are `StatusBadge.tsx`, `siteConfig.ts` and `AppSidebar.tsx`, each with small additive edits.
- **Seed cards on the store.** They are added data, not edits to existing seed. They use fixed last4 values and fixed timestamps, and no PAN is ever generated for them.

## Out of scope

- Persistence — NWP-203.
- Editing a card's limit after issue — NWP-202.
- Authentication, roles and permissions.
- Real card network or issuer calls.

## Open questions

- Should a cancelled card stay in the default list or move behind a filter? For now it stays, with its status badge.
- Is the merchant-currency match a hard rule for finance, or should some merchants be allowed to hold cards in another currency? For now it is enforced.
