import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { getDb } from '../db/index.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'

export const envelopesRouter = Router()
envelopesRouter.use(requireAuth)

const EnvelopeSchema = z.object({
  name: z.string().min(1).max(100),
  allocatedCents: z.number().int().min(0).default(0),
  rollover: z.boolean().default(true),
})

const AllocateSchema = z.object({
  envelopeId: z.string().uuid(),
  amountCents: z.number().int(),
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Month must be yyyy-MM'),
})

envelopesRouter.get('/', (req, res) => {
  const { userId } = req as unknown as AuthenticatedRequest
  const db = getDb()
  const envelopes = db.prepare('SELECT * FROM envelopes WHERE user_id = ? ORDER BY name').all(userId)
  res.json(envelopes)
})

envelopesRouter.post('/', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const body = EnvelopeSchema.parse(req.body)
    const db = getDb()
    const id = randomUUID()

    db.prepare(`
      INSERT INTO envelopes (id, user_id, name, allocated_cents, rollover)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, userId, body.name, body.allocatedCents, body.rollover ? 1 : 0)

    res.status(201).json({ id, ...body })
  } catch (err) {
    next(err)
  }
})

envelopesRouter.patch('/:id', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const db = getDb()

    const envelope = db.prepare('SELECT id FROM envelopes WHERE id = ? AND user_id = ?').get(req.params['id'], userId)
    if (!envelope) throw new AppError(404, 'Envelope not found')

    const body = EnvelopeSchema.partial().parse(req.body)
    const sets: string[] = []
    const values: unknown[] = []

    if (body.name !== undefined) { sets.push('name = ?'); values.push(body.name) }
    if (body.allocatedCents !== undefined) { sets.push('allocated_cents = ?'); values.push(body.allocatedCents) }
    if (body.rollover !== undefined) { sets.push('rollover = ?'); values.push(body.rollover ? 1 : 0) }

    if (sets.length) {
      values.push(req.params['id'], userId)
      db.prepare(`UPDATE envelopes SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).run(...values)
    }

    res.json(db.prepare('SELECT * FROM envelopes WHERE id = ?').get(req.params['id']))
  } catch (err) {
    next(err)
  }
})

envelopesRouter.delete('/:id', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const db = getDb()
    const result = db.prepare('DELETE FROM envelopes WHERE id = ? AND user_id = ?').run(req.params['id'], userId)
    if (result.changes === 0) throw new AppError(404, 'Envelope not found')
    res.status(204).send()
  } catch (err) {
    next(err)
  }
})

// Allocate income to an envelope for a given month
envelopesRouter.post('/allocate', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const { envelopeId, amountCents, month } = AllocateSchema.parse(req.body)
    const db = getDb()

    const envelope = db.prepare('SELECT id FROM envelopes WHERE id = ? AND user_id = ?').get(envelopeId, userId)
    if (!envelope) throw new AppError(404, 'Envelope not found')

    const id = randomUUID()
    db.prepare(`
      INSERT INTO allocations (id, user_id, envelope_id, amount_cents, month)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, envelope_id, month) DO UPDATE SET amount_cents = excluded.amount_cents
    `).run(id, userId, envelopeId, amountCents, month)

    // Update the envelope's running balance
    db.prepare(`
      UPDATE envelopes SET balance_cents = balance_cents + ? WHERE id = ? AND user_id = ?
    `).run(amountCents, envelopeId, userId)

    res.status(201).json({ envelopeId, amountCents, month })
  } catch (err) {
    next(err)
  }
})
