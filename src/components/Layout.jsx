import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Download, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { pasangPwa, usePwa } from '../lib/pwa'
import PengaturanAkun from './PengaturanAkun'
import { Loading } from './ui'

/**
 * mobile=true  : navigasi bawah mengambang (siswa), lebar konten maks. 28rem.
 * mobile=false : HP = navigasi bawah, laptop (md+) = tab pil di bawah header.
 */
export default function Layout({ menu, mobile = false }) {
  const { profil, logout } = useAuth()
  const { terpasang } = usePwa()
  const inisial = (profil.nama || '?').trim().charAt(0).toUpperCase()
  const lebar = mobile ? 'max-w-md' : 'max-w-6xl'

  const linkAtas = ({ isActive }) =>
    `flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm transition-colors ${isActive ? 'bg-brand font-semibold text-black' : 'text-neutral-600 hover:bg-black/5'}`

  const navBawah = menu.map(({ to, label, icon: Icon, end }) => (
    <NavLink key={to} to={to} end={end} aria-label={label} title={label}
      className={({ isActive }) =>
        `flex h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all ${isActive ? 'min-w-0 flex-[2] bg-brand px-4 text-black' : 'w-11 flex-none bg-white/10 text-white/70 hover:bg-white/20 hover:text-white'}`}>
      {({ isActive }) => (
        <>
          <Icon className="size-5 shrink-0" />
          {isActive && <span className="truncate">{label}</span>}
        </>
      )}
    </NavLink>
  ))

  return (
    <div className="min-h-dvh bg-canvas tabular-nums text-neutral-900 print:bg-white">
      <header className="sticky top-0 z-[1100] border-b border-black/5 bg-canvas/90 backdrop-blur print:hidden">
        <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-3 sm:px-6 ${lebar}`}>
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-full bg-black text-base font-semibold text-brand">{inisial}</div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">{profil.nama}</p>
              <p className="truncate text-xs text-neutral-500">
                {{ superadmin: 'Koordinator PKL', guru: 'Guru Pembimbing', siswa: [profil.kelas, profil.jurusan].filter(Boolean).join(' · ') || 'Siswa' }[profil.role]}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {import.meta.env.PROD && !terpasang && (
              <button type="button" onClick={pasangPwa} aria-label="Pasang aplikasi" title="Pasang aplikasi"
                className={`size-11 shrink-0 place-items-center rounded-full border border-black/10 bg-white text-black transition-colors hover:border-black ${mobile ? 'grid' : 'hidden sm:grid'}`}>
                <Download className="size-5" />
              </button>
            )}
            {!mobile && <PengaturanAkun className="border border-black/10 bg-white hover:border-black" />}
            <button type="button" onClick={logout} aria-label="Keluar"
              className="flex size-11 shrink-0 items-center justify-center gap-2 rounded-full border border-black/10 bg-white text-sm font-medium transition-colors hover:border-black sm:w-auto sm:px-5">
              <LogOut className="size-4" /><span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {!mobile && (
        <nav aria-label="Menu utama" className="hidden border-b border-black/5 bg-canvas md:block print:hidden">
          <div className={`mx-auto flex gap-1 overflow-x-auto px-6 py-2 ${lebar}`}>
            {menu.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={linkAtas}><Icon className="size-4" />{label}</NavLink>
            ))}
          </div>
        </nav>
      )}

      <main className={`mx-auto px-4 pt-4 sm:px-6 sm:pt-6 print:max-w-none print:p-0 ${lebar} ${mobile ? 'pb-28' : 'pb-28 md:pb-10'}`}>
        <Suspense fallback={<Loading />}><Outlet /></Suspense>
      </main>

      <nav aria-label="Menu utama" className={`pointer-events-none fixed inset-x-0 bottom-0 z-[1100] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] print:hidden ${mobile ? '' : 'md:hidden'}`}>
        <div className={`pointer-events-auto mx-auto flex items-center gap-1.5 rounded-full bg-black p-1.5 shadow-xl shadow-black/25 ${mobile ? 'max-w-md' : 'max-w-lg'}`}>
          {navBawah}
        </div>
      </nav>
    </div>
  )
}
