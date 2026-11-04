import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type LandingContent, type SiteSettings } from '../lib/api'
import { IS_DEMO } from '../edition'

/** Defaults used until the server answers (or when the app runs without a server). */
export const FALLBACK_SETTINGS: SiteSettings = {
  uitkering: 100,
  startingBalance: 1000,
  casinoEnabled: true,
  marketsEnabled: true,
  gamesEnabled: true,
  signupsOpen: true,
  demoUrl: '',
  announcement: { active: false, text: '' },
}

interface SiteCtx {
  settings: SiteSettings
  landing: LandingContent | null
  online: boolean | null
  refresh: () => Promise<void>
}

const SiteContext = createContext<SiteCtx | null>(null)

export function SiteProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<SiteSettings>(FALLBACK_SETTINGS)
  const [landing, setLanding] = useState<LandingContent | null>(null)
  const [online, setOnline] = useState<boolean | null>(null)

  const refresh = useCallback(async () => {
    if (IS_DEMO) return setOnline(true)
    try {
      const data = await api<{ settings: SiteSettings; landing: LandingContent }>('GET', '/public/site')
      setSettings(data.settings)
      setLanding(data.landing)
      setOnline(true)
    } catch {
      setOnline(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    const t = window.setInterval(() => document.visibilityState === 'visible' && refresh(), 60_000)
    return () => window.clearInterval(t)
  }, [refresh])

  return <SiteContext.Provider value={{ settings, landing, online, refresh }}>{children}</SiteContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSite() {
  const ctx = useContext(SiteContext)
  if (!ctx) throw new Error('useSite must be used inside <SiteProvider>')
  return ctx
}
