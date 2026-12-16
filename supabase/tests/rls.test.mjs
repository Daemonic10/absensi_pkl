// Uji skema, aturan bisnis, dan RLS di Postgres lokal (PGlite). Jalankan: npm test
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite()
const sql = (f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')

// Tiruan minimal schema auth & storage milik Supabase
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
  create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id serial, bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(n text) returns text[] language sql as $$ select (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $$;
  grant usage on schema auth, storage to authenticated;
  grant all on storage.objects to authenticated; grant usage on all sequences in schema storage to authenticated;
`)
await db.exec(sql('001_schema.sql'))
await db.exec(sql('002_storage.sql'))
await db.exec(sql('004_mode_kerja.sql'))
await db.exec(sql('005_di_luar_radius.sql'))
await db.exec(sql('006_koreksi_dan_catatan.sql'))
await db.exec(sql('007_lupa_absen.sql'))
await db.exec(sql('008_sync_email.sql'))
await db.exec(sql('009_libur.sql'))

const id = (n) => `00000000-0000-0000-0000-00000000000${n}`
const [ADMIN, GURU, SISWA, SISWA2, GURU2] = [1, 2, 3, 4, 5].map(id)
for (const [u, name, role] of [[ADMIN, 'admin', 'superadmin'], [GURU, 'guru', 'guru'], [SISWA, 'budi', 'siswa'], [SISWA2, 'sari', 'siswa'], [GURU2, 'guru2', 'guru']])
  await db.query(`insert into auth.users (id,email,raw_app_meta_data) values ($1,$2,$3)`, [u, `${name}@pkl.local`, { role }])

const as = async (uid, q, p) => {
  await db.exec(`reset role; set test.uid = '${uid}'; set role authenticated`)
  try { return (await db.query(q, p)).rows } finally { await db.exec('reset role') }
}
const gagal = (uid, q, p, re) => assert.rejects(as(uid, q, p), re)
let n = 0
const ok = (m) => console.log(`  ok ${++n} - ${m}`)

// signUp biasa tidak boleh bisa menjadi admin
await db.query(`insert into auth.users (id,email,raw_user_meta_data) values ($1,'x@x.id','{"role":"superadmin"}')`, [id(9)])
assert.equal((await db.query(`select role from users where id=$1`, [id(9)])).rows[0].role, 'siswa'); ok('role dari user_metadata diabaikan')

const [ind] = await as(ADMIN, `insert into industri (nama_industri,latitude,longitude,radius_meter) values ('PT Maju',-6.2,106.8,100) returning id`)
await as(ADMIN, `update pengaturan_sekolah set latitude=-6.3, longitude=106.9`)
await gagal(SISWA, `insert into industri (nama_industri,latitude,longitude) values ('x',0,0)`, [], /row-level security/); ok('siswa tidak bisa menambah industri')

await as(GURU, `select tambah_bimbingan($1)`, [SISWA])
await gagal(GURU2, `select tambah_bimbingan($1)`, [SISWA], /sudah punya/); ok('satu siswa satu pembimbing')
await gagal(GURU2, `select atur_jadwal($1,current_date,current_date,null)`, [SISWA], /Bukan siswa/); ok('guru lain tidak bisa mengatur jadwal')

const today = (await db.query(`select hari_ini()::text d`)).rows[0].d
const foto = (s, f) => `${s}/${today}/${f}.jpg`
const upload = (s, f) => as(s, `insert into storage.objects (bucket_id,name) values ('pkl-foto',$1)`, [foto(s, f)])
await upload(SISWA, 'masuk'); await upload(SISWA, 'pulang'); await upload(SISWA, 'izin')
await gagal(SISWA2, `insert into storage.objects (bucket_id,name) values ('pkl-foto',$1)`, [foto(SISWA, 'z')], /row-level security/); ok('tidak bisa unggah ke folder siswa lain')

const masuk = (lat = -6.2) => as(SISWA, `select * from absen_masuk('WFO',$1,106.8,$2)`, [lat, foto(SISWA, 'masuk')])
await as(GURU, `select atur_jadwal($1, hari_ini()+1, hari_ini()+30, $2)`, [SISWA, ind.id])
await assert.rejects(masuk(), /baru dimulai/); ok('terkunci sebelum tgl_mulai')
await as(GURU, `select atur_jadwal($1, hari_ini()-5, hari_ini()+30, $2)`, [SISWA, ind.id])
const [jauh] = await masuk(-6.21)
assert.equal(jauh.di_luar_radius, true); assert.ok(jauh.jarak_masuk > 100); ok('di luar radius tetap bisa absen, tapi ditandai')
await db.exec(`delete from absensi`)
await gagal(SISWA, `insert into absensi (penempatan_id,tanggal,status_kehadiran) select id, hari_ini(), 'hadir' from penempatan_pkl`, [], /row-level security/); ok('siswa tidak bisa insert absensi langsung')
const [a] = await masuk(-6.2003)
assert.equal(a.di_luar_radius, false); ok('di dalam radius tidak ditandai')
await assert.rejects(masuk(), /sudah absen/); ok('anti dobel absen masuk')

const pulang = () => as(SISWA, `select * from absen_pulang(-6.2,106.8,$1)`, [foto(SISWA, 'pulang')])
await assert.rejects(pulang(), /jurnal/); ok('wajib jurnal sebelum pulang')
const [j] = await as(SISWA, `select * from simpan_jurnal($1,'Merakit PC','')`, [a.id])
await pulang()
await assert.rejects(pulang(), /sudah absen pulang/); ok('anti dobel absen pulang')

await gagal(GURU2, `select paraf_jurnal($1,'disetujui','')`, [j.id], /Tidak berwenang/); ok('guru lain tidak bisa paraf')
await gagal(SISWA, `select paraf_jurnal($1,'disetujui','')`, [j.id], /Tidak berwenang/); ok('siswa tidak bisa paraf sendiri')
await as(GURU, `select paraf_jurnal($1,'disetujui','Bagus')`, [j.id])
await gagal(SISWA, `select simpan_jurnal($1,'ubah','')`, [a.id], /sudah diparaf/); ok('jurnal terkunci setelah diparaf')

assert.equal((await as(GURU, `select * from v_absensi`)).length, 1)
assert.equal((await as(GURU2, `select * from v_absensi`)).length, 0)
assert.equal((await as(SISWA2, `select * from v_absensi`)).length, 0)
assert.equal((await as(ADMIN, `select * from v_absensi`)).length, 1); ok('view laporan mengikuti RLS')
assert.equal((await as(GURU2, `select * from storage.objects`)).length, 0)
assert.equal((await as(GURU, `select * from storage.objects`)).length, 3); ok('foto hanya terlihat oleh yang berhak')
assert.equal((await as(SISWA, `delete from storage.objects where name=$1 returning 1`, [foto(SISWA, 'masuk')])).length, 0); ok('foto absensi tidak bisa dihapus siswa')
await gagal(SISWA, `select tandai_tidak_absen_pulang()`, [], /permission denied/)

// Izin: ditolak lalu boleh absen masuk
await db.exec(`delete from absensi`)
await as(SISWA, `select ajukan_izin('sakit',$1,'demam')`, [foto(SISWA, 'izin')])
await assert.rejects(masuk(), /sudah absen/)
const [z] = await as(SISWA, `select id from absensi`)
await gagal(GURU, `select validasi_izin($1,'ditolak')`, [z.id], /Alasan penolakan wajib/)
await gagal(GURU, `select validasi_izin($1,'ditolak','   ')`, [z.id], /Alasan penolakan wajib/); ok('menolak izin wajib disertai alasan')
await gagal(GURU2, `select validasi_izin($1,'ditolak','x')`, [z.id], /Tidak berwenang/)
await as(GURU, `select validasi_izin($1,'ditolak','Surat dokter tidak terbaca')`, [z.id])
assert.equal((await as(SISWA, `select catatan_validasi from v_absensi`))[0].catatan_validasi, 'Surat dokter tidak terbaca'); ok('siswa bisa membaca alasan penolakan')
await masuk(); ok('izin yang ditolak bisa diganti absen masuk')
assert.equal((await as(SISWA, `select catatan_validasi from v_absensi`))[0].catatan_validasi, null); ok('catatan penolakan dibersihkan setelah diganti absen masuk')

await db.exec(`update absensi set tanggal = hari_ini()-1`)
assert.equal((await as(SISWA, `select status_pulang from v_absensi`))[0].status_pulang, 'Tidak Absen Pulang')
assert.equal((await db.query(`select tandai_tidak_absen_pulang() n`)).rows[0].n, 1); ok('lupa absen pulang ditandai')

// ---- 004: tiga mode kerja & pulang tanpa tunggu paraf ----
await db.exec(`delete from absensi`)
const mode = (m, lat, lng) => as(SISWA, `select * from absen_masuk($1,$2,$3,$4)`, [m, lat, lng, foto(SISWA, 'masuk')])
const [ws] = await mode('WFH_SEKOLAH', -6.2, 106.8)
assert.equal(ws.mode_kerja, 'WFH_SEKOLAH'); assert.equal(ws.di_luar_radius, true)
assert.equal((await as(GURU, `select di_luar_radius from v_absensi`))[0].di_luar_radius, true); ok('WFH sekolah diterima di luar radius, guru melihat tandanya lewat v_absensi')
await db.exec(`delete from absensi`)
await assert.rejects(mode('XYZ', null, null), /tidak valid/); ok('mode tidak dikenal ditolak')
await assert.rejects(mode('WFO', null, null), /GPS kosong/); ok('WFO wajib GPS')
const [rumah] = await mode('WFH_RUMAH', null, null)
assert.equal(rumah.mode_kerja, 'WFH_RUMAH'); assert.equal(rumah.di_luar_radius, null); ok('WFH rumah: tanpa GPS dan tanpa radius')

await as(SISWA, `select simpan_jurnal($1,'Belajar di rumah','')`, [rumah.id])
assert.equal((await as(SISWA, `select status_paraf from v_absensi`))[0].status_paraf, 'pending')
const [pl] = await as(SISWA, `select * from absen_pulang(null,null,$1)`, [foto(SISWA, 'pulang')])
assert.equal(pl.status_pulang, 'Sudah Pulang'); ok('absen pulang tanpa GPS dan sebelum guru paraf')

await db.exec(`delete from absensi`)
const [lama] = await mode('WFH', -6.3, 106.9)
assert.equal(lama.mode_kerja, 'WFH_SEKOLAH'); ok("nama lama 'WFH' diperlakukan sebagai WFH_SEKOLAH")
await assert.rejects(db.query(`update absensi set mode_kerja = 'WFH'`), /check/); ok('constraint hanya menerima tiga mode')

// ---- 006: koreksi kesalahan manusia ----
await db.exec(`delete from absensi`)
const sisip = (hari, mode = 'WFO', lat = -6.2, lng = 106.8, jam = '08:00') => db.query(
  `insert into absensi (penempatan_id, industri_id, tanggal, mode_kerja, status_kehadiran, jam_masuk, lat_masuk, long_masuk, foto_masuk, jarak_masuk, di_luar_radius)
   select id, industri_id, hari_ini()-$1::int, $2, 'hadir', ((hari_ini()-$1::int) + $6::time) at time zone 'Asia/Jakarta', $3::float8, $4::float8, $5, ${lat === null ? 'null' : '0'}, ${lat === null ? 'null' : 'false'}
   from penempatan_pkl where siswa_id = '${SISWA}' returning id`, [hari, mode, lat, lng, `${SISWA}/lama-${hari}.jpg`, jam])
await upload(SISWA, 'k1'); await upload(SISWA, 'k2'); await upload(SISWA, 'k3'); await upload(SISWA, 'k4')
const ajukan = (uid, tgl, jenis, alasan, extra = {}) => as(uid,
  `select * from ajukan_koreksi($1::date, $2, $3, $4, $5, $6, $7::time, $8, $9, $10::time)`,
  [tgl, jenis, alasan, extra.bukti ?? null, extra.mode ?? null, extra.izin ?? null, extra.jam ?? null, extra.kegiatan ?? null, extra.kendala ?? null, extra.jamMasuk ?? null])
const tgl = async (n) => (await db.query(`select (hari_ini()-$1::int)::text d`, [n])).rows[0].d
const kemarin = await tgl(1)

// siswa tidak bisa menulis langsung; guru lain tidak melihat
await gagal(SISWA, `insert into koreksi_absensi (penempatan_id,tanggal,jenis,alasan) select id, hari_ini(), 'ubah_mode','x' from penempatan_pkl`, [], /permission denied|row-level security/); ok('siswa tidak bisa insert koreksi langsung')
await gagal(GURU, `select ajukan_koreksi(hari_ini()-1,'ubah_mode','x')`, [], /Hanya untuk siswa/); ok('guru tidak bisa mengajukan koreksi')

// -- izin susulan (sakit kemarin, surat baru ada hari ini) --
await assert.rejects(ajukan(SISWA, kemarin, 'izin_susulan', 'demam', { izin: 'sakit' }), /Bukti .* wajib/); ok('izin susulan wajib bukti')
await assert.rejects(ajukan(SISWA, await tgl(0), 'izin_susulan', 'demam', { izin: 'sakit', bukti: foto(SISWA, 'k1') }), /menu Izin\/Libur/); ok('hari ini tetap lewat menu Izin/Libur')
await assert.rejects(ajukan(SISWA, await tgl(20), 'izin_susulan', 'demam', { izin: 'sakit', bukti: foto(SISWA, 'k1') }), /maksimal 14 hari/); ok('batas mundur 14 hari')
await assert.rejects(ajukan(SISWA, await tgl(1) , 'izin_susulan', '  ', { izin: 'sakit', bukti: foto(SISWA, 'k1') }), /Alasan wajib/); ok('alasan wajib diisi')
await assert.rejects(ajukan(SISWA, kemarin, 'izin_susulan', 'demam', { izin: 'bolos', bukti: foto(SISWA, 'k1') }), /tidak valid/); ok('jenis izin divalidasi')
await assert.rejects(ajukan(SISWA, kemarin, 'izin_susulan', 'demam', { izin: 'sakit', bukti: `${SISWA}/${today}/tidak-ada.jpg` }), /Foto tidak valid/); ok('bukti harus file yang benar-benar terunggah')
const [k1] = await ajukan(SISWA, kemarin, 'izin_susulan', 'Demam, surat dokter baru ada hari ini', { izin: 'sakit', bukti: foto(SISWA, 'k1') })
assert.equal(k1.status, 'pending'); ok('siswa mengajukan izin susulan untuk kemarin')
await assert.rejects(ajukan(SISWA, kemarin, 'izin_susulan', 'lagi', { izin: 'sakit', bukti: foto(SISWA, 'k2') }), /masih menunggu/); ok('tidak bisa mengajukan ganda untuk tanggal & jenis yang sama')
assert.equal((await as(SISWA, `select * from v_koreksi`)).length, 1)
assert.equal((await as(GURU, `select * from v_koreksi`))[0].nama_siswa, 'budi')
assert.equal((await as(GURU2, `select * from v_koreksi`)).length, 0)
assert.equal((await as(SISWA2, `select * from v_koreksi`)).length, 0); ok('koreksi hanya terlihat siswa itu sendiri dan pembimbingnya')
await gagal(GURU2, `select proses_koreksi($1,'disetujui')`, [k1.id], /Tidak berwenang/)
await gagal(SISWA, `select proses_koreksi($1,'disetujui')`, [k1.id], /Tidak berwenang/); ok('hanya pembimbing yang bisa memproses koreksi')
await gagal(GURU, `select proses_koreksi($1,'ditolak')`, [k1.id], /Alasan penolakan wajib/); ok('menolak koreksi wajib alasan')
await as(GURU, `select proses_koreksi($1,'disetujui','Surat sudah saya lihat')`, [k1.id])
const [izinKemarin] = await as(SISWA, `select * from v_absensi where tanggal = hari_ini()-1`)
assert.equal(izinKemarin.status_kehadiran, 'sakit'); assert.equal(izinKemarin.status_validasi, 'disetujui'); assert.equal(izinKemarin.dikoreksi, true)
assert.equal(izinKemarin.bukti_izin, foto(SISWA, 'k1')); ok('izin susulan disetujui menjadi absensi sakit (ACC) bertanda dikoreksi')
await gagal(GURU, `select proses_koreksi($1,'disetujui')`, [k1.id], /sudah diproses/); ok('koreksi tidak bisa diproses dua kali')
await assert.rejects(ajukan(SISWA, kemarin, 'izin_susulan', 'lagi', { izin: 'izin', bukti: foto(SISWA, 'k2') }), /sudah tercatat/); ok('izin susulan ditolak bila tanggal sudah punya catatan')
await db.exec(`delete from absensi; delete from koreksi_absensi`)

// -- salah memilih mode kerja --
const [{ id: absWFO }] = (await sisip(1)).rows
await assert.rejects(ajukan(SISWA, kemarin, 'ubah_mode', 'salah pilih', { mode: 'WFO' }), /sudah sama/); ok('mode yang sama ditolak')
await assert.rejects(ajukan(SISWA, kemarin, 'ubah_mode', 'salah pilih', { mode: 'XYZ' }), /tidak valid/); ok('mode tidak dikenal ditolak')
const [km] = await ajukan(SISWA, kemarin, 'ubah_mode', 'Seharusnya WFH sekolah', { mode: 'WFH_SEKOLAH' })
await as(GURU, `select proses_koreksi($1,'disetujui')`, [km.id])
let [ab] = await as(SISWA, `select * from v_absensi`)
assert.equal(ab.mode_kerja, 'WFH_SEKOLAH'); assert.equal(ab.dikoreksi, true)
assert.equal(ab.di_luar_radius, true); assert.ok(ab.jarak_masuk > 1000); ok('ubah mode: radius dihitung ulang dari koordinat tercatat (jadi di luar radius sekolah)')
const [km2] = await ajukan(SISWA, kemarin, 'ubah_mode', 'ternyata WFH rumah', { mode: 'WFH_RUMAH' })
await as(GURU, `select proses_koreksi($1,'disetujui')`, [km2.id])
;[ab] = await as(SISWA, `select * from v_absensi`)
assert.equal(ab.mode_kerja, 'WFH_RUMAH'); assert.equal(ab.di_luar_radius, null); assert.equal(ab.jarak_masuk, null); ok('pindah ke WFH rumah menghapus penanda radius')
const [{ nilai_lama: nl }] = await db.query(`select nilai_lama from koreksi_absensi where id=$1`, [km.id]).then((r) => r.rows)
assert.equal(nl.mode_kerja, 'WFO'); ok('nilai sebelum koreksi tersimpan sebagai jejak audit')
await db.exec(`delete from absensi; delete from koreksi_absensi`)
await sisip(1, 'WFH_RUMAH', null, null)
await assert.rejects(ajukan(SISWA, kemarin, 'ubah_mode', 'x', { mode: 'WFO' }), /tidak punya data GPS/); ok('absen tanpa GPS tidak bisa dipindah ke mode berbasis lokasi')
await db.exec(`delete from absensi; delete from koreksi_absensi`)

// -- salah foto --
await sisip(1)
await assert.rejects(ajukan(SISWA, kemarin, 'ganti_foto', 'foto buram'), /Foto pengganti wajib/); ok('ganti foto wajib melampirkan foto baru')
await db.query(`insert into storage.objects (bucket_id,name) values ('pkl-foto',$1)`, [`${SISWA}/lama-1.jpg`])
const [kf] = await ajukan(SISWA, kemarin, 'ganti_foto', 'Foto buram', { bukti: foto(SISWA, 'k3') })
assert.equal((await as(SISWA, `delete from storage.objects where name=$1 returning 1`, [foto(SISWA, 'k3')])).length, 0); ok('foto bukti koreksi tidak bisa dihapus siswa')
await as(GURU, `select proses_koreksi($1,'disetujui')`, [kf.id])
;[ab] = await as(SISWA, `select * from v_absensi`)
assert.equal(ab.foto_masuk, foto(SISWA, 'k3')); assert.equal(ab.dikoreksi, true); ok('foto absen masuk diganti setelah disetujui')
assert.equal((await as(SISWA, `delete from storage.objects where name=$1 returning 1`, [`${SISWA}/lama-1.jpg`])).length, 0); ok('foto lama tetap tersimpan sebagai jejak audit')
await db.exec(`delete from absensi; delete from koreksi_absensi`)

// -- lupa jurnal + lupa absen pulang --
const [{ id: absLupa }] = (await sisip(1)).rows
assert.equal((await as(SISWA, `select status_pulang from v_absensi`))[0].status_pulang, 'Tidak Absen Pulang')
await gagal(SISWA, `select simpan_jurnal($1,'kemarin','')`, [absLupa], /hari yang sama/); ok('(kondisi awal) jurnal kemarin memang tidak bisa diisi langsung')
await assert.rejects(ajukan(SISWA, kemarin, 'lengkapi_pulang', 'lupa', { jam: '17:00' }), /Jurnal belum ada/); ok('jurnal wajib diisi bila belum ada')
await assert.rejects(ajukan(SISWA, kemarin, 'lengkapi_pulang', 'lupa', { jam: '07:00', kegiatan: 'Belajar' }), /sebelum jam masuk/); ok('jam pulang tidak boleh sebelum jam masuk')
await assert.rejects(ajukan(SISWA, kemarin, 'lengkapi_pulang', 'lupa', { kegiatan: 'Belajar' }), /Jam pulang wajib/)
await assert.rejects(ajukan(SISWA, await tgl(0), 'lengkapi_pulang', 'lupa', { jam: '17:00', kegiatan: 'Belajar' }), /Absen Pulang biasa/); ok('hari ini tetap lewat Absen Pulang biasa')
const [kp] = await ajukan(SISWA, kemarin, 'lengkapi_pulang', 'Lupa mengisi jurnal dan absen pulang', { jam: '17:00', kegiatan: 'Merakit PC', kendala: 'Tidak ada' })
await as(GURU, `select proses_koreksi($1,'disetujui')`, [kp.id])
;[ab] = await as(SISWA, `select *, to_char(jam_pulang at time zone 'Asia/Jakarta','HH24:MI') as jam from v_absensi`)
assert.equal(ab.jam, '17:00'); assert.equal(ab.status_pulang, 'Sudah Pulang'); assert.equal(ab.kegiatan, 'Merakit PC')
assert.equal(ab.status_paraf, 'disetujui'); assert.equal(ab.dikoreksi, true); ok('lupa pulang: jam pulang + jurnal terisi, status "Tidak Absen Pulang" hilang')
await db.exec(`delete from absensi; delete from koreksi_absensi`)

// jurnal sudah ada, hanya lupa absen pulang
const [{ id: absJ }] = (await sisip(2)).rows
await db.query(`insert into jurnal (absensi_id, kegiatan) values ($1,'Sudah diisi')`, [absJ])
const [kp2] = await ajukan(SISWA, await tgl(2), 'lengkapi_pulang', 'Lupa absen pulang', { jam: '16:30', kegiatan: 'abaikan' })
assert.equal(kp2.kegiatan, null); ok('kegiatan diabaikan bila jurnal sudah ada')
await as(GURU, `select proses_koreksi($1,'disetujui')`, [kp2.id])
assert.equal((await as(SISWA, `select kegiatan from v_absensi`))[0].kegiatan, 'Sudah diisi'); ok('jurnal yang sudah ada tidak ditimpa')
await db.exec(`delete from absensi; delete from koreksi_absensi`)

// -- penolakan koreksi & pembatalan --
await sisip(1)
const [kt] = await ajukan(SISWA, kemarin, 'ganti_foto', 'foto buram', { bukti: foto(SISWA, 'k4') })
await as(GURU, `select proses_koreksi($1,'ditolak','Foto lama masih jelas')`, [kt.id])
const [kv] = await as(SISWA, `select status, catatan_guru from v_koreksi`)
assert.equal(kv.status, 'ditolak'); assert.equal(kv.catatan_guru, 'Foto lama masih jelas')
assert.equal((await as(SISWA, `select foto_masuk, dikoreksi from v_absensi`))[0].dikoreksi, false); ok('koreksi ditolak: absensi tidak berubah, siswa membaca alasannya')
await gagal(SISWA, `select batalkan_koreksi($1)`, [kt.id], /sudah diproses/); ok('koreksi yang sudah diproses tidak bisa dibatalkan')
const [kb] = await ajukan(SISWA, kemarin, 'ubah_mode', 'salah ketik', { mode: 'WFH_RUMAH' })
await gagal(SISWA2, `select batalkan_koreksi($1)`, [kb.id], /tidak ditemukan/); ok('siswa lain tidak bisa membatalkan koreksi orang lain')
await as(SISWA, `select batalkan_koreksi($1)`, [kb.id])
assert.equal((await db.query(`select count(*)::int n from koreksi_absensi where status='pending'`)).rows[0].n, 0); ok('siswa bisa membatalkan koreksi yang masih menunggu')
await ajukan(SISWA, kemarin, 'ubah_mode', 'ajukan ulang', { mode: 'WFH_RUMAH' }); ok('setelah dibatalkan boleh mengajukan lagi')
await db.exec(`delete from absensi; delete from koreksi_absensi`)

// -- kondisi berubah setelah diajukan --
await sisip(1)
const [kc] = await ajukan(SISWA, kemarin, 'ubah_mode', 'x', { mode: 'WFH_RUMAH' })
await db.exec(`delete from absensi`)
await gagal(GURU, `select proses_koreksi($1,'disetujui')`, [kc.id], /sudah berubah/); ok('persetujuan dicek ulang bila absensi berubah sejak diajukan')

// -- di luar periode PKL --
await as(GURU, `select atur_jadwal($1, hari_ini()-1, hari_ini()+30, $2)`, [SISWA, ind.id])
await assert.rejects(ajukan(SISWA, await tgl(3), 'izin_susulan', 'x', { izin: 'sakit', bukti: foto(SISWA, 'k1') }), /di luar periode/); ok('tanggal di luar periode PKL ditolak')

// ---- 007: lupa absen masuk ----
await db.exec(`delete from absensi; delete from koreksi_absensi`)
await as(GURU, `select atur_jadwal($1, hari_ini()-10, hari_ini()+30, $2)`, [SISWA, ind.id])
await assert.rejects(ajukan(SISWA, await tgl(0), 'lupa_absen', 'lupa', { mode: 'WFO', jamMasuk: '08:00', jam: '17:00', kegiatan: 'Belajar', bukti: foto(SISWA, 'k1') }), /Absen Masuk biasa/); ok('lupa_absen hari ini ditolak')
await assert.rejects(ajukan(SISWA, await tgl(4), 'lupa_absen', 'lupa', { mode: 'WFO', jamMasuk: '08:00', jam: '17:00', kegiatan: 'Belajar', bukti: foto(SISWA, 'k1') }), /maksimal 3 hari/); ok('lupa_absen dibatasi maksimal 3 hari')
await assert.rejects(ajukan(SISWA, kemarin, 'lupa_absen', 'lupa', { mode: 'WFO', jamMasuk: '17:00', jam: '08:00', kegiatan: 'Belajar', bukti: foto(SISWA, 'k1') }), /setelah jam masuk/); ok('lupa_absen jam pulang harus setelah jam masuk')
await assert.rejects(ajukan(SISWA, kemarin, 'lupa_absen', 'lupa', { mode: 'WFO', jamMasuk: '08:00', jam: '17:00', kegiatan: ' ', bukti: foto(SISWA, 'k1') }), /Kegiatan .* wajib/); ok('lupa_absen wajib isi kegiatan')
await assert.rejects(ajukan(SISWA, kemarin, 'lupa_absen', 'lupa', { mode: 'WFO', jamMasuk: '08:00', jam: '17:00', kegiatan: 'Belajar' }), /Foto bukti kehadiran wajib/); ok('lupa_absen wajib bukti foto')
const [kl] = await ajukan(SISWA, kemarin, 'lupa_absen', 'HP mati saat datang', { mode: 'WFO', jamMasuk: '08:15', jam: '16:45', kegiatan: 'Instalasi server', kendala: 'Tidak ada', bukti: foto(SISWA, 'k1') })
assert.equal((await as(GURU, `select jam_masuk_baru::text from v_koreksi where id=$1`, [kl.id]))[0].jam_masuk_baru, '08:15:00')
await as(GURU, `select proses_koreksi($1,'disetujui')`, [kl.id])
;[ab] = await as(SISWA, `select *, to_char(jam_masuk at time zone 'Asia/Jakarta','HH24:MI') jm, to_char(jam_pulang at time zone 'Asia/Jakarta','HH24:MI') jp from v_absensi where tanggal=$1`, [kemarin])
assert.equal(ab.status_kehadiran, 'hadir'); assert.equal(ab.jm, '08:15'); assert.equal(ab.jp, '16:45')
assert.equal(ab.status_pulang, 'Sudah Pulang'); assert.equal(ab.status_paraf, 'disetujui'); assert.equal(ab.dikoreksi, true)
assert.equal(ab.foto_masuk, foto(SISWA, 'k1')); ok('lupa_absen disetujui: absensi + jurnal tercatat lengkap')
await assert.rejects(ajukan(SISWA, kemarin, 'lupa_absen', 'lagi', { mode: 'WFO', jamMasuk: '08:00', jam: '17:00', kegiatan: 'x', bukti: foto(SISWA, 'k2') }), /sudah tercatat/); ok('lupa_absen ditolak bila tanggal sudah punya catatan')

// ---- 008: sinkronisasi email auth.users -> public.users ----
await db.query(`update auth.users set email = 'budi.baru@gmail.com' where id = $1`, [SISWA])
assert.equal((await db.query(`select email from users where id = $1`, [SISWA])).rows[0].email, 'budi.baru@gmail.com'); ok('perubahan email di auth.users tersinkron ke public.users')

// ---- 009: hari libur fleksibel ----
await gagal(SISWA, `insert into hari_libur (tanggal,keterangan) values (hari_ini(),'Libur')`, [], /row-level security/)
await gagal(GURU, `insert into hari_libur (tanggal,keterangan) values (hari_ini(),'Libur')`, [], /row-level security/)
const [hl] = await as(ADMIN, `insert into hari_libur (tanggal,keterangan) values (hari_ini(),'Hari Raya') returning id`)
assert.equal((await as(SISWA, `select keterangan from hari_libur where id=$1`, [hl.id]))[0].keterangan, 'Hari Raya'); ok('hari_libur hanya bisa dikelola admin dan terbaca siswa/guru')
await as(ADMIN, `delete from hari_libur where id=$1`, [hl.id])

await gagal(GURU2, `select atur_hari_kerja_industri($1, array[1,2,3,4,5,6]::smallint[])`, [ind.id], /Bukan industri/)
await gagal(SISWA, `select atur_hari_kerja_industri($1, array[1,2,3,4,5,6]::smallint[])`, [ind.id], /Tidak berwenang/)
await gagal(GURU, `select atur_hari_kerja_industri($1, array[]::smallint[])`, [ind.id], /minimal satu/)
await as(GURU, `select atur_hari_kerja_industri($1, array[6,1,2,3,4,5,6]::smallint[])`, [ind.id])
assert.deepEqual((await as(ADMIN, `select hari_kerja from industri where id=$1`, [ind.id]))[0].hari_kerja, [1,2,3,4,5,6]); ok('guru bisa mengatur hari_kerja industri bimbingannya')

await db.exec(`delete from absensi; delete from koreksi_absensi`)
await assert.rejects(as(SISWA, `select ajukan_izin('sakit', null, 'demam')`), /Foto tidak valid/)
const [lib] = await as(SISWA, `select * from ajukan_izin('libur', null, 'Jadwal off shift mingguan')`)
assert.equal(lib.status_kehadiran, 'libur'); assert.equal(lib.status_validasi, 'pending'); ok('siswa bisa ajukan libur tanpa foto bukti')
await as(GURU, `select validasi_izin($1, 'disetujui', null)`, [lib.id])
assert.equal((await as(SISWA, `select status_validasi from v_absensi where id=$1`, [lib.id]))[0].status_validasi, 'disetujui'); ok('guru bisa menyetujui pengajuan libur')

await db.exec(`delete from absensi`)
const [klb] = await ajukan(SISWA, kemarin, 'izin_susulan', 'Perusahaan tutup mendadak', { izin: 'libur' })
await as(GURU, `select proses_koreksi($1, 'disetujui')`, [klb.id])
const [abLib] = await as(SISWA, `select status_kehadiran, status_validasi, dikoreksi from v_absensi where tanggal=$1`, [kemarin])
assert.equal(abLib.status_kehadiran, 'libur'); assert.equal(abLib.status_validasi, 'disetujui'); assert.equal(abLib.dikoreksi, true); ok('koreksi libur susulan tanpa foto disetujui')

console.log(`\nSemua ${n} pengujian lulus.`)
