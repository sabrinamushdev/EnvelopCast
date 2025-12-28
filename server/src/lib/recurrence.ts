import { addDays, addWeeks, addMonths, addYears, isBefore, isEqual } from 'date-fns'

export type Frequency = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly'

export interface RecurringRule {
  frequency: Frequency
  startDate: string // ISO date
  endDate?: string  // ISO date, open-ended if absent
}

function advance(date: Date, frequency: Frequency): Date {
  switch (frequency) {
    case 'daily':    return addDays(date, 1)
    case 'weekly':   return addWeeks(date, 1)
    case 'biweekly': return addWeeks(date, 2)
    case 'monthly':  return addMonths(date, 1)
    case 'yearly':   return addYears(date, 1)
  }
}

// Generator that yields every occurrence date between [from, to] inclusive.
// Callers pull exactly what they need without expanding the full series.
// Parse a 'yyyy-MM-dd' string as local noon to avoid timezone boundary crossings.
// Using T00:00:00 would shift to "previous day" in UTC- timezones.
function parseLocalDate(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00`)
}

export function* occurrences(rule: RecurringRule, from: Date, to: Date): Generator<Date> {
  // Normalize from/to to local noon for consistent comparisons
  const fromNoon = parseLocalDate(from.toISOString().slice(0, 10))
  const toNoon = parseLocalDate(to.toISOString().slice(0, 10))
  const ruleEnd = rule.endDate ? parseLocalDate(rule.endDate) : null

  let cursor = parseLocalDate(rule.startDate)

  // Fast-forward to the first occurrence on or after `from`
  while (isBefore(cursor, fromNoon)) {
    cursor = advance(cursor, rule.frequency)
  }

  while (isBefore(cursor, toNoon) || isEqual(cursor, toNoon)) {
    if (ruleEnd && (isBefore(ruleEnd, cursor) || isEqual(ruleEnd, cursor))) break
    yield new Date(cursor)
    cursor = advance(cursor, rule.frequency)
  }
}

// Expand occurrences into an array — convenience wrapper for non-streaming callers.
export function expandOccurrences(rule: RecurringRule, from: Date, to: Date): Date[] {
  return [...occurrences(rule, from, to)]
}
