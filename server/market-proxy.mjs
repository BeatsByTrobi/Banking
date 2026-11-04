// Same-origin proxy for live market data.
//
// Browsers cannot call Yahoo Finance directly (no CORS headers), so the app
// asks this proxy instead. Only three read-only endpoints are forwarded and
// identical requests within a few seconds share one upstream call.

const UPSTREAM = 'https://query1.finance.yahoo.com'
const ALLOWED = [/^\/v8\/finance\/spark$/, /^\/v8\/finance\/chart\/[A-Za-z0-9.^=\-]{1,20}$/, /^\/v1\/finance\/search$/]
const TTL_MS = 4000
const cache = new Map()

export async function handleMarketRequest(req, res) {
  const url = new URL(req.url, 'http://local')
  let path
  try {
    path = decodeURIComponent(url.pathname)
  } catch {
    path = ''
  }
  if (req.method !== 'GET' || !ALLOWED.some((re) => re.test(path))) {
    res.statusCode = 404
    res.setHeader('content-type', 'application/json')
    return res.end('{"error":"not found"}')
  }
  const target = UPSTREAM + url.pathname + url.search
  let entry = cache.get(target)
  if (!entry || Date.now() - entry.at > TTL_MS) {
    entry = {
      at: Date.now(),
      result: fetch(target, { headers: { 'user-agent': 'Mozilla/5.0 (Groat larp bank)', accept: 'application/json' } })
        .then(async (r) => ({ status: r.status, body: await r.text() }))
        .catch(() => ({ status: 502, body: '{"error":"market data unavailable"}' })),
    }
    cache.set(target, entry)
    if (cache.size > 500) cache.delete(cache.keys().next().value)
  }
  const { status, body } = await entry.result
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(body)
}

/** Vite plugin: mounts the market proxy (/api/yahoo) and the Groat API (/api) for `vite` and `vite preview`. */
export function larpServer() {
  // Block body on purpose: a function returned from configureServer is treated by Vite as a post-hook.
  const mount = async (server) => {
    server.middlewares.use('/api/yahoo', (req, res) => handleMarketRequest(req, res))
    // The demo edition is a sandbox: it never gets the bank API or opens the database.
    if (server.config.mode === 'demo') return
    const { handleApi } = await import('./api.mjs')
    server.middlewares.use('/api', (req, res) => handleApi(req, res))
  }
  return { name: 'larp-bank-server', configureServer: mount, configurePreviewServer: mount }
}
