import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, type Grant, type ServerNotification } from '../lib/api'
import { useAuth } from '../auth/AuthContext'
import { useBank } from './BankContext'
import { useToast } from '../components/Toast'
import { money } from '../lib/format'

const POLL_MS = 20_000

interface SyncCtx {
  notifications: ServerNotification[]
  unread: number
  unreadTickets: number
  markRead: (ids: string[] | 'all') => void
  refresh: () => void
}

const SyncContext = createContext<SyncCtx>({ notifications: [], unread: 0, unreadTickets: 0, markRead: () => {}, refresh: () => {} })

/**
 * Keeps a signed-in player in touch with the bank: news and notifications from
 * the admins, balance adjustments ("grants"), and account suspension.
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth()
  const { actions } = useBank()
  const toast = useToast()
  const [notifications, setNotifications] = useState<ServerNotification[]>([])
  const [unreadTickets, setUnreadTickets] = useState(0)
  const seen = useRef<Set<string> | null>(null)
  const server = !!user && !user.isDemo

  const refresh = useCallback(async () => {
    if (!server) return
    try {
      const data = await api<{ notifications: ServerNotification[]; grants: Grant[]; unreadTickets: number }>('GET', '/sync')
      setUnreadTickets(data.unreadTickets ?? 0)
      // Toast anything new since the last poll (not on the very first load).
      if (seen.current) for (const n of data.notifications) if (!seen.current.has(n.id) && !n.read) toast(n.title)
      seen.current = new Set(data.notifications.map((n) => n.id))
      setNotifications(data.notifications)
      if (data.grants.length) {
        for (const g of data.grants) {
          actions.applyGrant(g)
          toast(`${g.reason}: ${money(g.amount, 'EUR', { sign: true })}`)
        }
        // Acknowledge after the new balance has been saved; applyGrant ignores repeats.
        window.setTimeout(() => api('POST', '/grants/ack', { ids: data.grants.map((g) => g.id) }).catch(() => {}), 2500)
      }
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) logout(e.message)
    }
  }, [server, actions, toast, logout])

  useEffect(() => {
    if (!server) return
    refresh()
    const t = window.setInterval(() => document.visibilityState === 'visible' && refresh(), POLL_MS)
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(t)
      window.removeEventListener('focus', onFocus)
    }
  }, [server, refresh])

  const markRead = useCallback(
    (ids: string[] | 'all') => {
      setNotifications((ns) => ns.map((n) => (ids === 'all' || ids.includes(n.id) ? { ...n, read: true } : n)))
      if (server) api('POST', '/notifications/read', ids === 'all' ? { all: true } : { ids }).catch(() => {})
    },
    [server],
  )

  return <SyncContext.Provider value={{ notifications, unread: notifications.filter((n) => !n.read).length, unreadTickets, markRead, refresh }}>{children}</SyncContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useSync = () => useContext(SyncContext)
