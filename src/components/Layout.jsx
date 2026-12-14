import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Loading } from './ui'

/** mobile=true: navigasi bawah (siswa). Selain itu: bawah di layar kecil, tab di atas di layar md ke atas. */
export default function Layout({ menu, mobile = false }) {
  const { profil, logout } = useAuth()
  const inisial = (profil.nama || '?').trim().charAt(0).toUpperCase()

  const linkBawah = ({ isActive }) =>
    `flex min-h-11 min-w-[4rem] flex-1 flex-col items-center justify-center gap-0.5 text-[10px] ${isActive ? '' : 'text-white/60 hover:text-white'}`
  const linkAtas = ({ isActive }) =>
    `flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm ${isActive ? 'bg-[#FFC629] font-semibold text-black' : 'text-neutral-600 hover:bg-black/5'}`

  const navBawah = menu.map(({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={linkBawah}>
      {({ isActive }) =>
        isActive ? (
          <span className="grid size-11 place-items-center rounded-full bg-[#FFC629] text-black">
            <Icon className="size-5" />
            <span className="sr-only">{label}</span>
          </span>
        ) : (
          <>
            <Icon className="size-5" />
            <span className="max-w-full truncate px-1">{label}</span>
          </>
        )
      }
    </NavLink>
  ))
  const navAtas = !mobile && menu.map(({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={linkAtas}><Icon className="size-4" />{label}</NavLink>
  ))

  return (
    <div className="min-h-dvh bg-[#F8F8F7] tabular-nums text-neutral-900 print:bg-white">
      <header className="sticky top-0 z-[1100] border-b border-black/5 bg-[#F8F8F7] print:hidden">
        <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-3 ${mobile ? 'max-w-md' : 'max-w-6xl'}`}>
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-full bg-black text-sm font-semibold text-[#FFC629]">{inisial}</div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">{profil.nama}</p>
              <p className="truncate text-xs text-neutral-500">
                {{ superadmin: 'Koordinator PKL', guru: 'Guru Pembimbing', siswa: [profil.kelas, profil.jurusan].filter(Boolean).join(' · ') || 'Siswa' }[profil.role]}
              </p>
            </div>
          </div>
          <button onClick={logout} aria-label="Keluar"
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-black/10 bg-white px-3 text-sm font-medium hover:border-black sm:px-4">
            <LogOut className="size-4" /><span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>
      {!mobile && (
        <nav className="hidden border-b border-black/5 bg-[#F8F8F7] md:block print:hidden">
          <div className="mx-auto flex max-w-6xl justify-start gap-1 overflow-x-auto px-4 py-2">{navAtas}</div>
        </nav>
      )}
      <main className={`mx-auto p-4 print:max-w-none print:p-0 sm:p-6 ${mobile ? 'max-w-md pb-28' : 'max-w-6xl pb-28 md:pb-8'}`}>
        <Suspense fallback={<Loading />}><Outlet /></Suspense>
      </main>
      <nav className={`fixed inset-x-0 bottom-0 z-[1100] print:hidden ${mobile ? '' : 'md:hidden'}`}>
        <div className={`mx-auto flex items-center overflow-x-auto rounded-t-3xl bg-black px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${mobile ? 'max-w-md' : ''}`}>
          {navBawah}
        </div>
      </nav>
    </div>
  )
}