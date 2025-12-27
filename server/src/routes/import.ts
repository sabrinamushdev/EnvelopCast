import { Router } from 'express'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { getDb } from '../db/index.js'
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js'
import { AppError } from '../middleware/errorHandler.js'
import { streamImport } from '../streams/csvImport.js'
import { buildCategorizer } from '../lib/categorize.js'
import type { CategoryRule } from '../lib/categorize.js'

export const importRouter = Router()
importRouter.use(requireAuth)

const ConfirmSchema = z.object({
  batchId: z.string().uuid(),
  accountId: z.string().uuid(),
  // Override categorizations: transactionId → envelopeId
  overrides: z.record(z.string(), z.string()).optional(),
})

// POST /api/import/preview
// Accepts raw CSV body (text/csv), returns parsed + auto-categorized rows as a preview batch
importRouter.post('/preview', async (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const db = getDb()

    if (!req.headers['content-type']?.includes('text/csv')) {
      throw new AppError(415, 'Content-Type must be text/csv')
    }

    const rawRules = db.prepare(`
      SELECT cr.id, cr.envelope_id as envelopeId, cr.payee_pattern as payeePattern,
             cr.min_amount_cents as minAmountCents, cr.max_amount_cents as maxAmountCents, cr.priority
      FROM category_rules cr
      WHERE cr.user_id = ?
    `).all(userId) as CategoryRule[]

    const categorize = buildCategorizer(rawRules)

    const envelopes = db.prepare('SELECT id, name FROM envelopes WHERE user_id = ?').all(userId) as
      Array<{ id: string; name: string }>
    const envelopeBySlug = new Map(envelopes.map((e) => [e.name.toLowerCase(), e.id]))

    const source = Readable.from(req as AsyncIterable<Buffer>)
    const { rows, adapter, skipped } = await streamImport(source)

    const categorized = rows.map((row) => {
      const result = categorize({ payee: row.payee, amountCents: row.amountCents })

      // Heuristic matched a slug — resolve to real envelope ID
      const resolvedEnvelopeId =
        result.confidence === 'heuristic' && result.envelopeId
          ? envelopeBySlug.get(result.envelopeId) ?? null
          : result.envelopeId

      return {
        tempId: randomUUID(),
        ...row,
        envelopeId: resolvedEnvelopeId,
        ruleId: result.ruleId,
        confidence: result.confidence,
      }
    })

    res.json({ adapter, rows: categorized, skipped })
  } catch (err) {
    next(err)
  }
})

// POST /api/import/confirm
// Persists a confirmed preview batch to the database
importRouter.post('/confirm', (req, res, next) => {
  try {
    const { userId } = req as unknown as AuthenticatedRequest
    const { accountId, overrides, batchId } = ConfirmSchema.parse(req.body)
    const db = getDb()

    const account = db.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?').get(accountId, userId)
    if (!account) throw new AppError(404, 'Account not found')

    const rows = req.body.rows as Array<{
      tempId: string
      date: string
      payee: string
      amountCents: number
      envelopeId?: string | null
      confidence: string
      memo?: string
      rawRef?: string
    }>

    if (!Array.isArray(rows) || rows.length === 0) {
      throw new AppError(400, 'No rows to import')
    }

    const insert = db.prepare(`
      INSERT OR IGNORE INTO transactions
        (id, user_id, account_id, envelope_id, date, payee, amount_cents, memo, raw_ref, categorization, import_batch)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const updateEnvelope = db.prepare(
      'UPDATE envelopes SET balance_cents = balance_cents + ? WHERE id = ? AND user_id = ?',
    )

    const insertMany = db.transaction((txRows: typeof rows) => {
      let inserted = 0
      for (const row of txRows) {
        const id = randomUUID()
        const envelopeId = (overrides?.[row.tempId] ?? row.envelopeId) || null
        const categorization = envelopeId
          ? overrides?.[row.tempId]
            ? 'manual'
            : row.confidence
          : 'uncategorized'

        const result = insert.run(
          id, userId, accountId, envelopeId, row.date, row.payee,
          row.amountCents, row.memo ?? null, row.rawRef ?? null, categorization, batchId,
        )

        if (result.changes > 0 && envelopeId) {
          updateEnvelope.run(row.amountCents, envelopeId, userId)
        }

        inserted += result.changes
      }
      return inserted
    })

    const inserted = insertMany(rows)
    res.json({ inserted, batchId })
  } catch (err) {
    next(err)
  }
})
