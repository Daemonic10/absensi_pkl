import { useEffect, useState } from 'react'
import { CheckCircle2, Download, Settings, X, Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'
import { pesanGalat } from '../lib/galat'
import { pasangPwa, usePwa } from '../lib/pwa'

const input =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-base text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-black focus:ring-2 focus:ring-[#FFC629] sm:text-sm'

function Pesan({ pesan }) {
  if (!pesan) return null
  const ok = pesan[0] === 'ok'
  return (
    <div role="alert" className={`rounded-2xl border px-4 py-3 text-sm font-medium ${ok ? 'border-[#FFC629] bg-[#FFF0B8] text-black' : 'border-black bg-black text-white'}`}>
      {pesan[1]}
    </div>
  )
}

function Tombol({ aktif = true, loading, children, ...p }) {
  return (
    <button {...p} disabled={p.disabled || loading}
      className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${aktif ? 'border-[#FFC629] bg-[#FFC629] text-black hover:bg-[#F2B800]' : 'border-black/10 bg-white text-neutral-900 hover:border-black'}`}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

function FormPassword() {
  const [baru, setBaru] = useState('')
  const [ulang, setUlang] = useState('')
  const [lihat, setLihat] = useState(false)
  const [pesan, setPesan] = useState(null)
  const [sibuk, setSibuk] = useState(false)

  const simpan = async (e) => {
    e.preventDefault()
    if (baru.length < 8) return setPesan(['err', 'Kata sandi minimal 8 karakter'])
    if (baru !== ulang) return setPesan(['err', 'Konfirmasi kata sandi tidak sama'])
    setSibuk(true); setPesan(null)
    try {
      const { error } = await supabase.auth.updateUser({ password: baru })
      if (error) throw error
      setPesan(['ok', 'Kata sandi berhasil diubah'])
      setBaru(''); setUlang('')
    } catch (err) {
      setPesan(['err', pesanGalat(err.message, 'Kata sandi gagal diubah. Coba lagi beberapa saat lagi.', true)])
    }
    setSibuk(false)
  }

  return (
    <form onSubmit={simpan} className="space-y-4">
      <Pesan pesan={pesan} />
      <label className="block space-y-1">
        <span className="text-xs font-medium text-neutral-600">Kata sandi baru</span>
        <input type={lihat ? 'text' : 'password'} required minLength={8} autoComplete="new-password" className={input}
          value={baru} onChange={(e) => setBaru(e.target.value)} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-neutral-600">Ulangi kata sandi baru</span>
        <input type={lihat ? 'text' : 'password'} required minLength={8} autoComplete="new-password" className={input}
          value={ulang} onChange={(e) => setUlang(e.target.value)} />
      </label>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-neutral-700">
        <input type="checkbox" className="size-4 accent-black" checked={lihat} onChange={(e) => setLihat(e.target.checked)} />
        Tampilkan kata sandi
      </label>
      <Tombol type="submit" loading={sibuk}>Simpan Kata Sandi</Tombol>
    </form>
  )
}

function FormEmail({ emailSaatIni }) {
  const [emailBaru, setEmailBaru] = useState('')
  const [pesan, setPesan] = useState(null)
  const [sibuk, setSibuk] = useState(false)

  const simpan = async (e) => {
    e.preventDefault()
    const em = emailBaru.trim().toLowerCase()
    if (em === (emailSaatIni || '').toLowerCase()) return setPesan(['err', 'Email baru sama dengan email saat ini'])
    setSibuk(true); setPesan(null)
    try {
      const { error } = await supabase.auth.updateUser({ email: em })
      if (error) throw error
      setPesan(['ok', `Tautan konfirmasi dikirim ke ${em}. Buka email tersebut dan klik tautannya agar perubahan berlaku. Jika diminta, konfirmasi juga dari email lama.`])
      setEmailBaru('')
    } catch (err) {
      const msg = err.code === 'over_email_send_rate_limit' || /rate limit/i.test(err.message)
        ? 'Batas pengiriman email tercapai. Tunggu beberapa saat lalu coba lagi, atau minta admin mengubah email Anda.'
        : /already.*registered|exists/i.test(err.message)
          ? 'Email tersebut sudah dipakai akun lain.'
          : pesanGalat(err.message, 'Email gagal diubah. Coba lagi beberapa saat lagi.', true)
      setPesan(['err', msg])
    }
    setSibuk(false)
  }

  return (
    <form onSubmit={simpan} className="space-y-4">
      <div className="rounded-2xl bg-[#F1F1EF] p-3.5">
        <p className="text-xs text-neutral-500">Email saat ini</p>
        <p className="mt-0.5 break-all text-sm font-medium">{emailSaatIni || '-'}</p>
      </div>
      <Pesan pesan={pesan} />
      <label className="block space-y-1">
        <span className="text-xs font-medium text-neutral-600">Email baru</span>
        <input type="email" required autoComplete="email" inputMode="email" placeholder="nama@gmail.com" className={input}
          value={emailBaru} onChange={(e) => setEmailBaru(e.target.value)} />
      </label>
      <Tombol type="submit" loading={sibuk}>Ubah Email</Tombol>
    </form>
  )
}

function PanelAplikasi() {
  const { terpasang, prompt } = usePwa()
  if (!import.meta.env.PROD) {
    return <p className="rounded-2xl bg-[#F1F1EF] p-3.5 text-sm text-neutral-600">Pemasangan aplikasi aktif setelah situs di-deploy (build produksi).</p>
  }
  if (terpasang) {
    return (
      <div className="flex items-start gap-2 rounded-2xl border border-[#FFC629] bg-[#FFF0B8] p-4 text-sm font-medium text-black">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>Aplikasi sudah terpasang di perangkat ini. Buka lewat ikonnya di layar utama.</span>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-[#F1F1EF] p-3.5 text-sm text-neutral-700">
        Simpan aplikasi ke layar utama agar bisa dibuka cepat seperti aplikasi biasa, lengkap dengan ikonnya.
      </div>
      <Tombol type="button" onClick={pasangPwa}>
        <Download className="size-4" aria-hidden="true" />{prompt ? 'Pasang sekarang' : 'Lihat cara pasang'}
      </Tombol>
      <p className="text-xs text-neutral-500">
        {prompt ? 'Ikuti dialog pemasangan dari browser.' : 'Kami tampilkan langkah singkat sesuai perangkat Anda.'}
      </p>
    </div>
  )
}

/** Tombol roda gigi + modal pengaturan akun (ubah kata sandi & email). Mandiri: hanya butuh supabase & lucide-react. */
export default function PengaturanAkun({ className = 'bg-black/10 hover:bg-black/20' }) {
  const [buka, setBuka] = useState(false)
  const [tab, setTab] = useState('password')
  const [emailSaatIni, setEmailSaatIni] = useState('')

  useEffect(() => {
    if (!buka) return
    let batal = false
    supabase.auth.getUser().then(({ data }) => { if (!batal) setEmailSaatIni(data?.user?.email || '') })
    const esc = (e) => e.key === 'Escape' && setBuka(false)
    window.addEventListener('keydown', esc)
    return () => { batal = true; window.removeEventListener('keydown', esc) }
  }, [buka])

  return (
    <>
      <button type="button" onClick={() => setBuka(true)} aria-label="Pengaturan akun"
        className={`grid size-11 shrink-0 place-items-center rounded-full text-black outline-none focus-visible:ring-2 focus-visible:ring-black ${className}`}>
        <Settings className="size-5" />
      </button>

      {buka && (
        <div className="fixed inset-0 z-[3000] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={() => setBuka(false)}>
          <div role="dialog" aria-modal="true" aria-label="Pengaturan Akun" onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 tabular-nums text-neutral-900 sm:rounded-3xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight">Pengaturan Akun</h2>
              <button type="button" onClick={() => setBuka(false)} aria-label="Tutup"
                className="grid size-9 place-items-center rounded-full border border-black/10 hover:border-black"><X className="size-5" /></button>
            </div>
            <div className="mb-4 grid grid-cols-3 gap-2">
              {[['password', 'Sandi'], ['email', 'Email'], ['aplikasi', 'Aplikasi']].map(([k, label]) => (
                <Tombol key={k} type="button" aktif={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</Tombol>
              ))}
            </div>
            {tab === 'password' ? <FormPassword /> : tab === 'email' ? <FormEmail emailSaatIni={emailSaatIni} /> : <PanelAplikasi />}
          </div>
        </div>
      )}
    </>
  )
}