import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type ThemePref = 'dark' | 'light' | 'system'

export interface Prefs {
  theme: ThemePref
  hideBalances: boolean
  /** Minutes of inactivity before the app locks; 0 = never. */
  autoLock: number
  notifyPayments: boolean
  notifyMarketing: boolean
  biometrics: boolean
}

const DEFAULTS: Prefs = {
  theme: 'dark',
  hideBalances: false,
  autoLock: 5,
  notifyPayments: true,
  notifyMarketing: false,
  biometrics: true,
}

const KEY = 'lumo-demo-prefs'

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  return DEFAULTS
}

type Ctx = { prefs: Prefs; setPref: <K extends keyof Prefs>(key: K, value: Prefs[K]) => void }
const PrefsContext = createContext<Ctx | null>(null)

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(load)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs))
    } catch {
      /* ignore */
    }
    const root = document.documentElement
    if (prefs.theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', prefs.theme)
  }, [prefs])

  const setPref: Ctx['setPref'] = (key, value) => setPrefs((p) => ({ ...p, [key]: value }))
  return <PrefsContext.Provider value={{ prefs, setPref }}>{children}</PrefsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function usePrefs() {
  const ctx = useContext(PrefsContext)
  if (!ctx) throw new Error('usePrefs must be used inside <PrefsProvider>')
  return ctx
}
