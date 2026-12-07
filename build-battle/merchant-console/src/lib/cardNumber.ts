import { randomInt } from "node:crypto"

/**
 * Virtual card numbers. Server only: a number produced in the browser is a bug.
 * Masking and display constants live in `cardDisplay.ts`.
 *
 * Every number uses the 4242 test BIN and a valid Luhn check digit, so nothing
 * generated here can ever resemble a real card.
 */

export const TEST_BIN = "4242"
export const CARD_NUMBER_LENGTH = 16

/** The Luhn check digit that completes `partial` (digits only, no check digit). */
export function luhnCheckDigit(partial: string): number {
  if (!/^\d+$/.test(partial)) throw new Error("Luhn input must be digits")
  let sum = 0
  // Walking right to left, the digit next to the (future) check digit is doubled.
  for (let i = 0; i < partial.length; i++) {
    let digit = Number(partial[partial.length - 1 - i])
    if (i % 2 === 0) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
  }
  return (10 - (sum % 10)) % 10
}

/** True when `number` is all digits and its last digit is a valid Luhn check. */
export function isLuhnValid(number: string): boolean {
  if (!/^\d{2,}$/.test(number)) return false
  return luhnCheckDigit(number.slice(0, -1)) === Number(number.slice(-1))
}

/**
 * A fresh 16-digit 4242 number with a Luhn check digit.
 * `randomDigit` is injectable for tests; production uses a CSPRNG.
 */
export function generateCardNumber(
  randomDigit: () => number = () => randomInt(0, 10),
): string {
  let body = TEST_BIN
  while (body.length < CARD_NUMBER_LENGTH - 1) body += String(randomDigit())
  return body + String(luhnCheckDigit(body))
}
