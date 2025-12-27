import { toCents } from '../lib/money.js'
import type { BankAdapter, NormalizedRow } from './types.js'

// Chase checking/savings CSV format:
// Transaction Date,Post Date,Description,Category,Type,Amount,Memo
export const chaseAdapter: BankAdapter = {
  name: 'Chase',
  headerSignature: ['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount'],

  parseRow(row): NormalizedRow | null {
    const dateStr = row['Transaction Date']?.trim()
    const payee = row['Description']?.trim()
    const rawAmount = row['Amount']?.trim()

    if (!dateStr || !payee || !rawAmount) return null

    const dollars = parseFloat(rawAmount.replace(/[,$]/g, ''))
    if (!isFinite(dollars)) return null

    return {
      date: normalizeDate(dateStr),
      payee,
      amountCents: toCents(dollars),
      memo: row['Memo']?.trim() || undefined,
      rawRef: row['Type']?.trim() || undefined,
    }
  },
}

// Chase dates come as MM/DD/YYYY
function normalizeDate(raw: string): string {
  const [month, day, year] = raw.split('/')
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}
