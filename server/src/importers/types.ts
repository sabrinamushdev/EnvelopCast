export interface NormalizedRow {
  date: string        // ISO 'yyyy-MM-dd'
  payee: string
  amountCents: number // negative = debit (money out), positive = credit (money in)
  memo?: string
  rawRef?: string     // original reference/check number if present
}

export interface BankAdapter {
  name: string
  // Returns the column headers this adapter expects (for auto-detection)
  headerSignature: string[]
  // Parses one raw row (after CSV parsing) into a NormalizedRow, or null to skip
  parseRow(row: Record<string, string>): NormalizedRow | null
}
