import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Alert, Button, Loading } from './ui'

export const BERANDA = { superadmin: '/admin', guru: '/guru', siswa: '/siswa' }

export default function ProtectedRoute({ role }) {
  const { loading, profil, error, logout } = useAuth()
  if (loading) return <Loading />
  if (error) return (
    <div className="mx-auto max-w-sm space-y-3 p-6 tabular-nums"><Alert>Gagal memuat profil: {error}</Alert><Button onClick={logout}>Keluar</Button></div>
  )
  if (!profil) return <Navigate to="/login" replace />
  if (profil.role !== role) return <Navigate to={BERANDA[profil.role]} replace />
  return <Outlet />
}