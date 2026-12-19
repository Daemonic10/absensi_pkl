/* Service worker Absensi & Jurnal PKL.
 * - Navigasi: network-first, fallback ke index.html / offline.html.
 * - Aset statis: cache-first.
 * - API dan Supabase (origin lain): tidak di-cache, selalu jaringan.
 */
const VERSI = 'v1'
const PRECACHE = `absensi-pkl-${VERSI}`
const RUNTIME = `absensi-pkl-runtime-${VERSI}`
const HALAMAN_OFFLINE = '/offline.html'
const INDEX = new Request('/index.html')
const PRECACHE_URLS = [
  '/',
  '/index.html',
  HALAMAN_OFFLINE,
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
]
const EKSTENSI_ASET = /\.(?:css|js|mjs|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf)$/i

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE)
    // Satu file gagal tidak menggagalkan instalasi; file lain tetap tersedia offline.
    await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)))
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const kunci = await caches.keys()
    await Promise.all(
      kunci
        .filter((k) => k.startsWith('absensi-pkl-') && k !== PRECACHE && k !== RUNTIME)
        .map((k) => caches.delete(k)),
    )
    await self.clients.claim()
  })())
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return

  if (req.mode === 'navigate') {
    event.respondWith(navigasi(req))
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || EKSTENSI_ASET.test(url.pathname)) {
    event.respondWith(cacheDulu(req))
  }
})

async function navigasi(req) {
  const cache = await caches.open(RUNTIME)
  try {
    const res = await fetch(req)
    const html = res.headers.get('content-type')?.includes('text/html')
    if (res.ok && html) cache.put(INDEX, res.clone())
    return res
  } catch {
    return (await cache.match(INDEX))
      || (await caches.match(INDEX))
      || (await caches.match(HALAMAN_OFFLINE))
      || Response.error()
  }
}

async function cacheDulu(req) {
  const tersimpan = await caches.match(req)
  if (tersimpan) return tersimpan
  const res = await fetch(req)
  if (res.ok) {
    const cache = await caches.open(RUNTIME)
    cache.put(req, res.clone())
  }
  return res
}
