import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ClipboardCheck } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { BERANDA } from '../components/ProtectedRoute'
import { Alert, Button, Field, inputCls } from '../components/ui'

const DOMAIN = import.meta.env.VITE_LOGIN_DOMAIN || 'pkl.local'

export default function Login() {
  const { profil } = useAuth()
  const [akun, setAkun] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sibuk, setSibuk] = useState(false)
  if (profil) return <Navigate to={BERANDA[profil.role]} replace />

  const masuk = async (e) => {
    e.preventDefault()
    setSibuk(true); setError('')
    const u = akun.trim().toLowerCase()
    const { error } = await supabase.auth.signInWithPassword({ email: u.includes('@') ? u : `${u}@${DOMAIN}`, password })
    if (error) setError(u.includes('@')
      ? 'Email atau password salah'
      : 'Gunakan alamat email lengkap (mis. nama@gmail.com), atau periksa username dan password Anda')
    setSibuk(false)
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-black p-4 tabular-nums">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-full bg-brand text-black"><ClipboardCheck className="size-8" /></div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">Absensi &amp; Jurnal PKL</h1>
          <p className="mt-1 text-sm text-white/60">Masuk untuk melanjutkan</p>
        </div>
        <form onSubmit={masuk} className="space-y-4 rounded-3xl bg-canvas p-5 sm:p-6">
          <Alert>{error}</Alert>
          <Field label="Email atau username"><input className={inputCls} value={akun} onChange={(e) => setAkun(e.target.value)} placeholder="nama@gmail.com" autoCapitalize="none" autoComplete="username" required /></Field>
          <Field label="Password"><input type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
          <Button type="submit" className="w-full" loading={sibuk}>Masuk</Button>
        </form>
      </div>
    </div>
  )
}
