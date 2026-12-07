import { NextResponse } from "next/server"

/**
 * The one error shape route handlers return: a status code that means what it
 * says, and a message safe to show a user. `fields` maps input names to
 * per-field messages for forms.
 */
export interface ApiError {
  error: string
  fields?: Record<string, string>
}

export function apiError(
  status: number,
  error: string,
  fields?: Record<string, string>,
) {
  const body: ApiError = fields ? { error, fields } : { error }
  return NextResponse.json(body, { status })
}

/** Parse a JSON body, or null when it is missing or malformed. */
export async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json()
  } catch {
    return null
  }
}
