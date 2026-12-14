// Semua tanggal & jam memakai zona waktu sekolah, bukan zona waktu perangkat.
export const tanggalDi = (tz, d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

export const jamDi = (tz, d) =>
  d ? new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(d)) : '-'

const asUTC = (iso) => new Date(`${iso}T00:00:00Z`)
export const formatTanggal = (iso, opsi = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  iso ? new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', ...opsi }).format(asUTC(iso)) : '-'

export const hariIso = (iso) => asUTC(iso).getUTCDay() || 7 // 1=Senin ... 7=Minggu

export function geserHari(iso, n) {
  const d = asUTC(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const seninDari = (iso) => geserHari(iso, 1 - hariIso(iso))

export const BATAS_MASUK = '09:00'
export const NAMA_HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
