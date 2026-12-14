import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, rpc, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { formatTanggal } from '../../lib/date'
import { Alert, Button, Card, FotoLink, Loading, StatusKehadiran, inputCls } from '../../components/ui'

export default function Validasi() {
  const { profil } = useAuth()
  const [tab, setTab] = useState('izin')
  const { data, error, loading, muat } = useData(async () => {
    const dasar = () => supabase.from('v_absensi').select('*').eq('guru_id', profil.id).order('tanggal', { ascending: false }).limit(200)
    const [izin, jurnal] = await Promise.all([
      ambil(dasar().eq('status_validasi', 'pending')),
      ambil(dasar().eq('status_paraf', 'pending')),
    ])
    return { izin, jurnal }
  })

  if (loading) return <Loading />
  const daftar = data?.[tab] || []
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex flex-wrap gap-2">
        {[['izin', 'Izin / Sakit'], ['jurnal', 'Jurnal']].map(([k, label]) => (
          <Button key={k} variant={tab === k ? 'primary' : 'secondary'} onClick={() => setTab(k)}>{label} ({data?.[k].length || 0})</Button>
        ))}
      </div>
      <Alert>{error}</Alert>
      {!daftar.length && <Card className="text-center text-sm text-neutral-500">Tidak ada yang menunggu validasi.</Card>}
      {daftar.map((r) => <Item key={r.id} r={r} jenis={tab} selesai={muat} />)}
    </div>
  )
}

function Item({ r, jenis, selesai }) {
  const [catatan, setCatatan] = useState(r.catatan_guru || '')
  const [sibuk, setSibuk] = useState(false)
  const kirim = async (nama, args) => {
    setSibuk(true)
    try { await rpc(nama, args); selesai() } catch (e) { alert(e.message) }
    setSibuk(false)
  }
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="min-w-0"><p className="font-semibold">{r.nama_siswa}</p><p className="text-xs text-neutral-500">{formatTanggal(r.tanggal)} · {r.nama_industri}</p></div>
        <div><StatusKehadiran r={r} /></div>
      </div>
      {jenis === 'izin' ? (
        <>
          <p className="text-sm">{r.keterangan}</p>
          <FotoLink path={r.bukti_izin} label="Lihat surat izin / dokter" />
          <div className="flex flex-wrap gap-2">
            <Button loading={sibuk} onClick={() => kirim('validasi_izin', { p_absensi: r.id, p_status: 'disetujui' })}><Check className="size-4" />ACC</Button>
            <Button variant="danger" disabled={sibuk} onClick={() => kirim('validasi_izin', { p_absensi: r.id, p_status: 'ditolak' })}><X className="size-4" />Tolak</Button>
          </div>
        </>
      ) : (
        <>
          <p className="whitespace-pre-wrap text-sm"><b>Kegiatan:</b> {r.kegiatan}</p>
          <p className="whitespace-pre-wrap text-sm"><b>Kendala:</b> {r.kendala || '-'}</p>
          <textarea rows={3} className={inputCls} placeholder="Catatan untuk siswa (opsional)" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button loading={sibuk} onClick={() => kirim('paraf_jurnal', { p_jurnal: r.jurnal_id, p_status: 'disetujui', p_catatan: catatan })}><Check className="size-4" />Paraf / ACC</Button>
            <Button variant="secondary" disabled={sibuk || !catatan.trim()} onClick={() => kirim('paraf_jurnal', { p_jurnal: r.jurnal_id, p_status: 'revisi', p_catatan: catatan })}>Minta revisi</Button>
          </div>
        </>
      )}
    </Card>
  )
}
