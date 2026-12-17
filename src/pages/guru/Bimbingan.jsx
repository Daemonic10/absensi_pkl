import { useState } from 'react'
import { CalendarCog, Pencil, Plus, UserMinus } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, rpc, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { NAMA_HARI, formatTanggal, ringkasHari } from '../../lib/date'
import { Alert, Button, Card, Field, Loading, Modal, Table, inputCls } from '../../components/ui'

export default function Bimbingan() {
  const { profil } = useAuth()
  const { data, error, loading, refreshing, muat } = useData(async () => {
    const [siswa, bebas, industri] = await Promise.all([
      ambil(supabase.from('penempatan_pkl').select('*, siswa:users!penempatan_pkl_siswa_id_fkey(nama,kelas,jurusan)').eq('guru_id', profil.id)),
      rpc('siswa_tanpa_pembimbing'),
      ambil(supabase.from('industri').select('id,nama_industri,hari_kerja').order('nama_industri')),
    ])
    return { siswa: siswa.sort((a, b) => a.siswa.nama.localeCompare(b.siswa.nama)), bebas, industri }
  })
  const [pilih, setPilih] = useState('')
  const [form, setForm] = useState(null)
  const [editInd, setEditInd] = useState(null)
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
  const simpanHariIndustri = (e) => {
    e.preventDefault()
    if (!editInd.hari_kerja.length) return setPesan('Pilih minimal satu hari kerja')
    jalankan(async () => {
      await rpc('atur_hari_kerja_industri', { p_industri: editInd.id, p_hari: editInd.hari_kerja })
      setEditInd(null)
    })
  }
  const toggleHari = (h) => setEditInd((ind) => ({
    ...ind,
    hari_kerja: ind.hari_kerja.includes(h) ? ind.hari_kerja.filter((x) => x !== h) : [...ind.hari_kerja, h].sort(),
  }))
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  if (loading || refreshing) return <Loading />
  const industriBimbingan = data?.industri.filter((i) => data.siswa.some((s) => s.industri_id === i.id)) || []
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold tracking-tight">Siswa Bimbingan</h1>
      <Alert>{error || (!form && !editInd && pesan)}</Alert>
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
      {industriBimbingan.length > 0 && (
        <Card className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Hari Kerja Industri Bimbingan</h2>
            <p className="text-xs text-neutral-500">Ubah hari kerja rutin bila jadwal masuk perusahaan berbeda (mis. Senin–Sabtu atau libur selain Sabtu–Minggu).</p>
          </div>
          <ul className="divide-y divide-black/5 rounded-2xl border border-black/10 bg-white">
            {industriBimbingan.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{i.nama_industri}</p>
                  <p className="text-xs text-neutral-500">Hari masuk: {ringkasHari(i.hari_kerja)}</p>
                </div>
                <Button variant="secondary" onClick={() => { setPesan(''); setEditInd({ ...i, hari_kerja: i.hari_kerja || [1, 2, 3, 4, 5] }) }}>
                  <Pencil className="size-4" />Ubah
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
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
      {editInd && (
        <Modal judul={`Hari kerja · ${editInd.nama_industri}`} onClose={() => setEditInd(null)}>
          <form onSubmit={simpanHariIndustri} className="space-y-4">
            <Alert>{pesan}</Alert>
            <fieldset>
              <legend className="mb-2 text-xs font-medium text-neutral-600">Pilih hari wajib absen di industri ini</legend>
              <div className="flex flex-wrap gap-2">
                {NAMA_HARI.map((n, idx) => (
                  <label key={n} className="relative">
                    <input type="checkbox" className="peer sr-only" checked={editInd.hari_kerja.includes(idx + 1)} onChange={() => toggleHari(idx + 1)} />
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
