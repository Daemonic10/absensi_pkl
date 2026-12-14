import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import MapPicker from '../../components/MapPicker'
import { Alert, Button, Card, Field, Loading, inputCls } from '../../components/ui'

export default function Sekolah() {
  const { data, error, loading } = useData(() => ambil(supabase.from('pengaturan_sekolah').select('*').single()))
  if (loading) return <Loading />
  if (error) return <Alert>{error}</Alert>
  return <Form awal={{ ...data, latitude: data.latitude ?? '', longitude: data.longitude ?? '' }} />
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
    <Card className="mx-auto max-w-xl">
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
