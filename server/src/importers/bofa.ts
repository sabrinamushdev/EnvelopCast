import { toCents } from '../lib/money.js'
import type { BankAdapter, NormalizedRow } from './types.js'

// Bank of America checking CSV format:
// Date,Description,Amount,Running Bal.
export const bofaAdapter: BankAdapter = {
  name: 'Bank of America',
  headerSignature: ['Date', 'Description', 'Amount', 'Running Bal.'],

  parseRow(row): NormalizedRow | null {
    const dateStr = row['Date']?.trim()
    const payee = row['Description']?.trim()
    const rawAmount = row['Amount']?.trim()

    if (!dateStr || !payee || !rawAmount) return null

    const dollars = parseFloat(rawAmount.replace(/[,$]/g, ''))
    if (!isFinite(dollars)) return null

    return {
      date: normalizeDate(dateStr),
      payee,
      amountCents: toCents(dollars),
    }
  },
}

// BofA dates come as MM/DD/YYYY
function normalizeDate(raw: string): string {
  const [month, day, year] = raw.split('/')
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}
