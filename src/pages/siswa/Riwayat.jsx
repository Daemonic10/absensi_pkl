import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { formatTanggal, jamDi } from '../../lib/date'
import { Alert, Badge, Button, Card, Loading, Modal, StatusKehadiran, StatusParaf } from '../../components/ui'
import { FormJurnal } from './Beranda'

export default function Riwayat() {
  const { profil, tz } = useAuth()
  const [revisi, setRevisi] = useState(null)
  const { data, error, loading, muat } = useData(() =>
    ambil(supabase.from('v_absensi').select('*').eq('siswa_id', profil.id).order('tanggal', { ascending: false }).limit(200)))

  if (loading) return <Loading />
  return (
    <div className="space-y-3">
      <h1 className="font-semibold">Riwayat Kehadiran</h1>
      <Alert>{error}</Alert>
      {!data?.length && <Card className="text-center text-sm text-slate-500">Belum ada riwayat.</Card>}
      {data?.map((r) => (
        <Card key={r.id} className="space-y-1 text-sm">
          <div className="flex items-center justify-between">
            <b>{formatTanggal(r.tanggal, { weekday: 'short', day: 'numeric', month: 'short' })}</b>
            <StatusKehadiran r={r} />
          </div>
          {r.status_kehadiran === 'hadir' ? (
            <>
              <p>{jamDi(tz, r.jam_masuk)} - {jamDi(tz, r.jam_pulang)} {r.status_pulang === 'Tidak Absen Pulang' && <Badge warna="red">{r.status_pulang}</Badge>}</p>
              {r.kegiatan && <p className="text-slate-600">{r.kegiatan}</p>}
              <StatusParaf status={r.status_paraf} />
              {r.catatan_guru && <p className="text-amber-700">Catatan: {r.catatan_guru}</p>}
              {r.status_paraf === 'revisi' && <Button variant="secondary" onClick={() => setRevisi(r)}>Perbaiki jurnal</Button>}
            </>
          ) : <p className="text-slate-600">{r.keterangan}</p>}
        </Card>
      ))}
      {revisi && (
        <Modal judul={`Revisi jurnal ${formatTanggal(revisi.tanggal)}`} onClose={() => setRevisi(null)}>
          <FormJurnal absen={revisi} selesai={() => { setRevisi(null); muat() }} />
        </Modal>
      )}
    </div>
  )
}
