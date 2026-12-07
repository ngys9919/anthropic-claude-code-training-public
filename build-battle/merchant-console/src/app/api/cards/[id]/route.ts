import { cardById } from "@/data/cards"
import { apiError } from "@/lib/http"
import { NextResponse } from "next/server"

/** One card, masked. Never a full number. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const card = cardById(id)
  if (!card) return apiError(404, "No card with that ID.")
  return NextResponse.json({ card })
}
