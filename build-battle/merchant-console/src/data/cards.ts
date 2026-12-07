import { randomUUID } from "node:crypto"
import { MAX_SPEND_LIMIT } from "@/lib/cardDisplay"
import { generateCardNumber } from "@/lib/cardNumber"
import { formatMoney } from "@/lib/money"
import { merchantById } from "./merchants"
import { store } from "./store"
import {
  Card,
  CardEvent,
  CardStatus,
  Currency,
  MerchantCategory,
  PublicCard,
} from "./types"

/**
 * Virtual cards: allowlists, the status state machine, validation, issuance.
 * Route handlers call into this module; nothing else writes `store.cards`.
 */

export const CARD_CURRENCIES: readonly Currency[] = ["USD", "EUR", "GBP"]

export const CARD_STATUSES: readonly CardStatus[] = [
  "active",
  "frozen",
  "cancelled",
]

export const MERCHANT_CATEGORIES: readonly MerchantCategory[] = [
  "software",
  "advertising",
  "travel",
  "office_supplies",
  "contractors",
]

export const CATEGORY_LABELS: Record<MerchantCategory, string> = {
  software: "Software & SaaS",
  advertising: "Advertising",
  travel: "Travel",
  office_supplies: "Office supplies",
  contractors: "Contractors & tools",
}

export { MAX_SPEND_LIMIT }
export const MAX_NICKNAME_LENGTH = 40

// ---------------------------------------------------------------------------
// Status state machine: active ⇄ frozen, either → cancelled, cancelled is terminal.

const TRANSITIONS: Record<CardStatus, readonly CardStatus[]> = {
  active: ["frozen", "cancelled"],
  frozen: ["active", "cancelled"],
  cancelled: [],
}

export function canTransition(from: CardStatus, to: CardStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

export function allowedTransitions(from: CardStatus): readonly CardStatus[] {
  return TRANSITIONS[from]
}

function eventFor(from: CardStatus, to: CardStatus): CardEvent["type"] {
  if (to === "cancelled") return "cancelled"
  if (to === "frozen") return "frozen"
  return from === "frozen" ? "unfrozen" : "issued"
}

// ---------------------------------------------------------------------------
// Validation. Everything from the client is `unknown` until it passes here.

export interface IssueCardInput {
  nickname: string
  merchantId: string
  spendLimit: number
  currency: Currency
  category: MerchantCategory
}

export type FieldErrors = Partial<Record<keyof IssueCardInput, string>>

export type ValidationResult =
  | { ok: true; value: IssueCardInput }
  | { ok: false; fields: FieldErrors }

export function validateIssueInput(raw: unknown): ValidationResult {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >
  const fields: FieldErrors = {}

  const nickname =
    typeof body.nickname === "string" ? body.nickname.trim() : ""
  if (!nickname) fields.nickname = "Give the card a nickname."
  else if (nickname.length > MAX_NICKNAME_LENGTH)
    fields.nickname = `Keep the nickname to ${MAX_NICKNAME_LENGTH} characters.`

  const merchant =
    typeof body.merchantId === "string" && body.merchantId
      ? merchantById(body.merchantId)
      : undefined
  if (!body.merchantId) fields.merchantId = "Choose a merchant."
  else if (!merchant) fields.merchantId = "That merchant does not exist."

  const limit = body.spendLimit
  if (typeof limit !== "number" || !Number.isSafeInteger(limit))
    fields.spendLimit = "Spend limit must be a whole number of minor units."
  else if (limit <= 0) fields.spendLimit = "Spend limit must be more than zero."
  else if (limit > MAX_SPEND_LIMIT)
    fields.spendLimit = CARD_CURRENCIES.includes(body.currency as Currency)
      ? `Spend limit cannot exceed ${formatMoney(MAX_SPEND_LIMIT, body.currency as Currency)}.`
      : `Spend limit cannot exceed ${MAX_SPEND_LIMIT} minor units.`

  const currency = body.currency
  if (!CARD_CURRENCIES.includes(currency as Currency))
    fields.currency = "Currency must be USD, EUR, or GBP."
  else if (merchant && merchant.currency !== currency)
    fields.currency = `${merchant.name} settles in ${merchant.currency}. Issue the card in ${merchant.currency}.`

  const category = body.category
  if (!MERCHANT_CATEGORIES.includes(category as MerchantCategory))
    fields.category = "Choose a merchant category."

  if (Object.keys(fields).length > 0) return { ok: false, fields }

  return {
    ok: true,
    value: {
      nickname,
      merchantId: body.merchantId as string,
      spendLimit: limit as number,
      currency: currency as Currency,
      category: category as MerchantCategory,
    },
  }
}

/** Idempotency keys are client supplied, so they are shape-checked too. */
export function isValidIdempotencyKey(key: unknown): key is string {
  return typeof key === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(key)
}

// ---------------------------------------------------------------------------
// Store access

export function toPublicCard(card: Card): PublicCard {
  const { numberRef, ...rest } = card
  return { ...rest, events: card.events.map((event) => ({ ...event })) }
}

/** Newest first. */
export function listCards(): PublicCard[] {
  return [...store.cards]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(toPublicCard)
}

export function cardById(id: string): PublicCard | null {
  const card = store.cards.find((c) => c.id === id)
  return card ? toPublicCard(card) : null
}

export type IssueResult =
  | { ok: true; card: PublicCard; number: string }
  | { ok: false; reason: "duplicate"; cardId: string }

/**
 * Issue a card. The full number is returned here and only here; the stored
 * record keeps the last four and an opaque reference.
 */
export function issueCard(
  input: IssueCardInput,
  idempotencyKey: string,
  now: Date = new Date(),
): IssueResult {
  const existingId = store.cardIdempotency.get(idempotencyKey)
  if (existingId) return { ok: false, reason: "duplicate", cardId: existingId }

  const number = generateCardNumber()
  const createdAt = now.toISOString()
  const card: Card = {
    id: `card_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
    nickname: input.nickname,
    merchantId: input.merchantId,
    spendLimit: input.spendLimit,
    spent: 0,
    currency: input.currency,
    category: input.category,
    status: "active",
    last4: number.slice(-4),
    numberRef: `tok_${randomUUID().replace(/-/g, "")}`,
    createdAt,
    events: [{ type: "issued", at: createdAt }],
  }

  store.cards.push(card)
  store.cardIdempotency.set(idempotencyKey, card.id)
  return { ok: true, card: toPublicCard(card), number }
}

export type StatusChangeResult =
  | { ok: true; card: PublicCard }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "illegal"; from: CardStatus; to: CardStatus }

/** Move a card through the state machine. Guarded here, not only in the UI. */
export function changeCardStatus(
  id: string,
  next: CardStatus,
  now: Date = new Date(),
): StatusChangeResult {
  const card = store.cards.find((c) => c.id === id)
  if (!card) return { ok: false, reason: "not_found" }
  if (!canTransition(card.status, next))
    return { ok: false, reason: "illegal", from: card.status, to: next }

  card.events.push({ type: eventFor(card.status, next), at: now.toISOString() })
  card.status = next
  return { ok: true, card: toPublicCard(card) }
}
