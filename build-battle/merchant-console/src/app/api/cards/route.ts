import {
  isValidIdempotencyKey,
  issueCard,
  listCards,
  validateIssueInput,
} from "@/data/cards"
import { apiError, readJson } from "@/lib/http"
import { NextResponse } from "next/server"

/** Every issued card, masked. Never a full number. */
export function GET() {
  return NextResponse.json({ cards: listCards() })
}

/**
 * Issue a card. The response is the only place the full number ever appears.
 * Requires an `Idempotency-Key` header so a double submit cannot issue twice.
 */
export async function POST(request: Request) {
  const key = request.headers.get("idempotency-key")
  if (!isValidIdempotencyKey(key)) {
    return apiError(400, "Missing or malformed Idempotency-Key header.")
  }

  const body = await readJson(request)
  if (body === null) return apiError(400, "Request body must be JSON.")

  const validation = validateIssueInput(body)
  if (!validation.ok) {
    return apiError(400, "Check the highlighted fields.", validation.fields)
  }

  const result = issueCard(validation.value, key)
  if (!result.ok) {
    return apiError(
      409,
      `This request already issued card ${result.cardId}. Its number is not shown again.`,
    )
  }

  return NextResponse.json(
    { card: result.card, number: result.number },
    { status: 201, headers: { "cache-control": "no-store" } },
  )
}
