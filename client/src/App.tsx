import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/auth'
import { AuthPage } from './features/accounts/AuthPage'
import { Shell } from './components/Shell'
import { AccountsPage } from './features/accounts/AccountsPage'
import { EnvelopesPage } from './features/envelopes/EnvelopesPage'
import { TransactionsPage } from './features/transactions/TransactionsPage'
import { ImportPage } from './features/import/ImportPage'
import { ForecastPage } from './features/forecast/ForecastPage'
import { ReportsPage } from './features/reports/ReportsPage'
import { RulesPage } from './features/rules/RulesPage'

export function App() {
  const auth = useAuthStore()

  if (!auth.isAuthenticated) {
    return (
      <BrowserRouter>
        <Routes>
          <Route path="*" element={<AuthPage onSuccess={() => window.location.reload()} />} />
        </Routes>
      </BrowserRouter>
    )
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Shell onLogout={auth.logout} />}>
          <Route index element={<Navigate to="/envelopes" replace />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="envelopes" element={<EnvelopesPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="forecast" element={<ForecastPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="rules" element={<RulesPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
