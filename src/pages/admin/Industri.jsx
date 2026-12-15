import { useEffect, useRef, useState } from 'react'
import { FileUp, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, ambilSemua, useData } from '../../lib/data'
import { NAMA_HARI } from '../../lib/date'
import { hitungJarak } from '../../lib/haversine'
import { kunci } from '../../lib/importSheet'
import MapPicker from '../../components/MapPicker'
import ImportModal from '../../components/ImportModal'
import { Alert, Button, Field, JumlahData, KotakCari, Loading, Modal, Table, cocok, inputCls } from '../../components/ui'

const KOSONG = { nama_industri: '', alamat: '', latitude: '', longitude: '', radius_meter: 100, hari_kerja: [1, 2, 3, 4, 5] }

/** Kenali "-6.2297, 106.8261" atau link Google Maps (@lat,lng / !3dlat!4dlng / q=lat,lng). */
function parseKoordinat(teks) {
  const t = teks.trim()
  const m = t.match(/^(-?\d{1,3}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)$/)
    || (/^https?:\/\//.test(t) && (t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || t.match(/[?&](?:q|ll|query)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/)))
  if (!m) return null
  const lat = +m[1], lng = +m[2]
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: +lat.toFixed(7), lng: +lng.toFixed(7) } : null
}

/** [1,2,3,4,5] -> "Sen–Jum"; [1,3,5] -> "Sen, Rab, Jum"; semua -> "Setiap hari". */
function ringkasHari(hari) {
  const h = [...new Set(hari)].sort((a, b) => a - b)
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

/** Radius absen dari luas lokasi hasil pencarian: jarak titik ke sudut kotak batas, dibulatkan 10 m, dibatasi 100-500 m. */
function hitungRadius(lat, lng, bbox) {
  if (!bbox || bbox.some((x) => !Number.isFinite(x))) return { radius: 100, kasar: false }
  const [s, n, w, e] = bbox
  const jauh = Math.max(...[[s, w], [s, e], [n, w], [n, e]].map(([a, b]) => hitungJarak(lat, lng, a, b)))
  if (jauh > 1000) return { radius: 100, kasar: true } // hasil hanya tingkat jalan/wilayah: jangan buat radius raksasa
  return { radius: Math.min(500, Math.max(100, Math.ceil(jauh / 10) * 10)), kasar: false }
}

const tunda = (ms, signal) => new Promise((ok, gagal) => {
  const t = setTimeout(ok, ms)
  signal.addEventListener('abort', () => { clearTimeout(t); gagal(new DOMException('Dibatalkan', 'AbortError')) })
})

/** Alamat gaya Google Maps -> beberapa kandidat kueri yang lebih mudah dikenali geocoder. */
function kandidatKueri(alamat) {
  const mentah = alamat.split(',').map((x) => x.trim()).filter(Boolean)
  const seg = mentah
    .filter((x) => !/^(RT|RW)[\s.]*\d/i.test(x))
    .map((x) => x
      .replace(/\b(Level|Lantai|Lt\.?|Unit|Blok)\s*[\w-]+/gi, '')
      .replace(/\bNo\.?\s*\d+\w*/gi, '')
      .replace(/^(Kecamatan|Kec\.?|Kelurahan|Kel\.?|Kota Administrasi|Kota|Kabupaten|Kab\.?)\s+/i, '')
      .replace(/\b\d{5}\b/, '')
      .replace(/Daerah Khusus Ibu ?kota Jakarta/i, 'DKI Jakarta')
      .replace(/\s+/g, ' ').trim())
    .filter((x) => x && !/^kawasan$/i.test(x))
  const kota = seg.slice(-2).join(', ')
  const k = []
  if (seg.length > 3) {
    k.push(`${seg[0]}, ${kota}`)                                       // nama gedung + kota
    k.push(`${seg[1].replace(/\s+/g, ' ')}, ${kota}`)                   // jalan + kota
  }
  k.push(seg.join(', '))                                                // alamat yang sudah dibersihkan
  if (mentah.length > 2) k.push(mentah.slice(1).join(', '))             // tanpa nama gedung
  return [...new Set(k.filter(Boolean))].slice(0, 4)
}

/** Cari koordinat: Nominatim (maks. 1 permintaan/detik), cadangan Photon. Hasil: {lat, lng, radius, kasar} atau null. */
async function cariKoordinat(alamat, signal) {
  const daftar = kandidatKueri(alamat)
  for (let i = 0; i < daftar.length; i++) {
    if (i) await tunda(1100, signal)
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=id&accept-language=id&q=${encodeURIComponent(daftar[i])}`, { signal })
    if (!res.ok) throw new Error('Layanan pencarian lokasi sedang tidak tersedia')
    const [hasil] = await res.json()
    console.debug('[geocode] Nominatim', daftar[i], '->', hasil ? `${hasil.lat},${hasil.lon}` : 'tidak ada')
    if (hasil) {
      const lat = +(+hasil.lat).toFixed(7), lng = +(+hasil.lon).toFixed(7)
      return { lat, lng, ...hitungRadius(lat, lng, hasil.boundingbox?.map(Number)) } // boundingbox: [selatan, utara, barat, timur]
    }
  }
  try { // cadangan: lebih toleran pada alamat berantakan; dibatasi ke wilayah Indonesia
    const res = await fetch(`https://photon.komoot.io/api/?limit=1&bbox=95,-11.5,141.5,6.5&q=${encodeURIComponent(daftar[0] || alamat)}`, { signal })
    const f = res.ok ? (await res.json()).features?.[0] : null
    if (f) {
      const lat = +f.geometry.coordinates[1].toFixed(7), lng = +f.geometry.coordinates[0].toFixed(7)
      const x = f.properties?.extent // Photon: [baratLon, utaraLat, timurLon, selatanLat]
      return { lat, lng, ...hitungRadius(lat, lng, x && [x[3], x[1], x[0], x[2]]) }
    }
  } catch (err) { if (err.name === 'AbortError') throw err }
  return null
}

/* ---------- Impor dari spreadsheet ---------- */
const KOLOM_IMPOR = [
  { key: 'nama_industri', label: 'Nama Industri', alias: ['nama', 'industri', 'dudi'], wajib: true },
  { key: 'alamat', label: 'Alamat' },
  { key: 'latitude', label: 'Latitude', alias: ['lat'] },
  { key: 'longitude', label: 'Longitude', alias: ['lng', 'long', 'lon'] },
  { key: 'radius_meter', label: 'Radius (m)', alias: ['radius', 'radius meter'] },
  { key: 'hari_kerja', label: 'Hari Kerja', alias: ['hari'] },
]
const TEMPLATE_IMPOR = {
  nama: 'template-impor-industri',
  contoh: [['PT Contoh Teknologi', 'Jl. Sudirman No. 10, Kota Bandung', -6.9147, 107.6098, 100, 'Sen-Jum']],
  petunjuk: [
    'Kolom wajib: Nama Industri.',
    'Koordinat: isi Latitude & Longitude. Bila kosong, titik dicari otomatis dari Alamat (atau tempel "lat, lng" / link Google Maps di kolom Alamat); pencarian otomatis memakan ±1-3 detik per baris.',
    'Radius dalam meter; kosong = 100 (atau mengikuti luas lokasi hasil pencarian alamat).',
    'Hari Kerja: "Sen-Jum", "Sen, Rab, Jum", atau angka 1-7 (1 = Senin). Kosong = Senin-Jumat.',
    'Industri yang namanya sudah ada dianggap sudah ada dan dilewati.',
  ],
}

const HARI_3 = ['sen', 'sel', 'rab', 'kam', 'jum', 'sab', 'min']
function parseHari(teks) {
  const t = kunci(teks)
  if (!t) return [1, 2, 3, 4, 5]
  if (/^(setiap hari|semua|tiap hari)/.test(t)) return [1, 2, 3, 4, 5, 6, 7]
  const satu = (x) => {
    x = x.trim()
    if (/^[1-7]$/.test(x)) return +x
    const i = HARI_3.indexOf(x.slice(0, 3))
    return i >= 0 && /^[a-z]+$/.test(x) ? i + 1 : null
  }
  const hasil = new Set()
  for (const bagian of t.split(/[,;&]|\sdan\s/)) {
    if (!bagian.trim()) continue
    const [a, b, lebih] = bagian.split(/\s*[-–—]\s*|\s+s\/d\s+|\s+sampai\s+/)
    const dari = satu(a)
    if (dari == null || lebih !== undefined) return null
    if (b === undefined) { hasil.add(dari); continue }
    const sampai = satu(b)
    if (sampai == null) return null
    for (let h = dari; ; h = h % 7 + 1) { hasil.add(h); if (h === sampai) break }
  }
  return hasil.size ? [...hasil].sort((x, y) => x - y) : null
}

async function siapkanImpor(baris) {
  const ada = new Set((await ambilSemua(() => supabase.from('industri').select('nama_industri').order('id'))).map((x) => kunci(x.nama_industri)))
  return baris.map((r) => {
    const item = { no: r._baris, label: r.nama_industri }
    const salah = (pesan) => ({ ...item, status: 'error', pesan })
    if (!r.nama_industri) return salah('Nama industri kosong')
    if (ada.has(kunci(r.nama_industri))) return { ...item, status: 'ada', pesan: 'nama industri sudah terdaftar' }

    const hari = parseHari(r.hari_kerja)
    if (!hari) return salah(`Hari kerja "${r.hari_kerja}" tidak dikenali`)
    const radius = r.radius_meter === '' ? null : +String(r.radius_meter).replace(',', '.')
    if (radius !== null && !(radius > 0 && radius <= 5000)) return salah('Radius harus 1-5000 meter')

    let lat = r.latitude === '' ? null : +String(r.latitude).replace(',', '.')
    let lng = r.longitude === '' ? null : +String(r.longitude).replace(',', '.')
    if ((lat === null) !== (lng === null)) return salah('Isi Latitude dan Longitude berpasangan')
    if (lat !== null && !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return salah('Koordinat di luar jangkauan')
    let cariDariAlamat = false
    if (lat === null) {
      const k = parseKoordinat(r.alamat || '')
      if (k) { lat = k.lat; lng = k.lng }
      else if ((r.alamat || '').trim().length >= 8) cariDariAlamat = true
      else return salah('Koordinat kosong dan alamat tidak cukup untuk dicari')
    }
    ada.add(kunci(r.nama_industri)) // baris kembar dalam file yang sama
    return { ...item, status: 'baru', pesan: cariDariAlamat ? 'titik dicari otomatis dari alamat' : undefined,
      data: { nama_industri: r.nama_industri, alamat: r.alamat || '', latitude: lat, longitude: lng, radius_meter: radius, hari_kerja: hari, cariDariAlamat } }
  })
}

async function simpanImpor(item) {
  const { cariDariAlamat, ...d } = item.data
  if (cariDariAlamat) {
    await new Promise((ok) => setTimeout(ok, 1100)) // batas Nominatim: 1 permintaan/detik
    const p = await cariKoordinat(d.alamat, new AbortController().signal).catch(() => null)
    if (!p) throw new Error('Alamat tidak ditemukan di peta. Isi Latitude & Longitude, atau tambahkan lewat tombol Tambah.')
    d.latitude = p.lat; d.longitude = p.lng
    if (d.radius_meter === null) d.radius_meter = p.radius
  }
  await ambil(supabase.from('industri').insert({ ...d, radius_meter: d.radius_meter ?? 100 }))
}

export default function Industri() {
  const { data, error, loading, muat } = useData(() => ambil(supabase.from('industri').select('*').order('nama_industri')))
  const [form, setForm] = useState(null)
  const [impor, setImpor] = useState(false)
  const [pesan, setPesan] = useState('')
  const [cariIndustri, setCariIndustri] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const [cariAlamat, setCariAlamat] = useState(null) // null | 'cari' | 'tidak ada' | pesan galat
  const timer = useRef(null)
  const batal = useRef(null)
  const radiusManual = useRef(false) // true bila radius diisi/diubah tangan (atau data lama): jangan ditimpa otomatis
  const [infoRadius, setInfoRadius] = useState(null) // null | { radius, kasar }
  const sebelumAuto = useRef(null) // titik sebelum pencarian otomatis pertama
  const terakhirAuto = useRef(null) // titik hasil pencarian otomatis terakhir
  const hentikanCari = () => { clearTimeout(timer.current); batal.current?.abort() }
  useEffect(() => hentikanCari, [])
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  // Titik peta mengikuti alamat: otomatis 1 detik setelah berhenti mengetik, atau langsung lewat tombol "Cari lokasi"
  const cari = (alamat, jeda) => {
    hentikanCari()
    const manual = parseKoordinat(alamat) // "lat, lng" atau link Google Maps: tanpa jaringan
    if (manual) {
      setForm((f) => ({ ...f, latitude: manual.lat, longitude: manual.lng }))
      setInfoRadius(null)
      return setCariAlamat('koordinat')
    }
    if (alamat.trim().length < 8) return setCariAlamat(null)
    setCariAlamat('cari')
    timer.current = setTimeout(async () => {
      const ctrl = new AbortController()
      batal.current = ctrl
      try {
        const p = await cariKoordinat(alamat, ctrl.signal)
        if (!p) {
          // buang titik sisa dari ketikan setengah jadi, kembalikan ke titik semula (kecuali sudah digeser manual)
          setForm((f) => {
            const t = terakhirAuto.current, a = sebelumAuto.current
            if (!t || !a || +f.latitude !== t.lat || +f.longitude !== t.lng) return f
            terakhirAuto.current = null
            return { ...f, latitude: a.latitude, longitude: a.longitude, ...(!radiusManual.current && +f.radius_meter === t.radius && { radius_meter: a.radius_meter }) }
          })
          setInfoRadius(null)
          return setCariAlamat('tidak ada')
        }
        const ikutiRadius = !radiusManual.current
        setForm((f) => {
          if (!sebelumAuto.current) sebelumAuto.current = { latitude: f.latitude, longitude: f.longitude, radius_meter: f.radius_meter }
          terakhirAuto.current = p
          return { ...f, latitude: p.lat, longitude: p.lng, ...(ikutiRadius && { radius_meter: p.radius }) }
        })
        setInfoRadius(ikutiRadius ? { radius: p.radius, kasar: p.kasar } : null)
        setCariAlamat(null)
      } catch (err) {
        if (err.name === 'AbortError') return
        console.error('Pencarian lokasi gagal:', err)
        setCariAlamat(err instanceof TypeError
          ? 'Tidak bisa terhubung ke layanan peta (internet terputus atau diblokir ad-blocker/VPN). Coba lagi, atau tempel koordinat dari Google Maps.'
          : err.message)
      }
    }, jeda)
  }
  const ubahAlamat = (e) => {
    const alamat = e.target.value
    setForm((f) => ({ ...f, alamat }))
    cari(alamat, 1000)
  }
  const tutupForm = () => { hentikanCari(); sebelumAuto.current = terakhirAuto.current = null; radiusManual.current = false; setInfoRadius(null); setCariAlamat(null); setForm(null) }
  // Mengubah radius lewat kolom di bawah peta = pilihan manual, jangan ditimpa pencarian alamat berikutnya
  const ubahPeta = (v) => { if (String(v.radius_meter) !== String(form.radius_meter)) radiusManual.current = true; setForm(v) }
  const toggleHari = (h) => setForm({ ...form, hari_kerja: form.hari_kerja.includes(h) ? form.hari_kerja.filter((x) => x !== h) : [...form.hari_kerja, h].sort() })

  const simpan = async (e) => {
    e.preventDefault()
    if (!form.hari_kerja.length) return setPesan('Pilih minimal satu hari kerja')
    setSibuk(true); setPesan('')
    const { id, created_at, ...isi } = form
    const nilai = { ...isi, latitude: +isi.latitude, longitude: +isi.longitude, radius_meter: +isi.radius_meter }
    try {
      await ambil(id ? supabase.from('industri').update(nilai).eq('id', id) : supabase.from('industri').insert(nilai))
      tutupForm(); muat()
    } catch (err) { setPesan(err.message) }
    setSibuk(false)
  }
  const hapus = async (r) => {
    if (!confirm(`Hapus ${r.nama_industri}? Penempatan siswa di industri ini akan dikosongkan.`)) return
    try { await ambil(supabase.from('industri').delete().eq('id', r.id)); muat() } catch (err) { alert(err.message) }
  }

  if (loading) return <Loading />
  const semua = data || []
  const tampil = semua.filter((r) => cocok(`${r.nama_industri} ${r.alamat || ''} ${r.radius_meter} ${r.hari_kerja.map((h) => NAMA_HARI[h - 1]).join(' ')}`, cariIndustri))
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Industri / DUDI</h1>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setImpor(true)}><FileUp className="size-4" />Impor</Button>
          <Button onClick={() => { setPesan(''); setForm(KOSONG) }}><Plus className="size-4" />Tambah</Button>
        </div>
      </div>
      <Alert>{error}</Alert>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <KotakCari className="w-full sm:max-w-sm" value={cariIndustri} onChange={setCariIndustri} placeholder="Cari nama, alamat, hari kerja..." />
        <JumlahData tampil={tampil.length} total={semua.length} satuan="industri" />
      </div>
      <Table kolom={['Nama', 'Alamat', 'Radius', 'Hari kerja', '']} kosong={!tampil.length} teksKosong={cariIndustri ? `Tidak ada hasil untuk "${cariIndustri}".` : 'Belum ada data.'}>
        {tampil.map((r) => (
          <tr key={r.id}>
            <td className="font-medium">{r.nama_industri}</td>
            <td>{r.alamat}</td>
            <td className="whitespace-nowrap">{r.radius_meter} m</td>
            <td className="whitespace-nowrap">{ringkasHari(r.hari_kerja)}</td>
            <td className="whitespace-nowrap">
              <Button variant="secondary" aria-label="Ubah" onClick={() => { setPesan(''); radiusManual.current = true; setForm({ ...r, alamat: r.alamat || '' }) }}><Pencil className="size-4" /></Button>{' '}
              <Button variant="danger" aria-label="Hapus" onClick={() => hapus(r)}><Trash2 className="size-4" /></Button>
            </td>
          </tr>
        ))}
      </Table>
      {impor && (
        <ImportModal judul="Impor industri dari spreadsheet" satuan="industri" kolom={KOLOM_IMPOR} template={TEMPLATE_IMPOR}
          siapkan={siapkanImpor} simpan={simpanImpor} onSelesai={muat} onClose={() => setImpor(false)} />
      )}
      {form && (
        <Modal judul={form.id ? 'Ubah industri' : 'Tambah industri'} onClose={tutupForm}>
          <form onSubmit={simpan} className="space-y-4">
            <Alert>{pesan}</Alert>
            <Field label="Nama industri"><input required className={inputCls} value={form.nama_industri} onChange={set('nama_industri')} /></Field>
            <div className="space-y-1.5">
              <Field label="Alamat"><textarea rows={3} className={inputCls} value={form.alamat} onChange={ubahAlamat} placeholder="Contoh: Jl. Sudirman No. 10, Kota Bandung" /></Field>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex min-h-5 min-w-0 flex-1 items-center gap-1.5 text-xs text-neutral-500" aria-live="polite">
                  {cariAlamat === 'cari' && <><Loader2 className="size-3.5 shrink-0 animate-spin" />Mencari titik lokasi…</>}
                  {cariAlamat === 'koordinat' && 'Koordinat dikenali, titik dipindahkan.'}
                  {cariAlamat === 'tidak ada' && 'Alamat tidak ditemukan di peta. Coba nama gedung/jalan dan kotanya saja, atau tempel koordinat / link dari Google Maps, atau klik peta.'}
                  {cariAlamat && !['cari', 'koordinat', 'tidak ada'].includes(cariAlamat) && cariAlamat}
                  {!cariAlamat && 'Titik dan radius menyesuaikan alamat. Bisa juga tempel koordinat atau link Google Maps di kolom ini.'}
                </p>
                <Button variant="secondary" className="min-h-11 shrink-0" disabled={cariAlamat === 'cari' || (form.alamat || '').trim().length < 8} onClick={() => { radiusManual.current = false; cari(form.alamat, 0) }}>
                  <Search className="size-4" />Cari lokasi
                </Button>
              </div>
            </div>
            {infoRadius && !cariAlamat && (
              <p className="rounded-2xl bg-brand-100 px-3.5 py-2.5 text-xs font-medium text-black" aria-live="polite">
                {infoRadius.kasar
                  ? `Alamat hanya ditemukan sampai tingkat jalan/wilayah, jadi radius diisi ${infoRadius.radius} m. Periksa titik di peta dan geser bila perlu.`
                  : `Radius diatur otomatis ${infoRadius.radius} m mengikuti luas lokasi. Ubah di kolom Radius bila perlu.`}
              </p>
            )}
            <MapPicker value={form} onChange={ubahPeta} />
            <fieldset>
              <legend className="mb-1.5 text-xs font-medium text-neutral-600">Hari kerja</legend>
              <div className="flex flex-wrap gap-2">
                {NAMA_HARI.map((n, i) => (
                  <label key={n} className="relative">
                    <input type="checkbox" className="peer sr-only" checked={form.hari_kerja.includes(i + 1)} onChange={() => toggleHari(i + 1)} />
                    <span className="grid min-h-11 min-w-11 cursor-pointer place-items-center rounded-full border border-black/10 bg-white px-3 text-sm font-medium transition-colors hover:border-black peer-checked:border-brand peer-checked:bg-brand peer-focus-visible:ring-2 peer-focus-visible:ring-black">{n}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Button type="submit" className="w-full" loading={sibuk}>Simpan</Button>
          </form>
        </Modal>
      )}
    </div>
  )
}