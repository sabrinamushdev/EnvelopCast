import { useState } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { api, type ForecastResponse } from '../../lib/api'
import { useAsync } from '../../hooks/useAsync'
import { formatMoney, formatDate } from '../../lib/format'

type Horizon = 30 | 60 | 90

export function ForecastPage() {
  const [horizon, setHorizon] = useState<Horizon>(30)
  const { data: forecast, loading, error } = useAsync(() => api.forecast.get(horizon), [horizon])

  if (loading) return <div className="text-gray-500 text-sm">Building forecast...</div>
  if (error) return <div className="text-red-600 text-sm">{error}</div>
  if (!forecast) return null

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Cash Flow Forecast</h1>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
          {([30, 60, 90] as Horizon[]).map((h) => (
            <button
              key={h}
              onClick={() => setHorizon(h)}
              className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                horizon === h ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {h}d
            </button>
          ))}
        </div>
      </div>

      <SummaryCards forecast={forecast} />

      <div className="bg-white border border-gray-200 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-gray-700 mb-4">Projected total balance</h2>
        <TotalBalanceChart days={forecast.days} />
      </div>

      <BurnDownTable burnDowns={forecast.burnDowns} />

      <UpcomingEvents days={forecast.days} />
    </div>
  )
}

function SummaryCards({ forecast }: { forecast: ForecastResponse }) {
  const cards = [
    { label: 'Safe to spend', value: formatMoney(forecast.safeToSpendCents), positive: true },
    { label: 'Projected income', value: formatMoney(forecast.totalIncomeCents), positive: true },
    { label: 'Projected expenses', value: formatMoney(forecast.totalExpenseCents), positive: false },
    { label: 'Lowest projected balance', value: formatMoney(forecast.lowestBalanceCents), positive: forecast.lowestBalanceCents >= 0 },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map(({ label, value, positive }) => (
        <div key={label} className="bg-white border border-gray-200 rounded-xl p-4">
          <p className="text-xs text-gray-500 mb-1">{label}</p>
          <p className={`text-lg font-semibold tabular-nums ${positive ? 'text-gray-900' : 'text-red-600'}`}>{value}</p>
        </div>
      ))}
    </div>
  )
}

function TotalBalanceChart({ days }: { days: ForecastResponse['days'] }) {
  const chartData = days.map((d) => ({
    date: d.date,
    balance: d.totalBalanceCents / 100,
  }))

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="balanceGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#22c55e" stopOpacity={0.15} />
            <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 11, fill: '#9ca3af' }}
          tickFormatter={(d) => formatDate(d).slice(0, 6)}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fontSize: 11, fill: '#9ca3af' }}
          tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
          width={50}
        />
        <Tooltip
          formatter={(v) => formatMoney(Number(v) * 100)}
          labelFormatter={(d) => formatDate(String(d))}
        />
        <Area
          type="monotone"
          dataKey="balance"
          stroke="#22c55e"
          strokeWidth={2}
          fill="url(#balanceGradient)"
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

function BurnDownTable({ burnDowns }: { burnDowns: ForecastResponse['burnDowns'] }) {
  const withBurn = burnDowns.filter((b) => b.daysUntilEmpty !== null).sort((a, b) =>
    (a.daysUntilEmpty ?? Infinity) - (b.daysUntilEmpty ?? Infinity),
  )

  if (!withBurn.length) return null

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <h2 className="text-sm font-semibold text-gray-700 mb-4">Envelope burn-down</h2>
      <div className="space-y-3">
        {burnDowns.map((b) => {
          const days = b.daysUntilEmpty
          const urgent = days !== null && days < 14
          return (
            <div key={b.envelopeId} className="flex items-center justify-between text-sm">
              <span className="text-gray-800">{b.name}</span>
              <div className="flex items-center gap-4">
                <span className="text-gray-500 tabular-nums">{formatMoney(b.balanceCents)}</span>
                <span className={`text-xs font-medium ${urgent ? 'text-red-600' : 'text-gray-400'}`}>
                  {days === null ? 'no spend' : `empty in ${days}d`}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function UpcomingEvents({ days }: { days: ForecastResponse['days'] }) {
  const upcoming = days.flatMap((d) =>
    d.projectedEvents.map((e) => ({ ...e, date: d.date })),
  ).slice(0, 10)

  if (!upcoming.length) return null

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5">
      <h2 className="text-sm font-semibold text-gray-700 mb-4">Upcoming recurring</h2>
      <div className="space-y-2">
        {upcoming.map((e, i) => (
          <div key={i} className="flex items-center justify-between text-sm">
            <div>
              <span className="text-gray-800">{e.payee}</span>
              <span className="text-gray-400 text-xs ml-2">{formatDate(e.date)}</span>
            </div>
            <span className={`tabular-nums font-mono text-xs ${e.amountCents < 0 ? 'text-red-600' : 'text-green-600'}`}>
              {formatMoney(e.amountCents)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
