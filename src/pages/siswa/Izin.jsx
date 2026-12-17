import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { unggahFoto, hapusFoto } from '../../lib/image'
import { rpc } from '../../lib/data'
import { formatTanggal, tanggalDi } from '../../lib/date'
import KameraInput from '../../components/KameraInput'
import { Alert, Button, Card, Field, Loading, StatusKehadiran, inputCls } from '../../components/ui'
import { useHariIni } from './useHariIni'

export default function Izin() {
  const { profil, tz } = useAuth()
  const { data, error, loading, refreshing, muat, hariIni, terkunci } = useHariIni()
  const [jenis, setJenis] = useState('sakit')
  const [keterangan, setKeterangan] = useState('')
  const [foto, setFoto] = useState(null)
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)

  if (loading || refreshing) return <Loading />
  if (!data) return error ? <Alert>{error}</Alert> : <Loading />
  const a = data.absen
  if (terkunci) return <Alert warna="amber">{terkunci === 'mulai' ? `PKL dimulai ${formatTanggal(data.penempatan.tgl_mulai)}.` : terkunci}</Alert>
  if (a && a.status_validasi !== 'ditolak') return (
    <Card className="space-y-2 text-center text-sm"><p>Anda sudah tercatat hari ini:</p><StatusKehadiran r={a} /></Card>
  )

  const kirim = async (e) => {
    e.preventDefault()
    if (!keterangan.trim()) return setPesan('Keterangan wajib diisi')
    if (jenis !== 'libur' && !foto) return setPesan('Foto surat izin / dokter wajib diunggah')
    setSibuk(true); setPesan('')
    let path = null
    try {
      if (foto) path = await unggahFoto(foto, profil.id, tanggalDi(tz), 'izin', 'dokumen')
      await rpc('ajukan_izin', { p_jenis: jenis, p_bukti: path, p_keterangan: keterangan })
      muat()
    } catch (err) {
      if (path) await hapusFoto(path)
      setPesan(err.message)
    }
    setSibuk(false)
  }

  return (
    <Card>
      <form onSubmit={kirim} className="space-y-4">
        <div><h1 className="text-xl font-semibold tracking-tight">Izin / Sakit / Libur</h1><p className="text-sm text-neutral-500">{formatTanggal(hariIni, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
        {error && <Alert>{error}</Alert>}
        {data.libur && <Alert warna="blue">Hari ini libur: <b>{data.libur.keterangan}</b>. Jika Anda masuk bekerja, absen lewat menu Beranda. Jika tidak absen, hari ini otomatis dihitung sebagai libur; tidak perlu mengajukan izin.</Alert>}
        {a?.status_validasi === 'ditolak' && (
          <Alert warna="red">Pengajuan {a.status_kehadiran} sebelumnya ditolak.{a.catatan_validasi && <> Alasan guru: <b>{a.catatan_validasi}</b>.</>} Anda bisa mengajukan ulang di bawah.</Alert>
        )}
        <Alert>{pesan}</Alert>
        <Field label="Jenis">
          <select className={inputCls} value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="sakit">Sakit</option>
            <option value="izin">Izin</option>
            <option value="libur">Libur (Shift / Perusahaan Tutup)</option>
          </select>
        </Field>
        <Field label="Keterangan *"><textarea required rows={3} className={inputCls} placeholder={jenis === 'libur' ? 'Contoh: Jadwal off shift / perusahaan tutup' : ''} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} /></Field>
        <KameraInput file={foto} onChange={setFoto} label={jenis === 'libur' ? 'Foto bukti jadwal / info DUDI (opsional)' : 'Foto surat izin / dokter'} capture="environment" harusBaru={false} />
        <Button type="submit" className="w-full min-h-12" loading={sibuk}>Kirim Pengajuan</Button>
        <p className="text-center text-sm text-neutral-600">Untuk hari yang sudah lewat, <Link to="/siswa/koreksi" className="font-semibold text-black underline decoration-brand decoration-2 underline-offset-4">ajukan koreksi</Link>.</p>
      </form>
    </Card>
  )
}