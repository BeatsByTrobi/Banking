import { HashRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { PrefsProvider } from './store/Prefs'
import { AuthProvider } from './auth/AuthContext'
import { RequireAuth } from './auth/RequireAuth'
import { ToastProvider } from './components/Toast'
import { AppLayout } from './components/Layout'
import Login from './pages/Login'
import HomePage from './pages/Home'
import TransactionsPage from './pages/Transactions'
import PaymentsPage from './pages/Payments'
import CardsPage from './pages/Cards'
import AnalyticsPage from './pages/Analytics'
import MarketsPage from './pages/Markets'
import MarketDetail from './pages/MarketDetail'
import CasinoPage from './pages/Casino'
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

// HashRouter keeps deep links working on any host without server rewrites.
// Each signed-in player gets their own BankProvider + MarketProvider (see RequireAuth).
export default function App() {
  return (
    <PrefsProvider>
      <AuthProvider>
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
                  <Route path="casino" element={<CasinoPage />} />
                  <Route path="markets" element={<MarketsPage />} />
                  <Route path="markets/:symbol" element={<MarketDetail />} />
                  <Route path="invest" element={<Navigate to="/markets" replace />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
          </HashRouter>
        </ToastProvider>
      </AuthProvider>
    </PrefsProvider>
  )
}
