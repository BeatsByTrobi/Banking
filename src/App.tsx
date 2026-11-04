import type { ReactNode } from 'react'
import { HashRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { PrefsProvider } from './store/Prefs'
import { SiteProvider, useSite } from './store/Site'
import { AuthProvider } from './auth/AuthContext'
import { RequireAuth } from './auth/RequireAuth'
import { useBank } from './store/BankContext'
import { ToastProvider } from './components/Toast'
import { AppLayout, Logo } from './components/Layout'
import Login from './pages/Login'
import DemoWelcome from './pages/DemoWelcome'
import { IS_DEMO } from './edition'
import Landing from './pages/Landing'
import HomePage from './pages/Home'
import TransactionsPage from './pages/Transactions'
import PaymentsPage from './pages/Payments'
import CardsPage from './pages/Cards'
import AnalyticsPage from './pages/Analytics'
import MarketsPage from './pages/Markets'
import MarketDetail from './pages/MarketDetail'
import CasinoPage from './pages/Casino'
import ProfilePage from './pages/Profile'
import NewsPage, { NewsArticle } from './pages/News'
import InboxPage from './pages/Inbox'
import QuestsPage from './pages/Quests'
import GamesPage from './pages/Games'
import SupportPage from './pages/Support'
import AdminSupport from './admin/Support'
import { AdminGuard, AdminLayout, AdminLogin, AdminOverview, AdminSettings } from './admin/Admin'
import AdminUsers from './admin/Users'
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

/** Casino and Markets can be closed by the bank's admins. */
function FeatureGate({ flag, name, children }: { flag: 'casinoEnabled' | 'marketsEnabled' | 'gamesEnabled'; name: string; children: ReactNode }) {
  const { settings } = useSite()
  if (settings[flag]) return <>{children}</>
  return (
    <div className="page center-page">
      <h1>The {name} is closed</h1>
      <p className="muted">The Larp Bank has closed the {name} for now. Check the news for when it reopens.</p>
      <Link to="/news" className="btn">
        Read the news
      </Link>
    </div>
  )
}

/** In the app, reading an article counts toward the first quest. */
function AppArticle() {
  const { actions } = useBank()
  return <NewsArticle onRead={actions.readNews} />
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
// Each signed-in player gets their own BankProvider + MarketProvider + SyncProvider (see RequireAuth).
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
                  <Route
                    path="markets"
                    element={
                      <FeatureGate flag="marketsEnabled" name="market">
                        <MarketsPage />
                      </FeatureGate>
                    }
                  />
                  <Route
                    path="markets/:symbol"
                    element={
                      <FeatureGate flag="marketsEnabled" name="market">
                        <MarketDetail />
                      </FeatureGate>
                    }
                  />
                  <Route path="news" element={<NewsPage />} />
                  <Route path="news/:id" element={<AppArticle />} />
                  <Route path="inbox" element={<InboxPage />} />
                  <Route path="quests" element={<QuestsPage />} />
                  <Route
                    path="games"
                    element={
                      <FeatureGate flag="gamesEnabled" name="games">
                        <GamesPage />
                      </FeatureGate>
                    }
                  />
                  <Route path="support" element={<SupportPage />} />
                  <Route path="invest" element={<Navigate to="/markets" replace />} />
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
