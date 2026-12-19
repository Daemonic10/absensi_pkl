import { useSyncExternalStore } from 'react'

const KUNCI_TUNDA = 'pwa-instal-tunda-sampai'
const LAMA_TUNDA_MS = 3 * 24 * 60 * 60 * 1000

function sudahDitunda() {
  try {
    return Number(localStorage.getItem(KUNCI_TUNDA) || 0) > Date.now()
  } catch {
    return false
  }
}

let state = {
  prompt: null,          // event beforeinstallprompt yang bisa dipicu tombol "Pasang"
  terpasang: false,      // dibuka dalam mode standalone / baru saja dipasang
  menunggu: null,        // service worker baru yang menunggu diaktifkan
  panduan: false,        // modal langkah pemasangan terbuka
  ditunda: sudahDitunda(),
}

const pendengar = new Set()
const getSnapshot = () => state
const subscribe = (fn) => {
  pendengar.add(fn)
  return () => { pendengar.delete(fn) }
}
const setState = (patch) => {
  state = { ...state, ...patch }
  for (const fn of pendengar) fn()
}

export const usePwa = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

/** Jenis perangkat untuk panduan pemasangan. */
export function perangkatPwa() {
  const ua = navigator.userAgent || ''
  const ios = /iphone|ipad|ipod/i.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios) return 'ios'
  if (/android/i.test(ua)) return 'android'
  return 'desktop'
}

let perluReload = false

function daftarkanServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  const adaKontrol = () => !!navigator.serviceWorker.controller

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (perluReload) window.location.reload()
  })

  navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
    if (reg.waiting && adaKontrol()) setState({ menunggu: reg.waiting })
    reg.addEventListener('updatefound', () => {
      const baru = reg.installing
      if (!baru) return
      baru.addEventListener('statechange', () => {
        if (baru.state === 'installed' && adaKontrol()) setState({ menunggu: baru })
      })
    })
    const cek = () => {
      if (reg.waiting && adaKontrol()) setState({ menunggu: reg.waiting })
      reg.update().catch(() => {})
    }
    setInterval(cek, 60 * 60 * 1000)
    window.addEventListener('focus', cek)
  }).catch(() => {})
}

/** Dipanggil sekali dari main.jsx sebelum render agar event pemasangan tidak terlewat. */
export function inisialisasiPwa() {
  if (typeof window === 'undefined' || window.__pwaSiap) return
  window.__pwaSiap = true
  if (!import.meta.env.PROD) return

  const media = window.matchMedia?.('(display-mode: standalone)')
  const perbaruiTerpasang = () => setState({
    terpasang: !!media?.matches || window.navigator.standalone === true,
  })
  perbaruiTerpasang()
  media?.addEventListener?.('change', perbaruiTerpasang)

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    setState({ prompt: e })
  })
  window.addEventListener('appinstalled', () => {
    setState({ prompt: null, terpasang: true, panduan: false })
  })

  daftarkanServiceWorker()
}

const simpanTunda = () => {
  try { localStorage.setItem(KUNCI_TUNDA, String(Date.now() + LAMA_TUNDA_MS)) } catch { /* abaikan */ }
}

/** Picu dialog pasang bawaan browser; bila tidak tersedia, buka panduan langkah manual. */
export async function pasangPwa() {
  const p = state.prompt
  if (!p) {
    bukaPanduan()
    return null
  }
  p.prompt()
  let pilihan = null
  try { pilihan = await p.userChoice } catch { /* dialog ditutup */ }
  setState({ prompt: null })
  if (pilihan?.outcome === 'accepted') setState({ terpasang: true, panduan: false })
  return pilihan
}

export function bukaPanduan() {
  simpanTunda()
  setState({ panduan: true, ditunda: true })
}

export function tutupPanduan() {
  setState({ panduan: false })
}

/** Sembunyikan tawaran pemasangan otomatis selama 3 hari (tombol di header & pengaturan tetap ada). */
export function tundaTawaran() {
  simpanTunda()
  setState({ ditunda: true })
}

export function muatUlangPwa() {
  const w = state.menunggu
  perluReload = true
  if (!w) return window.location.reload()
  w.postMessage({ type: 'SKIP_WAITING' })
  setTimeout(() => { if (perluReload) window.location.reload() }, 1200)
}
