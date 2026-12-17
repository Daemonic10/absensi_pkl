import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, ambilSemua, apiUsers, useData } from '../../lib/data'
import { formatTanggal } from '../../lib/date'
import { Alert, Button, Field, Loading, Modal, Table, cocok, inputCls } from '../../components/ui'

const KOSONG = { nama: '', username: '', email: '', password: '', nomor_induk: '', kelas: '', jurusan: '',
  guru_id: '', industri_id: '', tgl_mulai: '', tgl_selesai: '' }

const KELAS = 'XII'
const JURUSAN = [
  ['RPL 1', 'REKAYASA PERANGKAT LUNAK (RPL) 1'],
  ['RPL 2', 'REKAYASA PERANGKAT LUNAK (RPL) 2'],
  ['TKJ 1', 'TEKNIK KOMPUTER JARINGAN (TKJ) 1'],
  ['TKJ 2', 'TEKNIK KOMPUTER JARINGAN (TKJ) 2'],
  ['BC 1', 'BROADCASTING (BC) 1'],
  ['BC 2', 'BROADCASTING (BC) 2'],
]

/** CRUD akun Guru Pembimbing atau Siswa (+ penempatan PKL untuk siswa). */
export default function Akun({ role }) {
  const siswa = role === 'siswa'
  const { data, error, loading, muat } = useData(async () => {
    const [users, guru, industri, penempatan] = await Promise.all([
      ambilSemua(() => supabase.from('users').select('*').eq('role', role).order('nama').order('id')),
      ambil(supabase.from('users').select('id,nama').eq('role', 'guru').order('nama')),
      ambil(supabase.from('industri').select('id,nama_industri').order('nama_industri')),
      ambilSemua(() => supabase.from('penempatan_pkl').select('*').order('id')),
    ])
    return { users, guru, industri, penempatan: new Map(penempatan.map((p) => [p.siswa_id, p])) }
  }, [role])
  const [form, setForm] = useState(null)
  const [cari, setCari] = useState('')
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const buka = (u) => {
    setPesan('')
    if (!u) return setForm({ ...KOSONG, kelas: siswa ? KELAS : '' })
    const p = data.penempatan.get(u.id) || {}
    const nilai = { ...KOSONG }
    for (const k of Object.keys(KOSONG)) nilai[k] = u[k] ?? p[k] ?? ''
    if (siswa) nilai.kelas = KELAS // kelas selalu XII
    setForm({ ...nilai, id: u.id })
  }
  const simpan = async (e) => {
    e.preventDefault()
    if (siswa && Boolean(form.tgl_mulai) !== Boolean(form.tgl_selesai)) return setPesan('Isi kedua tanggal PKL (mulai & selesai), atau kosongkan keduanya')
    if (siswa && form.tgl_mulai && form.tgl_selesai && form.tgl_selesai < form.tgl_mulai) return setPesan('Tanggal selesai sebelum tanggal mulai')
    setSibuk(true); setPesan('')
    try {
      const { id } = await apiUsers(form.id ? 'PATCH' : 'POST', { ...form, role })
      setForm((f) => ({ ...f, id, password: '' })) // bila penempatan gagal, simpan ulang tidak membuat akun ganda
      if (siswa) await ambil(supabase.from('penempatan_pkl').upsert({
        siswa_id: id, guru_id: form.guru_id || null, industri_id: form.industri_id || null,
        tgl_mulai: form.tgl_mulai || null, tgl_selesai: form.tgl_selesai || null,
      }, { onConflict: 'siswa_id' }))
      setForm(null); muat()
    } catch (err) { setPesan(err.message); muat() }
    setSibuk(false)
  }
  const hapus = async (u) => {
    if (!confirm(`Hapus akun ${u.nama}?${siswa ? ' Seluruh absensi, jurnal, dan fotonya ikut terhapus permanen.' : ''}`)) return
    try { await apiUsers('DELETE', { id: u.id }); muat() } catch (err) { alert(err.message) }
  }

  if (loading) return <Loading />
  if (!data) return error ? <Alert>{error}</Alert> : <Loading />
  const nama = (list, id, k) => list.find((x) => x.id === id)?.[k] || '-'
  const tampil = data.users.filter((u) => cocok([u.nama, u.username, u.nomor_induk, u.email, u.kelas, u.jurusan].filter(Boolean).join(' '), cari))
  const input = (k, label, extra = {}) => <Field label={label}><input className={inputCls} value={form[k]} onChange={set(k)} {...extra} /></Field>
  const pilih = (k, label, list, teks) => (
    <Field label={label}>
      <select className={inputCls} value={form[k]} onChange={set(k)}>
        <option value="">- belum ditentukan -</option>
        {list.map((x) => <option key={x.id} value={x.id}>{x[teks]}</option>)}
      </select>
    </Field>
  )

  // dropdown dengan opsi tetap; nilai lama di luar daftar tetap tampil agar tidak hilang diam-diam
  const pilihTetap = (k, label, opsi, wajib = false) => (
    <Field label={label}>
      <select className={inputCls} value={form[k]} onChange={set(k)} required={wajib}>
        {wajib && <option value="">- pilih jurusan -</option>}
        {form[k] && !opsi.some(([v]) => v === form[k]) && <option value={form[k]}>{form[k]}</option>}
        {opsi.map(([v, teks]) => <option key={v} value={v}>{teks}</option>)}
      </select>
    </Field>
  )

  return (
    <div className="space-y-3">
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <h1 className="mr-auto text-xl font-semibold tracking-tight">{siswa ? 'Siswa' : 'Guru Pembimbing'} ({data.users.length})</h1>
        <input placeholder="Cari..." type="search" aria-label="Cari" className={`${inputCls} order-last !w-full sm:order-none sm:!w-60`} value={cari} onChange={(e) => setCari(e.target.value)} />
        <Button onClick={() => buka()}><Plus className="size-4" />Tambah</Button>
      </div>
      <Table kolom={siswa ? ['Nama', 'Kelas / Jurusan', 'Penempatan', 'Pembimbing', 'Periode', ''] : ['Nama', 'Username', 'NIP', 'Email', '']} kosong={!tampil.length}>
        {tampil.map((u) => {
          const p = data.penempatan.get(u.id)
          return (
            <tr key={u.id}>
              <td><div className="font-medium">{u.nama}</div>{siswa && <div className="text-xs text-neutral-500">{u.username} · {u.nomor_induk}</div>}</td>
              {siswa ? (
                <>
                  <td>{u.kelas} {u.jurusan}</td>
                  <td>{nama(data.industri, p?.industri_id, 'nama_industri')}</td>
                  <td>{nama(data.guru, p?.guru_id, 'nama')}</td>
                  <td className="whitespace-nowrap">{p?.tgl_mulai ? `${formatTanggal(p.tgl_mulai)} - ${formatTanggal(p.tgl_selesai)}` : '-'}</td>
                </>
              ) : (<><td>{u.username}</td><td>{u.nomor_induk}</td><td>{u.email}</td></>)}
              <td className="whitespace-nowrap">
                <Button variant="secondary" aria-label="Ubah" onClick={() => buka(u)}><Pencil className="size-4" /></Button>{' '}
                <Button variant="danger" aria-label="Hapus" onClick={() => hapus(u)}><Trash2 className="size-4" /></Button>
              </td>
            </tr>
          )
        })}
      </Table>
      {form && (
        <Modal judul={`${form.id ? 'Ubah' : 'Tambah'} ${siswa ? 'siswa' : 'guru'}`} onClose={() => setForm(null)}>
          <form onSubmit={simpan} className="space-y-4">
            <Alert>{pesan}</Alert>
            {input('nama', 'Nama lengkap', { required: true })}
            {input('username', 'Username', { required: true, autoCapitalize: 'none' })}
            {input('email', 'Email (untuk login; kosongkan bila pakai domain bawaan)', { type: 'email', placeholder: 'nama@gmail.com' })}
            {input('password', form.id ? 'Password baru (kosongkan bila tetap)' : 'Password (min. 8)', { type: 'password', minLength: 8, required: !form.id, autoComplete: 'new-password' })}
            {input('nomor_induk', siswa ? 'NIS' : 'NIP')}
            {siswa && (
              <>
                <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">{pilihTetap('kelas', 'Kelas', [[KELAS, KELAS]])}{pilihTetap('jurusan', 'Jurusan', JURUSAN, true)}</div>
                {pilih('industri_id', 'Industri', data.industri, 'nama_industri')}
                {pilih('guru_id', 'Guru pembimbing', data.guru, 'nama')}
                <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">{input('tgl_mulai', 'Mulai PKL', { type: 'date' })}{input('tgl_selesai', 'Selesai PKL', { type: 'date' })}</div>
              </>
            )}
            <Button type="submit" className="w-full" loading={sibuk}>Simpan</Button>
          </form>
        </Modal>
      )}
    </div>
  )
}