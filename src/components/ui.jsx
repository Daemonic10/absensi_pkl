import { useState } from 'react'
import { Loader2, X, Image as ImageIcon } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'

export const inputCls =
  'w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-base text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-black focus:ring-2 focus:ring-[#FFC629] sm:text-sm'

const VARIAN = {
  primary: 'border border-[#FFC629] bg-[#FFC629] text-black hover:bg-[#F2B800] hover:border-[#F2B800]',
  secondary: 'border border-black/10 bg-white text-neutral-900 hover:border-black',
  danger: 'border border-black bg-black text-white hover:bg-neutral-800',
  dark: 'border border-black bg-black text-white hover:bg-neutral-800',
}

export function Button({ variant = 'primary', loading, className = '', children, disabled, ...p }) {
  return (
    <button type="button" {...p} disabled={disabled || loading}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${VARIAN[variant]} ${className}`}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export const Field = ({ label, children }) => (
  <label className="block space-y-1">
    <span className="text-xs font-medium text-neutral-600">{label}</span>
    {children}
  </label>
)

export const Card = ({ className = '', children }) => (
  <div className={`rounded-3xl border border-black/5 bg-[#F1F1EF] p-4 tabular-nums sm:p-5 ${className}`}>{children}</div>
)

/* Satu aksen (kuning) + hitam/putih/abu. Makna status dibawa oleh teks, bukan warna tambahan. */
const WARNA = {
  green: 'border-[#FFC629] bg-[#FFC629] text-black',
  red: 'border-black bg-black text-white',
  amber: 'border-black/20 bg-white text-neutral-800',
  slate: 'border-transparent bg-black/5 text-neutral-700',
  blue: 'border-[#FFC629] bg-[#FFF0B8] text-black',
}
export const Badge = ({ warna = 'slate', children }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums ${WARNA[warna]}`}>{children}</span>
)

export const Alert = ({ warna = 'red', children }) =>
  children ? <div role="alert" className={`rounded-2xl border px-4 py-3 text-sm font-medium ${WARNA[warna]}`}>{children}</div> : null

export const Loading = () => (
  <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-black" /></div>
)

export function Modal({ judul, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/50 sm:items-center sm:p-4 print:hidden">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 tabular-nums sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight">{judul}</h2>
          <button onClick={onClose} aria-label="Tutup" className="grid size-9 place-items-center rounded-full border border-black/10 hover:border-black"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Table({ kolom, children, kosong }) {
  return (
    <div className="overflow-x-auto rounded-3xl border border-black/5 bg-[#F1F1EF]">
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="border-b border-black/10 text-xs text-neutral-500">
          <tr>{kolom.map((k) => <th key={k} className="px-4 py-3 font-medium">{k}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-black/5 [&_td]:px-4 [&_td]:py-3 [&_td]:align-top">{children}</tbody>
      </table>
      {kosong && <p className="p-6 text-center text-sm text-neutral-500">Belum ada data.</p>}
    </div>
  )
}

/** Tombol lihat foto di bucket privat (signed URL 5 menit). */
export function FotoLink({ path, label = 'Foto' }) {
  const [url, setUrl] = useState(null)
  if (!path) return null
  const buka = async () => {
    const { data, error } = await supabase.storage.from('pkl-foto').createSignedUrl(path, 300)
    if (error) return alert(error.message)
    setUrl(data.signedUrl)
  }
  return (
    <>
      <button type="button" onClick={buka} className="inline-flex items-center gap-1 text-xs font-semibold text-black underline decoration-[#FFC629] decoration-2 underline-offset-4 print:hidden">
        <ImageIcon className="size-3.5" />{label}
      </button>
      {url && <Modal judul={label} onClose={() => setUrl(null)}><img src={url} alt={label} className="w-full rounded-2xl" /></Modal>}
    </>
  )
}

export function StatusKehadiran({ r }) {
  if (r.status_kehadiran === 'hadir') return <Badge warna="green">Hadir · {r.mode_kerja}</Badge>
  const v = { pending: ['amber', 'menunggu'], disetujui: ['blue', 'ACC'], ditolak: ['red', 'ditolak'] }[r.status_validasi] || []
  return <Badge warna={v[0]}>{r.status_kehadiran === 'sakit' ? 'Sakit' : 'Izin'} · {v[1]}</Badge>
}

export const StatusParaf = ({ status }) => {
  const [warna, teks] = { pending: ['amber', 'Belum diparaf'], disetujui: ['green', 'Diparaf'], revisi: ['red', 'Perlu revisi'] }[status] || ['slate', 'Belum ada jurnal']
  return <Badge warna={warna}>{teks}</Badge>
}