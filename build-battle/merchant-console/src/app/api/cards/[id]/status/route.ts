import { CARD_STATUSES, changeCardStatus } from "@/data/cards"
import { CardStatus } from "@/data/types"
import { apiError, readJson } from "@/lib/http"
import { NextResponse } from "next/server"

/**
 * Move a card through the state machine: active ⇄ frozen, either → cancelled.
 * The transition is guarded here; the UI hiding a button is a convenience.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await readJson(request)
  const status =
    body && typeof body === "object" ? (body as { status?: unknown }).status : undefined

  if (!CARD_STATUSES.includes(status as CardStatus)) {
    return apiError(400, "Status must be active, frozen, or cancelled.", {
      status: "Unknown status.",
    })
  }

  const result = changeCardStatus(id, status as CardStatus)
  if (!result.ok) {
    if (result.reason === "not_found") return apiError(404, "No card with that ID.")
    const message =
      result.from === "cancelled"
        ? "This card is cancelled. Cancelled cards cannot be changed."
        : `A ${result.from} card cannot be moved to ${result.to}.`
    return apiError(409, message)
  }

  return NextResponse.json({ card: result.card })
}
