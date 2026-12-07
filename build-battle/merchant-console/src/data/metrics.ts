import { lastUtcDays, utcDayKey } from "@/lib/dates"
import { GENERATED_AT } from "./generate"
import { store } from "./store"

/**
 * Dashboard metrics. Everything here is reported in USD minor units for the
 * headline figures, because the overview is an internal ops screen rather
 * than a merchant statement.
 */

export interface DailyVolume {
  date: string
  captured: number
  refunded: number
}

export function dailyVolume(days = 30): DailyVolume[] {
  const keys = lastUtcDays(days, GENERATED_AT)
  const buckets = new Map<string, DailyVolume>(
    keys.map((date) => [date, { date, captured: 0, refunded: 0 }]),
  )

  // Bucket by UTC day, in integer minor units. Display converts, nothing else.
  for (const payment of store.payments) {
    if (payment.status !== "captured") continue
    const bucket = buckets.get(utcDayKey(payment.createdAt))
    if (bucket) bucket.captured += payment.amount
  }

  // Refunded money is dated and sized by the refund itself, not the payment:
  // refunds can be partial and land days after the payment was captured.
  for (const refund of store.refunds) {
    const bucket = buckets.get(utcDayKey(refund.createdAt))
    if (bucket) bucket.refunded += refund.amount
  }

  return keys.map((date) => buckets.get(date)!)
}

export function headlineMetrics() {
  const captured = store.payments.filter((p) => p.status === "captured")

  // Gross volume is captured payments only, the same definition payouts use.
  // Refunded money is not volume.
  const grossVolume = captured.reduce((sum, p) => sum + p.amount, 0)

  const authorized = store.payments.filter(
    (p) => p.status !== "failed",
  ).length
  const authRate = store.payments.length
    ? authorized / store.payments.length
    : 0

  const openDisputes = store.disputes.filter(
    (d) => d.status === "needs_response" || d.status === "under_review",
  )

  return {
    grossVolume,
    authRate,
    paymentCount: store.payments.length,
    openDisputes: openDisputes.length,
    disputedAmount: openDisputes.reduce((sum, d) => sum + d.amount, 0),
  }
}
