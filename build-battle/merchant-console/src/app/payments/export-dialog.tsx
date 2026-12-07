"use client"

import { Button } from "@/components/Button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/Dialog"
import { Download } from "lucide-react"
import { useState } from "react"

const COLUMN_LABELS: Record<string, string> = {
  id: "Payment ID",
  created_at: "Created (UTC)",
  merchant: "Merchant",
  description: "Description",
  status: "Status",
  method: "Method",
  card_brand: "Card brand",
  last4: "Card last four",
  amount: "Amount",
  currency: "Currency",
}

type Scope = "current" | "all"

/**
 * Export options for the payments table (NWP-101).
 *
 * This only builds the download URL. The route validates every column and the
 * scope again, so nothing here is the enforcement.
 */
export function ExportDialog({
  query,
  columns,
  defaultColumns,
  currentCount,
  allCount,
}: {
  /** The current filter, as the page's query string. */
  query: string
  columns: readonly string[]
  defaultColumns: readonly string[]
  currentCount: number
  allCount: number
}) {
  const [selected, setSelected] = useState<string[]>([...defaultColumns])
  const [scope, setScope] = useState<Scope>("current")

  const toggle = (column: string, checked: boolean) =>
    // Keep the table's column order, whatever order they were clicked in.
    setSelected((prev) =>
      columns.filter((c) => (c === column ? checked : prev.includes(c))),
    )

  const rowCount = scope === "all" ? allCount : currentCount

  const href = (() => {
    const params = new URLSearchParams(scope === "all" ? "" : query)
    params.delete("page")
    params.set("columns", selected.join(","))
    params.set("scope", scope)
    return `/api/payments/export?${params.toString()}`
  })()

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" className="w-full gap-2 py-1.5 sm:w-fit">
          <Download
            className="-ml-0.5 size-4 shrink-0 text-gray-400 dark:text-gray-600"
            aria-hidden="true"
          />
          Export
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Export payments</DialogTitle>
          <DialogDescription>
            Choose what goes in the CSV. Card last four is off by default.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-6">
          <fieldset>
            <legend className="text-sm font-medium text-gray-900 dark:text-gray-50">
              Scope
            </legend>
            <div className="mt-2 space-y-2">
              {(
                [
                  ["current", "Current filter", currentCount],
                  ["all", "All payments", allCount],
                ] as const
              ).map(([value, label, count]) => (
                <label
                  key={value}
                  className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"
                >
                  <input
                    type="radio"
                    name="export-scope"
                    value={value}
                    checked={scope === value}
                    onChange={() => setScope(value)}
                    className="size-4 accent-blue-600"
                  />
                  {label}
                  <span className="tabular-nums text-gray-500">
                    ({count.toLocaleString()} payments)
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-medium text-gray-900 dark:text-gray-50">
              Columns
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {columns.map((column) => (
                <label
                  key={column}
                  className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"
                >
                  <input
                    type="checkbox"
                    name="export-columns"
                    value={column}
                    checked={selected.includes(column)}
                    onChange={(event) => toggle(column, event.target.checked)}
                    className="size-4 accent-blue-600"
                  />
                  {COLUMN_LABELS[column] ?? column}
                </label>
              ))}
            </div>
            {selected.length === 0 && (
              <p role="status" className="mt-2 text-sm text-red-600 dark:text-red-500">
                Select at least one column to download.
              </p>
            )}
          </fieldset>
        </DialogBody>

        <DialogFooter className="gap-2">
          <DialogClose asChild>
            <Button variant="secondary" className="w-full sm:w-fit">
              Cancel
            </Button>
          </DialogClose>
          {selected.length === 0 ? (
            <Button className="w-full sm:w-fit" disabled>
              Download
            </Button>
          ) : (
            <Button className="w-full sm:w-fit" asChild>
              <a href={href} download>
                Download {rowCount.toLocaleString()} rows
              </a>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
