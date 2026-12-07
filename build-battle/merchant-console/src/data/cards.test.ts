import { isLuhnValid } from "@/lib/cardNumber"
import { beforeEach, describe, expect, it } from "vitest"
import {
  CARD_STATUSES,
  canTransition,
  cardById,
  changeCardStatus,
  issueCard,
  isValidIdempotencyKey,
  listCards,
  validateIssueInput,
} from "./cards"
import { seedCards } from "./cardSeed"
import { store } from "./store"
import { CardStatus } from "./types"

const valid = {
  nickname: "Ad spend Q1",
  merchantId: "mch_01", // settles in USD
  spendLimit: 25_000,
  currency: "USD",
  category: "advertising",
}

let keyCounter = 0
const freshKey = () => `test-key-${++keyCounter}-${Date.now()}`

beforeEach(() => {
  store.cards = seedCards()
  store.cardIdempotency = new Map()
})

describe("status transitions", () => {
  const expected: Record<CardStatus, CardStatus[]> = {
    active: ["frozen", "cancelled"],
    frozen: ["active", "cancelled"],
    cancelled: [],
  }

  for (const from of CARD_STATUSES) {
    for (const to of CARD_STATUSES) {
      const allowed = expected[from].includes(to)
      it(`${from} → ${to} is ${allowed ? "allowed" : "rejected"}`, () => {
        expect(canTransition(from, to)).toBe(allowed)
      })
    }
  }

  it("freeze, unfreeze, then cancel records each event", () => {
    const issued = issueCard(validateOk(valid), freshKey())
    if (!issued.ok) throw new Error("issue failed")
    const id = issued.card.id

    expect(changeCardStatus(id, "frozen").ok).toBe(true)
    expect(changeCardStatus(id, "active").ok).toBe(true)
    expect(changeCardStatus(id, "cancelled").ok).toBe(true)

    const card = cardById(id)!
    expect(card.status).toBe("cancelled")
    expect(card.events.map((e) => e.type)).toEqual([
      "issued",
      "frozen",
      "unfrozen",
      "cancelled",
    ])
  })

  it("cancelled is terminal on the server", () => {
    const result = changeCardStatus("card_seed_04", "active")
    expect(result).toEqual({
      ok: false,
      reason: "illegal",
      from: "cancelled",
      to: "active",
    })
    expect(cardById("card_seed_04")!.status).toBe("cancelled")
  })

  it("a no-op transition is rejected and leaves no event", () => {
    const before = cardById("card_seed_01")!.events.length
    expect(changeCardStatus("card_seed_01", "active").ok).toBe(false)
    expect(cardById("card_seed_01")!.events.length).toBe(before)
  })

  it("unknown card is not found", () => {
    expect(changeCardStatus("card_nope", "frozen")).toEqual({
      ok: false,
      reason: "not_found",
    })
  })
})

describe("validateIssueInput", () => {
  it("accepts a valid request and trims the nickname", () => {
    const result = validateIssueInput({ ...valid, nickname: "  Ads  " })
    expect(result).toEqual({
      ok: true,
      value: { ...valid, nickname: "Ads" },
    })
  })

  const rejections: [string, Record<string, unknown>, string][] = [
    ["missing merchant", { merchantId: undefined }, "merchantId"],
    ["unknown merchant", { merchantId: "mch_99" }, "merchantId"],
    ["zero limit", { spendLimit: 0 }, "spendLimit"],
    ["negative limit", { spendLimit: -100 }, "spendLimit"],
    ["limit above 5,000,000", { spendLimit: 5_000_001 }, "spendLimit"],
    ["fractional limit", { spendLimit: 25_000.5 }, "spendLimit"],
    ["limit as a string", { spendLimit: "25000" }, "spendLimit"],
    ["currency outside allowlist", { currency: "JPY" }, "currency"],
    ["currency in lower case", { currency: "usd" }, "currency"],
    ["currency not the merchant's", { currency: "EUR" }, "currency"],
    ["blank nickname", { nickname: "   " }, "nickname"],
    ["overlong nickname", { nickname: "x".repeat(41) }, "nickname"],
    ["unknown category", { category: "gambling" }, "category"],
  ]

  for (const [name, patch, field] of rejections) {
    it(`rejects ${name}`, () => {
      const result = validateIssueInput({ ...valid, ...patch })
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.fields).toHaveProperty(field)
    })
  }

  it("accepts exactly the 5,000,000 ceiling", () => {
    expect(validateIssueInput({ ...valid, spendLimit: 5_000_000 }).ok).toBe(true)
  })

  it("rejects a body that is not an object", () => {
    expect(validateIssueInput(null).ok).toBe(false)
    expect(validateIssueInput("card").ok).toBe(false)
  })
})

describe("issueCard", () => {
  it("returns a Luhn-valid 4242 number once and stores only the last four", () => {
    const result = issueCard(validateOk(valid), freshKey())
    if (!result.ok) throw new Error("issue failed")

    expect(result.number).toMatch(/^4242\d{12}$/)
    expect(isLuhnValid(result.number)).toBe(true)
    expect(result.card.last4).toBe(result.number.slice(-4))
    expect(result.card.status).toBe("active")
    expect(result.card.spent).toBe(0)

    const stored = store.cards.find((c) => c.id === result.card.id)!
    expect(JSON.stringify(stored)).not.toContain(result.number)
    expect(stored.numberRef).toMatch(/^tok_/)
  })

  it("never exposes the number or reference in list and detail", () => {
    const result = issueCard(validateOk(valid), freshKey())
    if (!result.ok) throw new Error("issue failed")

    const listed = JSON.stringify(listCards())
    const detail = JSON.stringify(cardById(result.card.id))
    for (const payload of [listed, detail]) {
      expect(payload).not.toContain(result.number)
      expect(payload).not.toMatch(/4242\d{12}/)
      expect(payload).not.toContain("numberRef")
    }
  })

  it("a repeated idempotency key issues nothing and reveals nothing", () => {
    const key = freshKey()
    const first = issueCard(validateOk(valid), key)
    const second = issueCard(validateOk(valid), key)

    expect(first.ok).toBe(true)
    expect(second).toEqual({
      ok: false,
      reason: "duplicate",
      cardId: first.ok ? first.card.id : "",
    })
    expect(store.cards.filter((c) => c.nickname === valid.nickname)).toHaveLength(1)
  })

  it("lists newest first", () => {
    const result = issueCard(validateOk(valid), freshKey())
    if (!result.ok) throw new Error("issue failed")
    expect(listCards()[0].id).toBe(result.card.id)
  })
})

describe("isValidIdempotencyKey", () => {
  it("accepts UUIDs and rejects junk", () => {
    expect(isValidIdempotencyKey("3f1c0a2e-6b1d-4c1e-9a55-1c2d3e4f5a6b")).toBe(true)
    expect(isValidIdempotencyKey("short")).toBe(false)
    expect(isValidIdempotencyKey("../../etc")).toBe(false)
    expect(isValidIdempotencyKey(42)).toBe(false)
  })
})

function validateOk(input: Record<string, unknown>) {
  const result = validateIssueInput(input)
  if (!result.ok) throw new Error(JSON.stringify(result.fields))
  return result.value
}
