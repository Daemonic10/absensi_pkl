import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { ambil, rpc, useData } from '../../lib/data'
import { useAuth } from '../../context/AuthContext'
import { formatTanggal, jamDi } from '../../lib/date'
import { labelMode } from '../../lib/mode'
import { JENIS_KOREKSI } from '../../lib/koreksi'
import { Alert, Badge, Button, Card, FotoLink, Loading, StatusKehadiran, inputCls } from '../../components/ui'

export default function Validasi() {
  const { profil } = useAuth()
  const [tab, setTab] = useState('izin')
  const { data, error, loading, refreshing, muat } = useData(async () => {
    const dasar = () => supabase.from('v_absensi').select('*').eq('guru_id', profil.id).order('tanggal', { ascending: false }).limit(200)
    const [izin, jurnal, koreksi] = await Promise.all([
      ambil(dasar().eq('status_validasi', 'pending')),
      ambil(dasar().eq('status_paraf', 'pending')),
      ambil(supabase.from('v_koreksi').select('*').eq('guru_id', profil.id).eq('status', 'pending').order('tanggal', { ascending: false }).limit(200)),
    ])
    return { izin, jurnal, koreksi }
  })

  if (loading || refreshing) return <Loading />
  const daftar = data?.[tab] || []
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex flex-wrap gap-2">
        {[['izin', 'Izin / Libur'], ['jurnal', 'Jurnal'], ['koreksi', 'Koreksi']].map(([k, label]) => (
          <Button key={k} variant={tab === k ? 'primary' : 'secondary'} onClick={() => setTab(k)}>{label} ({data?.[k].length || 0})</Button>
        ))}
      </div>
      <Alert>{error}</Alert>
      {!daftar.length && !error && <Card className="text-center text-sm text-neutral-500">Tidak ada yang menunggu validasi.</Card>}
      {daftar.map((r) => <Item key={`${tab}-${r.id}`} r={r} jenis={tab} selesai={muat} />)}
    </div>
  )
}

function Item({ r, jenis, selesai }) {
  const { tz } = useAuth()
  const [catatan, setCatatan] = useState(jenis === 'jurnal' ? r.catatan_guru || '' : '')
  const [sibuk, setSibuk] = useState(false)
  const [galat, setGalat] = useState('')
  const kirim = async (nama, args) => {
    setSibuk(true); setGalat('')
    try { await rpc(nama, args); selesai() } catch (e) { setGalat(e.message) }
    setSibuk(false)
  }
  const perluAlasan = jenis !== 'jurnal' && !catatan.trim()

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <div className="min-w-0"><p className="font-semibold">{r.nama_siswa}</p><p className="text-xs text-neutral-500">{formatTanggal(r.tanggal)} · {r.nama_industri || '-'}</p></div>
        <div>{jenis === 'koreksi' ? <Badge warna="slate">{JENIS_KOREKSI[r.jenis]?.label}</Badge> : <StatusKehadiran r={r} />}</div>
      </div>
      <Alert>{galat}</Alert>

      {jenis === 'izin' && (
        <>
          <p className="text-sm">{r.keterangan}</p>
          <FotoLink path={r.bukti_izin} label="Lihat surat izin / dokter" />
          <textarea rows={2} className={inputCls} placeholder="Catatan untuk siswa (wajib bila menolak)" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button loading={sibuk} onClick={() => confirm('Setujui pengajuan izin ini?') && kirim('validasi_izin', { p_absensi: r.id, p_status: 'disetujui', p_catatan: catatan })}><Check className="size-4" />ACC</Button>
            <Button variant="danger" disabled={sibuk || perluAlasan} onClick={() => kirim('validasi_izin', { p_absensi: r.id, p_status: 'ditolak', p_catatan: catatan })}><X className="size-4" />Tolak</Button>
          </div>
          {perluAlasan && <p className="text-xs text-neutral-500">Isi catatan agar tombol Tolak aktif. Siswa akan membaca alasan ini.</p>}
        </>
      )}

      {jenis === 'jurnal' && (
        <>
          <p className="whitespace-pre-wrap text-sm"><b>Kegiatan:</b> {r.kegiatan}</p>
          <p className="whitespace-pre-wrap text-sm"><b>Kendala:</b> {r.kendala || '-'}</p>
          <textarea rows={3} className={inputCls} placeholder="Catatan untuk siswa (opsional)" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button loading={sibuk} onClick={() => confirm('Paraf dan setujui jurnal ini?') && kirim('paraf_jurnal', { p_jurnal: r.jurnal_id, p_status: 'disetujui', p_catatan: catatan })}><Check className="size-4" />Paraf / ACC</Button>
            <Button variant="secondary" disabled={sibuk || !catatan.trim()} onClick={() => kirim('paraf_jurnal', { p_jurnal: r.jurnal_id, p_status: 'revisi', p_catatan: catatan })}>Minta revisi</Button>
          </div>
        </>
      )}

      {jenis === 'koreksi' && (
        <>
          <DetailKoreksi r={r} tz={tz} />
          <textarea rows={2} className={inputCls} placeholder="Catatan untuk siswa (wajib bila menolak)" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button loading={sibuk} onClick={() => confirm('Setujui koreksi ini? Perubahan absensi akan langsung diterapkan.') && kirim('proses_koreksi', { p_koreksi: r.id, p_status: 'disetujui', p_catatan: catatan })}><Check className="size-4" />Setujui</Button>
            <Button variant="danger" disabled={sibuk || perluAlasan} onClick={() => kirim('proses_koreksi', { p_koreksi: r.id, p_status: 'ditolak', p_catatan: catatan })}><X className="size-4" />Tolak</Button>
          </div>
          {perluAlasan && <p className="text-xs text-neutral-500">Isi catatan agar tombol Tolak aktif. Siswa akan membaca alasan ini.</p>}
        </>
      )}
    </Card>
  )
}

/** Ringkasan perubahan yang akan terjadi bila koreksi disetujui. */
export function DetailKoreksi({ r, tz }) {
  return (
    <div className="space-y-2 rounded-2xl bg-white p-3 text-sm">
      {r.jenis === 'lupa_absen' && (
        <>
          <p>Lupa absen. Menurut siswa masuk <b>{r.jam_masuk_baru?.slice(0, 5)}</b>, pulang <b>{r.jam_pulang_baru?.slice(0, 5)}</b>, mode <b>{labelMode(r.mode_baru)}</b>.</p>
          <p className="whitespace-pre-wrap"><b>Kegiatan:</b> {r.kegiatan}</p>
          <p className="whitespace-pre-wrap"><b>Kendala:</b> {r.kendala || '-'}</p>
          <p className="text-xs text-neutral-500">Bila disetujui, kehadiran dan jurnal tercatat dengan tanda Dikoreksi.</p>
        </>
      )}
      {r.jenis === 'izin_susulan' && (
        <p>Mengajukan <b>{r.jenis_izin === 'sakit' ? 'sakit' : r.jenis_izin === 'libur' ? 'libur (shift / tutup)' : 'izin'}</b> untuk tanggal ini. Bila disetujui, tanggal tersebut tercatat {r.jenis_izin} (ACC).</p>
      )}
      {r.jenis === 'ubah_mode' && (
        <p>Ubah mode kerja dari <b>{labelMode(r.mode_saat_ini)}</b> menjadi <b>{labelMode(r.mode_baru)}</b>. Penanda radius dihitung ulang dari koordinat saat absen.</p>
      )}
      {r.jenis === 'ganti_foto' && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>Ganti foto absen masuk:</span>
          <FotoLink path={r.foto_masuk_saat_ini} label="Foto lama" />
          <FotoLink path={r.bukti} label="Foto baru" />
        </div>
      )}
      {r.jenis === 'lengkapi_pulang' && (
        <>
          <p>Masuk <b>{jamDi(tz, r.jam_masuk)}</b>, pulang menurut siswa <b>{r.jam_pulang_baru?.slice(0, 5)}</b>.</p>
          {r.kegiatan
            ? <><p className="whitespace-pre-wrap"><b>Kegiatan:</b> {r.kegiatan}</p><p className="whitespace-pre-wrap"><b>Kendala:</b> {r.kendala || '-'}</p>
                <p className="text-xs text-neutral-500">Jurnal ini akan langsung tercatat diparaf bila Anda menyetujui.</p></>
            : <p className="text-xs text-neutral-500">Jurnal sudah ada, hanya jam pulang yang dilengkapi.</p>}
        </>
      )}
      <p className="whitespace-pre-wrap"><b>Alasan:</b> {r.alasan}</p>
      {r.jenis !== 'ganti_foto' && <FotoLink path={r.bukti} label="Lihat bukti" />}
    </div>
  )
}
