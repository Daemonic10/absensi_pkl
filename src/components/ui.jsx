import { useState } from 'react'
import { Loader2, X, Image as ImageIcon } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'

export const inputCls =
  'w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus:border-teal-700 focus:ring-1 focus:ring-teal-700'

const VARIAN = {
  primary: 'border border-teal-700 bg-teal-700 text-white hover:bg-teal-800 hover:border-teal-800',
  secondary: 'border border-neutral-300 bg-white text-neutral-900 hover:border-neutral-900',
  danger: 'border border-neutral-900 bg-neutral-900 text-white hover:bg-black',
}

export function Button({ variant = 'primary', loading, className = '', children, disabled, ...p }) {
  return (
    <button type="button" {...p} disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${VARIAN[variant]} ${className}`}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export const Field = ({ label, children }) => (
  <label className="block space-y-1">
    <span className="text-xs font-medium text-neutral-500">{label}</span>
    {children}
  </label>
)

export const Card = ({ className = '', children }) => (
  <div className={`rounded-lg border border-neutral-200 bg-white p-4 tabular-nums ${className}`}>{children}</div>
)

/* Satu aksen (teal) + netral. Makna status dibawa oleh teks, bukan warna tambahan. */
const WARNA = {
  green: 'border-teal-700/30 bg-teal-50 text-teal-800',
  red: 'border-neutral-900 bg-neutral-900 text-white',
  amber: 'border-neutral-400 bg-white text-neutral-800',
  slate: 'border-neutral-200 bg-neutral-100 text-neutral-700',
  blue: 'border-teal-700 bg-white text-teal-800',
}
export const Badge = ({ warna = 'slate', children }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium tabular-nums ${WARNA[warna]}`}>{children}</span>
)

const ALERT = {
  ...WARNA,
  red: 'border-l-4 border-neutral-900 bg-white text-neutral-900',
}
export const Alert = ({ warna = 'red', children }) =>
  children ? <div role="alert" className={`rounded-md border px-3 py-2 text-sm ${ALERT[warna]}`}>{children}</div> : null

export const Loading = () => (
  <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-teal-700" /></div>
)

export function Modal({ judul, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-neutral-900/40 sm:items-center sm:p-4 print:hidden">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-xl border border-neutral-200 bg-white p-4 tabular-nums sm:rounded-xl">
        <div className="mb-3 flex items-center justify-between border-b border-neutral-200 pb-3">
          <h2 className="text-sm font-semibold">{judul}</h2>
          <button onClick={onClose} aria-label="Tutup" className="rounded-md border border-transparent p-1 hover:border-neutral-300"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Table({ kolom, children, kosong }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="border-b border-neutral-200 bg-[#F8F8F7] text-xs font-medium uppercase tracking-wide text-neutral-500">
          <tr>{kolom.map((k) => <th key={k} className="px-3 py-2 font-medium">{k}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top">{children}</tbody>
      </table>
      {kosong && <p className="border-t border-neutral-200 p-6 text-center text-sm text-neutral-500">Belum ada data.</p>}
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
      <button type="button" onClick={buka} className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900 print:hidden">
        <ImageIcon className="size-3.5" />{label}
      </button>
      {url && <Modal judul={label} onClose={() => setUrl(null)}><img src={url} alt={label} className="w-full rounded-md border border-neutral-200" /></Modal>}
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