# Northwind Payments — Merchant Console

The internal tool support and ops staff use to look up a payment, refund it, work the dispute queue, and issue virtual cards.

Northwind Payments is fictional. Every merchant, cardholder, amount, and card in this app is generated.

## Run it

```bash
npm install
npm run dev                                   # http://localhost:3000
npm test                                      # Vitest, node env, src/**/*.test.ts; runs in about a second
npx vitest run src/lib/money.test.ts          # one file
npx vitest run -t "groups thousands"          # tests whose name matches
npm run lint                                  # reads eslint.config.mjs only; .eslintrc.json is unused
npx tsc --noEmit                              # type-check; there is no script for it
npm run build
```

No database, no seed step, no Docker.

## Data lives in memory

There is no JSON. `src/data/generate.ts` builds the seed records at boot from a fixed PRNG seed, so every machine gets identical data and a bug reproduces the same way everywhere. `src/data/store.ts` holds them on `globalThis` so dev-server module reloads don't hand each request a fresh copy.

- Writes last for the life of the dev server and vanish on restart. That is expected.
- Persistence is tracked separately as NWP-203. **Do not add a database, an ORM, or migrations.**
- If you need more seed data, extend `generate.ts`. Never change seed data to make a failing case disappear.

## How a request reaches the data

Pages under `src/app/` are server components that import from `src/data/` directly; they do not call the API routes. The route handlers under `src/app/api/` are thin wrappers over the same functions.

`src/data/queries.ts` is the one payment query builder:

- `parseFilters` turns URL params into `PaymentFilters`, allowlisting every value. Route handlers call it rather than reading params themselves.
- `filterPayments` and `sortPayments` do the filtering and ordering; `queryPayments` adds paging (`PAGE_SIZE`).
- The payments page, `GET /api/payments`, and `GET /api/payments/export` all go through it. Metrics and analytics live in `metrics.ts` and `analytics.ts`.

The CSV export (`src/app/api/payments/export/route.ts`) uses `toCsv` and `exportFilename` from `src/lib/csv.ts`. Its column set and scope are fixed today; making them configurable is NWP-101.

## Where the rest of the context lives

This file loads every session, so it stays short. Detail that only matters once you open a particular kind of file lives in `.claude/rules/` and loads when you do:

| Rule | Applies to |
| --- | --- |
| `money.md` | `src/lib/`, `src/app/api/`, `src/data/` |
| `api-routes.md` | `src/app/api/` |
| `cards.md` | anything card-related |
| `components.md` | `src/components/`, `src/app/` |

## Conventions

These four explain most of the code, and breaking them is how bugs get in here.

1. **Money is integer minor units.** `$250.00` is `25000`. No floats, no strings with currency symbols. Format once, at the edge, next to its currency code.
2. **Storage and bucketing are UTC.** Display converts to the merchant's timezone. Nothing else does.
3. **One query builder.** Payment filtering goes through `src/data/queries.ts`, the builder behind `GET /api/payments`. A second implementation is a bug, not a shortcut.
4. **Validate on the server.** Anything from the client — column names, currencies, limits, statuses — is checked against an allowlist before it reaches a query, a filename, or the store.

## Card rules

- Generated numbers use the `4242` test BIN and a valid Luhn check digit. Nothing here may resemble a real PAN.
- The full number is returned exactly once, in the creation response. After that, last four only.
- Status is a state machine: `active ⇄ frozen`, either to `cancelled`, and `cancelled` is terminal.

## Layout

| Path | What lives there |
| --- | --- |
| `src/app/` | Console routes: overview, payments, disputes, payouts. Cards is NWP-201 and does not exist yet |
| `src/app/api/` | Route handlers |
| `src/data/` | Seed generator, the in-memory store, the query builder, and types |
| `src/components/` | Tremor-based primitives and the console's own components |
| `src/lib/` | Money, date, and CSV helpers, each with a `.test.ts` beside it. Read these before touching an amount |

## Before you push

Run `npm test`, then `/ship-ready`. The skill checks the rules above, not just formatting.
