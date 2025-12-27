import { toCents } from '../lib/money.js'
import type { BankAdapter, NormalizedRow } from './types.js'

// Wells Fargo checking CSV — no header row, fixed column order:
// "MM/DD/YYYY","Amount","*","*","Description"
export const wellsFargoAdapter: BankAdapter = {
  name: 'Wells Fargo',
  // WF exports have no headers — the signature is the column count signature detected externally
  headerSignature: [],

  parseRow(row): NormalizedRow | null {
    // Wells Fargo rows arrive as numeric-keyed after csv-parse with no headers
    const dateStr = (row['0'] ?? row['Date'])?.replace(/"/g, '').trim()
    const rawAmount = (row['1'] ?? row['Amount'])?.replace(/"/g, '').trim()
    const payee = (row['4'] ?? row['Description'])?.replace(/"/g, '').trim()

    if (!dateStr || !rawAmount || !payee) return null

    const dollars = parseFloat(rawAmount.replace(/[,$]/g, ''))
    if (!isFinite(dollars)) return null

    return {
      date: normalizeDate(dateStr),
      payee,
      amountCents: toCents(dollars),
    }
  },
}

function normalizeDate(raw: string): string {
  const [month, day, year] = raw.split('/')
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}
