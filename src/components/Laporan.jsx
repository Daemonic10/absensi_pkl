import { useMemo, useState } from 'react'
import { Printer } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'
import { ambilSemua, ambil, useData } from '../lib/data'
import { useAuth } from '../context/AuthContext'
import { formatTanggal, geserHari, jamDi, seninDari, tanggalDi, BATAS_MASUK } from '../lib/date'
import { Alert, Badge, Button, Card, Field, FotoLink, Loading, StatusKehadiran, Table, inputCls } from './ui'

/** Rekap absensi + filter + cetak. Cakupan data ditentukan RLS (admin: semua, guru: bimbingan). */
export default function Laporan() {
  const { profil, tz } = useAuth()
  const hariIni = tanggalDi(tz)
  const [dari, setDari] = useState(seninDari(hariIni))
  const [sampai, setSampai] = useState(geserHari(seninDari(hariIni), 6))
  const [f, setF] = useState({ siswa: '', industri: '', jurusan: '' })

  const { data, error, loading } = useData(async () => {
    const [rows, sekolah] = await Promise.all([
      ambilSemua(() => supabase.from('v_absensi').select('*').gte('tanggal', dari).lte('tanggal', sampai)
        .order('tanggal').order('nama_siswa').order('id')),
      ambil(supabase.from('pengaturan_sekolah').select('nama_sekolah').single()),
    ])
    return { rows, sekolah: sekolah.nama_sekolah }
  }, [dari, sampai])

  const rows = data?.rows || []
  const opsi = useMemo(() => {
    const unik = (k, v) => [...new Map(rows.filter((r) => r[k]).map((r) => [r[k], r[v]])).entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
    return { siswa: unik('siswa_id', 'nama_siswa'), industri: unik('industri_id', 'nama_industri'), jurusan: unik('jurusan', 'jurusan') }
  }, [data])
  const tampil = rows.filter((r) =>
    (!f.siswa || r.siswa_id === f.siswa) && (!f.industri || r.industri_id === f.industri) && (!f.jurusan || r.jurusan === f.jurusan))

  const jumlah = {
    Hadir: tampil.filter((r) => r.status_kehadiran === 'hadir').length,
    'Izin (ACC)': tampil.filter((r) => r.status_kehadiran === 'izin' && r.status_validasi === 'disetujui').length,
    'Sakit (ACC)': tampil.filter((r) => r.status_kehadiran === 'sakit' && r.status_validasi === 'disetujui').length,
    'Tidak absen pulang': tampil.filter((r) => r.status_pulang === 'Tidak Absen Pulang').length,
  }
  const pilihMinggu = (e) => {
    if (!e.target.value) return
    const s = seninDari(e.target.value)
    setDari(s); setSampai(geserHari(s, 6))
  }
  const select = (k, label) => (
    <Field label={label}>
      <select className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
        <option value="">Semua</option>
        {opsi[k].map(([id, nama]) => <option key={id} value={id}>{nama}</option>)}
      </select>
    </Field>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-lg font-semibold">Laporan Absensi</h1>
          <p className="text-sm text-neutral-500">{formatTanggal(dari)} s.d. {formatTanggal(sampai)}</p>
        </div>
        <Button onClick={() => window.print()} disabled={loading || !tampil.length}>
          <Printer className="size-4" />Cetak / Simpan PDF
        </Button>
      </div>

      <Card className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
        <Field label="Pilih minggu (tanggal apa saja)"><input type="date" className={inputCls} value={dari} onChange={pilihMinggu} /></Field>
        <Field label="Dari"><input type="date" className={inputCls} value={dari} onChange={(e) => e.target.value && setDari(e.target.value)} /></Field>
        <Field label="Sampai"><input type="date" className={inputCls} value={sampai} onChange={(e) => e.target.value && setSampai(e.target.value)} /></Field>
        {select('siswa', 'Siswa')}
        {select('industri', 'Industri')}
        {select('jurusan', 'Jurusan')}
      </Card>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-neutral-200 bg-neutral-200 tabular-nums sm:grid-cols-4 print:hidden">
        {Object.entries(jumlah).map(([k, v]) => (
          <div key={k} className="bg-white px-4 py-3">
            <dt className="text-xs text-neutral-500">{k}</dt>
            <dd className="mt-1 text-2xl font-semibold leading-none">{v}</dd>
          </div>
        ))}
      </dl>
      <Alert>{error}</Alert>

      {loading ? <Loading /> : (
        <div className="print:hidden">
          <Table kolom={['Tanggal', 'Siswa', 'Industri', 'Status', 'Masuk', 'Pulang', 'Jurnal']} kosong={!tampil.length}>
            {tampil.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{formatTanggal(r.tanggal)}</td>
                <td><span className="font-medium">{r.nama_siswa}</span><div className="text-xs text-neutral-500">{r.kelas} {r.jurusan}</div></td>
                <td>{r.nama_industri || '-'}</td>
                <td><StatusKehadiran r={r} /><div><FotoLink path={r.bukti_izin} label="Surat" /></div></td>
                <td>{jamDi(tz, r.jam_masuk)} {r.jam_masuk && jamDi(tz, r.jam_masuk) > BATAS_MASUK && <Badge warna="amber">Terlambat</Badge>}<div><FotoLink path={r.foto_masuk} label="Foto masuk" /></div></td>
                <td>{r.status_pulang === 'Tidak Absen Pulang' ? <Badge warna="red">{r.status_pulang}</Badge> : jamDi(tz, r.jam_pulang)}<div><FotoLink path={r.foto_pulang} label="Foto pulang" /></div></td>
                <td className="max-w-xs">{r.kegiatan || r.keterangan || '-'}</td>
              </tr>
            ))}
          </Table>
        </div>
      )}

      {/* Versi cetak */}
      <section className="hidden text-[11px] text-black print:block">
        <div className="mb-3 border-b-2 border-black pb-2 text-center">
          <h1 className="text-base font-bold uppercase">Rekapitulasi Absensi & Jurnal PKL</h1>
          <p>{data?.sekolah}</p>
          <p>Periode {formatTanggal(dari)} s.d. {formatTanggal(sampai)}</p>
          {f.siswa && <p>Siswa: {opsi.siswa.find((o) => o[0] === f.siswa)?.[1]}</p>}
          {f.industri && <p>Industri: {opsi.industri.find((o) => o[0] === f.industri)?.[1]}</p>}
          {f.jurusan && <p>Jurusan: {f.jurusan}</p>}
        </div>
        <table className="w-full border-collapse [&_td]:border [&_td]:border-black [&_td]:p-1 [&_td]:align-top [&_th]:border [&_th]:border-black [&_th]:p-1">
          <thead><tr>{['No', 'Tanggal', 'Nama', 'Industri', 'Status', 'Masuk', 'Pulang', 'Kegiatan / Keterangan', 'Paraf'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {tampil.map((r, i) => (
              <tr key={r.id} className="break-inside-avoid">
                <td>{i + 1}</td><td>{formatTanggal(r.tanggal)}</td><td>{r.nama_siswa}</td><td>{r.nama_industri}</td>
                <td>{r.status_kehadiran === 'hadir' ? `Hadir (${r.mode_kerja})` : `${r.status_kehadiran} (${r.status_validasi})`}</td>
                <td>{jamDi(tz, r.jam_masuk)}</td>
                <td>{r.status_pulang === 'Tidak Absen Pulang' ? 'Tidak absen' : jamDi(tz, r.jam_pulang)}</td>
                <td>{r.kegiatan || r.keterangan}</td>
                <td>{r.status_paraf === 'disetujui' ? '✓' : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2">{Object.entries(jumlah).map(([k, v]) => `${k}: ${v}`).join('  |  ')}</p>
        <div className="mt-6 grid break-inside-avoid grid-cols-3 gap-6 text-center">
          {[['Mengetahui,', 'Koordinator PKL / Hubin', profil.role === 'superadmin' ? profil.nama : ''],
            ['', 'Pembimbing Industri', ''],
            [formatTanggal(hariIni), 'Guru Pembimbing', profil.role === 'guru' ? profil.nama : '']].map(([atas, jabatan, nama]) => (
            <div key={jabatan}>
              <p className="h-4">{atas}</p><p>{jabatan}</p>
              <div className="h-16" />
              <p className="border-t border-black pt-1">{nama || ' '}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}