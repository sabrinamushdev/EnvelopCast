import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { getDb } from '../db/index.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'

export const transactionsRouter = Router()
transactionsRouter.use(requireAuth)

const TransactionSchema = z.object({
  accountId: z.string().uuid(),
  envelopeId: z.string().uuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payee: z.string().min(1),
  amountCents: z.number().int(),
  memo: z.string().optional(),
})

const QuerySchema = z.object({
  accountId: z.string().uuid().optional(),
  envelopeId: z.string().uuid().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  uncategorized: z.coerce.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
})

transactionsRouter.get('/', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const q = QuerySchema.parse(req.query)
    const db = getDb()

    const conditions: string[] = ['t.user_id = ?']
    const values: unknown[] = [userId]

    if (q.accountId) { conditions.push('t.account_id = ?'); values.push(q.accountId) }
    if (q.envelopeId) { conditions.push('t.envelope_id = ?'); values.push(q.envelopeId) }
    if (q.from) { conditions.push('t.date >= ?'); values.push(q.from) }
    if (q.to) { conditions.push('t.date <= ?'); values.push(q.to) }
    if (q.uncategorized) { conditions.push("t.categorization = 'uncategorized'") }

    const where = conditions.join(' AND ')
    values.push(q.limit, q.offset)

    const rows = db.prepare(`
      SELECT t.*, e.name as envelope_name
      FROM transactions t
      LEFT JOIN envelopes e ON e.id = t.envelope_id
      WHERE ${where}
      ORDER BY t.date DESC, t.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...values)

    const total = (db.prepare(`SELECT COUNT(*) as n FROM transactions t WHERE ${where.replace(/ LIMIT \? OFFSET \?/, '')}`).get(...values.slice(0, -2)) as { n: number }).n

    res.json({ rows, total, limit: q.limit, offset: q.offset })
  } catch (err) {
    next(err)
  }
})

transactionsRouter.post('/', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const body = TransactionSchema.parse(req.body)
    const db = getDb()

    const account = db.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?').get(body.accountId, userId)
    if (!account) throw new AppError(404, 'Account not found')

    const id = randomUUID()
    db.prepare(`
      INSERT INTO transactions (id, user_id, account_id, envelope_id, date, payee, amount_cents, memo, categorization)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, body.accountId, body.envelopeId ?? null, body.date, body.payee, body.amountCents, body.memo ?? null, body.envelopeId ? 'manual' : 'uncategorized')

    if (body.envelopeId) {
      db.prepare('UPDATE envelopes SET balance_cents = balance_cents + ? WHERE id = ? AND user_id = ?')
        .run(body.amountCents, body.envelopeId, userId)
    }

    res.status(201).json({ id, ...body })
  } catch (err) {
    next(err)
  }
})

// Assign an envelope to an existing transaction (categorize it)
transactionsRouter.patch('/:id/categorize', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const { envelopeId } = z.object({ envelopeId: z.string().uuid() }).parse(req.body)
    const db = getDb()

    const tx = db.prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?').get(req.params['id'], userId) as
      | { amount_cents: number; envelope_id: string | null }
      | undefined
    if (!tx) throw new AppError(404, 'Transaction not found')

    const envelope = db.prepare('SELECT id FROM envelopes WHERE id = ? AND user_id = ?').get(envelopeId, userId)
    if (!envelope) throw new AppError(404, 'Envelope not found')

    db.transaction(() => {
      // Remove from old envelope balance if previously categorized
      if (tx.envelope_id) {
        db.prepare('UPDATE envelopes SET balance_cents = balance_cents - ? WHERE id = ?')
          .run(tx.amount_cents, tx.envelope_id)
      }
      // Add to new envelope
      db.prepare('UPDATE envelopes SET balance_cents = balance_cents + ? WHERE id = ?')
        .run(tx.amount_cents, envelopeId)
      db.prepare("UPDATE transactions SET envelope_id = ?, categorization = 'manual' WHERE id = ?")
        .run(envelopeId, req.params['id'])
    })()

    res.json(db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params['id']))
  } catch (err) {
    next(err)
  }
})
