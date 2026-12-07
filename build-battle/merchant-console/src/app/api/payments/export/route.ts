import { merchantById } from "@/data/merchants"
import { filterPayments, parseFilters, sortPayments } from "@/data/queries"
import { PaymentFilters } from "@/data/types"
import { exportFilename, parseColumns, toCsv } from "@/lib/csv"
import { NextRequest, NextResponse } from "next/server"

const SCOPES = ["current", "all"] as const
type ExportScope = (typeof SCOPES)[number]

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 })
}

/**
 * The scope part of the filename, built only from allowlisted values.
 * Free-text search never reaches a filename.
 */
function scopeLabel(scope: ExportScope, filters: PaymentFilters): string {
  if (scope === "all") return "all"

  const parts: string[] = []
  if (filters.status && filters.status !== "all") parts.push(filters.status)
  if (filters.merchantId && merchantById(filters.merchantId)) parts.push(filters.merchantId)
  if (parts.length > 0) return parts.join("-")

  return filters.search || filters.from || filters.to ? "filtered" : "all"
}

/**
 * Exports the payments table as CSV (NWP-101).
 *
 * - `columns`: comma-separated, checked against `EXPORT_COLUMNS`. Absent means
 *   the default set, which leaves out the card last four.
 * - `scope`: `current` (default) applies the active filters; `all` ignores them.
 *
 * Every row that matches is exported, not just the current page, and filtering
 * goes through the same query builder as `GET /api/payments`.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams

  const columns = parseColumns(params.get("columns"))
  if (!columns) return badRequest("Choose at least one valid column to export.")

  const rawScope = params.get("scope") ?? "current"
  if (!SCOPES.includes(rawScope as ExportScope)) {
    return badRequest("Scope must be either the current filter or all payments.")
  }
  const scope = rawScope as ExportScope

  const filters = parseFilters(params)
  const matching = filterPayments(scope === "all" ? { status: "all" } : filters)
  const rows = sortPayments(matching, filters.sort, filters.direction)

  return new Response(toCsv(rows, columns), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${exportFilename(new Date(), scopeLabel(scope, filters))}"`,
    },
  })
}
