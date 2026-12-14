import { useEffect, useState } from 'react'
import { CheckCircle2, Lock, LogIn, LogOut, MapPin, RefreshCw } from 'lucide-react'
import { MapContainer, TileLayer, Circle, CircleMarker } from 'react-leaflet'
import L from 'leaflet'
import { useAuth } from '../../context/AuthContext'
import { ambilPosisi, hitungJarak } from '../../lib/haversine'
import { unggahFoto, hapusFoto } from '../../lib/image'
import { rpc } from '../../lib/data'
import { formatTanggal, jamDi } from '../../lib/date'
import KameraInput from '../../components/KameraInput'
import { Alert, Badge, Button, Card, Field, Loading, StatusKehadiran, StatusParaf, inputCls } from '../../components/ui'
import { useHariIni } from './useHariIni'

export default function Beranda() {
  const { tz } = useAuth()
  const { data, error, loading, muat, hariIni, terkunci } = useHariIni()
  if (loading) return <Loading />
  if (error) return <Alert>{error}</Alert>
  const { penempatan: p, sekolah, absen: a } = data
  const bisaMasuk = !a || a.status_validasi === 'ditolak'

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-xs text-slate-500">{formatTanggal(hariIni, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <p className="font-semibold">{p?.industri?.nama_industri || 'Industri belum ditentukan'}</p>
        <p className="text-sm text-slate-600">Pembimbing: {p?.guru?.nama || '-'}</p>
      </Card>

      {terkunci ? (
        <Card className="space-y-2 text-center">
          <Lock className="mx-auto size-8 text-slate-400" />
          <p className="text-sm">
            {terkunci === 'mulai'
              ? <>PKL Anda dimulai <b>{formatTanggal(p.tgl_mulai)}</b> sampai <b>{formatTanggal(p.tgl_selesai)}</b>.</>
              : terkunci}
          </p>
          <Button className="w-full" disabled><LogIn className="size-4" />Absen Masuk</Button>
        </Card>
      ) : bisaMasuk ? (
        <>
          {a && <Alert warna="amber">Pengajuan {a.status_kehadiran} hari ini ditolak. Silakan absen masuk atau ajukan ulang.</Alert>}
          <FormAbsen jenis="masuk" hariIni={hariIni} industri={p.industri} sekolah={sekolah} selesai={muat} />
        </>
      ) : a.status_kehadiran !== 'hadir' ? (
        <Card className="space-y-1 text-center text-sm"><StatusKehadiran r={a} /><p>{a.keterangan}</p></Card>
      ) : (
        <>
          <Card className="flex items-center justify-between">
            <div><p className="text-xs text-slate-500">Masuk</p><p className="text-xl font-bold">{jamDi(tz, a.jam_masuk)}</p></div>
            <Badge warna="green">{a.mode_kerja}</Badge>
            <div className="text-right"><p className="text-xs text-slate-500">Pulang</p><p className="text-xl font-bold">{jamDi(tz, a.jam_pulang)}</p></div>
          </Card>
          <FormJurnal absen={a} selesai={muat} />
          {a.jam_pulang
            ? <Alert warna="green"><CheckCircle2 className="mr-1 inline size-4" />Absensi hari ini lengkap.</Alert>
            : <FormAbsen jenis="pulang" hariIni={hariIni} adaJurnal={!!a.jurnal_id} selesai={muat} />}
        </>
      )}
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
      <form onSubmit={simpan} className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="font-semibold">Jurnal Kegiatan</h2><StatusParaf status={absen.status_paraf} /></div>
        {absen.catatan_guru && <Alert warna="amber">Catatan guru: {absen.catatan_guru}</Alert>}
        {pesan && <Alert warna={pesan[0]}>{pesan[1]}</Alert>}
        <Field label="Kegiatan hari ini *"><textarea rows={4} required disabled={kunci} className={inputCls} value={kegiatan} onChange={(e) => setKegiatan(e.target.value)} /></Field>
        <Field label="Kendala"><textarea rows={2} disabled={kunci} className={inputCls} value={kendala} onChange={(e) => setKendala(e.target.value)} /></Field>
        {!kunci && <Button type="submit" variant="secondary" className="w-full" loading={sibuk}>Simpan Jurnal</Button>}
      </form>
    </Card>
  )
}

function FormAbsen({ jenis, hariIni, industri, sekolah, adaJurnal, selesai }) {
  const { profil } = useAuth()
  const masuk = jenis === 'masuk'
  const [mode, setMode] = useState('WFO')
  const [posisi, setPosisi] = useState(null)
  const [mencari, setMencari] = useState(true)
  const [foto, setFoto] = useState(null)
  const [error, setError] = useState('')
  const [sibuk, setSibuk] = useState(false)

  const cariPosisi = async () => {
    setMencari(true); setError('')
    try { setPosisi(await ambilPosisi()) } catch (e) { setPosisi(null); setError(e.message) }
    setMencari(false)
  }
  useEffect(() => { cariPosisi() }, [])

  const target = masuk ? (mode === 'WFO' ? industri : sekolah) : null
  const adaTarget = target?.latitude != null && target?.longitude != null
  const jarak = posisi && adaTarget ? hitungJarak(posisi.lat, posisi.lng, target.latitude, target.longitude) : null
  const dalamRadius = jarak != null && jarak <= target.radius_meter
  const siap = posisi && foto && (masuk ? dalamRadius : adaJurnal)

  const kirim = async () => {
    setSibuk(true); setError('')
    let path
    try {
      const p = await ambilPosisi() // baca ulang tepat saat mengirim
      setPosisi(p)
      path = await unggahFoto(foto, profil.id, hariIni, jenis)
      await rpc(masuk ? 'absen_masuk' : 'absen_pulang', { ...(masuk && { p_mode: mode }), p_lat: p.lat, p_lng: p.lng, p_foto: path })
      selesai()
    } catch (e) {
      if (path) await hapusFoto(path)
      setError(e.message)
    }
    setSibuk(false)
  }

  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">{masuk ? 'Absen Masuk' : 'Absen Pulang'}</h2>
      {masuk && (
        <div className="grid grid-cols-2 gap-2">
          {[['WFO', 'di Industri'], ['WFH', 'radius Sekolah']].map(([m, ket]) => (
            <Button key={m} variant={mode === m ? 'primary' : 'secondary'} onClick={() => setMode(m)} className="flex-col !gap-0">
              <span>{m}</span><span className="text-xs font-normal opacity-80">{ket}</span>
            </Button>
          ))}
        </div>
      )}

      <div className="rounded-lg bg-slate-50 p-3 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1">
            <MapPin className="size-4 shrink-0 text-teal-700" />
            {mencari ? 'Mencari lokasi...' : posisi ? `Akurasi GPS ±${Math.round(posisi.akurasi)} m` : 'Lokasi belum didapat'}
          </span>
          <button type="button" onClick={cariPosisi} disabled={mencari} aria-label="Perbarui lokasi"><RefreshCw className={`size-4 ${mencari ? 'animate-spin' : ''}`} /></button>
        </div>
        {masuk && !adaTarget && <p className="mt-1 text-red-600">Titik lokasi {mode} belum diatur admin.</p>}
        {jarak != null && (
          <p className="mt-1">
            Jarak Anda <b>{Math.round(jarak)} m</b> (maks. {target.radius_meter} m){' '}
            <Badge warna={dalamRadius ? 'green' : 'red'}>{dalamRadius ? 'Dalam radius' : 'Di luar radius'}</Badge>
          </p>
        )}
      </div>

      {posisi && adaTarget && (
        <div className="relative z-0 h-40 overflow-hidden rounded-lg">
          <MapContainer key={mode} bounds={L.latLng(target.latitude, target.longitude).toBounds(target.radius_meter * 2).extend([posisi.lat, posisi.lng])} className="h-full w-full">
            <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
            <Circle center={[target.latitude, target.longitude]} radius={target.radius_meter} pathOptions={{ color: '#0f766e' }} />
            <CircleMarker center={[posisi.lat, posisi.lng]} radius={7} pathOptions={{ color: '#fff', fillColor: '#dc2626', fillOpacity: 1 }} />
          </MapContainer>
        </div>
      )}

      <KameraInput file={foto} onChange={setFoto} />
      {!masuk && !adaJurnal && <Alert warna="amber">Simpan jurnal kegiatan dulu untuk mengaktifkan Absen Pulang.</Alert>}
      <Alert>{error}</Alert>
      <Button className="w-full py-3" onClick={kirim} disabled={!siap} loading={sibuk}>
        {masuk ? <LogIn className="size-4" /> : <LogOut className="size-4" />}{masuk ? 'Absen Masuk' : 'Absen Pulang'}
      </Button>
    </Card>
  )
}
