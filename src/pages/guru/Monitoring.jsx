import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { formatTanggal, hariIso, jamDi, tanggalDi, BATAS_MASUK } from '../../lib/date'
import { Alert, Badge, FotoLink, Loading, StatusKehadiran, StatusParaf, Table } from '../../components/ui'

export default function Monitoring() {
  const { profil, tz } = useAuth()
  const [sekarang, setSekarang] = useState(new Date())
  const hariIni = tanggalDi(tz, sekarang)
  const jam = jamDi(tz, sekarang)

  const { data, error, loading, muat } = useData(async () => {
    const [siswa, absensi] = await Promise.all([
      ambil(supabase.from('penempatan_pkl')
        .select('*, siswa:users!penempatan_pkl_siswa_id_fkey(nama,kelas), industri(nama_industri,hari_kerja)')
        .eq('guru_id', profil.id)),
      ambil(supabase.from('v_absensi').select('*').eq('tanggal', hariIni).eq('guru_id', profil.id)),
    ])
    return { siswa: siswa.sort((a, b) => a.siswa.nama.localeCompare(b.siswa.nama)), absensi: new Map(absensi.map((a) => [a.siswa_id, a])) }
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
    const aktif = p.tgl_mulai && hariIni >= p.tgl_mulai && hariIni <= p.tgl_selesai
      && (p.industri?.hari_kerja || [1, 2, 3, 4, 5]).includes(hariIso(hariIni))
    const belum = aktif && (!a || a.status_validasi === 'ditolak')
    return { p, a, aktif, belum, telat: belum && jam > BATAS_MASUK }
  })
  const peringatan = baris.filter((b) => b.telat).length

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold tracking-tight">Kehadiran {formatTanggal(hariIni, { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
      <Alert>{error}</Alert>
      {peringatan > 0 && (
        <Alert><AlertTriangle className="mr-1 inline size-4" />{peringatan} siswa belum absen masuk sampai lewat pukul {BATAS_MASUK}.</Alert>
      )}
      <Table kolom={['Siswa', 'Industri', 'Status', 'Masuk', 'Pulang', 'Jurnal']} kosong={!baris.length}>
        {baris.map(({ p, a, aktif, belum, telat }) => (
          <tr key={p.id} className={telat ? 'bg-brand-100/60' : ''}>
            <td className="font-medium">{p.siswa.nama}<div className="text-xs font-normal text-neutral-500">{p.siswa.kelas}</div></td>
            <td>{p.industri?.nama_industri || '-'}</td>
            <td>
              {belum ? <Badge warna={telat ? 'red' : 'slate'}>{telat && <AlertTriangle className="size-3" />}Belum absen</Badge>
                : a ? <StatusKehadiran r={a} /> : <Badge>{aktif ? '-' : 'Tidak ada jadwal'}</Badge>}
            </td>
            <td>{jamDi(tz, a?.jam_masuk)} {a?.jam_masuk && jamDi(tz, a.jam_masuk) > BATAS_MASUK && <Badge warna="amber">Terlambat</Badge>}<div><FotoLink path={a?.foto_masuk} label="Foto" /></div></td>
            <td>{jamDi(tz, a?.jam_pulang)}<div><FotoLink path={a?.foto_pulang} label="Foto" /></div></td>
            <td>{a?.status_kehadiran === 'hadir' ? <StatusParaf status={a.status_paraf} /> : '-'}</td>
          </tr>
        ))}
      </Table>
    </div>
  )
}
