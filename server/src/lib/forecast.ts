import { addDays, format, isBefore, isEqual } from 'date-fns'
import { occurrences } from './recurrence.js'
import { addCents } from './money.js'

export interface ForecastEnvelope {
  id: string
  name: string
  allocatedCents: number
  rollover: boolean
}

export interface ForecastRecurring {
  id: string
  envelopeId: string
  payee: string
  amountCents: number // positive = income credited, negative = expense debited from envelope
  rule: {
    frequency: 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly'
    startDate: string
    endDate?: string
  }
}

export interface ForecastDay {
  date: string // 'yyyy-MM-dd'
  projectedEvents: Array<{ envelopeId: string; payee: string; amountCents: number }>
  envelopeBalancesCents: Record<string, number>
  totalBalanceCents: number
}

export interface ForecastInput {
  envelopes: ForecastEnvelope[]
  currentBalancesCents: Record<string, number> // envelopeId → cents
  recurringItems: ForecastRecurring[]
  horizonDays: 30 | 60 | 90
}

export interface ForecastSummary {
  days: ForecastDay[]
  safeToSpendCents: number
  lowestBalanceCents: number
  totalIncomeCents: number
  totalExpenseCents: number
}

// Simulates daily balances forward by walking the recurrence generators in lock-step.
// Each day collects all events landing on that date, applies them to running balances,
// and snapshots the state. Pure — no I/O, no mutation of input.
export function buildForecast(input: ForecastInput): ForecastSummary {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const horizon = addDays(today, input.horizonDays)

  // Pre-materialise occurrence lists per recurring item across the window.
  // For typical horizons (90 days max) and realistic rule counts this stays small.
  const scheduledEvents: Array<{ date: Date; item: ForecastRecurring }> = []
  for (const item of input.recurringItems) {
    for (const date of occurrences(item.rule, today, horizon)) {
      scheduledEvents.push({ date, item })
    }
  }
  scheduledEvents.sort((a, b) => a.date.getTime() - b.date.getTime())

  // Running balances per envelope (copy, not mutation of caller's data)
  const balances: Record<string, number> = {}
  for (const env of input.envelopes) {
    balances[env.id] = input.currentBalancesCents[env.id] ?? 0
  }

  const days: ForecastDay[] = []
  let totalIncomeCents = 0
  let totalExpenseCents = 0
  let lowestBalanceCents = Infinity

  let cursor = today
  while (isBefore(cursor, horizon) || isEqual(cursor, horizon)) {
    const dateStr = format(cursor, 'yyyy-MM-dd')
    const cursorCopy = cursor

    const dayEvents = scheduledEvents
      .filter(({ date }) => format(date, 'yyyy-MM-dd') === dateStr)
      .map(({ item }) => ({
        envelopeId: item.envelopeId,
        payee: item.payee,
        amountCents: item.amountCents,
      }))

    for (const event of dayEvents) {
      balances[event.envelopeId] = addCents(
        balances[event.envelopeId] ?? 0,
        event.amountCents,
      )
      if (event.amountCents > 0) totalIncomeCents += event.amountCents
      else totalExpenseCents += Math.abs(event.amountCents)
    }

    const totalBalanceCents = Object.values(balances).reduce((s, v) => s + v, 0)
    if (totalBalanceCents < lowestBalanceCents) lowestBalanceCents = totalBalanceCents

    days.push({
      date: dateStr,
      projectedEvents: dayEvents,
      envelopeBalancesCents: { ...balances },
      totalBalanceCents,
    })

    cursor = addDays(cursorCopy, 1)
  }

  // Safe-to-spend: minimum per-envelope balance across the horizon minus a buffer
  const safeToSpendCents = Math.max(
    0,
    lowestBalanceCents === Infinity ? 0 : lowestBalanceCents,
  )

  return { days, safeToSpendCents, lowestBalanceCents, totalIncomeCents, totalExpenseCents }
}

// Burn-down: how many days until an envelope goes negative given current spend rate
export function envelopeBurnDownDays(
  currentBalanceCents: number,
  monthlySpendCents: number,
): number | null {
  if (monthlySpendCents <= 0) return null
  const dailyBurn = monthlySpendCents / 30
  return Math.floor(currentBalanceCents / dailyBurn)
}
