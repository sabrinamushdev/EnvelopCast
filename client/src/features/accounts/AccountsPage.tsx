import { useState, type FormEvent } from 'react'
import { api, type Account } from '../../lib/api'
import { useAsync } from '../../hooks/useAsync'
import { formatMoney } from '../../lib/format'
import { Modal } from '../../components/Modal'
import { EmptyState } from '../../components/EmptyState'

const ACCOUNT_TYPES = ['checking', 'savings', 'credit', 'cash'] as const

export function AccountsPage() {
  const { data: accounts, loading, error, refetch } = useAsync(() => api.accounts.list())
  const [showNew, setShowNew] = useState(false)

  if (loading) return <div className="text-gray-500 text-sm">Loading...</div>
  if (error) return <div className="text-red-600 text-sm">{error}</div>

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold text-gray-900">Accounts</h1>
        <button
          onClick={() => setShowNew(true)}
          className="bg-brand-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-700 transition-colors"
        >
          Add account
        </button>
      </div>

      {!accounts?.length ? (
        <EmptyState
          message="No accounts yet."
          action={{ label: 'Add your first account', onClick: () => setShowNew(true) }}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((account) => (
            <AccountCard key={account.id} account={account} onDelete={refetch} />
          ))}
        </div>
      )}

      {showNew && (
        <NewAccountModal onClose={() => setShowNew(false)} onSaved={refetch} />
      )}
    </div>
  )
}

function AccountCard({ account, onDelete }: { account: Account; onDelete: () => void }) {
  const isNegative = account.balance_cents < 0

  async function remove() {
    if (!confirm(`Delete "${account.name}"?`)) return
    await api.accounts.delete(account.id)
    onDelete()
  }

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-medium text-gray-900">{account.name}</p>
          <p className="text-xs text-gray-500 capitalize mt-0.5">{account.type}</p>
        </div>
        <button onClick={remove} className="text-xs text-red-400 hover:text-red-600">Remove</button>
      </div>
      <p className={`text-2xl font-semibold tabular-nums ${isNegative ? 'text-red-600' : 'text-gray-900'}`}>
        {formatMoney(account.balance_cents)}
      </p>
      <p className="text-xs text-gray-400">{account.currency}</p>
    </div>
  )
}

function NewAccountModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState<typeof ACCOUNT_TYPES[number]>('checking')
  const [balanceDollars, setBalanceDollars] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.accounts.create({
        name,
        type,
        currency: 'USD',
        balance_cents: Math.round(parseFloat(balanceDollars || '0') * 100),
      })
      onSaved()
      onClose()
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Modal title="Add account" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Name</span>
          <input
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            value={name} onChange={(e) => setName(e.target.value)} required
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Type</span>
          <select
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            value={type} onChange={(e) => setType(e.target.value as typeof type)}
          >
            {ACCOUNT_TYPES.map((t) => (
              <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">Current balance ($)</span>
          <input
            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            type="number" step="0.01" value={balanceDollars} onChange={(e) => setBalanceDollars(e.target.value)}
            placeholder="0.00"
          />
        </label>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button
          type="submit" disabled={saving}
          className="w-full bg-brand-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors"
        >
          {saving ? 'Saving...' : 'Create account'}
        </button>
      </form>
    </Modal>
  )
}
