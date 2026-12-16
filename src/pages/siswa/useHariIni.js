import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { tanggalDi } from '../../lib/date'

/** Penempatan, lokasi, dan absensi hari ini milik siswa yang login. */
export function useHariIni() {
  const { profil, tz } = useAuth()
  const hariIni = tanggalDi(tz)
  const hasil = useData(async () => {
    const [penempatan, sekolah, liburList, absen] = await Promise.all([
      ambil(supabase.from('penempatan_pkl').select('*, industri(*), guru:users!penempatan_pkl_guru_id_fkey(nama)').eq('siswa_id', profil.id).maybeSingle()),
      ambil(supabase.from('pengaturan_sekolah').select('*').single()),
      ambil(supabase.from('hari_libur').select('*').eq('tanggal', hariIni)),
      ambil(supabase.from('v_absensi').select('*').eq('siswa_id', profil.id).eq('tanggal', hariIni).maybeSingle()),
    ])
    const libur = liburList.find((l) => l.industri_id === penempatan?.industri_id) || liburList.find((l) => !l.industri_id) || null
    return { penempatan, sekolah, absen, libur }
  }, [hariIni])

  const p = hasil.data?.penempatan
  let terkunci = null
  if (hasil.data) {
    if (!p?.tgl_mulai || !p.tgl_selesai) terkunci = 'Jadwal PKL Anda belum diatur. Hubungi guru pembimbing.'
    else if (hariIni < p.tgl_mulai) terkunci = 'mulai'
    else if (hariIni > p.tgl_selesai) terkunci = 'Masa PKL Anda sudah berakhir.'
  }
  return { ...hasil, hariIni, terkunci }
}
