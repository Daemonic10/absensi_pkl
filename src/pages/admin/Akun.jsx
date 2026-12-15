import { useState } from 'react'
import { FileUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, ambilSemua, apiUsers, useData } from '../../lib/data'
import { formatTanggal } from '../../lib/date'
import { kunci, parseTanggal } from '../../lib/importSheet'
import ImportModal from '../../components/ImportModal'
import { Alert, Button, Field, Loading, Modal, Table, inputCls } from '../../components/ui'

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

/* ---------- Impor dari spreadsheet ---------- */
const KOLOM_GURU = [
  { key: 'nama', label: 'Nama', wajib: true },
  { key: 'username', label: 'Username', wajib: true },
  { key: 'password', label: 'Password', wajib: true },
  { key: 'email', label: 'Email' },
  { key: 'nomor_induk', label: 'NIP', alias: ['nomor induk'], teks: true },
]
const KOLOM_SISWA = [
  { key: 'nama', label: 'Nama', wajib: true },
  { key: 'username', label: 'Username', wajib: true },
  { key: 'password', label: 'Password', wajib: true },
  { key: 'email', label: 'Email' },
  { key: 'nomor_induk', label: 'NIS', alias: ['nomor induk'], teks: true },
  { key: 'jurusan', label: 'Jurusan', wajib: true },
  { key: 'industri', label: 'Industri', alias: ['nama industri', 'dudi', 'penempatan'] },
  { key: 'guru', label: 'Guru Pembimbing', alias: ['guru', 'pembimbing'] },
  { key: 'tgl_mulai', label: 'Mulai PKL', alias: ['tanggal mulai', 'mulai'] },
  { key: 'tgl_selesai', label: 'Selesai PKL', alias: ['tanggal selesai', 'selesai'] },
]
const TEMPLATE = {
  guru: {
    nama: 'template-impor-guru',
    contoh: [['Budi Santoso, S.Kom', 'budi.santoso', 'rahasia123', 'budi@sekolah.sch.id', '198001012005011001']],
    petunjuk: [
      'Kolom wajib: Nama, Username, Password (minimal 8 karakter).',
      'Guru yang username, email, atau NIP-nya sudah terdaftar dianggap sudah ada dan dilewati.',
      'Format kolom NIP sebagai Teks agar angka 0 di depan tidak hilang.',
    ],
  },
  siswa: {
    nama: 'template-impor-siswa',
    contoh: [['Ani Lestari', 'ani.lestari', 'rahasia123', '', '0012345678', 'RPL 1', 'PT Contoh Teknologi', 'budi.santoso', '2026-01-05', '2026-04-30']],
    petunjuk: [
      'Kolom wajib: Nama, Username, Password (minimal 8 karakter), Jurusan. Kelas otomatis XII.',
      `Jurusan: ${JURUSAN.map(([v]) => v).join(', ')}.`,
      'Industri harus sama dengan nama di menu Industri; Guru Pembimbing boleh berupa username atau nama guru. Kosongkan bila belum ditentukan.',
      'Tanggal ditulis yyyy-mm-dd (contoh 2026-01-05) atau dd/mm/yyyy.',
      'Siswa yang username, email, atau NIS-nya sudah terdaftar dianggap sudah ada dan dilewati.',
    ],
  },
}

async function siapkanImpor(baris, role) {
  const siswa = role === 'siswa'
  const [users, guru, industri] = await Promise.all([
    ambilSemua(() => supabase.from('users').select('username,email,nomor_induk,role').order('id')),
    siswa ? ambil(supabase.from('users').select('id,nama,username').eq('role', 'guru')) : [],
    siswa ? ambil(supabase.from('industri').select('id,nama_industri')) : [],
  ])
  const ada = { username: new Set(), email: new Set(), induk: new Set() }
  for (const u of users) {
    if (u.username) ada.username.add(kunci(u.username))
    if (u.email) ada.email.add(kunci(u.email))
    if (u.nomor_induk && u.role === role) ada.induk.add(kunci(u.nomor_induk))
  }
  const dudi = new Map(industri.map((x) => [kunci(x.nama_industri), x.id]))
  const guruPer = new Map()
  for (const g of guru) { guruPer.set(kunci(g.nama), g.id); guruPer.set(kunci(g.username), g.id) }
  const ringkas = (t) => kunci(t).replace(/\s/g, '')

  return baris.map((r) => {
    const item = { no: r._baris, label: [r.nama, r.username && `(${r.username})`].filter(Boolean).join(' ') }
    const salah = (pesan) => ({ ...item, status: 'error', pesan })
    if (!r.nama) return salah('Nama kosong')
    if (!r.username) return salah('Username kosong')

    const sama = ada.username.has(kunci(r.username)) ? 'username'
      : r.email && ada.email.has(kunci(r.email)) ? 'email'
      : r.nomor_induk && ada.induk.has(kunci(r.nomor_induk)) ? (siswa ? 'NIS' : 'NIP') : null
    if (sama) return { ...item, status: 'ada', pesan: `${sama} sudah terdaftar` }

    if ((r.password || '').length < 8) return salah('Password kosong atau kurang dari 8 karakter')
    if (r.email && !/^\S+@\S+\.\S+$/.test(r.email)) return salah('Format email tidak valid')

    const data = { nama: r.nama, username: r.username, email: r.email, password: r.password, nomor_induk: r.nomor_induk,
      kelas: '', jurusan: '', guru_id: '', industri_id: '', tgl_mulai: '', tgl_selesai: '' }
    if (siswa) {
      const j = JURUSAN.find(([v, t]) => ringkas(v) === ringkas(r.jurusan) || ringkas(t) === ringkas(r.jurusan))
      if (!j) return salah(`Jurusan "${r.jurusan}" tidak dikenali`)
      data.kelas = KELAS; data.jurusan = j[0]
      if (r.industri) {
        data.industri_id = dudi.get(kunci(r.industri))
        if (!data.industri_id) return salah(`Industri "${r.industri}" tidak ditemukan`)
      }
      if (r.guru) {
        data.guru_id = guruPer.get(kunci(r.guru))
        if (!data.guru_id) return salah(`Guru pembimbing "${r.guru}" tidak ditemukan`)
      }
      data.tgl_mulai = parseTanggal(r.tgl_mulai); data.tgl_selesai = parseTanggal(r.tgl_selesai)
      if (data.tgl_mulai === null) return salah(`Tanggal mulai "${r.tgl_mulai}" tidak valid`)
      if (data.tgl_selesai === null) return salah(`Tanggal selesai "${r.tgl_selesai}" tidak valid`)
      if (data.tgl_mulai && data.tgl_selesai && data.tgl_selesai < data.tgl_mulai) return salah('Tanggal selesai sebelum tanggal mulai')
    }
    // tandai agar baris kembar di file yang sama tidak dibuat dua kali
    ada.username.add(kunci(r.username))
    if (r.email) ada.email.add(kunci(r.email))
    if (r.nomor_induk) ada.induk.add(kunci(r.nomor_induk))
    return { ...item, status: 'baru', data }
  })
}

async function simpanImpor(item, role) {
  const d = item.data
  const { id } = await apiUsers('POST', { ...d, role })
  if (role === 'siswa' && (d.guru_id || d.industri_id || d.tgl_mulai || d.tgl_selesai)) {
    try {
      await ambil(supabase.from('penempatan_pkl').upsert({
        siswa_id: id, guru_id: d.guru_id || null, industri_id: d.industri_id || null,
        tgl_mulai: d.tgl_mulai || null, tgl_selesai: d.tgl_selesai || null,
      }, { onConflict: 'siswa_id' }))
    } catch (err) { throw new Error(`Akun dibuat, tetapi penempatan gagal: ${err.message}. Atur lewat tombol Ubah.`) }
  }
}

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
  const [impor, setImpor] = useState(false)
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
  if (error) return <Alert>{error}</Alert>
  const nama = (list, id, k) => list.find((x) => x.id === id)?.[k] || '-'
  const tampil = data.users.filter((u) => `${u.nama} ${u.username} ${u.kelas} ${u.jurusan}`.toLowerCase().includes(cari.toLowerCase()))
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
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <h1 className="mr-auto text-xl font-semibold tracking-tight">{siswa ? 'Siswa' : 'Guru Pembimbing'} ({data.users.length})</h1>
        <input placeholder="Cari..." type="search" aria-label="Cari" className={`${inputCls} order-last !w-full sm:order-none sm:!w-60`} value={cari} onChange={(e) => setCari(e.target.value)} />
        <Button variant="secondary" onClick={() => setImpor(true)}><FileUp className="size-4" />Impor</Button>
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
      {impor && (
        <ImportModal judul={`Impor ${siswa ? 'siswa' : 'guru'} dari spreadsheet`} satuan={siswa ? 'siswa' : 'guru'}
          kolom={siswa ? KOLOM_SISWA : KOLOM_GURU} template={TEMPLATE[role]}
          siapkan={(baris) => siapkanImpor(baris, role)} simpan={(item) => simpanImpor(item, role)}
          onSelesai={muat} onClose={() => setImpor(false)} />
      )}
      {form && (
        <Modal judul={`${form.id ? 'Ubah' : 'Tambah'} ${siswa ? 'siswa' : 'guru'}`} onClose={() => setForm(null)}>
          <form onSubmit={simpan} className="space-y-4">
            <Alert>{pesan}</Alert>
            {input('nama', 'Nama lengkap', { required: true })}
            {input('username', 'Username', { required: true, autoCapitalize: 'none' })}
            {input('email', 'Email (opsional; bila diisi, login memakai email ini)', { type: 'email' })}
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