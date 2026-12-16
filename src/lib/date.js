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

export const NAMA_HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

/** [1,2,3,4,5] -> "Sen–Jum"; [1,3,5] -> "Sen, Rab, Jum"; semua -> "Setiap hari". */
export function ringkasHari(hari = []) {
  const h = [...new Set(hari)].sort((a, b) => a - b)
  if (!h.length) return '-'
  if (h.length === 7) return 'Setiap hari'
  const rentang = []
  for (const x of h) {
    const akhir = rentang[rentang.length - 1]
    if (akhir && x === akhir[akhir.length - 1] + 1) akhir.push(x)
    else rentang.push([x])
  }
  return rentang.map((r) => (r.length >= 3
    ? `${NAMA_HARI[r[0] - 1]}–${NAMA_HARI[r[r.length - 1] - 1]}`
    : r.map((x) => NAMA_HARI[x - 1]).join(', '))).join(', ')
}
