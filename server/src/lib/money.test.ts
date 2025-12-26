import { describe, it, expect } from 'vitest'
import { toCents, fromCents, addCents, subtractCents, scaleCents, parseDollarString } from './money.js'

describe('toCents', () => {
  it('converts whole dollars', () => expect(toCents(10)).toBe(1000))
  it('converts fractional dollars rounding correctly', () => {
    expect(toCents(0.1 + 0.2)).toBe(30) // would be 30.000000000000004 without rounding
  })
  it('handles negative amounts', () => expect(toCents(-5.99)).toBe(-599))
})

describe('fromCents', () => {
  it('converts back to dollars', () => expect(fromCents(1099)).toBe(10.99))
  it('round-trips through toCents', () => {
    const original = 49.99
    expect(fromCents(toCents(original))).toBe(original)
  })
})

describe('addCents', () => {
  it('sums multiple amounts', () => expect(addCents(100, 200, 300)).toBe(600))
  it('handles empty list', () => expect(addCents()).toBe(0))
  it('handles negative amounts', () => expect(addCents(500, -200)).toBe(300))
})

describe('subtractCents', () => {
  it('subtracts', () => expect(subtractCents(1000, 350)).toBe(650))
  it('can go negative', () => expect(subtractCents(100, 200)).toBe(-100))
})

describe('scaleCents', () => {
  it('multiplies and rounds', () => expect(scaleCents(100, 1.5)).toBe(150))
  it('rounds fractional results', () => expect(scaleCents(100, 0.333)).toBe(33))
})

describe('parseDollarString', () => {
  it('parses plain numbers', () => expect(parseDollarString('10.50')).toBe(1050))
  it('strips dollar signs and commas', () => expect(parseDollarString('$1,234.56')).toBe(123456))
  it('handles negative strings', () => expect(parseDollarString('-50.00')).toBe(-5000))
  it('throws on non-numeric input', () => {
    expect(() => parseDollarString('abc')).toThrow()
  })
})
