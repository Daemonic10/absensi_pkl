import { useState } from 'react'
import { CalendarCog, Plus, UserMinus } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, rpc, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { formatTanggal } from '../../lib/date'
import { Alert, Button, Field, Loading, Modal, Table, inputCls } from '../../components/ui'

export default function Bimbingan() {
  const { profil } = useAuth()
  const { data, error, loading, muat } = useData(async () => {
    const [siswa, bebas, industri] = await Promise.all([
      ambil(supabase.from('penempatan_pkl').select('*, siswa:users!penempatan_pkl_siswa_id_fkey(nama,kelas,jurusan)').eq('guru_id', profil.id)),
      rpc('siswa_tanpa_pembimbing'),
      ambil(supabase.from('industri').select('id,nama_industri').order('nama_industri')),
    ])
    return { siswa: siswa.sort((a, b) => a.siswa.nama.localeCompare(b.siswa.nama)), bebas, industri }
  })
  const [pilih, setPilih] = useState('')
  const [form, setForm] = useState(null)
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)

  const jalankan = async (fn) => {
    setSibuk(true); setPesan('')
    try { await fn(); muat() } catch (e) { setPesan(e.message); muat() }
    setSibuk(false)
  }
  const tambah = () => jalankan(async () => { await rpc('tambah_bimbingan', { p_siswa: pilih }); setPilih('') })
  const hapus = (p) => confirm(`Keluarkan ${p.siswa.nama} dari bimbingan? Riwayat absensinya tetap tersimpan.`)
    && jalankan(() => rpc('hapus_bimbingan', { p_siswa: p.siswa_id }))
  const simpanJadwal = (e) => {
    e.preventDefault()
    jalankan(async () => {
      await rpc('atur_jadwal', { p_siswa: form.siswa_id, p_mulai: form.tgl_mulai, p_selesai: form.tgl_selesai, p_industri: form.industri_id || null })
      setForm(null)
    })
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  if (loading) return <Loading />
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold tracking-tight">Siswa Bimbingan</h1>
      <Alert>{error || (!form && pesan)}</Alert>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select className={inputCls} value={pilih} onChange={(e) => setPilih(e.target.value)} aria-label="Siswa tanpa pembimbing">
          <option value="">Pilih siswa yang belum punya pembimbing ({data?.bebas.length || 0})</option>
          {data?.bebas.map((s) => <option key={s.id} value={s.id}>{s.nama} · {s.kelas} {s.jurusan}</option>)}
        </select>
        <Button onClick={tambah} disabled={!pilih} loading={sibuk} className="sm:shrink-0"><Plus className="size-4" />Tambah</Button>
      </div>
      <Table kolom={['Siswa', 'Industri', 'Periode PKL', '']} kosong={!data?.siswa.length}>
        {data?.siswa.map((p) => (
          <tr key={p.id}>
            <td className="font-medium">{p.siswa.nama}<div className="text-xs font-normal text-neutral-500">{p.siswa.kelas} {p.siswa.jurusan}</div></td>
            <td>{data.industri.find((i) => i.id === p.industri_id)?.nama_industri || '-'}</td>
            <td>{p.tgl_mulai ? `${formatTanggal(p.tgl_mulai)} - ${formatTanggal(p.tgl_selesai)}` : 'Belum diatur'}</td>
            <td className="whitespace-nowrap">
              <Button variant="secondary" onClick={() => { setPesan(''); setForm({ ...p, tgl_mulai: p.tgl_mulai || '', tgl_selesai: p.tgl_selesai || '' }) }}><CalendarCog className="size-4" />Jadwal</Button>{' '}
              <Button variant="danger" aria-label="Keluarkan" onClick={() => hapus(p)}><UserMinus className="size-4" /></Button>
            </td>
          </tr>
        ))}
      </Table>
      {form && (
        <Modal judul={`Jadwal PKL · ${form.siswa.nama}`} onClose={() => setForm(null)}>
          <form onSubmit={simpanJadwal} className="space-y-4">
            <Alert>{pesan}</Alert>
            <Field label="Industri">
              <select className={inputCls} value={form.industri_id || ''} onChange={set('industri_id')}>
                <option value="">- belum ditentukan -</option>
                {data.industri.map((i) => <option key={i.id} value={i.id}>{i.nama_industri}</option>)}
              </select>
            </Field>
            <Field label="Tanggal mulai"><input type="date" required className={inputCls} value={form.tgl_mulai} onChange={set('tgl_mulai')} /></Field>
            <Field label="Tanggal selesai"><input type="date" required min={form.tgl_mulai} className={inputCls} value={form.tgl_selesai} onChange={set('tgl_selesai')} /></Field>
            <Button type="submit" className="w-full" loading={sibuk}>Simpan</Button>
          </form>
        </Modal>
      )}
    </div>
  )
}
