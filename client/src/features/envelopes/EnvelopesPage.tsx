import { useState, type FormEvent } from 'react'
import { api, type Envelope } from '../../lib/api'
import { useAsync } from '../../hooks/useAsync'
import { formatMoney, currentMonth, monthLabel } from '../../lib/format'
import { Modal } from '../../components/Modal'
import { EmptyState } from '../../components/EmptyState'

export function EnvelopesPage() {
  const { data: envelopes, loading, error, refetch } = useAsync(() => api.envelopes.list())
  const [showNew, setShowNew] = useState(false)
  const [allocating, setAllocating] = useState<Envelope | null>(null)

  if (loading) return <div className="text-gray-500 text-sm">Loading...</div>
  if (error) return <div className="text-red-600 text-sm">{error}</div>

  const totalAllocated = envelopes?.reduce((s, e) => s + e.allocated_cents, 0) ?? 0
  const totalBalance = envelopes?.reduce((s, e) => s + e.balance_cents, 0) ?? 0

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Envelopes</h1>
        <button
          onClick={() => setShowNew(true)}
          className="bg-brand-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-700 transition-colors"
        >
          New envelope
        </button>
      </div>

      <div className="flex gap-6 mb-6 text-sm text-gray-500">
        <span>Allocated: <strong className="text-gray-900">{formatMoney(totalAllocated)}/mo</strong></span>
        <span>Total balance: <strong className={totalBalance < 0 ? 'text-red-600' : 'text-gray-900'}>{formatMoney(totalBalance)}</strong></span>
      </div>

      {!envelopes?.length ? (
        <EmptyState
          message="No envelopes yet. Create one to start budgeting."
          action={{ label: 'Create your first envelope', onClick: () => setShowNew(true) }}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {envelopes.map((envelope) => (
            <EnvelopeCard
              key={envelope.id}
              envelope={envelope}
              onAllocate={() => setAllocating(envelope)}
              onDelete={refetch}
            />
          ))}
        </div>
      )}

      {showNew && <NewEnvelopeModal onClose={() => setShowNew(false)} onSaved={refetch} />}
      {allocating && (
        <AllocateModal
          envelope={allocating}
          onClose={() => setAllocating(null)}
          onSaved={refetch}
        />
      )}
    </div>
  )
}

function EnvelopeCard({
  envelope, onAllocate, onDelete,
}: {
  envelope: Envelope; onAllocate: () => void; onDelete: () => void
}) {
  const pct = envelope.allocated_cents > 0
    ? Math.min(100, Math.round((Math.abs(envelope.balance_cents < 0 ? envelope.allocated_cents + envelope.balance_cents : 0) / envelope.allocated_cents) * 100))
    : 0
  const isOverspent = envelope.balance_cents < 0

  async function remove() {
    if (!confirm(`Delete "${envelope.name}"? This will unlink all transactions.`)) return
    await api.envelopes.delete(envelope.id)
    onDelete()
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between">
        <p className="font-medium text-gray-900">{envelope.name}</p>
        <div className="flex gap-2">
          <button onClick={onAllocate} className="text-xs text-brand-600 hover:underline">Allocate</button>
          <button onClick={remove} className="text-xs text-red-400 hover:text-red-600">Remove</button>
        </div>
      </div>

      <div>
        <div className="flex justify-between text-sm mb-1">
          <span className={isOverspent ? 'text-red-600 font-semibold' : 'text-gray-900 font-semibold'}>
            {formatMoney(envelope.balance_cents)}
          </span>
          <span className="text-gray-400 text-xs">of {formatMoney(envelope.allocated_cents)}/mo</span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${isOverspent ? 'bg-red-500' : 'bg-brand-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {envelope.rollover && <p className="text-xs text-gray-400">Rolls over monthly</p>}
    </div>
  )
}

function NewEnvelopeModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [allocated, setAllocated] = useState('')
  const [rollover, setRollover] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.envelopes.create({
        name,
        allocated_cents: Math.round(parseFloat(allocated || '0') * 100),
        balance_cents: 0,
        rollover,
      })
      onSaved()
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Modal title="New envelope" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Name</span>
          <input
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. Groceries"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Monthly allocation ($)</span>
          <input
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            type="number" step="0.01" value={allocated} onChange={(e) => setAllocated(e.target.value)} placeholder="0.00"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" checked={rollover} onChange={(e) => setRollover(e.target.checked)} className="rounded" />
          Roll over unused balance monthly
        </label>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button
          type="submit" disabled={saving}
          className="w-full bg-brand-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving...' : 'Create envelope'}
        </button>
      </form>
    </Modal>
  )
}

function AllocateModal({
  envelope, onClose, onSaved,
}: {
  envelope: Envelope; onClose: () => void; onSaved: () => void
}) {
  const month = currentMonth()
  const [amount, setAmount] = useState(String(envelope.allocated_cents / 100))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.envelopes.allocate({
        envelopeId: envelope.id,
        amountCents: Math.round(parseFloat(amount) * 100),
        month,
      })
      onSaved()
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Modal title={`Allocate to ${envelope.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-gray-500">
          Allocating for <strong>{monthLabel(month)}</strong>. This adds to the envelope's running balance.
        </p>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Amount ($)</span>
          <input
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required
          />
        </label>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button
          type="submit" disabled={saving}
          className="w-full bg-brand-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Allocating...' : 'Allocate'}
        </button>
      </form>
    </Modal>
  )
}
