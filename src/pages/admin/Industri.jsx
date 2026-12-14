import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { NAMA_HARI } from '../../lib/date'
import MapPicker from '../../components/MapPicker'
import { Alert, Button, Field, Loading, Modal, Table, inputCls } from '../../components/ui'

const KOSONG = { nama_industri: '', alamat: '', latitude: '', longitude: '', radius_meter: 100, hari_kerja: [1, 2, 3, 4, 5] }

export default function Industri() {
  const { data, error, loading, muat } = useData(() => ambil(supabase.from('industri').select('*').order('nama_industri')))
  const [form, setForm] = useState(null)
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const toggleHari = (h) => setForm({ ...form, hari_kerja: form.hari_kerja.includes(h) ? form.hari_kerja.filter((x) => x !== h) : [...form.hari_kerja, h].sort() })

  const simpan = async (e) => {
    e.preventDefault()
    if (!form.hari_kerja.length) return setPesan('Pilih minimal satu hari kerja')
    setSibuk(true); setPesan('')
    const { id, created_at, ...isi } = form
    const nilai = { ...isi, latitude: +isi.latitude, longitude: +isi.longitude, radius_meter: +isi.radius_meter }
    try {
      await ambil(id ? supabase.from('industri').update(nilai).eq('id', id) : supabase.from('industri').insert(nilai))
      setForm(null); muat()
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
        <Modal judul={form.id ? 'Ubah industri' : 'Tambah industri'} onClose={() => setForm(null)}>
          <form onSubmit={simpan} className="space-y-4">
            <Alert>{pesan}</Alert>
            <Field label="Nama industri"><input required className={inputCls} value={form.nama_industri} onChange={set('nama_industri')} /></Field>
            <Field label="Alamat"><textarea className={inputCls} value={form.alamat} onChange={set('alamat')} /></Field>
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
