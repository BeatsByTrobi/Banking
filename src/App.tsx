import type { ReactNode } from 'react'
import { HashRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { PrefsProvider } from './store/Prefs'
import { SiteProvider, useSite } from './store/Site'
import { AuthProvider } from './auth/AuthContext'
import { RequireAuth } from './auth/RequireAuth'
import { ToastProvider } from './components/Toast'
import { AppLayout, Logo } from './components/Layout'
import Login from './pages/Login'
import DemoWelcome from './pages/DemoWelcome'
import { IS_DEMO } from './edition'
import Landing from './pages/Landing'
import HomePage from './pages/Home'
import TransactionsPage from './pages/Transactions'
import NewTransactionPage from './pages/NewTransaction'
import PaymentsPage from './pages/Payments'
import CardsPage from './pages/Cards'
import AnalyticsPage from './pages/Analytics'
import CasinoPage from './pages/Casino'
import ProfilePage from './pages/Profile'
import NewsPage, { NewsArticle } from './pages/News'
import InboxPage from './pages/Inbox'
import SupportPage from './pages/Support'
import AdminSupport from './admin/Support'
import { AdminGuard, AdminLayout, AdminLogin, AdminOverview, AdminSettings } from './admin/Admin'
import AdminUsers from './admin/Users'
import AdminTransactions from './admin/Transactions'
import { AdminLanding, AdminNews, AdminNewsletters, AdminNotifications } from './admin/Content'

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

/** The casino can be closed by the bank's admins. */
function FeatureGate({ flag, name, children }: { flag: 'casinoEnabled'; name: string; children: ReactNode }) {
  const { settings } = useSite()
  if (settings[flag]) return <>{children}</>
  return (
    <div className="page center-page">
      <h1>The {name} is closed</h1>
      <p className="muted">Trick has closed the {name} for now. Check the news for when it reopens.</p>
      <Link to="/news" className="btn">
        Read the news
      </Link>
    </div>
  )
}

function PublicArticle() {
  return (
    <div className="landing">
      <header className="landing-nav">
        <Link to="/welcome">
          <Logo />
        </Link>
      </header>
      <NewsArticle back="/welcome" />
    </div>
  )
}

// HashRouter keeps deep links working on any host without server rewrites.
// Each signed-in player gets their own BankProvider + SyncProvider (see RequireAuth).
export default function App() {
  return (
    <PrefsProvider>
      <SiteProvider>
        <AuthProvider>
          <ToastProvider>
            <HashRouter>
              <Routes>
                {IS_DEMO ? (
                  <>
                    {/* The demo site: a sandbox only. No landing page, sign-up or admin. */}
                    <Route path="/login" element={<DemoWelcome />} />
                    <Route path="/welcome" element={<Navigate to="/login" replace />} />
                  </>
                ) : (
                  <>
                    <Route path="/welcome" element={<Landing />} />
                    <Route path="/welcome/news/:id" element={<PublicArticle />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/signup" element={<Login />} />
                    <Route path="/admin/login" element={<AdminLogin />} />
                  </>
                )}

                <Route
                  path="/admin"
                  element={
                    IS_DEMO ? (
                      <Navigate to="/" replace />
                    ) : (
                      <AdminGuard>
                        <AdminLayout />
                      </AdminGuard>
                    )
                  }
                >
                  <Route index element={<AdminOverview />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route path="transactions" element={<AdminTransactions />} />
                  <Route path="support" element={<AdminSupport />} />
                  <Route path="news" element={<AdminNews />} />
                  <Route path="notifications" element={<AdminNotifications />} />
                  <Route path="newsletters" element={<AdminNewsletters />} />
                  <Route path="landing" element={<AdminLanding />} />
                  <Route path="settings" element={<AdminSettings />} />
                  <Route path="*" element={<Navigate to="/admin" replace />} />
                </Route>

                <Route
                  element={
                    <RequireAuth>
                      <AppLayout />
                    </RequireAuth>
                  }
                >
                  <Route index element={<HomePage />} />
                  <Route path="transactions" element={<TransactionsPage />} />
                  <Route path="transactions/new" element={<NewTransactionPage />} />
                  <Route path="payments" element={<PaymentsPage />} />
                  <Route path="cards" element={<CardsPage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route
                    path="casino"
                    element={
                      <FeatureGate flag="casinoEnabled" name="casino">
                        <CasinoPage />
                      </FeatureGate>
                    }
                  />
                  <Route path="news" element={<NewsPage />} />
                  <Route path="news/:id" element={<NewsArticle />} />
                  <Route path="inbox" element={<InboxPage />} />
                  <Route path="support" element={<SupportPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </HashRouter>
          </ToastProvider>
        </AuthProvider>
      </SiteProvider>
    </PrefsProvider>
  )
}
