import { describe, it, expect } from 'vitest'
import { expandOccurrences, occurrences } from './recurrence.js'

const rule = (frequency: 'monthly' | 'weekly' | 'biweekly' | 'daily' | 'yearly', startDate: string) => ({
  frequency,
  startDate,
})

// Use local dates (via toLocaleDateString('sv') which gives YYYY-MM-DD) to avoid
// UTC-vs-local timezone issues when comparing date strings.
function localDate(year: number, month: number, day: number): Date {
  return new Date(year, month - 1, day, 12, 0, 0)
}

function toDateStr(d: Date): string {
  return d.toLocaleDateString('sv') // YYYY-MM-DD in local time
}

describe('expandOccurrences', () => {
  it('expands monthly rule within window', () => {
    const dates = expandOccurrences(rule('monthly', '2025-01-15'), localDate(2025, 1, 1), localDate(2025, 4, 1))
    expect(dates.map(toDateStr)).toEqual([
      '2025-01-15', '2025-02-15', '2025-03-15',
    ])
  })

  it('expands weekly rule', () => {
    const dates = expandOccurrences(rule('weekly', '2025-01-01'), localDate(2025, 1, 1), localDate(2025, 1, 22))
    expect(dates.map(toDateStr)).toEqual([
      '2025-01-01', '2025-01-08', '2025-01-15', '2025-01-22',
    ])
  })

  it('expands biweekly rule', () => {
    const dates = expandOccurrences(rule('biweekly', '2025-01-01'), localDate(2025, 1, 1), localDate(2025, 1, 29))
    expect(dates.map(toDateStr)).toEqual([
      '2025-01-01', '2025-01-15', '2025-01-29',
    ])
  })

  it('returns empty when start is after window', () => {
    const dates = expandOccurrences(rule('monthly', '2026-01-01'), localDate(2025, 1, 1), localDate(2025, 12, 31))
    expect(dates).toHaveLength(0)
  })

  it('fast-forwards to first occurrence on or after from', () => {
    const dates = expandOccurrences(rule('monthly', '2024-01-15'), localDate(2025, 3, 1), localDate(2025, 5, 1))
    expect(dates.map(toDateStr)).toEqual(['2025-03-15', '2025-04-15'])
  })

  it('respects endDate (exclusive)', () => {
    const dates = expandOccurrences(
      { frequency: 'monthly', startDate: '2025-01-01', endDate: '2025-03-01' },
      localDate(2025, 1, 1),
      localDate(2025, 6, 1),
    )
    expect(dates.map(toDateStr)).toEqual(['2025-01-01', '2025-02-01'])
  })

  it('is lazy — generator yields on demand', () => {
    const gen = occurrences(rule('daily', '2025-01-01'), localDate(2025, 1, 1), localDate(2025, 12, 31))
    const first = gen.next().value
    expect(first && toDateStr(first)).toBe('2025-01-01')
    const second = gen.next().value
    expect(second && toDateStr(second)).toBe('2025-01-02')
  })
})
