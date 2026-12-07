import { Currency } from "@/data/types"
import { formatMoney } from "@/lib/money"
import { cx } from "@/lib/utils"

/**
 * Spend against limit. Amber past 80%, red at the limit.
 *
 * Widths are bucketed to 5% steps and spelled out in full so Tailwind can see
 * every class; inline styles are not allowed in this codebase.
 */
const WIDTHS = [
  "w-0", "w-[5%]", "w-[10%]", "w-[15%]", "w-[20%]", "w-[25%]", "w-[30%]",
  "w-[35%]", "w-[40%]", "w-[45%]", "w-[50%]", "w-[55%]", "w-[60%]", "w-[65%]",
  "w-[70%]", "w-[75%]", "w-[80%]", "w-[85%]", "w-[90%]", "w-[95%]", "w-full",
] as const

export function spendTone(spent: number, limit: number) {
  if (spent >= limit) return "over" as const
  if (spent * 100 > limit * 80) return "warning" as const
  return "ok" as const
}

export function SpendBar({
  spent,
  limit,
  currency,
}: {
  spent: number
  limit: number
  currency: Currency
}) {
  // Integer math on minor units; the percentage is display only.
  const percent = limit > 0 ? Math.min(100, Math.floor((spent * 100) / limit)) : 0
  const tone = spendTone(spent, limit)
  const width = WIDTHS[Math.round(percent / 5)]

  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <p className="text-gray-900 dark:text-gray-50">
          <span className="font-medium tabular-nums">
            {formatMoney(spent, currency)}
          </span>{" "}
          <span className="text-gray-500">
            of {formatMoney(limit, currency)} spent
          </span>
        </p>
        <p
          className={cx(
            "tabular-nums",
            tone === "ok" && "text-gray-500",
            tone === "warning" && "font-medium text-amber-700 dark:text-amber-400",
            tone === "over" && "font-medium text-red-600 dark:text-red-400",
          )}
        >
          {percent}%
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Spend against limit"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${formatMoney(spent, currency)} of ${formatMoney(limit, currency)}, ${percent}%`}
        className="mt-2 h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-800"
      >
        <div
          className={cx(
            "h-full rounded-full",
            width,
            tone === "ok" && "bg-blue-500",
            tone === "warning" && "bg-amber-500",
            tone === "over" && "bg-red-500",
          )}
        />
      </div>
      {tone === "warning" && (
        <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">
          Over 80% of the limit is spent.
        </p>
      )}
      {tone === "over" && (
        <p className="mt-2 text-sm text-red-600 dark:text-red-400">
          The limit is fully spent. New charges will be declined.
        </p>
      )}
    </div>
  )
}
