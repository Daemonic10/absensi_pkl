import { geserHari, hariIso, NAMA_HARI } from './date'

/** Ambil libur bertanggal yang berlaku; libur khusus industri didahulukan dari libur nasional. */
export function pilihLibur(liburList, industriId, tanggal) {
  const padaTanggal = (liburList || []).filter((l) => l.tanggal === tanggal)
  return padaTanggal.find((l) => l.industri_id && l.industri_id === industriId)
    || padaTanggal.find((l) => !l.industri_id)
    || null
}

/** Libur rutin: hari yang bukan hari kerja industri, diperlakukan seperti libur nasional. */
export function liburRutin(industri, tanggal) {
  const hariKerja = industri?.hari_kerja || [1, 2, 3, 4, 5]
  const h = hariIso(tanggal)
  if (hariKerja.includes(h)) return null
  return { tanggal, keterangan: `bukan hari kerja (${NAMA_HARI[h - 1]})`, industri_id: industri?.id || null }
}

/** Libur yang berlaku untuk penempatan pada tanggal tertentu: libur bertanggal atau libur rutin. */
export function pilihLiburPada(penempatan, liburList, tanggal) {
  return pilihLibur(liburList, penempatan?.industri_id, tanggal)
    || liburRutin(penempatan?.industri, tanggal)
}

/**
 * Gabungkan baris absensi dengan entri "Libur" otomatis untuk siswa yang tidak absen
 * pada hari libur (bertanggal maupun bukan hari kerja industri) di masa PKL-nya.
 * Baris absensi yang sudah ada (hadir/izin/sakit/libur) tetap dipakai.
 * `rentang` ({ dari, sampai }) membatasi tanggal yang dicakup, mis. periode laporan.
 */
export function gabungLiburOtomatis(rows, penempatan, libur, hariIni, rentang = {}) {
  const awal = rows || []
  if (!penempatan?.length) return awal
  const hasil = [...awal]
  const ada = new Set(awal.map((r) => `${r.siswa_id}|${r.tanggal}`))
  let bertambah = false
  for (const p of penempatan) {
    if (!p?.siswa_id || !p.tgl_mulai || !p.tgl_selesai) continue
    const siswa = p.siswa || {}
    let mulai = p.tgl_mulai
    if (rentang.dari && rentang.dari > mulai) mulai = rentang.dari
    let akhir = p.tgl_selesai
    if (rentang.sampai && rentang.sampai < akhir) akhir = rentang.sampai
    if (hariIni && hariIni < akhir) akhir = hariIni
    for (let tanggal = mulai; tanggal <= akhir; tanggal = geserHari(tanggal, 1)) {
      const kunci = `${p.siswa_id}|${tanggal}`
      if (ada.has(kunci)) continue
      const l = pilihLiburPada(p, libur, tanggal)
      if (!l) continue
      ada.add(kunci)
      bertambah = true
      hasil.push({
        id: `libur-${p.siswa_id}-${tanggal}`,
        siswa_id: p.siswa_id,
        nama_siswa: siswa.nama || '',
        kelas: siswa.kelas || '',
        jurusan: siswa.jurusan || '',
        industri_id: p.industri_id,
        nama_industri: p.industri?.nama_industri || '',
        tanggal,
        status_kehadiran: 'libur',
        status_validasi: 'disetujui',
        keterangan: l.keterangan,
        dikoreksi: false,
        otomatis: true,
      })
    }
  }
  if (!bertambah) return awal
  return hasil.sort((a, b) =>
    String(a.tanggal || '').localeCompare(String(b.tanggal || ''))
    || String(a.nama_siswa || '').localeCompare(String(b.nama_siswa || ''))
    || String(a.id || '').localeCompare(String(b.id || '')))
}
