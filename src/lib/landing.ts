import type { LandingContent } from './api'

/** Shown while the CMS content loads (mirrors the server defaults in server/db.mjs). */
export const DEFAULT_LANDING: LandingContent = {
  heroTitle: 'The bank for your larp',
  heroSubtitle:
    'Groat is a Larp Bank: a working banking app for live-action roleplay. Give every character an account, pay a daily Uitkering, send them on quests, run a casino and trade real stocks, all with in-game money.',
  ctaPrimary: 'Open an account',
  ctaSecondary: 'Try the demo',
  features: [],
  faq: [],
}
