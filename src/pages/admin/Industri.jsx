import { useEffect, useRef, useState } from 'react'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { NAMA_HARI } from '../../lib/date'
import MapPicker from '../../components/MapPicker'
import { Alert, Button, Field, Loading, Modal, Table, inputCls } from '../../components/ui'

const KOSONG = { nama_industri: '', alamat: '', latitude: '', longitude: '', radius_meter: 100, hari_kerja: [1, 2, 3, 4, 5] }

/** Cari koordinat dari alamat (OpenStreetMap Nominatim). Bila alamat lengkap tak ditemukan, coba lagi tanpa bagian depannya. */
async function cariKoordinat(alamat, signal) {
  const bagian = alamat.split(',').map((x) => x.trim()).filter(Boolean)
  for (let i = 0; i < Math.min(bagian.length, 3); i++) {
    const q = bagian.slice(i).join(', ')
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=id&accept-language=id&q=${encodeURIComponent(q)}`, { signal })
    if (!res.ok) throw new Error('Layanan pencarian lokasi sedang tidak tersedia')
    const [hasil] = await res.json()
    if (hasil) return { lat: +(+hasil.lat).toFixed(7), lng: +(+hasil.lon).toFixed(7) }
  }
  return null
}

export default function Industri() {
  const { data, error, loading, muat } = useData(() => ambil(supabase.from('industri').select('*').order('nama_industri')))
  const [form, setForm] = useState(null)
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const [cariAlamat, setCariAlamat] = useState(null) // null | 'cari' | 'tidak ada' | pesan galat
  const timer = useRef(null)
  const batal = useRef(null)
  const hentikanCari = () => { clearTimeout(timer.current); batal.current?.abort() }
  useEffect(() => hentikanCari, [])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  // Titik peta mengikuti alamat yang diketik: tunggu 1 detik setelah berhenti mengetik (batas wajar Nominatim)
  const ubahAlamat = (e) => {
    const alamat = e.target.value
    setForm((f) => ({ ...f, alamat }))
    hentikanCari()
    if (alamat.trim().length < 5) return setCariAlamat(null)
    setCariAlamat('cari')
    timer.current = setTimeout(async () => {
      const ctrl = new AbortController()
      batal.current = ctrl
      try {
        const p = await cariKoordinat(alamat, ctrl.signal)
        if (!p) return setCariAlamat('tidak ada')
        setForm((f) => ({ ...f, latitude: p.lat, longitude: p.lng }))
        setCariAlamat(null)
      } catch (err) { if (err.name !== 'AbortError') setCariAlamat(err.message) }
    }, 1000)
  }
  const tutupForm = () => { hentikanCari(); setCariAlamat(null); setForm(null) }
  const toggleHari = (h) => setForm({ ...form, hari_kerja: form.hari_kerja.includes(h) ? form.hari_kerja.filter((x) => x !== h) : [...form.hari_kerja, h].sort() })

  const simpan = async (e) => {
    e.preventDefault()
    if (!form.hari_kerja.length) return setPesan('Pilih minimal satu hari kerja')
    setSibuk(true); setPesan('')
    const { id, created_at, ...isi } = form
    const nilai = { ...isi, latitude: +isi.latitude, longitude: +isi.longitude, radius_meter: +isi.radius_meter }
    try {
      await ambil(id ? supabase.from('industri').update(nilai).eq('id', id) : supabase.from('industri').insert(nilai))
      tutupForm(); muat()
    } catch (err) { setPesan(err.message) }
    setSibuk(false)
  }
  const hapus = async (r) => {
    if (!confirm(`Hapus ${r.nama_industri}? Penempatan siswa di industri ini akan dikosongkan.`)) return
    try { await ambil(supabase.from('industri').delete().eq('id', r.id)); muat() } catch (err) { alert(err.message) }
  }

  if (loading) return <Loading />
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Industri / DUDI</h1>
        <Button onClick={() => { setPesan(''); setForm(KOSONG) }}><Plus className="size-4" />Tambah</Button>
      </div>
      <Alert>{error}</Alert>
      <Table kolom={['Nama', 'Alamat', 'Radius', 'Hari kerja', '']} kosong={!data?.length}>
        {data?.map((r) => (
          <tr key={r.id}>
            <td className="font-medium">{r.nama_industri}</td>
            <td>{r.alamat}</td>
            <td>{r.radius_meter} m</td>
            <td>{r.hari_kerja.map((h) => NAMA_HARI[h - 1]).join(', ')}</td>
            <td className="whitespace-nowrap">
              <Button variant="secondary" aria-label="Ubah" onClick={() => { setPesan(''); setForm({ ...r, alamat: r.alamat || '' }) }}><Pencil className="size-4" /></Button>{' '}
              <Button variant="danger" aria-label="Hapus" onClick={() => hapus(r)}><Trash2 className="size-4" /></Button>
            </td>
          </tr>
        ))}
      </Table>
      {form && (
        <Modal judul={form.id ? 'Ubah industri' : 'Tambah industri'} onClose={tutupForm}>
          <form onSubmit={simpan} className="space-y-4">
            <Alert>{pesan}</Alert>
            <Field label="Nama industri"><input required className={inputCls} value={form.nama_industri} onChange={set('nama_industri')} /></Field>
            <div className="space-y-1.5">
              <Field label="Alamat"><textarea rows={3} className={inputCls} value={form.alamat} onChange={ubahAlamat} placeholder="Contoh: Jl. Sudirman No. 10, Kota Bandung" /></Field>
              <p className="flex min-h-5 items-center gap-1.5 text-xs text-neutral-500" aria-live="polite">
                {cariAlamat === 'cari' && <><Loader2 className="size-3.5 animate-spin" />Mencari titik lokasi…</>}
                {cariAlamat === 'tidak ada' && 'Alamat tidak ditemukan. Tulis lebih umum (jalan, kota) atau geser titik di peta.'}
                {cariAlamat && cariAlamat !== 'cari' && cariAlamat !== 'tidak ada' && cariAlamat}
                {!cariAlamat && 'Titik di peta menyesuaikan alamat. Anda tetap bisa menggesernya manual.'}
              </p>
            </div>
            <MapPicker value={form} onChange={setForm} />
            <fieldset>
              <legend className="mb-1.5 text-xs font-medium text-neutral-600">Hari kerja</legend>
              <div className="flex flex-wrap gap-2">
                {NAMA_HARI.map((n, i) => (
                  <label key={n} className="relative">
                    <input type="checkbox" className="peer sr-only" checked={form.hari_kerja.includes(i + 1)} onChange={() => toggleHari(i + 1)} />
                    <span className="grid min-h-11 min-w-11 cursor-pointer place-items-center rounded-full border border-black/10 bg-white px-3 text-sm font-medium transition-colors hover:border-black peer-checked:border-brand peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-black">{n}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Button type="submit" className="w-full" loading={sibuk}>Simpan</Button>
          </form>
        </Modal>
      )}
    </div>
  )
}