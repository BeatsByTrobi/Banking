import type { LandingContent } from './api'

/** Shown while the CMS content loads (mirrors the server defaults in server/db.mjs). */
export const DEFAULT_LANDING: LandingContent = {
  heroTitle: 'Banking, the way it should feel',
  heroSubtitle:
    'Trick is a complete banking app: accounts, cards, payments, savings vaults and a full transaction history, with a daily Uitkering on top.',
  ctaPrimary: 'Open an account',
  ctaSecondary: 'Try the demo',
  features: [],
  faq: [],
}
