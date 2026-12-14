import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Loading } from './ui'

/** mobile=true: navigasi bawah (siswa). Selain itu tab di atas. */
export default function Layout({ menu, mobile = false }) {
  const { profil, logout } = useAuth()
  const link = ({ isActive }) =>
    mobile
      ? `flex flex-1 flex-col items-center gap-1 py-2 text-xs ${isActive ? 'font-semibold text-teal-700' : 'text-slate-500'}`
      : `flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${isActive ? 'border-teal-700 font-semibold text-teal-700' : 'border-transparent text-slate-600'}`
  const nav = menu.map(({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={link}><Icon className={mobile ? 'size-5' : 'size-4'} />{label}</NavLink>
  ))
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-[1100] bg-teal-700 text-white print:hidden">
        <div className={`mx-auto flex items-center justify-between px-4 py-3 ${mobile ? 'max-w-md' : 'max-w-6xl'}`}>
          <div>
            <p className="text-sm font-semibold">{profil.nama}</p>
            <p className="text-xs text-teal-100">
              {{ superadmin: 'Koordinator PKL', guru: 'Guru Pembimbing', siswa: [profil.kelas, profil.jurusan].filter(Boolean).join(' · ') || 'Siswa' }[profil.role]}
            </p>
          </div>
          <button onClick={logout} className="flex items-center gap-1 text-sm"><LogOut className="size-4" />Keluar</button>
        </div>
      </header>
      {!mobile && <nav className="flex justify-start overflow-x-auto border-b border-slate-200 bg-white px-2 print:hidden">{nav}</nav>}
      <main className={`mx-auto p-4 print:max-w-none print:p-0 ${mobile ? 'max-w-md pb-24' : 'max-w-6xl'}`}><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
      {mobile && (
        <nav className="fixed inset-x-0 bottom-0 z-[1100] border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-md">{nav}</div>
        </nav>
      )}
    </div>
  )
}
