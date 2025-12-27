import { useState, useCallback, type DragEvent } from 'react'
import { randomUUID } from '../../lib/uuid'
import { api, type ImportPreviewRow, type Envelope } from '../../lib/api'
import { useAsync } from '../../hooks/useAsync'
import { formatMoney, formatDate } from '../../lib/format'

type ImportStep = 'upload' | 'review' | 'done'

export function ImportPage() {
  const [step, setStep] = useState<ImportStep>('upload')
  const [preview, setPreview] = useState<{ adapter: string; rows: ImportPreviewRow[]; skipped: number } | null>(null)
  const [batchId] = useState(() => randomUUID())
  const [accountId, setAccountId] = useState('')
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [result, setResult] = useState<{ inserted: number } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const { data: accounts } = useAsync(() => api.accounts.list())
  const { data: envelopes } = useAsync(() => api.envelopes.list())

  const handleFile = useCallback(async (file: File) => {
    if (!file.name.endsWith('.csv')) {
      setError('Please upload a CSV file.')
      return
    }
    setUploading(true)
    setError('')
    try {
      const text = await file.text()
      const data = await api.import.preview(text)
      setPreview(data)
      setStep('review')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setUploading(false)
    }
  }, [])

  const onDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }, [handleFile])

  async function confirm() {
    if (!accountId) { setError('Select an account first.'); return }
    if (!preview) return
    setError('')
    try {
      const res = await api.import.confirm({
        batchId,
        accountId,
        rows: preview.rows,
        overrides,
      })
      setResult(res)
      setStep('done')
    } catch (err) {
      setError((err as Error).message)
    }
  }

  if (step === 'done') {
    return (
      <div className="max-w-xl mx-auto text-center py-16">
        <p className="text-2xl font-semibold text-gray-900 mb-2">Import complete</p>
        <p className="text-gray-500 mb-6">{result?.inserted} transactions added.</p>
        <button
          onClick={() => { setStep('upload'); setPreview(null); setOverrides({}) }}
          className="text-brand-600 hover:underline text-sm"
        >
          Import another file
        </button>
      </div>
    )
  }

  if (step === 'review' && preview) {
    const uncategorizedCount = preview.rows.filter((r) => !r.envelopeId && !overrides[r.tempId]).length
    return (
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Review import</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {preview.adapter} · {preview.rows.length} rows · {preview.skipped} skipped
              {uncategorizedCount > 0 && ` · ${uncategorizedCount} need categorization`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setStep('upload')} className="text-sm text-gray-500 hover:underline">Back</button>
            <button
              onClick={confirm}
              className="bg-brand-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-700 transition-colors"
            >
              Confirm import
            </button>
          </div>
        </div>

        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">Import to account</label>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            required
          >
            <option value="">Select account…</option>
            {accounts?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>

        {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Date</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Payee</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Envelope</th>
                <th className="text-right px-4 py-3 font-medium text-gray-600">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {preview.rows.map((row) => (
                <ImportRow
                  key={row.tempId}
                  row={row}
                  envelopes={envelopes ?? []}
                  overrideEnvelopeId={overrides[row.tempId]}
                  onOverride={(envId) => setOverrides((o) => ({ ...o, [row.tempId]: envId }))}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-xl mx-auto">
      <h1 className="text-xl font-semibold text-gray-900 mb-2">Import CSV</h1>
      <p className="text-sm text-gray-500 mb-6">
        Drop a bank CSV export (Chase, Bank of America, or Wells Fargo). Transactions will be auto-categorized using your rules.
      </p>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        className="border-2 border-dashed border-gray-300 rounded-xl p-12 text-center hover:border-brand-400 transition-colors cursor-pointer"
        onClick={() => document.getElementById('csv-input')?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && document.getElementById('csv-input')?.click()}
        aria-label="Upload CSV file"
      >
        <input
          id="csv-input"
          type="file"
          accept=".csv"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
        <p className="text-gray-600 font-medium">{uploading ? 'Parsing...' : 'Drop CSV here or click to browse'}</p>
        <p className="text-xs text-gray-400 mt-1">Supports Chase, Bank of America, Wells Fargo</p>
      </div>

      {error && <p className="text-red-600 text-sm mt-3">{error}</p>}
    </div>
  )
}

function ImportRow({
  row, envelopes, overrideEnvelopeId, onOverride,
}: {
  row: ImportPreviewRow
  envelopes: Envelope[]
  overrideEnvelopeId: string | undefined
  onOverride: (envId: string) => void
}) {
  const resolvedEnvelopeId = overrideEnvelopeId ?? row.envelopeId
  const resolvedEnvelope = envelopes.find((e) => e.id === resolvedEnvelopeId)
  const needsReview = !resolvedEnvelopeId
  const isDebit = row.amountCents < 0

  const confidenceTag: Record<string, string> = {
    rule: 'bg-brand-100 text-brand-700',
    heuristic: 'bg-blue-100 text-blue-700',
    uncategorized: 'bg-amber-100 text-amber-700',
  }

  return (
    <tr className={needsReview ? 'bg-amber-50' : ''}>
      <td className="px-4 py-3 text-gray-500 whitespace-nowrap text-xs">{formatDate(row.date)}</td>
      <td className="px-4 py-3 text-gray-900 text-sm">{row.payee}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          {resolvedEnvelope && (
            <span className={`text-xs px-2 py-0.5 rounded-full ${confidenceTag[row.confidence]}`}>
              {resolvedEnvelope.name}
            </span>
          )}
          <select
            value={overrideEnvelopeId ?? ''}
            onChange={(e) => onOverride(e.target.value)}
            className="text-xs border border-gray-200 rounded px-2 py-1 bg-white text-gray-700 focus:outline-none"
          >
            <option value="">{resolvedEnvelope ? 'Override…' : 'Assign envelope…'}</option>
            {envelopes.map((env) => (
              <option key={env.id} value={env.id}>{env.name}</option>
            ))}
          </select>
        </div>
      </td>
      <td className={`px-4 py-3 text-right font-mono tabular-nums text-xs ${isDebit ? 'text-red-600' : 'text-green-600'}`}>
        {formatMoney(row.amountCents)}
      </td>
    </tr>
  )
}
