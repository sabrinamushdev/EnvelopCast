import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { getDb } from '../db/index.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'

export const rulesRouter = Router()
rulesRouter.use(requireAuth)

const RuleSchema = z.object({
  envelopeId: z.string().uuid(),
  payeePattern: z.string().optional(),
  minAmountCents: z.number().int().optional(),
  maxAmountCents: z.number().int().optional(),
  priority: z.number().int().default(0),
})

const RecurringSchema = z.object({
  envelopeId: z.string().uuid(),
  payee: z.string().min(1),
  amountCents: z.number().int(),
  frequency: z.enum(['daily', 'weekly', 'biweekly', 'monthly', 'yearly']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})

rulesRouter.get('/category', (req, res) => {
  const { userId } = req as unknown as AuthenticatedRequest
  const db = getDb()
  const rules = db.prepare('SELECT * FROM category_rules WHERE user_id = ? ORDER BY priority DESC').all(userId)
  res.json(rules)
})

rulesRouter.post('/category', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const body = RuleSchema.parse(req.body)
    const db = getDb()

    const envelope = db.prepare('SELECT id FROM envelopes WHERE id = ? AND user_id = ?').get(body.envelopeId, userId)
    if (!envelope) throw new AppError(404, 'Envelope not found')

    const id = randomUUID()
    db.prepare(`
      INSERT INTO category_rules (id, user_id, envelope_id, payee_pattern, min_amount_cents, max_amount_cents, priority)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, body.envelopeId, body.payeePattern ?? null, body.minAmountCents ?? null, body.maxAmountCents ?? null, body.priority)

    res.status(201).json({ id, ...body })
  } catch (err) {
    next(err)
  }
})

rulesRouter.delete('/category/:id', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const db = getDb()
    const result = db.prepare('DELETE FROM category_rules WHERE id = ? AND user_id = ?').run(req.params['id'], userId)
    if (result.changes === 0) throw new AppError(404, 'Rule not found')
    res.status(204).send()
  } catch (err) {
    next(err)
  }
})

rulesRouter.get('/recurring', (req, res) => {
  const { userId } = req as unknown as AuthenticatedRequest
  const db = getDb()
  const rules = db.prepare('SELECT * FROM recurring_rules WHERE user_id = ? ORDER BY payee').all(userId)
  res.json(rules)
})

rulesRouter.post('/recurring', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const body = RecurringSchema.parse(req.body)
    const db = getDb()

    const envelope = db.prepare('SELECT id FROM envelopes WHERE id = ? AND user_id = ?').get(body.envelopeId, userId)
    if (!envelope) throw new AppError(404, 'Envelope not found')

    const id = randomUUID()
    db.prepare(`
      INSERT INTO recurring_rules (id, user_id, envelope_id, payee, amount_cents, frequency, start_date, end_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, body.envelopeId, body.payee, body.amountCents, body.frequency, body.startDate, body.endDate ?? null)

    res.status(201).json({ id, ...body })
  } catch (err) {
    next(err)
  }
})

rulesRouter.delete('/recurring/:id', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const db = getDb()
    const result = db.prepare('DELETE FROM recurring_rules WHERE id = ? AND user_id = ?').run(req.params['id'], userId)
    if (result.changes === 0) throw new AppError(404, 'Rule not found')
    res.status(204).send()
  } catch (err) {
    next(err)
  }
})
