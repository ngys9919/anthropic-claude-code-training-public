import { seedCards } from "./cardSeed"
import { generate } from "./generate"
import { merchants } from "./merchants"
import { Card, Dispute, Payment, Payout, Refund } from "./types"

/**
 * In-memory store.
 *
 * Data is generated once at boot and lives for the life of the process.
 * Writes survive the session and vanish on restart. That is deliberate:
 * persistence is NWP-203 and is out of scope for workshop exercises.
 *
 * Held on globalThis so the Next.js dev server's module reloading does not
 * hand every request a fresh copy.
 */

interface Store {
  merchants: typeof merchants
  payments: Payment[]
  refunds: Refund[]
  disputes: Dispute[]
  payouts: Payout[]
  cards: Card[]
  /** Idempotency key → card id, so a double submit cannot issue twice. */
  cardIdempotency: Map<string, string>
}

declare global {
  // eslint-disable-next-line no-var
  var __northwindStore: Store | undefined
}

function createStore(): Store {
  const { payments, refunds, disputes, payouts } = generate()
  return {
    merchants,
    payments,
    refunds,
    disputes,
    payouts,
    cards: seedCards(),
    cardIdempotency: new Map(),
  }
}

const existing = globalThis.__northwindStore

// A dev server that was already running before cards existed holds a store
// without them; give it the card collections rather than a fresh store.
if (existing && !existing.cards) {
  existing.cards = seedCards()
  existing.cardIdempotency = new Map()
}

export const store: Store = existing ?? createStore()

if (process.env.NODE_ENV !== "production") {
  globalThis.__northwindStore = store
}
