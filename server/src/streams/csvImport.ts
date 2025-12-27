import { parse } from 'csv-parse'
import { pipeline } from 'node:stream/promises'
import { Transform } from 'node:stream'
import type { Readable } from 'node:stream'
import type { BankAdapter, NormalizedRow } from '../importers/types.js'
import { detectAdapter } from '../importers/index.js'

export interface ImportResult {
  rows: NormalizedRow[]
  adapter: string
  skipped: number
  duplicateHashes: Set<string>
}

// Streams a CSV readable through parsing + normalization without buffering the whole file.
// The adapter is auto-detected from the first row (headers). Returns deduplicated rows.
export async function streamImport(source: Readable, forceAdapter?: BankAdapter): Promise<ImportResult> {
  const rows: NormalizedRow[] = []
  const seenHashes = new Set<string>()
  let skipped = 0
  let resolvedAdapter: BankAdapter | null = forceAdapter ?? null
  let headersDetected = false

  const parser = parse({
    trim: true,
    skip_empty_lines: true,
    relax_column_count: true,
  })

  const normalize = new Transform({
    objectMode: true,
    transform(record: string[], _encoding, callback) {
      if (!headersDetected) {
        // First record: treat as headers for adapter detection
        if (!resolvedAdapter) {
          resolvedAdapter = detectAdapter(record)
        }
        headersDetected = true
        // If it looks like actual headers (non-numeric first cell), skip as header row
        if (isNaN(Number(record[0]))) {
          callback()
          return
        }
      }

      if (!resolvedAdapter) {
        skipped++
        callback()
        return
      }

      // Map positional array to named-key object for the adapter
      const rowObj: Record<string, string> = {}
      if (resolvedAdapter.headerSignature.length > 0) {
        resolvedAdapter.headerSignature.forEach((col, i) => {
          rowObj[col] = record[i] ?? ''
        })
      } else {
        record.forEach((val, i) => { rowObj[String(i)] = val })
      }

      const normalized = resolvedAdapter.parseRow(rowObj)
      if (!normalized) {
        skipped++
        callback()
        return
      }

      const hash = contentHash(normalized)
      if (seenHashes.has(hash)) {
        skipped++
        callback()
        return
      }

      seenHashes.add(hash)
      rows.push(normalized)
      callback()
    },
  })

  await pipeline(source, parser, normalize)

  return {
    rows,
    adapter: resolvedAdapter?.name ?? 'unknown',
    skipped,
    duplicateHashes: seenHashes,
  }
}

function contentHash(row: NormalizedRow): string {
  return `${row.date}|${row.payee}|${row.amountCents}`
}
