// Baca & buat template spreadsheet (.xlsx / .xls / .csv) untuk fitur impor data.
// Pustaka `xlsx` dimuat saat dibutuhkan saja, agar bundel awal tidak membengkak.

const normal = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** Nilai sel -> teks rapi. Tanggal Excel menjadi yyyy-mm-dd. */
function keTeks(v) {
  if (v == null) return ''
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return ''
    const d = new Date(v.getTime() + 60_000) // kebalikan pembulatan detik milik SheetJS
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
  }
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(+v.toFixed(10))
  return String(v).trim()
}

/**
 * Baca file -> array objek { [key]: teks, _baris: nomor baris di spreadsheet }.
 * `kolom`: [{ key, label, alias? }]; judul kolom dicocokkan tanpa peduli huruf besar/kecil, spasi, dan tanda baca.
 * Baris yang seluruhnya kosong dilewati.
 */
export async function bacaSheet(file, kolom) {
  const XLSX = await import('xlsx')
  let wb
  try {
    wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  } catch {
    throw new Error('File tidak bisa dibaca. Gunakan format .xlsx, .xls, atau .csv.')
  }
  const ws = wb.Sheets[wb.SheetNames[0]]
  if (!ws) throw new Error('File tidak memiliki lembar (sheet).')
  const mentah = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true, blankrows: false })
  if (!mentah.length) throw new Error('File kosong.')

  const peta = new Map() // judul ternormalisasi -> key
  for (const k of kolom) for (const n of [k.key, k.label, ...(k.alias || [])]) peta.set(normal(n), k.key)

  // judul = baris pertama yang mengandung minimal satu kolom dikenal (abaikan baris judul/keterangan di atasnya)
  const idxJudul = mentah.findIndex((r) => r.some((c) => peta.has(normal(c))))
  if (idxJudul < 0) throw new Error(`Judul kolom tidak dikenali. Gunakan template: ${kolom.map((k) => k.label).join(', ')}.`)
  const idxKolom = mentah[idxJudul].map((c) => peta.get(normal(c)) ?? null)

  const wajibAda = kolom.filter((k) => k.wajib && !idxKolom.includes(k.key))
  if (wajibAda.length) throw new Error(`Kolom wajib tidak ditemukan: ${wajibAda.map((k) => k.label).join(', ')}.`)

  const hasil = []
  for (let i = idxJudul + 1; i < mentah.length; i++) {
    const obj = { _baris: i + 1 }
    let isi = false
    idxKolom.forEach((key, c) => {
      if (!key) return
      const t = keTeks(mentah[i][c])
      if (t) isi = true
      if (!(key in obj) || !obj[key]) obj[key] = t
    })
    if (isi) hasil.push(obj)
  }
  if (!hasil.length) throw new Error('Tidak ada baris data di bawah judul kolom.')
  return hasil
}

/** Unduh template .xlsx: lembar "Data" (judul + contoh) dan lembar "Petunjuk". */
export async function unduhTemplate({ nama, kolom, contoh, petunjuk = [] }) {
  const XLSX = await import('xlsx')
  const ws = XLSX.utils.aoa_to_sheet([kolom.map((k) => k.label), ...contoh])
  ws['!cols'] = kolom.map((k) => ({ wch: Math.max(14, k.label.length + 4) }))
  // Format teks agar NIS/NIP berawalan 0 tidak hilang nol-nya
  kolom.forEach((k, c) => {
    if (!k.teks) return
    for (let r = 1; r < 500; r++) {
      const ref = XLSX.utils.encode_cell({ r, c })
      ws[ref] = ws[ref] || { t: 's', v: '' }
      ws[ref].z = '@'
    }
  })
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 499, c: kolom.length - 1 } })
  const info = XLSX.utils.aoa_to_sheet([['Petunjuk'], ...petunjuk.map((t) => [t])])
  info['!cols'] = [{ wch: 110 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data')
  XLSX.utils.book_append_sheet(wb, info, 'Petunjuk')
  XLSX.writeFile(wb, `${nama}.xlsx`)
}

/** Tanggal dari teks: yyyy-mm-dd, dd/mm/yyyy, dd-mm-yyyy, atau nomor seri Excel. Hasil yyyy-mm-dd, '' bila kosong, null bila tak valid. */
export function parseTanggal(t) {
  const s = String(t ?? '').trim()
  if (!s) return ''
  let y, m, d, x
  if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) [y, m, d] = [+x[1], +x[2], +x[3]]
  else if ((x = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [d, m, y] = [+x[1], +x[2], +x[3]]
  else if (/^\d{5}$/.test(s)) {
    const iso = new Date(Math.round((+s - 25569) * 86400000)).toISOString().slice(0, 10)
    return iso
  } else return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return dt.toISOString().slice(0, 10)
}

export const kunci = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
