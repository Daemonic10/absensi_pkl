import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { ambil, useData } from '../../lib/data'
import { gabungLiburOtomatis } from '../../lib/libur'
import { useAuth } from '../../context/AuthContext'
import { formatTanggal, jamDi, tanggalDi } from '../../lib/date'
import { Alert, Badge, Button, Card, Dikoreksi, Loading, Modal, StatusKehadiran, StatusKoreksi, StatusParaf, kelasBaris } from '../../components/ui'
import { FormJurnal } from './Beranda'

export default function Riwayat() {
  const { profil, tz } = useAuth()
  const hariIni = tanggalDi(tz)
  const [revisi, setRevisi] = useState(null)
  const pindah = useNavigate()
  const { data: semua, error, loading, muat } = useData(async () => {
    const [absen, koreksi, penempatan] = await Promise.all([
      ambil(supabase.from('v_absensi').select('*').eq('siswa_id', profil.id).order('tanggal', { ascending: false }).limit(200)),
      ambil(supabase.from('v_koreksi').select('tanggal,status').eq('siswa_id', profil.id)),
      ambil(supabase.from('penempatan_pkl').select('id, siswa_id, industri_id, tgl_mulai, tgl_selesai, industri(nama_industri, hari_kerja)').eq('siswa_id', profil.id).maybeSingle()),
    ])
    let libur = []
    if (penempatan?.tgl_mulai && penempatan?.tgl_selesai) {
      libur = await ambil(supabase.from('hari_libur').select('*')
        .gte('tanggal', penempatan.tgl_mulai).lte('tanggal', penempatan.tgl_selesai))
    }
    return { absen, koreksi, penempatan, libur }
  })
  const data = gabungLiburOtomatis(semua?.absen, semua?.penempatan ? [semua.penempatan] : [], semua?.libur, hariIni)
    .slice()
    .sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')))

  if (loading) return <Loading />
  const koreksiPer = new Map()
  ;(semua?.koreksi || []).filter((k) => k.status === 'pending').forEach((k) => koreksiPer.set(k.tanggal, (koreksiPer.get(k.tanggal) || 0) + 1))
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold tracking-tight">Riwayat Kehadiran</h1>
      <Alert>{error}</Alert>
      <Button variant="secondary" className="w-full" onClick={() => pindah('/siswa/koreksi')}>Ajukan koreksi absensi</Button>
      {!error && !data?.length && <Card className="text-center text-sm text-neutral-500">Belum ada riwayat.</Card>}
      {data?.map((r) => (
        <Card key={r.id} className={`space-y-2 text-sm ${{ 'row-bahaya': '!border-red-300 !bg-red-50', 'row-waspada': '!border-orange-300 !bg-orange-50' }[kelasBaris(r)] || ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>{formatTanggal(r.tanggal, { weekday: 'short', day: 'numeric', month: 'short' })}</b>
            <StatusKehadiran r={r} />
          </div>
          <Dikoreksi r={r} />
          {koreksiPer.get(r.tanggal) > 0 && <div><StatusKoreksi status="pending" /> <span className="text-xs text-neutral-500">pengajuan koreksi</span></div>}
          {r.status_kehadiran === 'hadir' ? (
            <>
              <p className="text-2xl font-semibold leading-none tracking-tight">{jamDi(tz, r.jam_masuk)} – {jamDi(tz, r.jam_pulang)} {r.status_pulang === 'Tidak Absen Pulang' && <Badge warna="red">{r.status_pulang}</Badge>}</p>
              {r.status_pulang === 'Tidak Absen Pulang' && <Button variant="secondary" onClick={() => pindah(`/siswa/koreksi?tanggal=${r.tanggal}&jenis=lengkapi_pulang`)}>Lengkapi jurnal &amp; absen pulang</Button>}
              {r.kegiatan && <p className="break-words text-neutral-600">{r.kegiatan}</p>}
              <StatusParaf status={r.status_paraf} />
              {r.catatan_guru && <p className="rounded-xl bg-white p-3 text-neutral-800">Catatan guru: {r.catatan_guru}</p>}
              {r.status_paraf === 'revisi' && <Button variant="secondary" onClick={() => setRevisi(r)}>Perbaiki jurnal</Button>}
            </>
          ) : (
            <>
              <p className="break-words text-neutral-600">{r.keterangan}</p>
              {r.catatan_validasi && <p className={`rounded-xl p-3 ${r.status_validasi === 'ditolak' ? 'bg-white font-medium text-red-800' : 'bg-white text-neutral-800'}`}>Catatan guru: {r.catatan_validasi}</p>}
              {r.status_validasi === 'ditolak' && r.tanggal < hariIni && <Button variant="secondary" onClick={() => pindah(`/siswa/koreksi?tanggal=${r.tanggal}&jenis=izin_susulan`)}>Ajukan ulang dengan bukti baru</Button>}
            </>
          )}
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
