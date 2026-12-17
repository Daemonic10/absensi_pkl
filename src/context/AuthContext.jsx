import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { ambil } from '../lib/data'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [userId, setUserId] = useState(undefined) // undefined = belum dicek
  const [versi, setVersi] = useState(0)
  const [akun, setAkun] = useState({ profil: null, tz: 'Asia/Jakarta', error: null, untuk: null })

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUserId(s?.user?.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) {
      setAkun({ profil: null, tz: 'Asia/Jakarta', error: null, untuk: null })
      return
    }
    let aktif = true
    setAkun({ profil: null, tz: 'Asia/Jakarta', error: null, untuk: null })
    Promise.all([
      ambil(supabase.from('users').select('*').eq('id', userId).single()),
      ambil(supabase.from('pengaturan_sekolah').select('zona_waktu').single())
        .catch(() => ({ zona_waktu: 'Asia/Jakarta' })),
    ]).then(
      ([profil, s]) => aktif && setAkun({ profil, tz: s?.zona_waktu || 'Asia/Jakarta', error: null, untuk: userId }),
      (e) => aktif && setAkun({ profil: null, tz: 'Asia/Jakarta', error: e.message, untuk: userId }),
    )
    return () => { aktif = false }
  }, [userId, versi])

  const muatUlang = useCallback(() => {
    setAkun({ profil: null, tz: 'Asia/Jakarta', error: null, untuk: null })
    setVersi((v) => v + 1)
  }, [])
  const loading = userId === undefined || (userId !== null && akun.untuk !== userId)
  const value = {
    loading,
    profil: userId && !loading ? akun.profil : null,
    error: userId ? akun.error : null,
    tz: akun.tz,
    setTz: (tz) => setAkun((a) => ({ ...a, tz })),
    muatUlang,
    logout: () => supabase.auth.signOut(),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
