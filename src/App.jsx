import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { BarChart3, Building2, ClipboardList, FileCheck2, GraduationCap, Home, MailPlus, PencilLine, Radio, School, UserCog, Users } from 'lucide-react'
import ProtectedRoute from './components/ProtectedRoute'
import Pwa from './components/Pwa'
import Layout from './components/Layout'
import Login from './pages/Login'

const Laporan = lazy(() => import('./components/Laporan'))
const Industri = lazy(() => import('./pages/admin/Industri'))
const Akun = lazy(() => import('./pages/admin/Akun'))
const Sekolah = lazy(() => import('./pages/admin/Sekolah'))
const Monitoring = lazy(() => import('./pages/guru/Monitoring'))
const Bimbingan = lazy(() => import('./pages/guru/Bimbingan'))
const Validasi = lazy(() => import('./pages/guru/Validasi'))
const Beranda = lazy(() => import('./pages/siswa/Beranda'))
const Izin = lazy(() => import('./pages/siswa/Izin'))
const Riwayat = lazy(() => import('./pages/siswa/Riwayat'))
const Koreksi = lazy(() => import('./pages/siswa/Koreksi'))

const menuAdmin = [
  { to: '/admin', end: true, label: 'Rekap', icon: BarChart3 },
  { to: '/admin/industri', label: 'Industri', icon: Building2 },
  { to: '/admin/guru', label: 'Guru', icon: UserCog },
  { to: '/admin/siswa', label: 'Siswa', icon: GraduationCap },
  { to: '/admin/sekolah', label: 'Sekolah', icon: School },
]
const menuGuru = [
  { to: '/guru', end: true, label: 'Monitoring', icon: Radio },
  { to: '/guru/bimbingan', label: 'Bimbingan', icon: Users },
  { to: '/guru/validasi', label: 'Validasi', icon: FileCheck2 },
  { to: '/guru/laporan', label: 'Laporan', icon: BarChart3 },
]
const menuSiswa = [
  { to: '/siswa', end: true, label: 'Absen', icon: Home },
  { to: '/siswa/izin', label: 'Izin/Libur', icon: MailPlus },
  { to: '/siswa/riwayat', label: 'Riwayat', icon: ClipboardList },
  { to: '/siswa/koreksi', label: 'Koreksi', icon: PencilLine },
]

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute role="superadmin" />}>
          <Route path="/admin" element={<Layout menu={menuAdmin} />}>
            <Route index element={<Laporan />} />
            <Route path="industri" element={<Industri />} />
            <Route path="guru" element={<Akun key="guru" role="guru" />} />
            <Route path="siswa" element={<Akun key="siswa" role="siswa" />} />
            <Route path="sekolah" element={<Sekolah />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute role="guru" />}>
          <Route path="/guru" element={<Layout menu={menuGuru} />}>
            <Route index element={<Monitoring />} />
            <Route path="bimbingan" element={<Bimbingan />} />
            <Route path="validasi" element={<Validasi />} />
            <Route path="laporan" element={<Laporan />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute role="siswa" />}>
          <Route path="/siswa" element={<Layout menu={menuSiswa} mobile />}>
            <Route index element={<Beranda />} />
            <Route path="izin" element={<Izin />} />
            <Route path="riwayat" element={<Riwayat />} />
            <Route path="koreksi" element={<Koreksi />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      <Pwa />
    </>
  )
}
