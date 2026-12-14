import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { tanggalDi } from '../../lib/date'

/** Penempatan, lokasi, dan absensi hari ini milik siswa yang login. */
export function useHariIni() {
  const { profil, tz } = useAuth()
  const hariIni = tanggalDi(tz)
  const hasil = useData(async () => {
    const [penempatan, sekolah] = await Promise.all([
      ambil(supabase.from('penempatan_pkl').select('*, industri(*), guru:users!penempatan_pkl_guru_id_fkey(nama)').eq('siswa_id', profil.id).maybeSingle()),
      ambil(supabase.from('pengaturan_sekolah').select('*').single()),
    ])
    const absen = await ambil(supabase.from('v_absensi').select('*').eq('siswa_id', profil.id).eq('tanggal', hariIni).maybeSingle())
    return { penempatan, sekolah, absen }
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
