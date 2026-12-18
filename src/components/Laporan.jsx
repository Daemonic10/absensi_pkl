import { useEffect, useMemo, useState } from 'react'
import { CircleX, Printer } from 'lucide-react'
import { supabase } from '../lib/supabaseClient'
import { ambilSemua, ambil, useData } from '../lib/data'
import { gabungLiburOtomatis } from '../lib/libur'
import { useAuth } from '../context/AuthContext'
import { formatTanggal, geserHari, jamDi, seninDari, tanggalDi } from '../lib/date'
import { labelMode } from '../lib/mode'
import { Alert, Badge, Button, Card, Dikoreksi, Field, FotoLink, Loading, LuarRadius, StatusKehadiran, Table, inputCls, kelasBaris } from './ui'

/** Rekap absensi + filter + cetak. Cakupan data ditentukan RLS (admin: semua, guru: bimbingan). */
export default function Laporan() {
  const { profil, tz } = useAuth()
  const hariIni = tanggalDi(tz)
  const [dari, setDari] = useState(seninDari(hariIni))
  const [sampai, setSampai] = useState(geserHari(seninDari(hariIni), 6))
  const [f, setF] = useState({ siswa: '', industri: '', jurusan: '' })

  const { data, error, loading, refreshing } = useData(async () => {
    const [rows, sekolah, penempatan, libur] = await Promise.all([
      ambilSemua(() => supabase.from('v_absensi').select('*').gte('tanggal', dari).lte('tanggal', sampai)
        .order('tanggal').order('nama_siswa').order('id')),
      ambil(supabase.from('pengaturan_sekolah').select('nama_sekolah').single()),
      ambil(supabase.from('penempatan_pkl').select('siswa_id, industri_id, tgl_mulai, tgl_selesai, siswa:users!penempatan_pkl_siswa_id_fkey(nama,kelas,jurusan), industri(nama_industri,hari_kerja)')),
      ambil(supabase.from('hari_libur').select('*').gte('tanggal', dari).lte('tanggal', sampai)),
    ])
    return { rows, sekolah: sekolah.nama_sekolah, penempatan, libur, dari, sampai }
  }, [dari, sampai])

  const sesuai = !!data && data.dari === dari && data.sampai === sampai
  const memuat = loading || refreshing || (!error && !sesuai)
  const semuaRows = useMemo(
    () => (sesuai ? gabungLiburOtomatis(data.rows, data.penempatan, data.libur, hariIni, { dari: data.dari, sampai: data.sampai }) : []),
    [sesuai, data, hariIni],
  )
  const opsi = useMemo(() => {
    const sumber = semuaRows
    const unik = (k, v) => [...new Map(sumber.filter((r) => r[k]).map((r) => [r[k], r[v]])).entries()]
      .sort((a, b) => a[1].localeCompare(b[1]))
    return { siswa: unik('siswa_id', 'nama_siswa'), industri: unik('industri_id', 'nama_industri'), jurusan: unik('jurusan', 'jurusan') }
  }, [semuaRows])
  const fAman = {
    siswa: opsi.siswa.some(([id]) => id === f.siswa) ? f.siswa : '',
    industri: opsi.industri.some(([id]) => id === f.industri) ? f.industri : '',
    jurusan: opsi.jurusan.some(([id]) => id === f.jurusan) ? f.jurusan : '',
  }
  useEffect(() => {
    setF((prev) => {
      const ada = (k) => !prev[k] || opsi[k].some(([id]) => id === prev[k])
      if (ada('siswa') && ada('industri') && ada('jurusan')) return prev
      return {
        siswa: ada('siswa') ? prev.siswa : '',
        industri: ada('industri') ? prev.industri : '',
        jurusan: ada('jurusan') ? prev.jurusan : '',
      }
    })
  }, [opsi])
  const tampil = semuaRows.filter((r) =>
    (!fAman.siswa || r.siswa_id === fAman.siswa) && (!fAman.industri || r.industri_id === fAman.industri) && (!fAman.jurusan || r.jurusan === fAman.jurusan))

  const jumlah = {
    Hadir: tampil.filter((r) => r.status_kehadiran === 'hadir').length,
    'Izin (ACC)': tampil.filter((r) => r.status_kehadiran === 'izin' && r.status_validasi === 'disetujui').length,
    'Sakit (ACC)': tampil.filter((r) => r.status_kehadiran === 'sakit' && r.status_validasi === 'disetujui').length,
    'Libur (ACC)': tampil.filter((r) => r.status_kehadiran === 'libur' && r.status_validasi === 'disetujui').length,
    'Tidak absen pulang': tampil.filter((r) => r.status_pulang === 'Tidak Absen Pulang').length,
  }
  const pilihMinggu = (e) => {
    if (!e.target.value) return
    const s = seninDari(e.target.value)
    setDari(s); setSampai(geserHari(s, 6))
  }
  const select = (k, label) => (
    <Field label={label}>
      <select className={inputCls} value={fAman[k]} onChange={(e) => setF({ ...fAman, [k]: e.target.value })}>
        <option value="">Semua</option>
        {opsi[k].map(([id, nama]) => <option key={id} value={id}>{nama}</option>)}
      </select>
    </Field>
  )

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-end justify-between gap-4 rounded-3xl bg-brand p-5 text-black sm:p-6 print:hidden">
        <div>
          <p className="text-xs font-medium text-black/60">Periode</p>
          <h1 className="text-3xl font-semibold leading-[1.1] tracking-tight sm:text-4xl">Laporan<br />Absensi</h1>
          <p className="mt-2 text-sm text-black/70">{formatTanggal(dari)} s.d. {formatTanggal(sampai)}</p>
        </div>
        <Button variant="dark" className="w-full sm:w-auto" onClick={() => window.print()} disabled={memuat || !tampil.length}>
          <Printer className="size-4" />Cetak / Simpan PDF
        </Button>
      </section>

      <Card className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
        <div className="min-[420px]:col-span-2 sm:col-span-1">
          <Field label="Pilih minggu (tanggal apa saja)"><input type="date" className={inputCls} value={dari} onChange={pilihMinggu} /></Field>
        </div>
        <Field label="Dari"><input type="date" className={inputCls} value={dari} onChange={(e) => e.target.value && setDari(e.target.value)} /></Field>
        <Field label="Sampai"><input type="date" className={inputCls} value={sampai} onChange={(e) => e.target.value && setSampai(e.target.value)} /></Field>
        {select('siswa', 'Siswa')}
        {select('industri', 'Industri')}
        {select('jurusan', 'Jurusan')}
      </Card>

      <dl className="grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-3 lg:grid-cols-5 print:hidden">
        {Object.entries(jumlah).map(([k, v]) => (
          <div key={k} className={`rounded-3xl border p-4 ${k === 'Tidak absen pulang' && v > 0 ? 'border-red-300 bg-red-50 text-red-800' : 'border-black/5 bg-surface'}`}>
            <dt className="flex items-center gap-1 text-xs text-neutral-600">{k === 'Tidak absen pulang' && v > 0 && <CircleX className="size-3.5 text-red-800" aria-hidden="true" />}{k}</dt>
            <dd className="mt-2 text-4xl font-semibold leading-none tracking-tight">{v}</dd>
          </div>
        ))}
      </dl>
      <Alert>{error}</Alert>

      {memuat ? <Loading /> : (
        <>
          {/* HP: daftar kartu */}
          <ul className="grid gap-3 md:hidden print:hidden">
            {tampil.map((r) => (
              <li key={r.id} className={`space-y-3 rounded-3xl border p-4 ${{ 'row-bahaya': 'border-red-300 bg-red-50', 'row-waspada': 'border-orange-300 bg-orange-50' }[kelasBaris(r)] || 'border-black/5 bg-surface'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.nama_siswa}</p>
                    <p className="text-xs text-neutral-500">{r.kelas} {r.jurusan}</p>
                  </div>
                  <span className="whitespace-nowrap text-xs text-neutral-600">{formatTanggal(r.tanggal)}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusKehadiran r={r} />
                  <Dikoreksi r={r} />
                  <FotoLink path={r.bukti_izin} label="Surat" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1 rounded-2xl bg-white p-3">
                    <p className="text-[11px] text-neutral-500">Masuk</p>
                    <p className="text-xl font-semibold leading-none">{jamDi(tz, r.jam_masuk)}</p>
                    <LuarRadius r={r} />
                    <div><FotoLink path={r.foto_masuk} label="Foto masuk" /></div>
                  </div>
                  <div className="space-y-1 rounded-2xl bg-white p-3">
                    <p className="text-[11px] text-neutral-500">Pulang</p>
                    {r.status_pulang === 'Tidak Absen Pulang'
                      ? <div><Badge warna="red">{r.status_pulang}</Badge></div>
                      : <p className="text-xl font-semibold leading-none">{jamDi(tz, r.jam_pulang)}</p>}
                    <div><FotoLink path={r.foto_pulang} label="Foto pulang" /></div>
                  </div>
                </div>
                <div className="text-sm">
                  <p className="text-xs text-neutral-500">{r.nama_industri || '-'}</p>
                  <p>{r.kegiatan || r.keterangan || '-'}</p>
                </div>
              </li>
            ))}
            {!tampil.length && !error && <li className="rounded-3xl border border-black/5 bg-surface p-6 text-center text-sm text-neutral-500">Belum ada data.</li>}
          </ul>

          {/* Layar md ke atas: tabel */}
          <div className="hidden md:block print:hidden">
            <Table kolom={['Tanggal', 'Siswa', 'Industri', 'Status', 'Masuk', 'Pulang', 'Jurnal']} kosong={!tampil.length && !error}>
              {tampil.map((r) => (
                <tr key={r.id} className={kelasBaris(r)}>
                  <td className="whitespace-nowrap">{formatTanggal(r.tanggal)}</td>
                  <td><span className="font-medium">{r.nama_siswa}</span><div className="text-xs text-neutral-500">{r.kelas} {r.jurusan}</div></td>
                  <td>{r.nama_industri || '-'}</td>
                  <td><StatusKehadiran r={r} /><Dikoreksi r={r} /><div><FotoLink path={r.bukti_izin} label="Surat" /></div></td>
                  <td>{jamDi(tz, r.jam_masuk)}<LuarRadius r={r} /><div><FotoLink path={r.foto_masuk} label="Foto masuk" /></div></td>
                  <td>{r.status_pulang === 'Tidak Absen Pulang' ? <Badge warna="red">{r.status_pulang}</Badge> : jamDi(tz, r.jam_pulang)}<div><FotoLink path={r.foto_pulang} label="Foto pulang" /></div></td>
                  <td className="max-w-xs">{r.kegiatan || r.keterangan || '-'}</td>
                </tr>
              ))}
            </Table>
          </div>
        </>
      )}

      {/* Versi cetak */}
      {!memuat && sesuai && (
        <section className="hidden text-[11px] text-black print:block">
          <div className="mb-3 border-b-2 border-black pb-2 text-center">
            <h1 className="text-base font-bold uppercase">Rekapitulasi Absensi & Jurnal PKL</h1>
            <p>{data?.sekolah}</p>
            <p>Periode {formatTanggal(dari)} s.d. {formatTanggal(sampai)}</p>
            {fAman.siswa && <p>Siswa: {opsi.siswa.find((o) => o[0] === fAman.siswa)?.[1]}</p>}
            {fAman.industri && <p>Industri: {opsi.industri.find((o) => o[0] === fAman.industri)?.[1]}</p>}
            {fAman.jurusan && <p>Jurusan: {fAman.jurusan}</p>}
          </div>
          <table className="w-full border-collapse [&_td]:border [&_td]:border-black [&_td]:p-1 [&_td]:align-top [&_th]:border [&_th]:border-black [&_th]:p-1">
            <thead><tr>{['No', 'Tanggal', 'Nama', 'Industri', 'Status', 'Masuk', 'Pulang', 'Kegiatan / Keterangan', 'Paraf'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {tampil.map((r, i) => (
                <tr key={r.id} className="break-inside-avoid">
                  <td>{i + 1}</td><td>{formatTanggal(r.tanggal)}</td><td>{r.nama_siswa}</td><td>{r.nama_industri}</td>
                  <td>{r.status_kehadiran === 'hadir' ? `Hadir (${labelMode(r.mode_kerja)})${r.di_luar_radius ? ', luar radius' : ''}${r.dikoreksi ? ', dikoreksi' : ''}` : `${r.status_kehadiran} (${r.status_validasi})`}</td>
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
      )}
    </div>
  )
}