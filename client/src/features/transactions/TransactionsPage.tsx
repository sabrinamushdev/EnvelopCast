import { useState } from 'react'
import { api, type Transaction, type Envelope } from '../../lib/api'
import { useAsync } from '../../hooks/useAsync'
import { formatMoney, formatDate } from '../../lib/format'
import { EmptyState } from '../../components/EmptyState'

export function TransactionsPage() {
  const [uncategorizedOnly, setUncategorizedOnly] = useState(false)
  const [page, setPage] = useState(0)
  const PAGE_SIZE = 50

  const { data: txPage, loading, error, refetch } = useAsync(
    () => api.transactions.list({ uncategorized: uncategorizedOnly || undefined, limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
    [uncategorizedOnly, page],
  )

  const { data: envelopes } = useAsync(() => api.envelopes.list())
  const envelopeMap = new Map(envelopes?.map((e) => [e.id, e]) ?? [])

  async function categorize(tx: Transaction, envelopeId: string) {
    await api.transactions.categorize(tx.id, envelopeId)
    refetch()
  }

  if (loading) return <div className="text-gray-500 text-sm">Loading...</div>
  if (error) return <div className="text-red-600 text-sm">{error}</div>

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold text-gray-900">Transactions</h1>
        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
          <input
            type="checkbox"
            checked={uncategorizedOnly}
            onChange={(e) => { setUncategorizedOnly(e.target.checked); setPage(0) }}
          />
          Uncategorized only
        </label>
      </div>

      {!txPage?.rows.length ? (
        <EmptyState message={uncategorizedOnly ? 'No uncategorized transactions.' : 'No transactions yet. Import a CSV to get started.'} />
      ) : (
        <>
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
                {txPage.rows.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    tx={tx}
                    envelopes={envelopes ?? []}
                    envelopeMap={envelopeMap}
                    onCategorize={categorize}
                  />
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between mt-4 text-sm text-gray-500">
            <span>{txPage.total} total</span>
            <div className="flex gap-2">
              <button
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
                className="px-3 py-1 border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
              >
                Prev
              </button>
              <button
                disabled={(page + 1) * PAGE_SIZE >= txPage.total}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 border border-gray-200 rounded-lg disabled:opacity-40 hover:bg-gray-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function TransactionRow({
  tx, envelopes, envelopeMap, onCategorize,
}: {
  tx: Transaction
  envelopes: Envelope[]
  envelopeMap: Map<string, Envelope>
  onCategorize: (tx: Transaction, envelopeId: string) => void
}) {
  const isDebit = tx.amount_cents < 0
  const isUncategorized = tx.categorization === 'uncategorized'
  const envelopeName = tx.envelope_id ? envelopeMap.get(tx.envelope_id)?.name : null

  return (
    <tr className={isUncategorized ? 'bg-amber-50' : ''}>
      <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{formatDate(tx.date)}</td>
      <td className="px-4 py-3 text-gray-900">
        {tx.payee}
        {tx.memo && <span className="text-xs text-gray-400 ml-1">— {tx.memo}</span>}
      </td>
      <td className="px-4 py-3">
        {isUncategorized ? (
          <select
            defaultValue=""
            onChange={(e) => e.target.value && onCategorize(tx, e.target.value)}
            className="text-xs border border-amber-300 rounded px-2 py-1 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="" disabled>Assign envelope</option>
            {envelopes.map((env) => (
              <option key={env.id} value={env.id}>{env.name}</option>
            ))}
          </select>
        ) : (
          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
            {envelopeName ?? tx.envelope_name ?? '—'}
          </span>
        )}
      </td>
      <td className={`px-4 py-3 text-right font-mono tabular-nums ${isDebit ? 'text-red-600' : 'text-green-600'}`}>
        {formatMoney(tx.amount_cents)}
      </td>
    </tr>
  )
}
