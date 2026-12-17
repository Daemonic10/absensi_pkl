import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { formatTanggal, hariIso, jamDi, tanggalDi } from '../../lib/date'
import { Alert, Badge, Dikoreksi, FotoLink, Loading, LuarRadius, StatusKehadiran, StatusParaf, Table, kelasBaris } from '../../components/ui'

export default function Monitoring() {
  const { profil, tz } = useAuth()
  const [sekarang, setSekarang] = useState(new Date())
  const hariIni = tanggalDi(tz, sekarang)

  const { data, error, loading, refreshing, muat } = useData(async () => {
    const [siswa, absensi, libur] = await Promise.all([
      ambil(supabase.from('penempatan_pkl')
        .select('*, siswa:users!penempatan_pkl_siswa_id_fkey(nama,kelas), industri(nama_industri,hari_kerja)')
        .eq('guru_id', profil.id)),
      ambil(supabase.from('v_absensi').select('*').eq('tanggal', hariIni).eq('guru_id', profil.id)),
      ambil(supabase.from('hari_libur').select('*').eq('tanggal', hariIni)),
    ])
    return { siswa: siswa.sort((a, b) => a.siswa.nama.localeCompare(b.siswa.nama)), absensi: new Map(absensi.map((a) => [a.siswa_id, a])), libur }
  }, [hariIni])

  // Real-time: Supabase Realtime + penyegaran cadangan tiap menit
  useEffect(() => {
    const channel = supabase.channel('monitoring')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'absensi' }, muat)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jurnal' }, muat)
      .subscribe()
    const t = setInterval(() => { setSekarang(new Date()); muat() }, 60000)
    return () => { clearInterval(t); supabase.removeChannel(channel) }
  }, [muat])

  if (loading) return <Loading />
  const baris = (data?.siswa || []).map((p) => {
    const a = data.absensi.get(p.siswa_id)
    const libur = (data.libur || []).find((l) => l.industri_id === p.industri_id) || (data.libur || []).find((l) => !l.industri_id)
    const aktif = !libur && p.tgl_mulai && hariIni >= p.tgl_mulai && hariIni <= p.tgl_selesai
      && (p.industri?.hari_kerja || [1, 2, 3, 4, 5]).includes(hariIso(hariIni))
    const belum = aktif && (!a || a.status_validasi === 'ditolak')
    return { p, a, aktif, belum, libur }
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Kehadiran {formatTanggal(hariIni, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        {refreshing && (
          <span role="status" aria-live="polite" className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />Memperbarui…
          </span>
        )}
      </div>
      <Alert>{error}</Alert>
      <Table kolom={['Siswa', 'Industri', 'Status', 'Masuk', 'Pulang', 'Jurnal']} kosong={!baris.length}>
        {baris.map(({ p, a, aktif, belum, libur }) => (
          <tr key={p.id} className={kelasBaris(a)}>
            <td className="font-medium">{p.siswa.nama}<div className="text-xs font-normal text-neutral-500">{p.siswa.kelas}</div></td>
            <td>{p.industri?.nama_industri || '-'}</td>
            <td>
              {belum ? <Badge warna="orange">Belum absen</Badge>
                : a ? <><StatusKehadiran r={a} /><Dikoreksi r={a} /></>
                  : libur ? <Badge warna="blue">Libur · {libur.keterangan}</Badge>
                    : <Badge>{aktif ? '-' : 'Tidak ada jadwal'}</Badge>}
            </td>
            <td>{jamDi(tz, a?.jam_masuk)}<LuarRadius r={a} /><div><FotoLink path={a?.foto_masuk} label="Foto" /></div></td>
            <td>{a?.status_pulang === 'Tidak Absen Pulang' ? <Badge warna="red">Tidak absen pulang</Badge> : jamDi(tz, a?.jam_pulang)}<div><FotoLink path={a?.foto_pulang} label="Foto" /></div></td>
            <td>{a?.status_kehadiran === 'hadir' ? <StatusParaf status={a.status_paraf} /> : '-'}</td>
          </tr>
        ))}
      </Table>
    </div>
  )
}
