const BASE = '/api'

function getToken(): string | null {
  return localStorage.getItem('token')
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  }

  if (token) headers['Authorization'] = `Bearer ${token}`
  if (!(init.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetch(`${BASE}${path}`, { ...init, headers })

  if (res.status === 401) {
    localStorage.removeItem('token')
    window.location.href = '/login'
    throw new Error('Session expired')
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(body.error ?? 'Request failed')
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export const api = {
  auth: {
    login: (email: string, password: string) =>
      request<{ token: string; userId: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    register: (email: string, password: string) =>
      request<{ token: string; userId: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
  },

  accounts: {
    list: () => request<Account[]>('/accounts'),
    create: (body: Omit<Account, 'id' | 'created_at'>) =>
      request<Account>('/accounts', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Partial<Account>) =>
      request<Account>(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: string) => request<void>(`/accounts/${id}`, { method: 'DELETE' }),
  },

  envelopes: {
    list: () => request<Envelope[]>('/envelopes'),
    create: (body: Omit<Envelope, 'id' | 'created_at'>) =>
      request<Envelope>('/envelopes', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: Partial<Envelope>) =>
      request<Envelope>(`/envelopes/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    delete: (id: string) => request<void>(`/envelopes/${id}`, { method: 'DELETE' }),
    allocate: (body: { envelopeId: string; amountCents: number; month: string }) =>
      request<unknown>('/envelopes/allocate', { method: 'POST', body: JSON.stringify(body) }),
  },

  transactions: {
    list: (params: TransactionQuery) =>
      request<TransactionPage>(`/transactions?${new URLSearchParams(params as Record<string, string>)}`),
    create: (body: CreateTransaction) =>
      request<Transaction>('/transactions', { method: 'POST', body: JSON.stringify(body) }),
    categorize: (id: string, envelopeId: string) =>
      request<Transaction>(`/transactions/${id}/categorize`, {
        method: 'PATCH',
        body: JSON.stringify({ envelopeId }),
      }),
  },

  import: {
    preview: (csv: string) =>
      request<ImportPreview>('/import/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'text/csv' },
        body: csv,
      }),
    confirm: (body: ImportConfirm) =>
      request<{ inserted: number; batchId: string }>('/import/confirm', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  forecast: {
    get: (horizon: 30 | 60 | 90 = 30) =>
      request<ForecastResponse>(`/forecast?horizon=${horizon}`),
  },

  reports: {
    spending: (from: string, to: string) =>
      request<SpendingRow[]>(`/reports/spending?from=${from}&to=${to}`),
    trends: (from: string, to: string) =>
      request<TrendRow[]>(`/reports/trends?from=${from}&to=${to}`),
    budgetVsActual: (month: string) =>
      request<BudgetRow[]>(`/reports/budget-vs-actual?month=${month}`),
  },

  rules: {
    listCategory: () => request<CategoryRule[]>('/rules/category'),
    createCategory: (body: Omit<CategoryRule, 'id' | 'created_at'>) =>
      request<CategoryRule>('/rules/category', { method: 'POST', body: JSON.stringify(body) }),
    deleteCategory: (id: string) => request<void>(`/rules/category/${id}`, { method: 'DELETE' }),
    listRecurring: () => request<RecurringRule[]>('/rules/recurring'),
    createRecurring: (body: Omit<RecurringRule, 'id' | 'created_at'>) =>
      request<RecurringRule>('/rules/recurring', { method: 'POST', body: JSON.stringify(body) }),
    deleteRecurring: (id: string) => request<void>(`/rules/recurring/${id}`, { method: 'DELETE' }),
  },
}

// Domain types shared between client and server responses
export interface Account {
  id: string
  name: string
  type: 'checking' | 'savings' | 'credit' | 'cash'
  currency: string
  balance_cents: number
  created_at: string
}

export interface Envelope {
  id: string
  name: string
  allocated_cents: number
  balance_cents: number
  rollover: boolean
  created_at: string
}

export interface Transaction {
  id: string
  account_id: string
  envelope_id: string | null
  date: string
  payee: string
  amount_cents: number
  memo: string | null
  categorization: 'rule' | 'heuristic' | 'manual' | 'uncategorized'
  envelope_name?: string
}

export interface TransactionQuery {
  accountId?: string
  envelopeId?: string
  from?: string
  to?: string
  uncategorized?: boolean
  limit?: number
  offset?: number
}

export interface TransactionPage {
  rows: Transaction[]
  total: number
  limit: number
  offset: number
}

export interface CreateTransaction {
  accountId: string
  envelopeId?: string
  date: string
  payee: string
  amountCents: number
  memo?: string
}

export interface ImportPreviewRow {
  tempId: string
  date: string
  payee: string
  amountCents: number
  envelopeId: string | null
  ruleId: string | null
  confidence: 'rule' | 'heuristic' | 'uncategorized'
  memo?: string
}

export interface ImportPreview {
  adapter: string
  rows: ImportPreviewRow[]
  skipped: number
}

export interface ImportConfirm {
  batchId: string
  accountId: string
  rows: ImportPreviewRow[]
  overrides?: Record<string, string>
}

export interface ForecastDay {
  date: string
  projectedEvents: Array<{ envelopeId: string; payee: string; amountCents: number }>
  envelopeBalancesCents: Record<string, number>
  totalBalanceCents: number
}

export interface BurnDown {
  envelopeId: string
  name: string
  balanceCents: number
  daysUntilEmpty: number | null
}

export interface ForecastResponse {
  days: ForecastDay[]
  safeToSpendCents: number
  lowestBalanceCents: number
  totalIncomeCents: number
  totalExpenseCents: number
  burnDowns: BurnDown[]
}

export interface SpendingRow {
  envelopeId: string
  envelopeName: string
  allocatedCents: number
  spentCents: number
  transactionCount: number
}

export interface TrendRow {
  month: string
  envelopeId: string
  envelopeName: string
  spentCents: number
  incomeCents: number
}

export interface BudgetRow {
  envelopeId: string
  envelopeName: string
  budgetedCents: number
  spentCents: number
}

export interface CategoryRule {
  id: string
  envelope_id: string
  payee_pattern: string | null
  min_amount_cents: number | null
  max_amount_cents: number | null
  priority: number
  created_at: string
}

export interface RecurringRule {
  id: string
  envelope_id: string
  payee: string
  amount_cents: number
  frequency: string
  start_date: string
  end_date: string | null
  created_at: string
}
