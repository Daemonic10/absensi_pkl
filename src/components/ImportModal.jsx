import { useRef, useState } from 'react'
import { Download, FileSpreadsheet } from 'lucide-react'
import { bacaSheet, unduhTemplate } from '../lib/importSheet'
import { Alert, Badge, Button, Modal } from './ui'

const STATUS = { baru: ['green', 'Baru'], ada: ['slate', 'Sudah ada'], error: ['red', 'Bermasalah'] }

/**
 * Impor data dari spreadsheet. Alur: pilih file -> pratinjau (baru / sudah ada / bermasalah) -> impor.
 * Data yang sudah ada TIDAK dibuat lagi (dilewati); hanya baris berstatus "Baru" yang disimpan.
 *
 * Props:
 *  - kolom:   [{ key, label, alias?, wajib?, teks? }] kolom spreadsheet
 *  - template: { nama, contoh: [[...]], petunjuk: [teks] }
 *  - siapkan(baris): async -> [{ no, label, status: 'baru'|'ada'|'error', pesan?, data? }]  (cek duplikat & validasi)
 *  - simpan(item): async, menyimpan satu item berstatus 'baru'; lempar Error bila gagal
 *  - onSelesai(): dipanggil setelah impor (untuk memuat ulang daftar)
 */
export default function ImportModal({ judul, satuan, kolom, template, siapkan, simpan, onSelesai, onClose }) {
  const [tahap, setTahap] = useState('pilih') // pilih | pratinjau | proses | hasil
  const [item, setItem] = useState([])
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const [maju, setMaju] = useState(0)
  const [hasil, setHasil] = useState(null)
  const [namaFile, setNamaFile] = useState('')
  const batal = useRef(false)

  const pilihFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPesan(''); setSibuk(true); setNamaFile(file.name)
    try {
      const baris = await bacaSheet(file, kolom)
      if (baris.length > 1000) throw new Error(`Terlalu banyak baris (${baris.length}). Maksimal 1000 per impor; pecah file Anda.`)
      setItem(await siapkan(baris))
      setTahap('pratinjau')
    } catch (err) { setPesan(err.message) }
    setSibuk(false)
  }

  const hitung = (s) => item.filter((x) => x.status === s).length
  const baru = item.filter((x) => x.status === 'baru')

  const mulai = async () => {
    batal.current = false
    setTahap('proses'); setMaju(0)
    const berhasil = [], gagal = []
    for (let i = 0; i < baru.length; i++) {
      if (batal.current) break
      try { await simpan(baru[i]); berhasil.push(baru[i]) } catch (err) { gagal.push({ ...baru[i], pesan: err.message }) }
      setMaju(i + 1)
    }
    setHasil({ berhasil: berhasil.length, gagal, dihentikan: batal.current ? baru.length - berhasil.length - gagal.length : 0 })
    setTahap('hasil'); onSelesai?.()
  }

  const tutup = () => { if (tahap === 'proses') return; onClose() }

  return (
    <Modal judul={judul} onClose={tutup}>
      <div className="space-y-4">
        {tahap === 'pilih' && (
          <>
            <Alert>{pesan}</Alert>
            <p className="text-sm text-neutral-600">
              Unggah file <b>.xlsx</b>, <b>.xls</b>, atau <b>.csv</b>. Data yang sudah ada di sistem akan dilewati, hanya data baru yang dibuat.
            </p>
            <Button variant="secondary" className="w-full" onClick={() => unduhTemplate({ nama: template.nama, kolom, contoh: template.contoh, petunjuk: template.petunjuk })}>
              <Download className="size-4" />Unduh template
            </Button>
            <label className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-black/15 p-4 text-center text-sm hover:border-black ${sibuk ? 'pointer-events-none opacity-60' : ''}`}>
              <FileSpreadsheet className="size-7 text-neutral-500" />
              <span className="font-medium">{sibuk ? `Membaca ${namaFile}…` : 'Pilih file spreadsheet'}</span>
              <input type="file" className="sr-only" accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv" onChange={pilihFile} />
            </label>
            <ul className="list-inside list-disc space-y-1 text-xs text-neutral-500">
              {template.petunjuk.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </>
        )}

        {tahap === 'pratinjau' && (
          <>
            <p className="truncate text-xs text-neutral-500">{namaFile}</p>
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge warna="green">{hitung('baru')} baru</Badge>
              <Badge warna="slate">{hitung('ada')} sudah ada (dilewati)</Badge>
              {hitung('error') > 0 && <Badge warna="red">{hitung('error')} bermasalah (dilewati)</Badge>}
            </div>
            <div className="max-h-80 overflow-y-auto rounded-2xl border border-black/10">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-white text-neutral-500">
                  <tr><th className="p-2 font-medium">Baris</th><th className="p-2 font-medium">Data</th><th className="p-2 font-medium">Status</th></tr>
                </thead>
                <tbody>
                  {item.map((x) => (
                    <tr key={x.no} className="border-t border-black/5 align-top">
                      <td className="p-2">{x.no}</td>
                      <td className="p-2"><div className="font-medium">{x.label || '-'}</div>{x.pesan && <div className="text-neutral-500">{x.pesan}</div>}</td>
                      <td className="p-2"><Badge warna={STATUS[x.status][0]}>{STATUS[x.status][1]}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => { setItem([]); setTahap('pilih') }}>Ganti file</Button>
              <Button className="flex-1" disabled={!baru.length} onClick={mulai}>
                {baru.length ? `Impor ${baru.length} ${satuan}` : `Tidak ada ${satuan} baru`}
              </Button>
            </div>
          </>
        )}

        {tahap === 'proses' && (
          <div className="space-y-3 py-2" role="status" aria-live="polite">
            <p className="text-sm font-medium">Mengimpor {maju} / {baru.length}…</p>
            <div className="h-2 overflow-hidden rounded-full bg-black/10"><div className="h-full bg-brand transition-all" style={{ width: `${(maju / baru.length) * 100}%` }} /></div>
            <p className="text-xs text-neutral-500">Jangan tutup halaman ini sampai selesai.</p>
            <Button variant="secondary" className="w-full" onClick={() => { batal.current = true }}>Hentikan</Button>
          </div>
        )}

        {tahap === 'hasil' && hasil && (
          <>
            <Alert warna={hasil.gagal.length ? 'amber' : 'green'}>
              {hasil.berhasil} {satuan} berhasil dibuat
              {hitung('ada') > 0 && `, ${hitung('ada')} sudah ada (dilewati)`}
              {hitung('error') > 0 && `, ${hitung('error')} bermasalah (dilewati)`}
              {hasil.gagal.length > 0 && `, ${hasil.gagal.length} gagal disimpan`}
              {hasil.dihentikan > 0 && `, ${hasil.dihentikan} belum diproses (dihentikan)`}.
            </Alert>
            {hasil.gagal.length > 0 && (
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-2xl border border-black/10 p-3 text-xs">
                {hasil.gagal.map((x) => <li key={x.no}><b>Baris {x.no} · {x.label}:</b> {x.pesan}</li>)}
              </ul>
            )}
            <Button className="w-full" onClick={onClose}>Selesai</Button>
          </>
        )}
      </div>
    </Modal>
  )
}
