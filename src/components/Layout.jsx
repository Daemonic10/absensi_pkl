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
      ? `-mt-px flex flex-1 flex-col items-center gap-1 border-t-2 py-2 text-xs ${isActive ? 'border-teal-700 font-semibold text-teal-700' : 'border-transparent text-neutral-500'}`
      : `flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm ${isActive ? 'border-teal-700 font-semibold text-teal-700' : 'border-transparent text-neutral-600 hover:text-neutral-900'}`
  const nav = menu.map(({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={link}><Icon className={mobile ? 'size-5' : 'size-4'} />{label}</NavLink>
  ))
  return (
    <div className="min-h-dvh bg-[#F8F8F7] tabular-nums text-neutral-900 print:bg-white">
      <header className="sticky top-0 z-[1100] border-b border-neutral-200 bg-[#F8F8F7] print:hidden">
        <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-3 ${mobile ? 'max-w-md' : 'max-w-6xl'}`}>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{profil.nama}</p>
            <p className="truncate text-xs text-neutral-500">
              {{ superadmin: 'Koordinator PKL', guru: 'Guru Pembimbing', siswa: [profil.kelas, profil.jurusan].filter(Boolean).join(' · ') || 'Siswa' }[profil.role]}
            </p>
          </div>
          <button onClick={logout} className="flex shrink-0 items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium hover:border-neutral-900">
            <LogOut className="size-3.5" />Keluar
          </button>
        </div>
      </header>
      {!mobile && (
        <nav className="border-b border-neutral-200 bg-[#F8F8F7] print:hidden">
          <div className="mx-auto flex max-w-6xl justify-start overflow-x-auto px-2">{nav}</div>
        </nav>
      )}
      <main className={`mx-auto p-4 print:max-w-none print:p-0 ${mobile ? 'max-w-md pb-24' : 'max-w-6xl'}`}><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
      {mobile && (
        <nav className="fixed inset-x-0 bottom-0 z-[1100] border-t border-neutral-200 bg-[#F8F8F7] pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-md">{nav}</div>
        </nav>
      )}
    </div>
  )
}