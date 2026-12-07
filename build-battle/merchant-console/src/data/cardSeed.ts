import { Card } from "./types"

/**
 * Seed cards, so the list and the spend bar have something real on them.
 *
 * Only the last four are stored, as for any card, and no full number is ever
 * generated for these. Spend is fixed so the >80% amber state is always shown.
 */
export function seedCards(): Card[] {
  return [
    {
      id: "card_seed_01",
      nickname: "Design tools",
      merchantId: "mch_01",
      spendLimit: 250_000,
      spent: 61_250,
      currency: "USD",
      category: "software",
      status: "active",
      last4: "4071",
      numberRef: "tok_seed_01",
      createdAt: "2026-11-02T14:05:00.000Z",
      events: [{ type: "issued", at: "2026-11-02T14:05:00.000Z" }],
    },
    {
      id: "card_seed_02",
      nickname: "Autumn ad campaign",
      merchantId: "mch_04",
      spendLimit: 1_500_000,
      spent: 1_312_500,
      currency: "GBP",
      category: "advertising",
      status: "active",
      last4: "1880",
      numberRef: "tok_seed_02",
      createdAt: "2026-10-14T09:30:00.000Z",
      events: [{ type: "issued", at: "2026-10-14T09:30:00.000Z" }],
    },
    {
      id: "card_seed_03",
      nickname: "Contractor laptops",
      merchantId: "mch_05",
      spendLimit: 400_000,
      spent: 120_000,
      currency: "EUR",
      category: "contractors",
      status: "frozen",
      last4: "5536",
      numberRef: "tok_seed_03",
      createdAt: "2026-10-28T08:00:00.000Z",
      events: [
        { type: "issued", at: "2026-10-28T08:00:00.000Z" },
        { type: "frozen", at: "2026-11-24T16:42:00.000Z" },
      ],
    },
    {
      id: "card_seed_04",
      nickname: "Trade show travel",
      merchantId: "mch_10",
      spendLimit: 300_000,
      spent: 300_000,
      currency: "USD",
      category: "travel",
      status: "cancelled",
      last4: "9204",
      numberRef: "tok_seed_04",
      createdAt: "2026-09-03T12:15:00.000Z",
      events: [
        { type: "issued", at: "2026-09-03T12:15:00.000Z" },
        { type: "cancelled", at: "2026-10-01T10:00:00.000Z" },
      ],
    },
  ]
}
