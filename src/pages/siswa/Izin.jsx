import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { unggahFoto, hapusFoto } from '../../lib/image'
import { rpc } from '../../lib/data'
import { formatTanggal } from '../../lib/date'
import KameraInput from '../../components/KameraInput'
import { Alert, Button, Card, Field, Loading, StatusKehadiran, inputCls } from '../../components/ui'
import { useHariIni } from './useHariIni'

export default function Izin() {
  const { profil } = useAuth()
  const { data, error, loading, muat, hariIni, terkunci } = useHariIni()
  const [jenis, setJenis] = useState('sakit')
  const [keterangan, setKeterangan] = useState('')
  const [foto, setFoto] = useState(null)
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)

  if (loading) return <Loading />
  if (error) return <Alert>{error}</Alert>
  const a = data.absen
  if (terkunci) return <Alert warna="amber">{terkunci === 'mulai' ? `PKL dimulai ${formatTanggal(data.penempatan.tgl_mulai)}.` : terkunci}</Alert>
  if (a && a.status_validasi !== 'ditolak') return (
    <Card className="space-y-2 text-center text-sm"><p>Anda sudah tercatat hari ini:</p><StatusKehadiran r={a} /></Card>
  )

  const kirim = async (e) => {
    e.preventDefault()
    if (!foto) return setPesan('Foto surat izin / dokter wajib diunggah')
    setSibuk(true); setPesan('')
    let path
    try {
      path = await unggahFoto(foto, profil.id, hariIni, 'izin')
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
        <div><h1 className="text-xl font-semibold tracking-tight">Izin / Sakit</h1><p className="text-sm text-neutral-500">{formatTanggal(hariIni, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
        <Alert>{pesan}</Alert>
        <Field label="Jenis">
          <select className={inputCls} value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="sakit">Sakit</option><option value="izin">Izin</option>
          </select>
        </Field>
        <Field label="Keterangan *"><textarea required rows={3} className={inputCls} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} /></Field>
        <KameraInput file={foto} onChange={setFoto} label="Foto surat izin / dokter" capture="environment" harusBaru={false} />
        <Button type="submit" className="w-full min-h-12" loading={sibuk}>Kirim Pengajuan</Button>
      </form>
    </Card>
  )
}
