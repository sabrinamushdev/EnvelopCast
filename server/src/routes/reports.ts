import { Router } from 'express'
import { z } from 'zod'
import { getDb } from '../db/index.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'

export const reportsRouter = Router()
reportsRouter.use(requireAuth)

const PeriodSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

// Spending by envelope over a date range
reportsRouter.get('/spending', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const { from, to } = PeriodSchema.parse(req.query)
    const db = getDb()

    const rows = db.prepare(`
      SELECT
        e.id as envelopeId,
        e.name as envelopeName,
        e.allocated_cents as allocatedCents,
        SUM(CASE WHEN t.amount_cents < 0 THEN ABS(t.amount_cents) ELSE 0 END) as spentCents,
        COUNT(t.id) as transactionCount
      FROM envelopes e
      LEFT JOIN transactions t ON t.envelope_id = e.id AND t.date BETWEEN ? AND ?
      WHERE e.user_id = ?
      GROUP BY e.id
      ORDER BY spentCents DESC
    `).all(from, to, userId)

    res.json(rows)
  } catch (err) {
    next(err)
  }
})

// Monthly spending trend grouped by month
reportsRouter.get('/trends', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const { from, to } = PeriodSchema.parse(req.query)
    const db = getDb()

    const rows = db.prepare(`
      SELECT
        strftime('%Y-%m', t.date) as month,
        e.id as envelopeId,
        e.name as envelopeName,
        SUM(CASE WHEN t.amount_cents < 0 THEN ABS(t.amount_cents) ELSE 0 END) as spentCents,
        SUM(CASE WHEN t.amount_cents > 0 THEN t.amount_cents ELSE 0 END) as incomeCents
      FROM transactions t
      JOIN envelopes e ON e.id = t.envelope_id
      WHERE t.user_id = ? AND t.date BETWEEN ? AND ?
      GROUP BY month, e.id
      ORDER BY month, e.name
    `).all(userId, from, to)

    res.json(rows)
  } catch (err) {
    next(err)
  }
})

// Budget vs actual: allocated vs spent per envelope for a month
reportsRouter.get('/budget-vs-actual', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const { month } = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }).parse(req.query)
    const db = getDb()

    const from = `${month}-01`
    // Last day of month via SQLite
    const to = `${month}-31`

    const rows = db.prepare(`
      SELECT
        e.id as envelopeId,
        e.name as envelopeName,
        COALESCE(a.amount_cents, e.allocated_cents) as budgetedCents,
        SUM(CASE WHEN t.amount_cents < 0 THEN ABS(t.amount_cents) ELSE 0 END) as spentCents
      FROM envelopes e
      LEFT JOIN allocations a ON a.envelope_id = e.id AND a.month = ?
      LEFT JOIN transactions t ON t.envelope_id = e.id AND t.date BETWEEN ? AND ?
      WHERE e.user_id = ?
      GROUP BY e.id
      ORDER BY e.name
    `).all(month, from, to, userId)

    res.json(rows)
  } catch (err) {
    next(err)
  }
})
