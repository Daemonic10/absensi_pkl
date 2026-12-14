/** Jarak dua koordinat dalam meter (rumus Haversine). */
export function hitungJarak(lat1, lng1, lat2, lng2) {
  const R = 6371000
  const rad = (d) => (d * Math.PI) / 180
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** Ambil posisi GPS terkini (tanpa cache). Butuh HTTPS atau localhost. */
export function ambilPosisi() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Perangkat tidak mendukung GPS'))
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, akurasi: coords.accuracy }),
      (e) => reject(new Error(e.code === 1
        ? 'Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan browser.'
        : 'Gagal membaca GPS. Pastikan lokasi aktif lalu coba lagi.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  })
}
