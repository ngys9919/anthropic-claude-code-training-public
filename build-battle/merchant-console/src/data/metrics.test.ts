import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { dailyVolume, headlineMetrics } from "./metrics"
import { store } from "./store"
import { Payment, Refund } from "./types"

/**
 * NWP-102: dashboard totals disagree with settlement statements.
 * Diagnosis: docs/specs/NWP-102-diagnosis.md
 *
 * These tests were written as `it.fails` to confirm each bug was real, and
 * flipped to `it` by the fix. Each test swaps in its own payments and refunds
 * and puts the seed data back after.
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

function refund(overrides: Partial<Refund>): Refund {
  return {
    id: "re_test",
    paymentId: "pay_test",
    amount: 10_000,
    currency: "USD",
    reason: "requested_by_customer",
    createdAt: `${PREVIOUS_DAY}T12:00:00.000Z`,
    ...overrides,
  }
}

let seedPayments: Payment[]
let seedRefunds: Refund[]
let serverTimeZone: string | undefined

beforeEach(() => {
  seedPayments = store.payments
  seedRefunds = store.refunds
  serverTimeZone = process.env.TZ
})

afterEach(() => {
  store.payments = seedPayments
  store.refunds = seedRefunds
  if (serverTimeZone === undefined) delete process.env.TZ
  else process.env.TZ = serverTimeZone
})

const day = (date: string) => dailyVolume(2).find((d) => d.date === date)!

describe("dailyVolume", () => {
  it("adds a day's amounts exactly, in integer minor units", () => {
    // Guards the integer-minor-units rule: amounts are added as integers,
    // with no conversion to major units and back.
    process.env.TZ = "UTC"
    store.payments = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) =>
      payment({ id: `pay_${n}`, amount: 10 + n * 1_111 }),
    )
    expect(day(PREVIOUS_DAY).captured).toBe(61_205)
  })

  it("counts a late-evening UTC payment on its UTC day when the server runs east of UTC", () => {
    // 23:30 UTC is already the next morning in Berlin and Singapore.
    process.env.TZ = "Europe/Berlin"
    store.payments = [payment({ createdAt: `${PREVIOUS_DAY}T23:30:00.000Z` })]
    expect(day(PREVIOUS_DAY).captured).toBe(10_000)
    expect(day(LAST_DAY).captured).toBe(0)
  })

  it("counts an early-morning UTC payment on its UTC day when the server runs west of UTC", () => {
    // 00:30 UTC is still the previous evening in New York.
    process.env.TZ = "America/New_York"
    store.payments = [payment({ createdAt: `${LAST_DAY}T00:30:00.000Z` })]
    expect(day(LAST_DAY).captured).toBe(10_000)
    expect(day(PREVIOUS_DAY).captured).toBe(0)
  })

  it("does not drop the last day's late payments off the end of the window", () => {
    process.env.TZ = "Asia/Singapore"
    store.payments = [payment({ createdAt: `${LAST_DAY}T20:00:00.000Z` })]
    expect(day(LAST_DAY).captured).toBe(10_000)
  })

  it("reports refunds by the refund's own amount and date, not the payment's", () => {
    // A payment captured one day and partially refunded the next.
    store.payments = [
      payment({ id: "pay_partial", amount: 10_000, status: "refunded", createdAt: `${PREVIOUS_DAY}T12:00:00.000Z` }),
    ]
    store.refunds = [
      refund({ paymentId: "pay_partial", amount: 5_000, createdAt: `${LAST_DAY}T09:00:00.000Z` }),
    ]
    expect(day(PREVIOUS_DAY).refunded).toBe(0)
    expect(day(LAST_DAY).refunded).toBe(5_000)
  })
})

describe("headlineMetrics", () => {
  it("leaves refunded payments out of gross volume, as payouts do", () => {
    store.payments = [
      payment({ id: "pay_captured", amount: 10_000, status: "captured" }),
      payment({ id: "pay_refunded", amount: 5_000, status: "refunded" }),
    ]
    expect(headlineMetrics().grossVolume).toBe(10_000)
  })
})
