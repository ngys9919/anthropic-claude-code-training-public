import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { dailyVolume, headlineMetrics } from "./metrics"
import { store } from "./store"
import { Payment } from "./types"

/**
 * NWP-102: dashboard totals disagree with settlement statements.
 * Diagnosis: docs/specs/NWP-102-diagnosis.md
 *
 * Tests marked `it.fails` state the correct behaviour and currently fail,
 * which is how they confirm each bug is real. The fix flips them to `it`.
 * Each test swaps in its own payments and puts the seed data back after.
 */

// The last day of the dashboard's window: GENERATED_AT is 2026-08-13T00:00Z.
const LAST_DAY = "2026-08-13"
const PREVIOUS_DAY = "2026-08-12"

function payment(overrides: Partial<Payment>): Payment {
  return {
    id: "pay_test",
    merchantId: "mch_01",
    amount: 10_000,
    currency: "USD",
    status: "captured",
    method: "card",
    cardBrand: "visa",
    last4: "4242",
    createdAt: `${PREVIOUS_DAY}T12:00:00.000Z`,
    description: "Test",
    ...overrides,
  }
}

let seedPayments: Payment[]
let serverTimeZone: string | undefined

beforeEach(() => {
  seedPayments = store.payments
  serverTimeZone = process.env.TZ
})

afterEach(() => {
  store.payments = seedPayments
  if (serverTimeZone === undefined) delete process.env.TZ
  else process.env.TZ = serverTimeZone
})

const day = (date: string) => dailyVolume(2).find((d) => d.date === date)!

describe("dailyVolume", () => {
  it("adds a day's amounts exactly, in integer minor units", () => {
    // Guards the integer-minor-units rule. Passes today: the decimal sum in
    // metrics.ts is rounded back before it is returned (see the diagnosis).
    process.env.TZ = "UTC"
    store.payments = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) =>
      payment({ id: `pay_${n}`, amount: 10 + n * 1_111 }),
    )
    expect(day(PREVIOUS_DAY).captured).toBe(61_205)
  })

  it.fails("counts a late-evening UTC payment on its UTC day when the server runs east of UTC", () => {
    // 23:30 UTC is already the next morning in Berlin and Singapore.
    process.env.TZ = "Europe/Berlin"
    store.payments = [payment({ createdAt: `${PREVIOUS_DAY}T23:30:00.000Z` })]
    expect(day(PREVIOUS_DAY).captured).toBe(10_000)
    expect(day(LAST_DAY).captured).toBe(0)
  })

  it.fails("counts an early-morning UTC payment on its UTC day when the server runs west of UTC", () => {
    // 00:30 UTC is still the previous evening in New York.
    process.env.TZ = "America/New_York"
    store.payments = [payment({ createdAt: `${LAST_DAY}T00:30:00.000Z` })]
    expect(day(LAST_DAY).captured).toBe(10_000)
    expect(day(PREVIOUS_DAY).captured).toBe(0)
  })

  it.fails("does not drop the last day's late payments off the end of the window", () => {
    process.env.TZ = "Asia/Singapore"
    store.payments = [payment({ createdAt: `${LAST_DAY}T20:00:00.000Z` })]
    expect(day(LAST_DAY).captured).toBe(10_000)
  })
})

describe("headlineMetrics", () => {
  it.fails("leaves refunded payments out of gross volume, as payouts do", () => {
    store.payments = [
      payment({ id: "pay_captured", amount: 10_000, status: "captured" }),
      payment({ id: "pay_refunded", amount: 5_000, status: "refunded" }),
    ]
    expect(headlineMetrics().grossVolume).toBe(10_000)
  })
})
