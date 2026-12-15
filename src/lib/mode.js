// Mode kerja siswa. Nilai lama 'WFH' dianggap WFH di sekolah.
//   lokasi: 'industri' | 'sekolah' = harus berada dalam radius titik tersebut saat absen masuk
//           null                   = tanpa pengecekan radius
export const MODE_KERJA = {
  WFO: { label: 'WFO', ket: 'di Industri', lokasi: 'industri' },
  WFH_SEKOLAH: { label: 'WFH Sekolah', ket: 'radius Sekolah', lokasi: 'sekolah' },
  WFH_RUMAH: { label: 'WFH Rumah', ket: 'tanpa radius', lokasi: null },
}

export const labelMode = (m) => (m === 'WFH' ? MODE_KERJA.WFH_SEKOLAH : MODE_KERJA[m])?.label ?? m ?? '-'
