/**
 * Client-safe card helpers. Number generation lives in `cardNumber.ts`, which
 * is server only; nothing here can produce a number.
 */

/** Upper bound on a spend limit, in minor units. */
export const MAX_SPEND_LIMIT = 5_000_000

/** The only way a card number is displayed after creation: `•••• 4242`. */
export function maskCardNumber(last4: string): string {
  return `•••• ${last4}`
}
