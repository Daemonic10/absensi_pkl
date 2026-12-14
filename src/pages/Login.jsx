import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ClipboardCheck } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { BERANDA } from '../components/ProtectedRoute'
import { Alert, Button, Card, Field, inputCls } from '../components/ui'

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
    if (error) setError('Username/email atau password salah')
    setSibuk(false)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-teal-800 p-4">
      <Card className="w-full max-w-sm p-6">
        <form onSubmit={masuk} className="space-y-4">
          <div className="text-center">
            <ClipboardCheck className="mx-auto size-10 text-teal-700" />
            <h1 className="mt-2 text-lg font-bold">Absensi & Jurnal PKL</h1>
          </div>
          <Alert>{error}</Alert>
          <Field label="Username atau email"><input className={inputCls} value={akun} onChange={(e) => setAkun(e.target.value)} autoCapitalize="none" autoComplete="username" required /></Field>
          <Field label="Password"><input type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
          <Button type="submit" className="w-full" loading={sibuk}>Masuk</Button>
        </form>
      </Card>
    </div>
  )
}
