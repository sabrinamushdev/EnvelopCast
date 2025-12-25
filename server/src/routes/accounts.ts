import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { getDb } from '../db/index.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'

export const accountsRouter = Router()
accountsRouter.use(requireAuth)

const AccountSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(['checking', 'savings', 'credit', 'cash']),
  currency: z.string().length(3).default('USD'),
  balanceCents: z.number().int().default(0),
})

accountsRouter.get('/', (req, res) => {
  const { userId } = req as unknown as AuthenticatedRequest
  const db = getDb()
  const accounts = db.prepare('SELECT * FROM accounts WHERE user_id = ? ORDER BY name').all(userId)
  res.json(accounts)
})

accountsRouter.post('/', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const body = AccountSchema.parse(req.body)
    const db = getDb()
    const id = randomUUID()

    db.prepare(`
      INSERT INTO accounts (id, user_id, name, type, currency, balance_cents)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, userId, body.name, body.type, body.currency, body.balanceCents)

    res.status(201).json({ id, ...body })
  } catch (err) {
    next(err)
  }
})

accountsRouter.patch('/:id', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const db = getDb()

    const account = db.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?').get(req.params['id'], userId)
    if (!account) throw new AppError(404, 'Account not found')

    const body = AccountSchema.partial().parse(req.body)
    const sets: string[] = []
    const values: unknown[] = []

    if (body.name !== undefined) { sets.push('name = ?'); values.push(body.name) }
    if (body.type !== undefined) { sets.push('type = ?'); values.push(body.type) }
    if (body.balanceCents !== undefined) { sets.push('balance_cents = ?'); values.push(body.balanceCents) }

    if (sets.length) {
      values.push(req.params['id'], userId)
      db.prepare(`UPDATE accounts SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).run(...values)
    }

    res.json(db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params['id']))
  } catch (err) {
    next(err)
  }
})

accountsRouter.delete('/:id', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const db = getDb()
    const result = db.prepare('DELETE FROM accounts WHERE id = ? AND user_id = ?').run(req.params['id'], userId)
    if (result.changes === 0) throw new AppError(404, 'Account not found')
    res.status(204).send()
  } catch (err) {
    next(err)
  }
})
