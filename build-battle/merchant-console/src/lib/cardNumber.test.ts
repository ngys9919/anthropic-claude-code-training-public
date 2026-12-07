import { describe, expect, it } from "vitest"
import {
  generateCardNumber,
  isLuhnValid,
  luhnCheckDigit,
} from "./cardNumber"
import { maskCardNumber } from "./cardDisplay"

describe("luhnCheckDigit", () => {
  it("completes the canonical 4242 test number", () => {
    expect(luhnCheckDigit("424242424242424")).toBe(2)
  })

  it("matches the textbook example", () => {
    // 7992739871 → check digit 3
    expect(luhnCheckDigit("7992739871")).toBe(3)
  })

  it("rejects non-digit input", () => {
    expect(() => luhnCheckDigit("4242-4242")).toThrow()
  })
})

describe("isLuhnValid", () => {
  it("accepts valid numbers", () => {
    expect(isLuhnValid("4242424242424242")).toBe(true)
    expect(isLuhnValid("79927398713")).toBe(true)
  })

  it("rejects a wrong check digit and non-digits", () => {
    expect(isLuhnValid("4242424242424241")).toBe(false)
    expect(isLuhnValid("4242 4242 4242 4242")).toBe(false)
    expect(isLuhnValid("")).toBe(false)
  })
})

describe("generateCardNumber", () => {
  it("always produces a 16-digit, 4242-prefixed, Luhn-valid number", () => {
    for (let i = 0; i < 1000; i++) {
      const number = generateCardNumber()
      expect(number).toMatch(/^4242\d{12}$/)
      expect(isLuhnValid(number)).toBe(true)
    }
  })

  it("uses the injected digit source for the body", () => {
    // 8 + 2 + 8 + 2 = 20, so the check digit is 0.
    expect(generateCardNumber(() => 0)).toBe("4242000000000000")
    expect(generateCardNumber(() => 1)).toMatch(/^424211111111111\d$/)
  })
})

describe("maskCardNumber", () => {
  it("shows only the last four", () => {
    expect(maskCardNumber("4242")).toBe("•••• 4242")
  })
})
