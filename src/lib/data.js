import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

export async function ambil(query) {
  const { data, error } = await query
  if (error) throw new Error(error.message)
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
  const res = await fetch('/api/users', {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({ error: 'API /api/users tidak tersedia (gunakan "vercel dev" saat lokal)' }))
  if (!res.ok) throw new Error(json.error || 'Terjadi kesalahan pada server')
  return json
}

/** Muat data async; `muat()` untuk memuat ulang. */
export function useData(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const [versi, setVersi] = useState(0)
  useEffect(() => {
    let aktif = true
    loader().then(
      (data) => aktif && setState({ data, error: null, loading: false }),
      (e) => aktif && setState({ data: null, error: e.message, loading: false }),
    )
    return () => { aktif = false }
  }, [versi, ...deps])
  const muat = useCallback(() => setVersi((v) => v + 1), [])
  return { ...state, muat }
}
