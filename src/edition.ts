/**
 * Groat ships as two separate sites from one codebase:
 * - main (default): accounts on the server, landing page, admin dashboard.
 * - demo (`vite --mode demo`, built to dist-demo/): a local sandbox with sample
 *   data for demo.groat.wtf. It never talks to the bank's API or database.
 */
export const IS_DEMO = import.meta.env.VITE_EDITION === 'demo'
/** Where the demo lives, as seen from the main site (an admin setting can override it). */
export const DEMO_URL: string = import.meta.env.VITE_DEMO_URL ?? ''
/** Where the real bank lives, as seen from the demo. */
export const MAIN_URL: string = import.meta.env.VITE_MAIN_URL ?? 'https://groat.wtf'
