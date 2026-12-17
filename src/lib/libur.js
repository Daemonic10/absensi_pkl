/** Ambil libur yang berlaku pada tanggal tertentu; libur khusus industri didahulukan dari libur nasional. */
export function pilihLibur(liburList, industriId, tanggal) {
  const padaTanggal = (liburList || []).filter((l) => l.tanggal === tanggal)
  return padaTanggal.find((l) => l.industri_id && l.industri_id === industriId)
    || padaTanggal.find((l) => !l.industri_id)
    || null
}

/**
 * Gabungkan baris absensi dengan entri "Libur" otomatis untuk siswa yang tidak absen
 * pada hari libur di masa PKL-nya. Baris absensi yang sudah ada (hadir/izin/sakit/libur) tetap dipakai.
 */
export function gabungLiburOtomatis(rows, penempatan, libur, hariIni) {
  const awal = rows || []
  if (!libur?.length || !penempatan?.length) return awal
  const hasil = [...awal]
  const ada = new Set(awal.map((r) => `${r.siswa_id}|${r.tanggal}`))
  const tanggalLibur = [...new Set(libur.map((l) => l.tanggal))]
    .filter((t) => !hariIni || t <= hariIni)
  let bertambah = false
  for (const p of penempatan) {
    if (!p?.siswa_id || !p.tgl_mulai || !p.tgl_selesai) continue
    const siswa = p.siswa || {}
    for (const tanggal of tanggalLibur) {
      if (tanggal < p.tgl_mulai || tanggal > p.tgl_selesai) continue
      const kunci = `${p.siswa_id}|${tanggal}`
      if (ada.has(kunci)) continue
      const l = pilihLibur(libur, p.industri_id, tanggal)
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
