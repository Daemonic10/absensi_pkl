import { geserHari } from './date'

// Jenis koreksi absensi (harus sama dengan check constraint di migrasi 006).
export const JENIS_KOREKSI = {
  lupa_absen: { label: 'Lupa absen masuk', ket: 'Hadir bekerja, tetapi tidak sempat absen di hari itu' },
  izin_susulan: { label: 'Izin / sakit susulan', ket: 'Sakit atau izin di hari yang sudah lewat, suratnya baru ada sekarang' },
  ubah_mode: { label: 'Salah mode kerja', ket: 'Salah memilih WFO / WFH Sekolah / WFH Rumah saat absen masuk' },
  ganti_foto: { label: 'Salah foto absen masuk', ket: 'Foto absen masuk salah atau buram' },
  lengkapi_pulang: { label: 'Lupa jurnal / absen pulang', ket: 'Tidak sempat mengisi jurnal dan absen pulang di hari itu' },
}

// Batas mundur pengajuan: harus sama dengan v_batas di fungsi ajukan_koreksi.
export const BATAS_HARI_KOREKSI = 14
// Lupa absen dibuat lebih ketat. Harus sama dengan batas di fungsi ajukan_koreksi.
export const BATAS_HARI_LUPA_ABSEN = 3

/** Jenis koreksi yang masuk akal untuk satu tanggal, dilihat dari catatan absensinya. Server tetap memvalidasi ulang. */
export function jenisTersedia(absen, tanggal, hariIni) {
  const lampau = tanggal < hariIni
  if (!absen) {
    if (!lampau) return []
    const masihBisa = tanggal >= geserHari(hariIni, -BATAS_HARI_LUPA_ABSEN)
    return masihBisa ? ['lupa_absen', 'izin_susulan'] : ['izin_susulan']
  }
  if (absen.status_kehadiran !== 'hadir')
    return lampau && absen.status_validasi === 'ditolak' ? ['izin_susulan'] : []
  const j = ['ubah_mode', 'ganti_foto']
  if (lampau && !absen.jam_pulang) j.push('lengkapi_pulang')
  return j
}
