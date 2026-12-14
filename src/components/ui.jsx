import { useState } from 'react'
import { Loader2, X, Image as ImageIcon } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'

export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20'

const VARIAN = {
  primary: 'bg-teal-700 text-white hover:bg-teal-800',
  secondary: 'border border-slate-300 bg-white hover:bg-slate-100',
  danger: 'bg-red-600 text-white hover:bg-red-700',
}

export function Button({ variant = 'primary', loading, className = '', children, disabled, ...p }) {
  return (
    <button type="button" {...p} disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${VARIAN[variant]} ${className}`}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  )
}

export const Field = ({ label, children }) => (
  <label className="block space-y-1">
    <span className="text-xs font-medium text-slate-600">{label}</span>
    {children}
  </label>
)

export const Card = ({ className = '', children }) => (
  <div className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}>{children}</div>
)

const WARNA = {
  green: 'bg-emerald-100 text-emerald-800',
  red: 'bg-red-100 text-red-700',
  amber: 'bg-amber-100 text-amber-800',
  slate: 'bg-slate-100 text-slate-700',
  blue: 'bg-sky-100 text-sky-800',
}
export const Badge = ({ warna = 'slate', children }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${WARNA[warna]}`}>{children}</span>
)

export const Alert = ({ warna = 'red', children }) =>
  children ? <div role="alert" className={`rounded-lg px-3 py-2 text-sm ${WARNA[warna]}`}>{children}</div> : null

export const Loading = () => (
  <div className="flex justify-center p-10"><Loader2 className="size-6 animate-spin text-teal-700" /></div>
)

export function Modal({ judul, onClose, children }) {
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/50 sm:items-center sm:p-4 print:hidden">
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">{judul}</h2>
          <button onClick={onClose} aria-label="Tutup" className="rounded p-1 hover:bg-slate-100"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Table({ kolom, children, kosong }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-100 text-xs uppercase text-slate-600">
          <tr>{kolom.map((k) => <th key={k} className="px-3 py-2">{k}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top">{children}</tbody>
      </table>
      {kosong && <p className="p-6 text-center text-sm text-slate-500">Belum ada data.</p>}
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
      <button type="button" onClick={buka} className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 underline print:hidden">
        <ImageIcon className="size-3.5" />{label}
      </button>
      {url && <Modal judul={label} onClose={() => setUrl(null)}><img src={url} alt={label} className="w-full rounded-lg" /></Modal>}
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
