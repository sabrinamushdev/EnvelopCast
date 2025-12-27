import { chaseAdapter } from './chase.js'
import { bofaAdapter } from './bofa.js'
import { wellsFargoAdapter } from './wellsfargo.js'
import type { BankAdapter } from './types.js'

export const adapters: BankAdapter[] = [chaseAdapter, bofaAdapter, wellsFargoAdapter]

export function detectAdapter(headers: string[]): BankAdapter | null {
  const headerSet = new Set(headers.map((h) => h.trim()))

  for (const adapter of adapters) {
    if (adapter.headerSignature.length === 0) continue
    if (adapter.headerSignature.every((col) => headerSet.has(col))) {
      return adapter
    }
  }

  // Fall back to Wells Fargo format if no headers match (headerless CSV)
  if (headers.length === 0 || !isNaN(Number(headers[0]))) {
    return wellsFargoAdapter
  }

  return null
}

export type { BankAdapter, NormalizedRow } from './types.js'
