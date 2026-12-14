import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Alert, Button, Loading } from './ui'

export const BERANDA = { superadmin: '/admin', guru: '/guru', siswa: '/siswa' }

export default function ProtectedRoute({ role }) {
  const { loading, profil, error, logout } = useAuth()
  if (loading) return <Loading />
  if (error) return (
    <div className="grid min-h-dvh place-items-center bg-[#F8F8F7] p-4 tabular-nums">
      <div className="w-full max-w-sm space-y-3 rounded-3xl border border-black/5 bg-[#F1F1EF] p-5">
        <Alert>Gagal memuat profil: {error}</Alert>
        <Button onClick={logout} className="w-full">Keluar</Button>
      </div>
    </div>
  )
  if (!profil) return <Navigate to="/login" replace />
  if (profil.role !== role) return <Navigate to={BERANDA[profil.role]} replace />
  return <Outlet />
}