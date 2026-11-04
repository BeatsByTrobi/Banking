import { HashRouter, Link, Route, Routes } from 'react-router-dom'
import { PrefsProvider } from './store/Prefs'
import { AuthProvider } from './auth/AuthContext'
import { BankProvider } from './store/BankContext'
import { RequireAuth } from './auth/RequireAuth'
import { ToastProvider } from './components/Toast'
import { AppLayout } from './components/Layout'
import Login from './pages/Login'
import HomePage from './pages/Home'
import TransactionsPage from './pages/Transactions'
import PaymentsPage from './pages/Payments'
import CardsPage from './pages/Cards'
import AnalyticsPage from './pages/Analytics'
import InvestPage from './pages/Invest'
import ProfilePage from './pages/Profile'

function NotFound() {
  return (
    <div className="page center-page">
      <h1>Page not found</h1>
      <Link to="/" className="btn primary">
        Back home
      </Link>
    </div>
  )
}

// HashRouter keeps deep links working on static hosts without server rewrites.
export default function App() {
  return (
    <PrefsProvider>
      <AuthProvider>
        <BankProvider>
          <ToastProvider>
            <HashRouter>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route
                  element={
                    <RequireAuth>
                      <AppLayout />
                    </RequireAuth>
                  }
                >
                  <Route index element={<HomePage />} />
                  <Route path="transactions" element={<TransactionsPage />} />
                  <Route path="payments" element={<PaymentsPage />} />
                  <Route path="cards" element={<CardsPage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route path="invest" element={<InvestPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </HashRouter>
          </ToastProvider>
        </BankProvider>
      </AuthProvider>
    </PrefsProvider>
  )
}
