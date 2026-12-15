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
await as(GURU, `select validasi_izin($1,'ditolak')`, [z.id])
await masuk(); ok('izin yang ditolak bisa diganti absen masuk')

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

console.log(`\nSemua ${n} pengujian lulus.`)