"use client"

import { Button } from "@/components/Button"
import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/Drawer"
import { Input } from "@/components/Input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select"
import { Currency, MerchantCategory, PublicCard } from "@/data/types"
import { MAX_SPEND_LIMIT, maskCardNumber } from "@/lib/cardDisplay"
import { formatMoney, parseAmountToMinorUnits } from "@/lib/money"
import { Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useId, useState } from "react"

type Field = "nickname" | "merchantId" | "spendLimit" | "currency" | "category"

interface Issued {
  card: PublicCard
  /** Held only until the drawer closes. */
  number: string
}

const EMPTY = {
  nickname: "",
  merchantId: "",
  limit: "",
  currency: "" as Currency | "",
  category: "" as MerchantCategory | "",
}

/**
 * Issue a card. The full number arrives in the creation response, is shown on
 * the success view, and is dropped from state the moment the drawer closes.
 */
export function IssueCardDialog({
  merchants,
  currencies,
  categories,
}: {
  merchants: { id: string; name: string; currency: Currency }[]
  currencies: readonly Currency[]
  categories: { value: MerchantCategory; label: string }[]
}) {
  const router = useRouter()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [issued, setIssued] = useState<Issued | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState("")
  const [copied, setCopied] = useState(false)

  const merchant = merchants.find((m) => m.id === form.merchantId)

  /** Apply an edit and clear the error on the fields it touched. */
  function change(patch: Partial<typeof EMPTY>, ...touched: Field[]) {
    setForm((current) => ({ ...current, ...patch }))
    setErrors((current) => {
      const next = { ...current }
      for (const field of touched) delete next[field]
      return next
    })
  }

  function onOpenChange(next: boolean) {
    if (next) {
      // One key per attempt: a double click or a retry of the same submit
      // cannot issue a second card.
      setIdempotencyKey(crypto.randomUUID())
    } else {
      const hadCard = issued !== null
      setIssued(null) // drop the full number
      setForm(EMPTY)
      setErrors({})
      setFormError(null)
      setCopied(false)
      if (hadCard) router.refresh()
    }
    setOpen(next)
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setFormError(null)

    // Convert to minor units once, here at the boundary. The server validates again.
    // An unparseable amount is still sent (as null) so the server reports every
    // field at once; the client message for the amount is the more specific one.
    const spendLimit = parseAmountToMinorUnits(form.limit)
    const limitHint =
      spendLimit === null ? "Enter an amount like 250 or 250.00." : null

    setSubmitting(true)
    try {
      const response = await fetch("/api/cards", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": idempotencyKey,
        },
        body: JSON.stringify({
          nickname: form.nickname,
          merchantId: form.merchantId,
          spendLimit,
          currency: form.currency,
          category: form.category,
        }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        const fields = { ...(body?.fields ?? {}) }
        if (limitHint) fields.spendLimit = limitHint
        setErrors(fields)
        setFormError(body?.error ?? "The card could not be issued. Try again.")
        return
      }
      setErrors({})
      setIssued({ card: body.card, number: body.number })
    } catch {
      setFormError("The console could not reach the server. Try again.")
    } finally {
      setSubmitting(false)
    }
  }

  const fieldId = (field: Field) => `${id}-${field}`
  const errorId = (field: Field) => `${id}-${field}-error`
  const describedBy = (field: Field, hint?: string) =>
    [hint, errors[field] ? errorId(field) : null].filter(Boolean).join(" ") ||
    undefined

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerTrigger asChild>
        <Button className="w-full gap-2 py-1.5 sm:w-fit">
          <Plus className="-ml-0.5 size-4 shrink-0" aria-hidden="true" />
          Issue card
        </Button>
      </DrawerTrigger>
      <DrawerContent className="sm:max-w-md">
        {issued ? (
          <>
            <DrawerHeader>
              <DrawerTitle>Card issued</DrawerTitle>
              <DrawerDescription>
                Copy the number now. It will not be shown again. After you
                close this, the card shows as{" "}
                {maskCardNumber(issued.card.last4)}.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerBody className="space-y-4">
              <div className="rounded-md border border-gray-200 p-4 dark:border-gray-800">
                <p className="text-sm text-gray-500">{issued.card.nickname}</p>
                <p
                  className="mt-2 font-mono text-xl tracking-wider text-gray-900 tabular-nums dark:text-gray-50"
                  aria-label={`Card number ${issued.number.split("").join(" ")}`}
                >
                  {issued.number.match(/.{1,4}/g)?.join(" ")}
                </p>
                <p className="mt-2 text-sm text-gray-500">
                  Limit {formatMoney(issued.card.spendLimit, issued.card.currency)}{" "}
                  {issued.card.currency}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  variant="secondary"
                  className="py-1.5"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(issued.number)
                      setCopied(true)
                    } catch {
                      setCopied(false)
                    }
                  }}
                >
                  Copy number
                </Button>
                <p role="status" className="text-sm text-gray-500">
                  {copied ? "Copied to clipboard." : ""}
                </p>
              </div>
            </DrawerBody>
            <DrawerFooter>
              <DrawerClose asChild>
                <Button className="w-full sm:w-fit">Done</Button>
              </DrawerClose>
            </DrawerFooter>
          </>
        ) : (
          <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col">
            <DrawerHeader>
              <DrawerTitle>Issue a virtual card</DrawerTitle>
              <DrawerDescription>
                Single-merchant, virtual, with a spend limit from the moment it
                exists.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerBody className="space-y-5">
              <FieldShell
                label="Nickname"
                htmlFor={fieldId("nickname")}
                error={errors.nickname}
                errorId={errorId("nickname")}
              >
                <Input
                  id={fieldId("nickname")}
                  name="nickname"
                  maxLength={40}
                  placeholder="e.g. Figma seats"
                  value={form.nickname}
                  hasError={Boolean(errors.nickname)}
                  aria-invalid={Boolean(errors.nickname)}
                  aria-describedby={describedBy("nickname")}
                  onChange={(e) => change({ nickname: e.target.value }, "nickname")}
                />
              </FieldShell>

              <FieldShell
                label="Merchant"
                htmlFor={fieldId("merchantId")}
                error={errors.merchantId}
                errorId={errorId("merchantId")}
              >
                <Select
                  value={form.merchantId}
                  onValueChange={(value) => {
                    const next = merchants.find((m) => m.id === value)
                    // Default the currency to what the merchant settles in.
                    change(
                      {
                        merchantId: value,
                        currency: next?.currency ?? form.currency,
                      },
                      "merchantId",
                      "currency",
                    )
                  }}
                >
                  <SelectTrigger
                    id={fieldId("merchantId")}
                    hasError={Boolean(errors.merchantId)}
                    aria-invalid={Boolean(errors.merchantId)}
                    aria-describedby={describedBy("merchantId")}
                  >
                    <SelectValue placeholder="Choose a merchant" />
                  </SelectTrigger>
                  <SelectContent>
                    {merchants.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldShell>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-[2fr_1fr]">
                <FieldShell
                  label="Spend limit"
                  htmlFor={fieldId("spendLimit")}
                  error={errors.spendLimit}
                  errorId={errorId("spendLimit")}
                  hint={`Up to ${formatMoney(MAX_SPEND_LIMIT, form.currency || "USD")}.`}
                  hintId={`${id}-limit-hint`}
                >
                  <Input
                    id={fieldId("spendLimit")}
                    name="spendLimit"
                    inputMode="decimal"
                    placeholder="250.00"
                    value={form.limit}
                    hasError={Boolean(errors.spendLimit)}
                    aria-invalid={Boolean(errors.spendLimit)}
                    aria-describedby={describedBy("spendLimit", `${id}-limit-hint`)}
                    onChange={(e) => change({ limit: e.target.value }, "spendLimit")}
                  />
                </FieldShell>

                <FieldShell
                  label="Currency"
                  htmlFor={fieldId("currency")}
                  error={errors.currency}
                  errorId={errorId("currency")}
                >
                  <Select
                    value={form.currency}
                    onValueChange={(value) =>
                      change({ currency: value as Currency }, "currency")
                    }
                  >
                    <SelectTrigger
                      id={fieldId("currency")}
                      hasError={Boolean(errors.currency)}
                      aria-invalid={Boolean(errors.currency)}
                      aria-describedby={describedBy("currency")}
                    >
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {currencies.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FieldShell>
              </div>
              {merchant && form.currency && merchant.currency !== form.currency && (
                <p className="-mt-2 text-sm text-amber-700 dark:text-amber-400">
                  {merchant.name} settles in {merchant.currency}. A{" "}
                  {form.currency} card will be rejected.
                </p>
              )}

              <FieldShell
                label="Merchant category lock"
                htmlFor={fieldId("category")}
                error={errors.category}
                errorId={errorId("category")}
                hint="The card only works at merchants in this category."
                hintId={`${id}-category-hint`}
              >
                <Select
                  value={form.category}
                  onValueChange={(value) =>
                    change({ category: value as MerchantCategory }, "category")
                  }
                >
                  <SelectTrigger
                    id={fieldId("category")}
                    hasError={Boolean(errors.category)}
                    aria-invalid={Boolean(errors.category)}
                    aria-describedby={describedBy("category", `${id}-category-hint`)}
                  >
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldShell>

              {formError && (
                <p
                  role="alert"
                  className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-400/10 dark:text-red-400"
                >
                  {formError}
                </p>
              )}
            </DrawerBody>
            <DrawerFooter>
              <DrawerClose asChild>
                <Button
                  type="button"
                  variant="secondary"
                  className="mt-2 w-full sm:mt-0 sm:w-fit"
                >
                  Cancel
                </Button>
              </DrawerClose>
              <Button
                type="submit"
                className="w-full sm:w-fit"
                isLoading={submitting}
                loadingText="Issuing"
              >
                Issue card
              </Button>
            </DrawerFooter>
          </form>
        )}
      </DrawerContent>
    </Drawer>
  )
}

function FieldShell({
  label,
  htmlFor,
  error,
  errorId,
  hint,
  hintId,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  errorId: string
  hint?: string
  hintId?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="text-sm font-medium text-gray-900 dark:text-gray-50"
      >
        {label}
      </label>
      <div className="mt-2">{children}</div>
      {hint && (
        <p id={hintId} className="mt-1 text-sm text-gray-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
