import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { pesanGalat } from './galat'

export async function ambil(query) {
  const { data, error } = await query
  if (error) throw new Error(pesanGalat(error.message))
  return data
}

/** Supabase membatasi 1000 baris per permintaan, jadi ambil bertahap. */
export async function ambilSemua(buatQuery) {
  const semua = []
  for (let dari = 0; ; dari += 1000) {
    const bagian = await ambil(buatQuery().range(dari, dari + 999))
    semua.push(...bagian)
    if (bagian.length < 1000) return semua
  }
}

export const rpc = (nama, args) => ambil(supabase.rpc(nama, args))

export async function apiUsers(method, body) {
  const { data } = await supabase.auth.getSession()
  let res
  try {
    res = await fetch('/api/users', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.')
  }
  const json = await res.json().catch(() => ({ error: 'API /api/users tidak tersedia (gunakan "vercel dev" saat lokal)' }))
  if (!res.ok) throw new Error(pesanGalat(json.error || 'Terjadi kesalahan pada server', 'Terjadi kesalahan pada server'))
  return json
}

/** Muat data async; `muat()` memuat ulang tanpa menghapus data lama bila gagal. */
export function useData(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true, refreshing: false })
  const [versi, setVersi] = useState(0)
  useEffect(() => {
    let aktif = true
    setState((s) => ({
      data: s.data,
      error: null,
      loading: s.data === null,
      refreshing: s.data !== null,
    }))
    loader().then(
      (data) => aktif && setState({ data, error: null, loading: false, refreshing: false }),
      (e) => aktif && setState((s) => ({
        data: s.data,
        error: pesanGalat(e?.message, 'Terjadi kesalahan. Coba lagi beberapa saat lagi.'),
        loading: false,
        refreshing: false,
      })),
    )
    return () => { aktif = false }
  }, [versi, ...deps])
  const muat = useCallback(() => {
    setState((s) => ({
      data: s.data,
      error: null,
      loading: s.data === null,
      refreshing: s.data !== null,
    }))
    setVersi((v) => v + 1)
  }, [])
  return { ...state, muat }
}
