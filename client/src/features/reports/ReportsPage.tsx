import { useState } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import { api, type SpendingRow, type BudgetRow, type TrendRow } from '../../lib/api'
import { useAsync } from '../../hooks/useAsync'
import { formatMoney, monthLabel, currentMonth, nMonthsAgoDate, todayDate } from '../../lib/format'

type ReportTab = 'spending' | 'budget' | 'trends'

export function ReportsPage() {
  const [tab, setTab] = useState<ReportTab>('spending')

  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900 mb-4">Reports</h1>
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit mb-6">
        {(['spending', 'budget', 'trends'] as ReportTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors capitalize ${
              tab === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t === 'budget' ? 'Budget vs Actual' : t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === 'spending' && <SpendingReport />}
      {tab === 'budget' && <BudgetReport />}
      {tab === 'trends' && <TrendsReport />}
    </div>
  )
}

function SpendingReport() {
  const from = nMonthsAgoDate(1)
  const to = todayDate()
  const { data, loading, error } = useAsync(() => api.reports.spending(from, to))

  if (loading) return <div className="text-gray-500 text-sm">Loading...</div>
  if (error) return <div className="text-red-600 text-sm">{error}</div>
  if (!data?.length) return <div className="text-gray-500 text-sm">No spending data for this period.</div>

  const chartData = data.map((r: SpendingRow) => ({
    name: r.envelopeName,
    spent: r.spentCents / 100,
    budget: r.allocatedCents / 100,
  }))

  return (
    <div className="space-y-6">
      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">Spending by envelope (last 30 days)</h2>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 40 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} angle={-30} textAnchor="end" />
            <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickFormatter={(v) => `$${v}`} width={50} />
            <Tooltip formatter={(v) => formatMoney(Number(v) * 100)} />
            <Legend />
            <Bar dataKey="budget" fill="#d1fae5" name="Budget" radius={[3, 3, 0, 0]} />
            <Bar dataKey="spent" fill="#22c55e" name="Spent" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Envelope</th>
              <th className="text-right px-4 py-3 font-medium text-gray-600">Budget</th>
              <th className="text-right px-4 py-3 font-medium text-gray-600">Spent</th>
              <th className="text-right px-4 py-3 font-medium text-gray-600">Transactions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data.map((row: SpendingRow) => (
              <tr key={row.envelopeId}>
                <td className="px-4 py-3 text-gray-900">{row.envelopeName}</td>
                <td className="px-4 py-3 text-right tabular-nums text-gray-500">{formatMoney(row.allocatedCents)}</td>
                <td className={`px-4 py-3 text-right tabular-nums font-medium ${row.spentCents > row.allocatedCents ? 'text-red-600' : 'text-gray-900'}`}>
                  {formatMoney(row.spentCents)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-gray-400">{row.transactionCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function BudgetReport() {
  const [month, setMonth] = useState(currentMonth())
  const { data, loading, error } = useAsync(() => api.reports.budgetVsActual(month), [month])

  if (loading) return <div className="text-gray-500 text-sm">Loading...</div>
  if (error) return <div className="text-red-600 text-sm">{error}</div>

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <label className="text-sm font-medium text-gray-700">Month</label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <span className="text-sm text-gray-500">{monthLabel(month)}</span>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-gray-600">Envelope</th>
              <th className="text-right px-4 py-3 font-medium text-gray-600">Budgeted</th>
              <th className="text-right px-4 py-3 font-medium text-gray-600">Spent</th>
              <th className="text-right px-4 py-3 font-medium text-gray-600">Remaining</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data?.map((row: BudgetRow) => {
              const remaining = row.budgetedCents - row.spentCents
              return (
                <tr key={row.envelopeId}>
                  <td className="px-4 py-3 text-gray-900">{row.envelopeName}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-500">{formatMoney(row.budgetedCents)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatMoney(row.spentCents)}</td>
                  <td className={`px-4 py-3 text-right tabular-nums font-medium ${remaining < 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {formatMoney(remaining)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function TrendsReport() {
  const from = nMonthsAgoDate(6)
  const to = todayDate()
  const { data, loading, error } = useAsync(() => api.reports.trends(from, to))

  if (loading) return <div className="text-gray-500 text-sm">Loading...</div>
  if (error) return <div className="text-red-600 text-sm">{error}</div>
  if (!data?.length) return <div className="text-gray-500 text-sm">No data for the last 6 months.</div>

  // Pivot: group by month, sum across all envelopes
  const byMonth = new Map<string, { month: string; totalSpent: number; totalIncome: number }>()
  for (const row of data as TrendRow[]) {
    const existing = byMonth.get(row.month) ?? { month: row.month, totalSpent: 0, totalIncome: 0 }
    existing.totalSpent += row.spentCents / 100
    existing.totalIncome += row.incomeCents / 100
    byMonth.set(row.month, existing)
  }

  const chartData = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month))

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <h2 className="text-sm font-semibold text-gray-700 mb-4">Monthly spending trend (6 months)</h2>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} />
          <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickFormatter={(v) => `$${v}`} width={55} />
          <Tooltip formatter={(v) => formatMoney(Number(v) * 100)} />
          <Legend />
          <Bar dataKey="totalIncome" fill="#86efac" name="Income" radius={[3, 3, 0, 0]} />
          <Bar dataKey="totalSpent" fill="#22c55e" name="Spent" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
