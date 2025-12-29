import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import { buildForecast, envelopeBurnDownDays } from '../lib/forecast.js'
import type { ForecastEnvelope, ForecastRecurring } from '../lib/forecast.js'

export const forecastRouter = Router()
forecastRouter.use(requireAuth)

const QuerySchema = z.object({
  horizon: z.coerce.number().int().refine((n): n is 30 | 60 | 90 => [30, 60, 90].includes(n), {
    message: 'horizon must be 30, 60, or 90',
  }).default(30),
})

forecastRouter.get('/', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const { horizon } = QuerySchema.parse(req.query)
    const db = getDb()

    const dbEnvelopes = db.prepare(`
      SELECT id, name, allocated_cents as allocatedCents, balance_cents as balanceCents, rollover
      FROM envelopes WHERE user_id = ?
    `).all(userId) as Array<{ id: string; name: string; allocatedCents: number; balanceCents: number; rollover: number }>

    const envelopes: ForecastEnvelope[] = dbEnvelopes.map((e) => ({
      id: e.id,
      name: e.name,
      allocatedCents: e.allocatedCents,
      rollover: Boolean(e.rollover),
    }))

    const currentBalancesCents: Record<string, number> = {}
    for (const e of dbEnvelopes) {
      currentBalancesCents[e.id] = e.balanceCents
    }

    const dbRecurring = db.prepare(`
      SELECT id, envelope_id as envelopeId, payee, amount_cents as amountCents,
             frequency, start_date as startDate, end_date as endDate
      FROM recurring_rules WHERE user_id = ?
    `).all(userId) as Array<{
      id: string; envelopeId: string; payee: string; amountCents: number
      frequency: string; startDate: string; endDate?: string
    }>

    const recurringItems: ForecastRecurring[] = dbRecurring.map((r) => ({
      id: r.id,
      envelopeId: r.envelopeId,
      payee: r.payee,
      amountCents: r.amountCents,
      rule: {
        frequency: r.frequency as ForecastRecurring['rule']['frequency'],
        startDate: r.startDate,
        endDate: r.endDate,
      },
    }))

    const summary = buildForecast({ envelopes, currentBalancesCents, recurringItems, horizonDays: horizon })

    // Compute monthly spend per envelope for burn-down
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    const fromStr = thirtyDaysAgo.toISOString().slice(0, 10)

    const spendRows = db.prepare(`
      SELECT envelope_id, SUM(amount_cents) as total
      FROM transactions
      WHERE user_id = ? AND date >= ? AND amount_cents < 0 AND envelope_id IS NOT NULL
      GROUP BY envelope_id
    `).all(userId, fromStr) as Array<{ envelope_id: string; total: number }>

    const monthlySpend = new Map(spendRows.map((r) => [r.envelope_id, Math.abs(r.total)]))

    const burnDowns = dbEnvelopes.map((e) => ({
      envelopeId: e.id,
      name: e.name,
      balanceCents: e.balanceCents,
      daysUntilEmpty: envelopeBurnDownDays(e.balanceCents, monthlySpend.get(e.id) ?? 0),
    }))

    res.json({ ...summary, burnDowns })
  } catch (err) {
    next(err)
  }
})
