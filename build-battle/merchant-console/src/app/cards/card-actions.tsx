"use client"

import { Button } from "@/components/Button"
import { CardStatus } from "@/data/types"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"

/**
 * Freeze, unfreeze, and cancel without a full page reload. Only moves the
 * state machine allows are offered; the server enforces them regardless.
 */
export function CardActions({
  cardId,
  nickname,
  status,
}: {
  cardId: string
  nickname: string
  status: CardStatus
}) {
  const router = useRouter()
  const [pending, setPending] = useState<CardStatus | null>(null)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isRefreshing, startTransition] = useTransition()
  const busy = pending !== null || isRefreshing

  if (status === "cancelled") {
    return <span className="text-sm text-gray-500">No actions</span>
  }

  async function move(next: CardStatus) {
    setPending(next)
    setError(null)
    try {
      const response = await fetch(`/api/cards/${cardId}/status`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: next }),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        setError(body?.error ?? "The card could not be updated. Try again.")
        return
      }
      setConfirmingCancel(false)
      startTransition(() => router.refresh())
    } catch {
      setError("The console could not reach the server. Try again.")
    } finally {
      setPending(null)
    }
  }

  if (confirmingCancel) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-gray-900 dark:text-gray-50">
          Cancel <span className="font-medium">{nickname}</span>? This cannot be
          undone.
        </p>
        <div className="flex gap-2">
          <Button
            variant="destructive"
            className="py-1"
            isLoading={pending === "cancelled"}
            loadingText="Cancelling"
            disabled={busy}
            onClick={() => move("cancelled")}
          >
            Cancel card
          </Button>
          <Button
            variant="secondary"
            className="py-1"
            disabled={busy}
            // The safe choice takes focus, so Enter never cancels by accident.
            autoFocus
            onClick={() => setConfirmingCancel(false)}
          >
            Keep card
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        {status === "active" ? (
          <Button
            variant="secondary"
            className="py-1"
            isLoading={pending === "frozen"}
            loadingText="Freezing"
            disabled={busy}
            onClick={() => move("frozen")}
            aria-label={`Freeze ${nickname}`}
          >
            Freeze
          </Button>
        ) : (
          <Button
            variant="secondary"
            className="py-1"
            isLoading={pending === "active"}
            loadingText="Unfreezing"
            disabled={busy}
            onClick={() => move("active")}
            aria-label={`Unfreeze ${nickname}`}
          >
            Unfreeze
          </Button>
        )}
        <Button
          variant="ghost"
          className="py-1 text-red-600 dark:text-red-400"
          disabled={busy}
          onClick={() => {
            setError(null)
            setConfirmingCancel(true)
          }}
          aria-label={`Cancel ${nickname}`}
        >
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
