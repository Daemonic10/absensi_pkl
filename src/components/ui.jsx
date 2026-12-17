import { Children, cloneElement, Fragment, isValidElement, useState } from 'react'
import { CircleX, Hourglass, Loader2, PencilLine, Search, TriangleAlert, X, Image as ImageIcon } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'
import { labelMode } from '../lib/mode'
import { pesanGalat } from '../lib/galat'

/* Input: tinggi 44px (touch target), font 16px di HP agar iOS tidak zoom */
export const inputCls =
  'block min-h-11 w-full min-w-0 rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-base text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 hover:border-black/30 focus:border-black focus:ring-2 focus:ring-brand disabled:bg-neutral-100 disabled:text-neutral-500 sm:text-sm'

const VARIAN = {
  primary: 'border border-brand bg-brand text-black hover:border-brand-600 hover:bg-brand-600',
  secondary: 'border border-black/10 bg-white text-neutral-900 hover:border-black',
  danger: 'border border-black bg-black text-white hover:bg-neutral-800',
  dark: 'border border-black bg-black text-white hover:bg-neutral-800',
}

export function Button({ variant = 'primary', loading, className = '', children, disabled, ...p }) {
  return (
    <button type="button" {...p} disabled={disabled || loading}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 ${VARIAN[variant]} ${className}`}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export const Field = ({ label, children }) => (
  <label className="block space-y-1.5">
    <span className="block text-xs font-medium text-neutral-600">{label}</span>
    {children}
  </label>
)

export const Card = ({ className = '', children }) => (
  <div className={`min-w-0 rounded-3xl border border-black/5 bg-surface p-4 tabular-nums sm:p-5 ${className}`}>{children}</div>
)

/* Satu aksen (kuning) + hitam/putih/abu untuk status biasa.
   Status bermasalah punya warna sendiri dan SELALU disertai ikon (warna saja tidak cukup,
   mis. untuk pengguna buta warna):
     red    = gagal / perlu tindakan siswa (ditolak, perlu revisi, tidak absen pulang)
     orange = perlu dicek guru (di luar radius, belum absen)
     amber  = menunggu proses (netral) */
const WARNA = {
  green: 'border-brand bg-brand text-black',
  red: 'border-red-300 bg-red-50 text-red-800',
  orange: 'border-orange-300 bg-orange-50 text-orange-900',
  amber: 'border-black/20 bg-white text-neutral-800',
  slate: 'border-transparent bg-black/5 text-neutral-700',
  blue: 'border-brand bg-brand-100 text-black',
}
const IKON_WARNA = { red: CircleX, orange: TriangleAlert }

export const Badge = ({ warna = 'slate', ikon, children }) => {
  const Ikon = ikon ?? IKON_WARNA[warna]
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums ${WARNA[warna]}`}>
      {Ikon && <Ikon className="size-3.5 shrink-0" aria-hidden="true" />}{children}
    </span>
  )
}

export const Alert = ({ warna = 'red', children }) => {
  if (!children) return null
  const Ikon = IKON_WARNA[warna]
  return (
    <div role="alert" className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-medium break-words ${WARNA[warna]}`}>
      {Ikon && <Ikon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** Kelas penanda baris tabel/kartu: merah = bermasalah, oranye = perlu dicek. Gaya ada di index.css. */
export const kelasBaris = (r) => {
  if (!r) return ''
  if (r.status_validasi === 'ditolak' || r.status_paraf === 'revisi' || r.status_pulang === 'Tidak Absen Pulang') return 'row-bahaya'
  if (r.di_luar_radius) return 'row-waspada'
  return ''
}

export const Loading = () => (
  <div className="flex justify-center p-10" role="status" aria-label="Memuat"><Loader2 className="size-6 animate-spin text-black" /></div>
)

export function Modal({ judul, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={judul}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] tabular-nums shadow-2xl sm:rounded-3xl sm:pb-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="min-w-0 text-lg font-semibold tracking-tight">{judul}</h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="grid size-11 shrink-0 place-items-center rounded-full border border-black/10 hover:border-black"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

/* Meratakan <>...</> agar tiap <td> bisa diberi label kolom untuk tampilan kartu di HP */
const ratakan = (nodes) => Children.toArray(nodes).flatMap((n) =>
  isValidElement(n) && n.type === Fragment ? ratakan(n.props.children) : [n])

/** Layar md+: tabel. Layar kecil: tiap baris jadi kartu (label kolom dari `kolom`). */
export function Table({ kolom, children, kosong, teksKosong = 'Belum ada data.' }) {
  const baris = ratakan(children).map((tr) => {
    if (!isValidElement(tr) || tr.type !== 'tr') return tr
    const sel = ratakan(tr.props.children).map((td, i) =>
      isValidElement(td) ? cloneElement(td, { 'data-label': kolom[i] ?? '' }) : td)
    return cloneElement(tr, {}, sel)
  })
  return (
    <div className="overflow-hidden rounded-3xl border border-black/5 bg-surface">
      <div className="overflow-x-auto">
        <table className="rtable w-full text-left text-sm tabular-nums">
          <thead className="border-b border-black/10 text-xs text-neutral-500">
            <tr>{kolom.map((k, i) => <th key={`${k}-${i}`} className="font-medium">{k}</th>)}</tr>
          </thead>
          <tbody>{baris}</tbody>
        </table>
      </div>
      {kosong && <p className="p-8 text-center text-sm text-neutral-500">{teksKosong}</p>}
    </div>
  )
}

/** Tombol lihat foto di bucket privat (signed URL 5 menit). */
export function FotoLink({ path, label = 'Foto' }) {
  const [url, setUrl] = useState(null)
  const [memuat, setMemuat] = useState(false)
  const [galat, setGalat] = useState('')
  if (!path) return null
  const buka = async () => {
    setMemuat(true); setGalat('')
    try {
      const { data, error } = await supabase.storage.from('pkl-foto').createSignedUrl(path, 300)
      if (error) throw error
      setUrl(data.signedUrl)
    } catch (e) {
      setGalat(pesanGalat(e?.message, 'Foto gagal dibuka. Periksa koneksi internet lalu coba lagi.', true))
    } finally {
      setMemuat(false)
    }
  }
  return (
    <>
      <button type="button" onClick={buka} disabled={memuat} aria-busy={memuat}
        className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-black underline decoration-brand decoration-2 underline-offset-4 disabled:cursor-wait disabled:opacity-60 print:hidden">
        {memuat ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <ImageIcon className="size-3.5" aria-hidden="true" />}
        {memuat ? 'Membuka…' : label}
      </button>
      {galat && <p role="alert" className="mt-1 text-xs font-medium text-red-700 print:hidden">{galat}</p>}
      {url && <Modal judul={label} onClose={() => setUrl(null)}><img src={url} alt={label} className="w-full rounded-2xl" /></Modal>}
    </>
  )
}

export function StatusKehadiran({ r }) {
  if (r.status_kehadiran === 'hadir') return <Badge warna="green">Hadir · {labelMode(r.mode_kerja)}</Badge>
  const v = { pending: ['amber', 'menunggu', Hourglass], disetujui: ['blue', 'ACC'], ditolak: ['red', 'ditolak'] }[r.status_validasi] || []
  const label = { sakit: 'Sakit', izin: 'Izin', libur: 'Libur' }[r.status_kehadiran] || r.status_kehadiran
  return <Badge warna={v[0]} ikon={v[2]}>{label} · {v[1]}</Badge>
}

/** Penanda absen masuk di luar radius (hanya muncul bila ditandai server). */
export const LuarRadius = ({ r }) => r?.di_luar_radius
  ? <div><Badge warna="orange">Di luar radius{r.jarak_masuk != null && ` · ${r.jarak_masuk} m`}</Badge></div>
  : null

/** Penanda data yang pernah diubah lewat koreksi yang disetujui guru. */
export const Dikoreksi = ({ r }) => r?.dikoreksi
  ? <div><Badge warna="slate" ikon={PencilLine}>Dikoreksi</Badge></div>
  : null

export const StatusKoreksi = ({ status }) => {
  const [warna, teks, ikon] = { pending: ['amber', 'Menunggu guru', Hourglass], disetujui: ['green', 'Disetujui'], ditolak: ['red', 'Ditolak'] }[status] || ['slate', status]
  return <Badge warna={warna} ikon={ikon}>{teks}</Badge>
}

export const StatusParaf = ({ status }) => {
  const [warna, teks, ikon] = { pending: ['amber', 'Belum diparaf', Hourglass], disetujui: ['green', 'Diparaf'], revisi: ['red', 'Perlu revisi'] }[status] || ['slate', 'Belum ada jurnal']
  return <Badge warna={warna} ikon={ikon}>{teks}</Badge>
}

/** Cocok bila SEMUA kata di `kueri` ada di `teks` (tanpa beda huruf besar/kecil). Contoh: "rpl budi" menemukan "Budi - XII RPL 1". */
export const cocok = (teks, kueri) => {
  const kata = kueri.toLowerCase().split(/\s+/).filter(Boolean)
  const t = String(teks ?? '').toLowerCase()
  return kata.every((k) => t.includes(k))
}

/** Kolom cari dengan ikon dan tombol hapus (44px). */
export function KotakCari({ value, onChange, placeholder = 'Cari...', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-neutral-400" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} !pl-10 ${value ? '!pr-11' : ''} [&::-webkit-search-cancel-button]:hidden`} />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label="Hapus pencarian"
          className="absolute right-0.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-neutral-500 hover:text-black">
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}

/** "Total 250 siswa" atau, saat memfilter, "Menampilkan 12 dari 250 siswa". */
export function JumlahData({ tampil, total, satuan }) {
  const disaring = tampil !== total
  return (
    <p className="text-sm text-neutral-600" aria-live="polite">
      {disaring
        ? <>Menampilkan <b className="font-semibold text-black">{tampil}</b> dari {total} {satuan}</>
        : <>Total <b className="font-semibold text-black">{total}</b> {satuan}</>}
    </p>
  )
}