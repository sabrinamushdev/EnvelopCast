import { useState, type FormEvent } from 'react'
import { api, type Envelope, type CategoryRule, type RecurringRule } from '../../lib/api'
import { useAsync } from '../../hooks/useAsync'
import { formatMoney } from '../../lib/format'
import { Modal } from '../../components/Modal'

type Tab = 'category' | 'recurring'

export function RulesPage() {
  const [tab, setTab] = useState<Tab>('category')

  return (
    <div>
      <h1 className="text-xl font-semibold text-gray-900 mb-4">Rules</h1>
      <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit mb-6">
        {(['category', 'recurring'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {t === 'category' ? 'Auto-categorization' : 'Recurring transactions'}
          </button>
        ))}
      </div>

      {tab === 'category' && <CategoryRules />}
      {tab === 'recurring' && <RecurringRules />}
    </div>
  )
}

function CategoryRules() {
  const { data: rules, loading, refetch } = useAsync(() => api.rules.listCategory())
  const { data: envelopes } = useAsync(() => api.envelopes.list())
  const [showNew, setShowNew] = useState(false)
  const envelopeMap = new Map(envelopes?.map((e) => [e.id, e]) ?? [])

  async function remove(id: string) {
    await api.rules.deleteCategory(id)
    refetch()
  }

  if (loading) return <div className="text-gray-500 text-sm">Loading...</div>

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-gray-500">
          Rules auto-assign imported transactions to envelopes. Higher priority wins when multiple match.
        </p>
        <button
          onClick={() => setShowNew(true)}
          className="bg-brand-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-700 transition-colors"
        >
          Add rule
        </button>
      </div>

      {!rules?.length ? (
        <p className="text-gray-400 text-sm text-center py-12">No rules yet. Add one to auto-categorize future imports.</p>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Payee pattern</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Amount range</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Envelope</th>
                <th className="text-right px-4 py-3 font-medium text-gray-600">Priority</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rules.map((rule: CategoryRule) => (
                <tr key={rule.id}>
                  <td className="px-4 py-3">
                    {rule.payee_pattern ? (
                      <code className="text-xs bg-gray-100 px-2 py-0.5 rounded">{rule.payee_pattern}</code>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {rule.min_amount_cents != null || rule.max_amount_cents != null ? (
                      <>
                        {rule.min_amount_cents != null && `≥ ${formatMoney(rule.min_amount_cents)}`}
                        {rule.min_amount_cents != null && rule.max_amount_cents != null && ' · '}
                        {rule.max_amount_cents != null && `≤ ${formatMoney(rule.max_amount_cents)}`}
                      </>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs bg-brand-100 text-brand-700 px-2 py-0.5 rounded-full">
                      {envelopeMap.get(rule.envelope_id)?.name ?? '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-500">{rule.priority}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => remove(rule.id)} className="text-xs text-red-400 hover:text-red-600">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showNew && envelopes && (
        <NewCategoryRuleModal envelopes={envelopes} onClose={() => setShowNew(false)} onSaved={refetch} />
      )}
    </div>
  )
}

function NewCategoryRuleModal({
  envelopes, onClose, onSaved,
}: {
  envelopes: Envelope[]; onClose: () => void; onSaved: () => void
}) {
  const [envelopeId, setEnvelopeId] = useState('')
  const [payeePattern, setPayeePattern] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [priority, setPriority] = useState('0')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!envelopeId) { setError('Select an envelope.'); return }
    setSaving(true)
    setError('')
    try {
      await api.rules.createCategory({
        envelope_id: envelopeId,
        payee_pattern: payeePattern || undefined,
        min_amount_cents: minAmount ? Math.round(parseFloat(minAmount) * 100) : undefined,
        max_amount_cents: maxAmount ? Math.round(parseFloat(maxAmount) * 100) : undefined,
        priority: parseInt(priority, 10),
      } as Parameters<typeof api.rules.createCategory>[0])
      onSaved()
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Modal title="Add categorization rule" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Assign to envelope</span>
          <select
            value={envelopeId} onChange={(e) => setEnvelopeId(e.target.value)} required
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">Select…</option>
            {envelopes.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Payee matches (regex)</span>
          <input
            value={payeePattern} onChange={(e) => setPayeePattern(e.target.value)}
            placeholder="e.g. amazon|whole foods"
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </label>
        <div className="flex gap-3">
          <label className="block flex-1">
            <span className="text-sm font-medium text-gray-700">Min amount ($)</span>
            <input
              type="number" step="0.01" value={minAmount} onChange={(e) => setMinAmount(e.target.value)}
              placeholder="0.00"
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </label>
          <label className="block flex-1">
            <span className="text-sm font-medium text-gray-700">Max amount ($)</span>
            <input
              type="number" step="0.01" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)}
              placeholder="any"
              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </label>
        </div>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Priority (higher wins)</span>
          <input
            type="number" value={priority} onChange={(e) => setPriority(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </label>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button
          type="submit" disabled={saving}
          className="w-full bg-brand-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving...' : 'Create rule'}
        </button>
      </form>
    </Modal>
  )
}

function RecurringRules() {
  const { data: rules, loading, refetch } = useAsync(() => api.rules.listRecurring())
  const { data: envelopes } = useAsync(() => api.envelopes.list())
  const [showNew, setShowNew] = useState(false)
  const envelopeMap = new Map(envelopes?.map((e) => [e.id, e]) ?? [])

  async function remove(id: string) {
    await api.rules.deleteRecurring(id)
    refetch()
  }

  if (loading) return <div className="text-gray-500 text-sm">Loading...</div>

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-gray-500">
          Recurring rules project future income and expenses into the cash-flow forecast.
        </p>
        <button
          onClick={() => setShowNew(true)}
          className="bg-brand-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-700 transition-colors"
        >
          Add recurring
        </button>
      </div>

      {!rules?.length ? (
        <p className="text-gray-400 text-sm text-center py-12">No recurring rules yet. Add rent, salary, subscriptions to power the forecast.</p>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Payee</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Frequency</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Envelope</th>
                <th className="text-right px-4 py-3 font-medium text-gray-600">Amount</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rules.map((rule: RecurringRule) => (
                <tr key={rule.id}>
                  <td className="px-4 py-3 text-gray-900">{rule.payee}</td>
                  <td className="px-4 py-3 text-gray-500 capitalize">{rule.frequency}</td>
                  <td className="px-4 py-3">
                    <span className="text-xs bg-brand-100 text-brand-700 px-2 py-0.5 rounded-full">
                      {envelopeMap.get(rule.envelope_id)?.name ?? '—'}
                    </span>
                  </td>
                  <td className={`px-4 py-3 text-right tabular-nums ${rule.amount_cents < 0 ? 'text-red-600' : 'text-green-600'}`}>
                    {formatMoney(rule.amount_cents)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => remove(rule.id)} className="text-xs text-red-400 hover:text-red-600">
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showNew && envelopes && (
        <NewRecurringModal envelopes={envelopes} onClose={() => setShowNew(false)} onSaved={refetch} />
      )}
    </div>
  )
}

function NewRecurringModal({
  envelopes, onClose, onSaved,
}: {
  envelopes: Envelope[]; onClose: () => void; onSaved: () => void
}) {
  const [envelopeId, setEnvelopeId] = useState('')
  const [payee, setPayee] = useState('')
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState('monthly')
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!envelopeId) { setError('Select an envelope.'); return }
    setSaving(true)
    setError('')
    try {
      await api.rules.createRecurring({
        envelope_id: envelopeId,
        payee,
        amount_cents: Math.round(parseFloat(amount) * 100),
        frequency,
        start_date: startDate,
        end_date: null,
      } as Parameters<typeof api.rules.createRecurring>[0])
      onSaved()
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Modal title="Add recurring transaction" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Payee</span>
          <input
            value={payee} onChange={(e) => setPayee(e.target.value)} required
            placeholder="e.g. Rent, Salary, Netflix"
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Amount (negative = expense, positive = income)</span>
          <input
            type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required
            placeholder="-1500.00"
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Frequency</span>
          <select
            value={frequency} onChange={(e) => setFrequency(e.target.value)}
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {['daily', 'weekly', 'biweekly', 'monthly', 'yearly'].map((f) => (
              <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1)}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Start date</span>
          <input
            type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Envelope</span>
          <select
            value={envelopeId} onChange={(e) => setEnvelopeId(e.target.value)} required
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">Select…</option>
            {envelopes.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </label>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button
          type="submit" disabled={saving}
          className="w-full bg-brand-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving...' : 'Create recurring'}
        </button>
      </form>
    </Modal>
  )
}
