import { useEffect, useState } from 'react'
import { CheckCircle2, Lock, LogIn, LogOut, MapPin, RefreshCw, Settings } from 'lucide-react'
import { MapContainer, TileLayer, Circle, CircleMarker } from 'react-leaflet'
import L from 'leaflet'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../../context/AuthContext'
import { ambilPosisi, hitungJarak } from '../../lib/haversine'
import { unggahFoto, hapusFoto } from '../../lib/image'
import { rpc } from '../../lib/data'
import { formatTanggal, jamDi } from '../../lib/date'
import KameraInput from '../../components/KameraInput'
import { Alert, Badge, Button, Card, Field, Loading, Modal, StatusKehadiran, StatusParaf, inputCls } from '../../components/ui'
import { useHariIni } from './useHariIni'

export default function Beranda() {
  const { tz } = useAuth()
  const { data, error, loading, muat, hariIni, terkunci } = useHariIni()
  if (loading) return <Loading />
  if (error) return <Alert>{error}</Alert>
  const { penempatan: p, sekolah, absen: a } = data
  const bisaMasuk = !a || a.status_validasi === 'ditolak'

  return (
    <div className="space-y-4">
      <section className="flex items-start justify-between gap-3 rounded-3xl bg-brand p-5 text-black">
        <div className="min-w-0">
          <p className="text-xs font-medium text-black/60">{formatTanggal(hariIni, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <h1 className="mt-2 break-words text-2xl font-semibold leading-tight tracking-tight">{p?.industri?.nama_industri || 'Industri belum ditentukan'}</h1>
          <p className="mt-1 text-sm text-black/70">Pembimbing: {p?.guru?.nama || '-'}</p>
        </div>
        <TombolAkun />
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
          {a && <Alert warna="amber">Pengajuan {a.status_kehadiran} hari ini ditolak. Silakan absen masuk atau ajukan ulang.</Alert>}
          <FormAbsen jenis="masuk" hariIni={hariIni} industri={p.industri} sekolah={sekolah} selesai={muat} />
        </>
      ) : a.status_kehadiran !== 'hadir' ? (
        <Card className="space-y-2 text-center text-sm"><StatusKehadiran r={a} /><p className="break-words">{a.keterangan}</p></Card>
      ) : (
        <>
          <Card className="flex items-center justify-between gap-3">
            <div><p className="text-xs text-neutral-500">Masuk</p><p className="text-3xl font-semibold leading-none tracking-tight">{jamDi(tz, a.jam_masuk)}</p></div>
            <Badge warna="green">{a.mode_kerja}</Badge>
            <div className="text-right"><p className="text-xs text-neutral-500">Pulang</p><p className="text-3xl font-semibold leading-none tracking-tight">{jamDi(tz, a.jam_pulang)}</p></div>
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

/** Tombol pengaturan akun (pojok kanan atas) + modal. State dipegang sendiri agar urutan hook Beranda tidak berubah. */
function TombolAkun() {
  const [buka, setBuka] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setBuka(true)} aria-label="Pengaturan akun"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-black/10 text-black outline-none hover:bg-black/20 focus-visible:ring-2 focus-visible:ring-black">
        <Settings className="size-5" />
      </button>
      {buka && <PengaturanAkun onClose={() => setBuka(false)} />}
    </>
  )
}

function PengaturanAkun({ onClose }) {
  const [tab, setTab] = useState('password')
  const [emailSaatIni, setEmailSaatIni] = useState('')

  useEffect(() => {
    let batal = false
    supabase.auth.getUser().then(({ data }) => { if (!batal) setEmailSaatIni(data?.user?.email || '') })
    return () => { batal = true }
  }, [])

  return (
    <Modal judul="Pengaturan Akun" onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {[['password', 'Kata sandi'], ['email', 'Email']].map(([k, label]) => (
            <Button key={k} variant={tab === k ? 'primary' : 'secondary'} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</Button>
          ))}
        </div>
        {tab === 'password' ? <FormPassword /> : <FormEmail emailSaatIni={emailSaatIni} />}
      </div>
    </Modal>
  )
}

function FormPassword() {
  const [baru, setBaru] = useState('')
  const [ulang, setUlang] = useState('')
  const [lihat, setLihat] = useState(false)
  const [pesan, setPesan] = useState(null)
  const [sibuk, setSibuk] = useState(false)

  const simpan = async (e) => {
    e.preventDefault()
    if (baru.length < 8) return setPesan(['red', 'Kata sandi minimal 8 karakter'])
    if (baru !== ulang) return setPesan(['red', 'Konfirmasi kata sandi tidak sama'])
    setSibuk(true); setPesan(null)
    try {
      const { error } = await supabase.auth.updateUser({ password: baru })
      if (error) throw error
      setPesan(['green', 'Kata sandi berhasil diubah'])
      setBaru(''); setUlang('')
    } catch (err) { setPesan(['red', err.message]) }
    setSibuk(false)
  }

  return (
    <form onSubmit={simpan} className="space-y-4">
      {pesan && <Alert warna={pesan[0]}>{pesan[1]}</Alert>}
      <Field label="Kata sandi baru">
        <input type={lihat ? 'text' : 'password'} required minLength={8} autoComplete="new-password" className={inputCls}
          value={baru} onChange={(e) => setBaru(e.target.value)} />
      </Field>
      <Field label="Ulangi kata sandi baru">
        <input type={lihat ? 'text' : 'password'} required minLength={8} autoComplete="new-password" className={inputCls}
          value={ulang} onChange={(e) => setUlang(e.target.value)} />
      </Field>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-neutral-700">
        <input type="checkbox" className="size-4 accent-black" checked={lihat} onChange={(e) => setLihat(e.target.checked)} />
        Tampilkan kata sandi
      </label>
      <Button type="submit" className="w-full min-h-12" loading={sibuk}>Simpan Kata Sandi</Button>
    </form>
  )
}

function FormEmail({ emailSaatIni }) {
  const [emailBaru, setEmailBaru] = useState('')
  const [pesan, setPesan] = useState(null)
  const [sibuk, setSibuk] = useState(false)

  const simpan = async (e) => {
    e.preventDefault()
    const em = emailBaru.trim().toLowerCase()
    if (em === (emailSaatIni || '').toLowerCase()) return setPesan(['red', 'Email baru sama dengan email saat ini'])
    setSibuk(true); setPesan(null)
    try {
      const { error } = await supabase.auth.updateUser({ email: em })
      if (error) throw error
      setPesan(['green', `Tautan konfirmasi dikirim ke ${em}. Buka email tersebut dan klik tautannya agar perubahan berlaku. Jika diminta, konfirmasi juga dari email lama.`])
      setEmailBaru('')
    } catch (err) { setPesan(['red', err.message]) }
    setSibuk(false)
  }

  return (
    <form onSubmit={simpan} className="space-y-4">
      <div className="rounded-2xl bg-[#F1F1EF] p-3.5">
        <p className="text-xs text-neutral-500">Email saat ini</p>
        <p className="mt-0.5 break-all text-sm font-medium">{emailSaatIni || '-'}</p>
      </div>
      {pesan && <Alert warna={pesan[0]}>{pesan[1]}</Alert>}
      <Field label="Email baru">
        <input type="email" required autoComplete="email" inputMode="email" placeholder="nama@gmail.com" className={inputCls}
          value={emailBaru} onChange={(e) => setEmailBaru(e.target.value)} />
      </Field>
      <Button type="submit" className="w-full min-h-12" loading={sibuk}>Ubah Email</Button>
    </form>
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
    <Card className="space-y-4">
      <h2 className="text-base font-semibold">{masuk ? 'Absen Masuk' : 'Absen Pulang'}</h2>
      {masuk && (
        <div className="grid grid-cols-2 gap-2">
          {[['WFO', 'di Industri'], ['WFH', 'radius Sekolah']].map(([m, ket]) => (
            <Button key={m} variant={mode === m ? 'primary' : 'secondary'} onClick={() => setMode(m)} className="h-auto flex-col !gap-0 py-2.5">
              <span>{m}</span><span className="text-xs font-normal opacity-80">{ket}</span>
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
        {masuk && !adaTarget && <p className="mt-1 font-medium">Titik lokasi {mode} belum diatur admin.</p>}
        {jarak != null && (
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            Jarak Anda <b>{Math.round(jarak)} m</b> (maks. {target.radius_meter} m){' '}
            <Badge warna={dalamRadius ? 'green' : 'red'}>{dalamRadius ? 'Dalam radius' : 'Di luar radius'}</Badge>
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

      <KameraInput file={foto} onChange={setFoto} />
      {!masuk && !adaJurnal && <Alert warna="amber">Simpan jurnal kegiatan dulu untuk mengaktifkan Absen Pulang.</Alert>}
      <Alert>{error}</Alert>
      <Button className="w-full min-h-12" onClick={kirim} disabled={!siap} loading={sibuk}>
        {masuk ? <LogIn className="size-4" /> : <LogOut className="size-4" />}{masuk ? 'Absen Masuk' : 'Absen Pulang'}
      </Button>
    </Card>
  )
}