import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { ambil, rpc, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { formatTanggal, geserHari, tanggalDi } from '../../lib/date'
import { MODE_KERJA, labelMode } from '../../lib/mode'
import { BATAS_HARI_KOREKSI, JENIS_KOREKSI, jenisTersedia } from '../../lib/koreksi'
import { unggahFoto, hapusFoto } from '../../lib/image'
import KameraInput from '../../components/KameraInput'
import { Alert, Button, Card, Field, FotoLink, Loading, StatusKoreksi, inputCls } from '../../components/ui'

/** Pengajuan koreksi atas kesalahan absen / jurnal. Hanya berlaku setelah disetujui guru pembimbing. */
export default function Koreksi() {
  const { profil, tz } = useAuth()
  const hariIni = tanggalDi(tz)
  const [params] = useSearchParams()
  const [tanggal, setTanggal] = useState(params.get('tanggal') || geserHari(hariIni, -1))
  const [jenisPilih, setJenisPilih] = useState(params.get('jenis') || '')
  const [sukses, setSukses] = useState('')

  const { data, error, loading, refreshing, muat } = useData(async () => {
    const [penempatan, absen, daftar] = await Promise.all([
      ambil(supabase.from('penempatan_pkl').select('tgl_mulai,tgl_selesai,industri_id').eq('siswa_id', profil.id).maybeSingle()),
      ambil(supabase.from('v_absensi').select('*').eq('siswa_id', profil.id).eq('tanggal', tanggal).maybeSingle()),
      ambil(supabase.from('v_koreksi').select('*').eq('siswa_id', profil.id).order('dibuat_pada', { ascending: false }).limit(50)),
    ])
    return { penempatan, absen, daftar, untuk: tanggal }
  }, [tanggal])

  if (loading && !data) return <Loading />
  if (!data) return error ? <Alert>{error}</Alert> : <Loading />
  const { penempatan: p, absen, daftar } = data
  if (!p?.tgl_mulai || !p.tgl_selesai) return <Alert warna="orange">Jadwal PKL Anda belum diatur. Hubungi guru pembimbing.</Alert>

  const paling = geserHari(hariIni, -BATAS_HARI_KOREKSI)
  const min = p.tgl_mulai > paling ? p.tgl_mulai : paling
  const max = p.tgl_selesai < hariIni ? p.tgl_selesai : hariIni
  const adaRentang = min <= max
  const tersedia = adaRentang && tanggal >= min && tanggal <= max ? jenisTersedia(absen, tanggal, hariIni) : []
  const jenis = tersedia.includes(jenisPilih) ? jenisPilih : tersedia[0]

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Ajukan Koreksi</h1>
        <p className="text-sm text-neutral-600">Lupa absen, salah pilih mode, salah foto, lupa jurnal, atau sakit di hari yang sudah lewat. Perubahan baru berlaku setelah disetujui guru pembimbing.</p>
      </div>

      {error && <Alert>{error}</Alert>}
      {sukses && <Alert warna="green">{sukses}</Alert>}

      <Card className="space-y-4">
        {!adaRentang ? (
          <Alert warna="amber">{alasanRentang(p, hariIni, paling)}</Alert>
        ) : (
          <>
            <Field label={`Tanggal yang dikoreksi (maks. ${BATAS_HARI_KOREKSI} hari ke belakang)`}>
              <input type="date" className={inputCls} value={tanggal} min={min} max={max}
                onChange={(e) => e.target.value && (setSukses(''), setTanggal(e.target.value))} />
            </Field>

            {loading || refreshing || (data.untuk !== tanggal && !error) ? <Loading /> : data.untuk !== tanggal ? (
              <div className="space-y-3">
                <p className="text-sm text-neutral-600">Data untuk tanggal yang dipilih belum berhasil dimuat.</p>
                <Button variant="secondary" onClick={muat}>Coba lagi</Button>
              </div>
            ) : !tersedia.length ? (
              <Alert warna="amber">{alasanKosong(absen, tanggal, hariIni, min, max)}</Alert>
            ) : (
              <FormKoreksi key={`${tanggal}-${jenis}`} tanggal={tanggal} absen={absen} industriId={p.industri_id} tersedia={tersedia} jenis={jenis}
                onJenis={setJenisPilih}
                selesai={() => { setSukses('Koreksi terkirim. Guru pembimbing akan memeriksanya.'); muat() }} />
            )}
          </>
        )}
      </Card>

      <h2 className="pt-2 text-base font-semibold">Pengajuan saya</h2>
      {!daftar.length && <Card className="text-center text-sm text-neutral-500">Belum ada pengajuan koreksi.</Card>}
      {daftar.map((k) => <ItemKoreksi key={k.id} k={k} selesai={muat} />)}
    </div>
  )
}

function alasanRentang(p, hariIni, paling) {
  if (hariIni < p.tgl_mulai)
    return `PKL Anda baru dimulai ${formatTanggal(p.tgl_mulai)}. Koreksi baru bisa diajukan setelah masa PKL berjalan.`
  if (p.tgl_selesai < paling)
    return `Masa PKL sudah berakhir pada ${formatTanggal(p.tgl_selesai)}. Koreksi hanya bisa diajukan maksimal ${BATAS_HARI_KOREKSI} hari ke belakang.`
  return `Tidak ada tanggal dalam periode PKL yang bisa dikoreksi (maksimal ${BATAS_HARI_KOREKSI} hari ke belakang).`
}

function alasanKosong(absen, tanggal, hariIni, min, max) {
  if (tanggal < min || tanggal > max) return `Pilih tanggal antara ${formatTanggal(min)} dan ${formatTanggal(max)} (dalam periode PKL dan maksimal ${BATAS_HARI_KOREKSI} hari ke belakang).`
  if (!absen && tanggal >= hariIni) return 'Belum ada absensi hari ini. Untuk hari ini gunakan menu Absen atau Izin/Libur.'
  if (absen && absen.status_kehadiran !== 'hadir' && absen.status_validasi === 'pending') return 'Pengajuan pada tanggal ini masih menunggu guru. Tunggu hasilnya lebih dulu.'
  if (absen && absen.status_kehadiran !== 'hadir') return `Tanggal ini sudah tercatat ${absen.status_kehadiran}${absen.status_validasi === 'disetujui' ? ' (ACC)' : ''}. Tidak ada yang perlu dikoreksi.`
  return 'Tidak ada koreksi yang bisa diajukan untuk tanggal ini.'
}

function FormKoreksi({ tanggal, absen, industriId, tersedia, jenis, onJenis, selesai }) {
  const { profil, tz } = useAuth()
  const [alasan, setAlasan] = useState('')
  const [foto, setFoto] = useState(null)
  const [izin, setIzin] = useState('sakit')
  const modeLain = Object.keys(MODE_KERJA).filter((m) => m !== absen?.mode_kerja)
  const [mode, setMode] = useState(modeLain[0])
  const [jamMasuk, setJamMasuk] = useState('08:00')
  const [jam, setJam] = useState('17:00')
  const [kegiatan, setKegiatan] = useState('')
  const [kendala, setKendala] = useState('')
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)

  const lupa = jenis === 'lupa_absen'
  const perluJam = lupa || jenis === 'lengkapi_pulang'
  const perluJurnal = lupa || (jenis === 'lengkapi_pulang' && !absen?.jurnal_id)
  const buktiWajib = lupa || (jenis === 'izin_susulan' && izin !== 'libur') || jenis === 'ganti_foto'

  const kirim = async (e) => {
    e.preventDefault()
    if ((lupa || jenis === 'ubah_mode') && mode === 'WFO' && !industriId)
      return setPesan('Industri belum ditentukan. Hubungi guru pembimbing, atau pilih mode lain.')
    if (perluJurnal && !kegiatan.trim()) return setPesan('Kegiatan hari itu wajib diisi')
    if (!alasan.trim()) return setPesan('Alasan wajib diisi')
    if (buktiWajib && !foto) return setPesan(lupa ? 'Foto bukti kehadiran wajib diunggah' : jenis === 'ganti_foto' ? 'Foto pengganti wajib diambil' : 'Foto surat izin / dokter wajib diunggah')
    if (lupa && jam <= jamMasuk) return setPesan('Jam pulang harus setelah jam masuk')
    setSibuk(true); setPesan('')
    let path = null
    try {
      if (foto) path = await unggahFoto(foto, profil.id, tanggalDi(tz), 'koreksi', jenis === 'ganti_foto' ? 'selfie' : 'dokumen')
      await rpc('ajukan_koreksi', {
        p_tanggal: tanggal, p_jenis: jenis, p_alasan: alasan, p_bukti: path,
        p_mode: lupa || jenis === 'ubah_mode' ? mode : null,
        p_jenis_izin: jenis === 'izin_susulan' ? izin : null,
        p_jam_pulang: perluJam ? jam : null,
        // hanya dikirim untuk lupa_absen agar jenis lain tetap cocok dengan fungsi lama
        ...(lupa && { p_jam_masuk: jamMasuk }),
        p_kegiatan: perluJurnal ? kegiatan : null,
        p_kendala: perluJurnal ? kendala : null,
      })
      selesai()
    } catch (err) {
      if (path) await hapusFoto(path)
      setPesan(err.message)
    }
    setSibuk(false)
  }

  return (
    <form onSubmit={kirim} className="space-y-4">
      <Field label="Jenis koreksi">
        <select className={inputCls} value={jenis} onChange={(e) => onJenis(e.target.value)}>
          {tersedia.map((j) => <option key={j} value={j}>{JENIS_KOREKSI[j].label}</option>)}
        </select>
      </Field>
      <p className="text-xs text-neutral-500">{JENIS_KOREKSI[jenis].ket}</p>
      <Alert>{pesan}</Alert>

      {jenis === 'izin_susulan' && (
        <Field label="Jenis">
          <select className={inputCls} value={izin} onChange={(e) => setIzin(e.target.value)}>
            <option value="sakit">Sakit</option>
            <option value="izin">Izin</option>
            <option value="libur">Libur (Shift / Perusahaan Tutup)</option>
          </select>
        </Field>
      )}

      {(lupa || jenis === 'ubah_mode') && (
        <Field label={lupa ? 'Mode kerja hari itu' : `Mode yang benar (tercatat: ${labelMode(absen?.mode_kerja)})`}>
          <select className={inputCls} value={mode} onChange={(e) => setMode(e.target.value)}>
            {modeLain.map((m) => <option key={m} value={m}>{MODE_KERJA[m].label} · {MODE_KERJA[m].ket}</option>)}
          </select>
        </Field>
      )}

      {perluJam && (
        <>
          {lupa && <Field label="Jam masuk *"><input type="time" required className={inputCls} value={jamMasuk} onChange={(e) => setJamMasuk(e.target.value)} /></Field>}
          <Field label="Perkiraan jam pulang *"><input type="time" required className={inputCls} value={jam} onChange={(e) => setJam(e.target.value)} /></Field>
          {perluJurnal ? (
            <>
              <Field label="Kegiatan hari itu *"><textarea rows={4} required className={inputCls} value={kegiatan} onChange={(e) => setKegiatan(e.target.value)} /></Field>
              <Field label="Kendala"><textarea rows={2} className={inputCls} value={kendala} onChange={(e) => setKendala(e.target.value)} /></Field>
            </>
          ) : <p className="rounded-xl bg-white p-3 text-sm">Jurnal hari itu sudah ada. Hanya jam pulang yang dilengkapi.</p>}
        </>
      )}

      <Field label="Alasan *"><textarea rows={3} required className={inputCls} value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Jelaskan apa yang terjadi" /></Field>

      <KameraInput file={foto} onChange={setFoto}
        label={lupa ? 'Foto bukti kehadiran (wajib)' : jenis === 'ganti_foto' ? 'Ambil foto pengganti' : jenis === 'izin_susulan' ? (izin === 'libur' ? 'Foto bukti jadwal / info DUDI (opsional)' : 'Foto surat izin / dokter') : 'Foto bukti (opsional)'}
        capture={jenis === 'ganti_foto' ? 'user' : 'environment'} harusBaru={jenis === 'ganti_foto'} />

      <Button type="submit" className="min-h-12 w-full" loading={sibuk}>Kirim Koreksi</Button>
    </form>
  )
}

function ItemKoreksi({ k, selesai }) {
  const [sibuk, setSibuk] = useState(false)
  const [galat, setGalat] = useState('')
  const batal = async () => {
    setSibuk(true); setGalat('')
    try { await rpc('batalkan_koreksi', { p_koreksi: k.id }); selesai() } catch (e) { setGalat(e.message) }
    setSibuk(false)
  }
  return (
    <Card className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0"><p className="font-semibold">{JENIS_KOREKSI[k.jenis]?.label}</p><p className="text-xs text-neutral-500">Tanggal {formatTanggal(k.tanggal)}</p></div>
        <StatusKoreksi status={k.status} />
      </div>
      <p className="whitespace-pre-wrap break-words text-neutral-700">{k.alasan}</p>
      <FotoLink path={k.bukti} label="Bukti" />
      {k.catatan_guru && <p className={`rounded-xl bg-white p-3 ${k.status === 'ditolak' ? 'font-medium text-red-800' : ''}`}>Catatan guru: {k.catatan_guru}</p>}
      <Alert>{galat}</Alert>
      {k.status === 'pending' && <Button variant="secondary" loading={sibuk} onClick={batal}>Batalkan pengajuan</Button>}
    </Card>
  )
}