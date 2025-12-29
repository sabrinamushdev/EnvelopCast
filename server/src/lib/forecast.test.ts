import { describe, it, expect } from 'vitest'
import { buildForecast, envelopeBurnDownDays } from './forecast.js'
import type { ForecastInput } from './forecast.js'

// Local date string to match buildForecast's own `today` (setHours(0,0,0,0) local time)
const todayStr = new Date().toLocaleDateString('sv') // 'sv' locale gives 'YYYY-MM-DD'

function input(overrides: Partial<ForecastInput> = {}): ForecastInput {
  return {
    envelopes: [{ id: 'env1', name: 'Groceries', allocatedCents: 50000, rollover: true }],
    currentBalancesCents: { env1: 50000 },
    recurringItems: [],
    horizonDays: 30,
    ...overrides,
  }
}

describe('buildForecast', () => {
  it('produces one day entry per horizon day', () => {
    const result = buildForecast(input())
    expect(result.days).toHaveLength(31) // today through today+30 inclusive
  })

  it('starts with correct balance on day one', () => {
    const result = buildForecast(input())
    expect(result.days[0].envelopeBalancesCents['env1']).toBe(50000)
  })

  it('applies a monthly recurring expense', () => {
    const result = buildForecast(input({
      recurringItems: [{
        id: 'r1',
        envelopeId: 'env1',
        payee: 'Whole Foods',
        amountCents: -10000,
        rule: { frequency: 'monthly', startDate: todayStr },
      }],
    }))
    // First day: expense applied (monthly rule fires on day 0)
    expect(result.days[0].envelopeBalancesCents['env1']).toBe(40000)
    // Monthly rule fires 1-2 times in a 30-day inclusive window (day 0 and possibly day 30)
    expect(result.totalExpenseCents).toBeGreaterThanOrEqual(10000)
  })

  it('applies a weekly recurring income', () => {
    const result = buildForecast(input({
      recurringItems: [{
        id: 'r1',
        envelopeId: 'env1',
        payee: 'Paycheck',
        amountCents: 200000,
        rule: { frequency: 'weekly', startDate: todayStr },
      }],
    }))
    // 30-day window has 4 or 5 weekly occurrences
    expect(result.totalIncomeCents).toBeGreaterThanOrEqual(4 * 200000)
    expect(result.totalIncomeCents).toBeLessThanOrEqual(5 * 200000)
  })

  it('safe-to-spend is at least zero', () => {
    const result = buildForecast(input({
      recurringItems: [{
        id: 'r1',
        envelopeId: 'env1',
        payee: 'Huge bill',
        amountCents: -999999999,
        rule: { frequency: 'daily', startDate: todayStr },
      }],
    }))
    expect(result.safeToSpendCents).toBeGreaterThanOrEqual(0)
  })

  it('tracks lowest balance across the window', () => {
    const result = buildForecast(input({
      recurringItems: [{
        id: 'r1',
        envelopeId: 'env1',
        payee: 'Expense',
        amountCents: -1000,
        rule: { frequency: 'daily', startDate: todayStr },
      }],
    }))
    // Balance decreases each day — lowest should be at day 30
    const last = result.days[result.days.length - 1]
    expect(result.lowestBalanceCents).toBe(last.totalBalanceCents)
  })
})

describe('envelopeBurnDownDays', () => {
  it('computes days until balance hits zero', () => {
    // $500 balance, $100/month spend → daily burn $100/30 ≈ 3.33/day → 150 days
    expect(envelopeBurnDownDays(50000, 10000)).toBe(150)
  })

  it('returns null when monthly spend is zero', () => {
    expect(envelopeBurnDownDays(50000, 0)).toBeNull()
  })

  it('returns zero when balance is already zero', () => {
    expect(envelopeBurnDownDays(0, 10000)).toBe(0)
  })
})
