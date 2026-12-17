import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { formatTanggal, tanggalDi } from '../../lib/date'
import { useAuth } from '../../context/AuthContext'
import MapPicker from '../../components/MapPicker'
import { Alert, Badge, Button, Card, Field, Loading, inputCls } from '../../components/ui'

export default function Sekolah() {
  const { data, error, loading } = useData(() => ambil(supabase.from('pengaturan_sekolah').select('*').single()))
  if (loading) return <Loading />
  if (!data) return error ? <Alert>{error}</Alert> : <Loading />
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Form awal={{ ...data, latitude: data.latitude ?? '', longitude: data.longitude ?? '' }} />
      <DaftarLibur />
    </div>
  )
}

function Form({ awal }) {
  const { setTz } = useAuth()
  const [form, setForm] = useState(awal)
  const [pesan, setPesan] = useState(null)
  const [sibuk, setSibuk] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const simpan = async (e) => {
    e.preventDefault(); setSibuk(true); setPesan(null)
    const { id, ...isi } = form
    try {
      await ambil(supabase.from('pengaturan_sekolah')
        .update({ ...isi, latitude: +isi.latitude, longitude: +isi.longitude, radius_meter: +isi.radius_meter }).eq('id', 1))
      setTz(form.zona_waktu)
      setPesan(['green', 'Tersimpan'])
    } catch (err) { setPesan(['red', err.message]) }
    setSibuk(false)
  }
  return (
    <Card>
      <form onSubmit={simpan} className="space-y-4">
        <h1 className="text-xl font-semibold tracking-tight">Lokasi Sekolah (untuk WFH)</h1>
        {pesan && <Alert warna={pesan[0]}>{pesan[1]}</Alert>}
        <Field label="Nama sekolah"><input required className={inputCls} value={form.nama_sekolah} onChange={set('nama_sekolah')} /></Field>
        <Field label="Zona waktu">
          <select className={inputCls} value={form.zona_waktu} onChange={set('zona_waktu')}>
            <option value="Asia/Jakarta">WIB</option><option value="Asia/Makassar">WITA</option><option value="Asia/Jayapura">WIT</option>
          </select>
        </Field>
        <MapPicker value={form} onChange={setForm} />
        <Button type="submit" className="w-full" loading={sibuk}>Simpan</Button>
      </form>
    </Card>
  )
}

function DaftarLibur() {
  const { tz } = useAuth()
  const { data, error, loading, refreshing, muat } = useData(async () => {
    const [libur, industri] = await Promise.all([
      ambil(supabase.from('hari_libur').select('*, industri(nama_industri)').order('tanggal', { ascending: false })),
      ambil(supabase.from('industri').select('id,nama_industri').order('nama_industri')),
    ])
    return { libur, industri }
  })
  const [tanggal, setTanggal] = useState(tanggalDi(tz))
  const [keterangan, setKeterangan] = useState('')
  const [industriId, setIndustriId] = useState('')
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)

  const tambah = async (e) => {
    e.preventDefault()
    if (!keterangan.trim()) return setPesan('Keterangan libur wajib diisi')
    setSibuk(true); setPesan('')
    try {
      await ambil(supabase.from('hari_libur').insert({
        tanggal, keterangan: keterangan.trim(), industri_id: industriId || null,
      }))
      setKeterangan(''); setIndustriId(''); muat()
    } catch (err) {
      setPesan(/unique|duplicate/i.test(err.message) ? 'Tanggal libur untuk cakupan ini sudah ada' : err.message)
    }
    setSibuk(false)
  }

  const hapus = async (l) => {
    if (!confirm(`Hapus libur ${formatTanggal(l.tanggal)} (${l.keterangan})?`)) return
    setPesan('')
    try { await ambil(supabase.from('hari_libur').delete().eq('id', l.id)); muat() } catch (err) { setPesan(err.message) }
  }

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Hari Libur Nasional / Khusus</h2>
        <p className="text-xs text-neutral-500">Tanggal merah kalender atau libur khusus. Siswa yang tetap masuk bekerja tetap dapat absen seperti biasa; yang tidak absen otomatis dihitung libur.</p>
      </div>
      <Alert>{error || pesan}</Alert>
      <form onSubmit={tambah} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Tanggal"><input type="date" required className={inputCls} value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></Field>
          <Field label="Berlaku untuk">
            <select className={inputCls} value={industriId} onChange={(e) => setIndustriId(e.target.value)}>
              <option value="">Semua industri (Libur Nasional)</option>
              {(data?.industri || []).map((i) => <option key={i.id} value={i.id}>{i.nama_industri}</option>)}
            </select>
          </Field>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input required className={inputCls} placeholder="Keterangan (mis. Hari Kemerdekaan / Cuti Bersama)" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} aria-label="Keterangan libur" />
          <Button type="submit" loading={sibuk || refreshing} className="sm:shrink-0"><Plus className="size-4" />Tambah</Button>
        </div>
      </form>

      {loading || refreshing ? <Loading /> : (
        <ul className="divide-y divide-black/5 rounded-2xl border border-black/10 bg-white">
          {(data?.libur || []).map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{formatTanggal(l.tanggal)}</span>
                  <Badge warna={l.industri_id ? 'amber' : 'blue'}>{l.industri?.nama_industri || 'Semua industri'}</Badge>
                </div>
                <p className="truncate text-neutral-600">{l.keterangan}</p>
              </div>
              <Button variant="danger" aria-label="Hapus libur" disabled={refreshing} onClick={() => hapus(l)}><Trash2 className="size-4" /></Button>
            </li>
          ))}
          {!data?.libur.length && <li className="p-4 text-center text-xs text-neutral-500">Belum ada tanggal libur ditambahkan.</li>}
        </ul>
      )}
    </Card>
  )
}
