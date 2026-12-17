import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Lock, LogIn, LogOut, MapPin, PencilLine, RefreshCw } from 'lucide-react'
import { MapContainer, TileLayer, Circle, CircleMarker } from 'react-leaflet'
import L from 'leaflet'
import { useAuth } from '../../context/AuthContext'
import { ambilPosisi, hitungJarak } from '../../lib/haversine'
import { unggahFoto, hapusFoto } from '../../lib/image'
import { rpc } from '../../lib/data'
import { formatTanggal, jamDi, tanggalDi } from '../../lib/date'
import { MODE_KERJA, labelMode } from '../../lib/mode'
import KameraInput from '../../components/KameraInput'
import PengaturanAkun from '../../components/PengaturanAkun'
import { Alert, Badge, Button, Card, Dikoreksi, Field, Loading, Modal, StatusKehadiran, StatusParaf, inputCls } from '../../components/ui'
import { useHariIni } from './useHariIni'

export default function Beranda() {
  const { tz } = useAuth()
  const { data, error, loading, refreshing, muat, hariIni, terkunci } = useHariIni()
  if (loading || refreshing) return <Loading />
  if (!data) return error ? <Alert>{error}</Alert> : <Loading />
  const { penempatan: p, sekolah, absen: a, libur } = data
  const bisaMasuk = !a || a.status_validasi === 'ditolak'

  return (
    <div className="space-y-4">
      {error && <Alert>{error}</Alert>}
      <section className="flex items-start justify-between gap-3 rounded-3xl bg-brand p-5 text-black">
        <div className="min-w-0">
          <p className="text-xs font-medium text-black/60">{formatTanggal(hariIni, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <h1 className="mt-2 break-words text-2xl font-semibold leading-tight tracking-tight">{p?.industri?.nama_industri || 'Industri belum ditentukan'}</h1>
          <p className="mt-1 text-sm text-black/70">Pembimbing: {p?.guru?.nama || '-'}</p>
        </div>
        <PengaturanAkun />
      </section>

      {terkunci ? (
        <Card className="space-y-2 text-center">
          <Lock className="mx-auto size-8 text-neutral-400" />
          <p className="text-sm">
            {terkunci === 'mulai'
              ? <>PKL Anda dimulai <b>{formatTanggal(p.tgl_mulai)}</b> sampai <b>{formatTanggal(p.tgl_selesai)}</b>.</>
              : terkunci}
          </p>
          <Button className="w-full" disabled><LogIn className="size-4" />Absen Masuk</Button>
        </Card>
      ) : bisaMasuk ? (
        <>
          {libur && <Alert warna="blue">Hari ini libur: <b>{libur.keterangan}</b>. Jika Anda tetap masuk bekerja, silakan absen seperti biasa. Jika tidak absen, hari ini otomatis dihitung sebagai libur (tidak perlu mengajukan izin).</Alert>}
          {a && <Alert warna="red">Pengajuan {a.status_kehadiran} hari ini ditolak.{a.catatan_validasi && <> Alasan guru: <b>{a.catatan_validasi}</b>.</>} Silakan absen masuk atau ajukan ulang.</Alert>}
          <FormAbsen jenis="masuk" industri={p.industri} sekolah={sekolah} selesai={muat} />
        </>
      ) : a.status_kehadiran !== 'hadir' ? (
        <Card className="space-y-2 text-center text-sm"><StatusKehadiran r={a} /><Dikoreksi r={a} /><p className="break-words">{a.keterangan}</p>{a.catatan_validasi && <p className="break-words text-neutral-600">Catatan guru: {a.catatan_validasi}</p>}</Card>
      ) : (
        <>
          <Card className="flex items-center justify-between gap-3">
            <div><p className="text-xs text-neutral-500">Masuk</p><p className="text-3xl font-semibold leading-none tracking-tight">{jamDi(tz, a.jam_masuk)}</p></div>
            <div className="space-y-1 text-center"><Badge warna="green">{labelMode(a.mode_kerja)}</Badge><Dikoreksi r={a} /></div>
            <div className="text-right"><p className="text-xs text-neutral-500">Pulang</p><p className="text-3xl font-semibold leading-none tracking-tight">{jamDi(tz, a.jam_pulang)}</p></div>
          </Card>
          <FormJurnal absen={a} selesai={muat} />
          {a.jam_pulang
            ? <Alert warna="green"><CheckCircle2 className="mr-1 inline size-4" />Absensi hari ini lengkap.</Alert>
            : <FormAbsen jenis="pulang" adaJurnal={!!a.jurnal_id} selesai={muat} />}
        </>
      )}

      <Link to="/siswa/koreksi" className="flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-medium text-neutral-600 underline decoration-brand decoration-2 underline-offset-4 hover:text-black">
        <PencilLine className="size-4" />Salah absen, lupa jurnal, atau sakit kemarin? Ajukan koreksi
      </Link>
    </div>
  )
}

export function FormJurnal({ absen, selesai }) {
  const [kegiatan, setKegiatan] = useState(absen.kegiatan || '')
  const [kendala, setKendala] = useState(absen.kendala || '')
  const [pesan, setPesan] = useState(null)
  const [sibuk, setSibuk] = useState(false)
  const kunci = absen.status_paraf === 'disetujui'

  const simpan = async (e) => {
    e.preventDefault()
    if (!kegiatan.trim()) return setPesan(['red', 'Kegiatan wajib diisi'])
    setSibuk(true); setPesan(null)
    try {
      await rpc('simpan_jurnal', { p_absensi: absen.id, p_kegiatan: kegiatan, p_kendala: kendala })
      setPesan(['green', 'Jurnal tersimpan']); selesai()
    } catch (err) { setPesan(['red', err.message]) }
    setSibuk(false)
  }

  return (
    <Card>
      <form onSubmit={simpan} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-semibold">Jurnal Kegiatan</h2><StatusParaf status={absen.status_paraf} /></div>
        {absen.catatan_guru && <Alert warna={absen.status_paraf === 'revisi' ? 'orange' : 'amber'}>Catatan guru: {absen.catatan_guru}</Alert>}
        {pesan && <Alert warna={pesan[0]}>{pesan[1]}</Alert>}
        <Field label="Kegiatan hari ini *"><textarea rows={4} required disabled={kunci} className={inputCls} value={kegiatan} onChange={(e) => setKegiatan(e.target.value)} /></Field>
        <Field label="Kendala"><textarea rows={2} disabled={kunci} className={inputCls} value={kendala} onChange={(e) => setKendala(e.target.value)} /></Field>
        {!kunci && <Button type="submit" variant="secondary" className="w-full" loading={sibuk}>Simpan Jurnal</Button>}
      </form>
    </Card>
  )
}

function FormAbsen({ jenis, industri, sekolah, adaJurnal, selesai }) {
  const { profil, tz } = useAuth()
  const masuk = jenis === 'masuk'
  const [mode, setMode] = useState('WFO')
  const [posisi, setPosisi] = useState(null)
  const [mencari, setMencari] = useState(false)
  const [gpsError, setGpsError] = useState('')
  const [foto, setFoto] = useState(null)
  const [error, setError] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const [konfirmasi, setKonfirmasi] = useState(false)

  const cariPosisi = async () => {
    setMencari(true); setGpsError('')
    try { setPosisi(await ambilPosisi()) } catch (e) { setPosisi(null); setGpsError(e.message) }
    setMencari(false)
  }

  // WFO = radius industri, WFH Sekolah = radius sekolah, WFH Rumah = tanpa radius.
  // Di luar radius hanya diberi peringatan (tidak memblokir). Absen pulang tidak dibatasi radius
  // dan tidak menunggu paraf guru (cukup jurnal sudah tersimpan).
  const lokasi = masuk ? MODE_KERJA[mode].lokasi : null
  const perluRadius = lokasi != null
  useEffect(() => {
    if (perluRadius && !posisi) cariPosisi()
  }, [perluRadius])
  const tanpaIndustri = masuk && mode === 'WFO' && !industri
  const target = lokasi === 'industri' ? industri : lokasi === 'sekolah' ? sekolah : null
  const adaTarget = target?.latitude != null && target?.longitude != null
  const jarak = posisi && adaTarget ? hitungJarak(posisi.lat, posisi.lng, target.latitude, target.longitude) : null
  const dalamRadius = jarak != null && jarak <= target.radius_meter
  const luarRadius = jarak != null && !dalamRadius
  const siap = foto && !tanpaIndustri && (masuk ? (perluRadius ? !!posisi : true) : adaJurnal)

  const kirim = async () => {
    setKonfirmasi(false); setSibuk(true); setError('')
    let path
    try {
      // GPS wajib hanya bila ada radius yang dicek; selain itu dicatat bila tersedia.
      // Bila posisi sudah didapat saat halaman dibuka, pakai sebagai cadangan agar tidak gagal.
      let p = posisi
      try {
        const baru = await ambilPosisi()
        p = baru
        setPosisi(baru)
      } catch (e) {
        if (!p && perluRadius) throw e
      }
      path = await unggahFoto(foto, profil.id, tanggalDi(tz), jenis)
      await rpc(masuk ? 'absen_masuk' : 'absen_pulang', { ...(masuk && { p_mode: mode }), p_lat: p?.lat ?? null, p_lng: p?.lng ?? null, p_foto: path })
      selesai()
    } catch (e) {
      if (path) await hapusFoto(path)
      setError(e.message)
    }
    setSibuk(false)
  }

  return (
    <Card className="space-y-4">
      <h2 className="text-base font-semibold">{masuk ? 'Absen Masuk' : 'Absen Pulang'}</h2>
      {masuk && (
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(MODE_KERJA).map(([m, { label, ket }]) => (
            <Button key={m} variant={mode === m ? 'primary' : 'secondary'} onClick={() => setMode(m)} className="h-auto flex-col !gap-0 !px-2 py-2.5">
              <span>{label}</span><span className="text-xs font-normal opacity-80">{ket}</span>
            </Button>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-white p-3.5 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <MapPin className="size-4 shrink-0" />
            {mencari ? 'Mencari lokasi...' : posisi ? `Akurasi GPS ±${Math.round(posisi.akurasi)} m` : 'Lokasi belum didapat'}
          </span>
          <button type="button" onClick={cariPosisi} disabled={mencari} aria-label="Perbarui lokasi" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-black/5"><RefreshCw className={`size-4 ${mencari ? 'animate-spin' : ''}`} /></button>
        </div>
        {tanpaIndustri && <p className="mt-1 font-medium text-red-700">Industri belum ditentukan. Hubungi guru pembimbing, atau pilih WFH Sekolah / WFH Rumah.</p>}
        {perluRadius && !tanpaIndustri && !adaTarget && <p className="mt-1 font-medium">Titik lokasi {labelMode(mode)} belum diatur admin. Absen tetap bisa dilakukan.</p>}
        {masuk && !perluRadius && <p className="mt-1">WFH di rumah: tidak ada batas radius.</p>}
        {perluRadius && gpsError && !mencari && <p role="alert" className="mt-1 text-xs font-medium text-red-700">{gpsError}</p>}
        {jarak != null && (
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            Jarak Anda <b>{Math.round(jarak)} m</b> (maks. {target.radius_meter} m){' '}
            <Badge warna={dalamRadius ? 'green' : 'orange'}>{dalamRadius ? 'Dalam radius' : 'Di luar radius'}</Badge>
          </p>
        )}
      </div>

      {posisi && adaTarget && (
        <div className="relative z-0 h-44 overflow-hidden rounded-2xl sm:h-56">
          <MapContainer key={mode} bounds={L.latLng(target.latitude, target.longitude).toBounds(target.radius_meter * 2).extend([posisi.lat, posisi.lng])} className="h-full w-full">
            <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <Circle center={[target.latitude, target.longitude]} radius={target.radius_meter} pathOptions={{ color: '#111111', fillColor: '#FFC629', fillOpacity: 0.25, weight: 1.5 }} />
            <CircleMarker center={[posisi.lat, posisi.lng]} radius={7} pathOptions={{ color: '#fff', fillColor: '#111111', fillOpacity: 1 }} />
          </MapContainer>
        </div>
      )}

      {luarRadius && (
        <Alert warna="orange">Anda berada di luar radius lokasi kerja (±{Math.round(jarak)} m dari titik, maks. {target.radius_meter} m). Absen tetap bisa dilakukan, tetapi pastikan Anda memang bekerja sesuai mode yang dipilih.</Alert>
      )}
      <KameraInput file={foto} onChange={setFoto} />
      {!masuk && !adaJurnal && <Alert warna="amber">Simpan jurnal kegiatan dulu untuk mengaktifkan Absen Pulang.</Alert>}
      <Alert>{error}</Alert>
      <Button className="w-full min-h-12" onClick={() => setKonfirmasi(true)} disabled={!siap} loading={sibuk}>
        {masuk ? <LogIn className="size-4" /> : <LogOut className="size-4" />}{masuk ? 'Absen Masuk' : 'Absen Pulang'}
      </Button>
      {konfirmasi && (
        <Modal judul={`Kirim ${masuk ? 'absen masuk' : 'absen pulang'}?`} onClose={() => setKonfirmasi(false)}>
          <div className="space-y-4">
            <Pratinjau file={foto} />
            <dl className="space-y-1.5 rounded-2xl bg-surface p-3.5 text-sm">
              {masuk && <div className="flex justify-between gap-3"><dt className="text-neutral-600">Mode kerja</dt><dd className="font-semibold">{labelMode(mode)}</dd></div>}
              {masuk && perluRadius && jarak != null && (
                <div className="flex justify-between gap-3"><dt className="text-neutral-600">Jarak</dt>
                  <dd className="font-semibold">{Math.round(jarak)} m {luarRadius ? '(di luar radius)' : '(dalam radius)'}</dd></div>
              )}
              {masuk && !perluRadius && <p>WFH di rumah: tanpa batas radius.</p>}
              {!masuk && <p>Absen pulang untuk hari ini dengan jurnal yang sudah tersimpan.</p>}
            </dl>
            {luarRadius && <Alert warna="orange">Anda di luar radius. Absen tetap dikirim, tetapi guru akan melihat penandanya.</Alert>}
            <p className="text-sm text-neutral-600">Cek lagi mode dan foto di atas. Setelah dikirim, data <b>tidak bisa diubah sendiri</b>; perbaikannya lewat pengajuan koreksi yang disetujui guru.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setKonfirmasi(false)}>Periksa lagi</Button>
              <Button onClick={kirim}>Ya, kirim</Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  )
}

/** Pratinjau foto yang akan dikirim (object URL dilepas saat ditutup). */
function Pratinjau({ file }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!file) return setUrl(null)
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return url ? <img src={url} alt="Foto yang akan dikirim" className="max-h-64 w-full rounded-2xl object-contain" /> : null
}
