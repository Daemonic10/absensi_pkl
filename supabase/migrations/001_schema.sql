-- =====================================================================
-- SISTEM ABSENSI & JURNAL PKL : skema, fungsi bisnis, trigger, RLS
-- Jalankan di Supabase Dashboard > SQL Editor (urut 001, 002, 003)
-- =====================================================================

-- ---------- TABEL ----------
create table public.users (
  id          uuid primary key references auth.users(id) on delete cascade,
  nama        text not null,
  username    text not null unique,
  email       text not null unique,
  role        text not null default 'siswa' check (role in ('superadmin','guru','siswa')),
  nomor_induk text,          -- NIS (siswa) / NIP (guru)
  kelas       text,
  jurusan     text,
  created_at  timestamptz not null default now()
);

create table public.pengaturan_sekolah (
  id           int primary key default 1 check (id = 1),   -- hanya 1 baris
  nama_sekolah text not null default 'SMK',
  latitude     double precision check (latitude between -90 and 90),
  longitude    double precision check (longitude between -180 and 180),
  radius_meter int not null default 100 check (radius_meter > 0),
  zona_waktu   text not null default 'Asia/Jakarta'
               check (zona_waktu in ('Asia/Jakarta','Asia/Makassar','Asia/Jayapura'))
);
insert into public.pengaturan_sekolah (id) values (1);

create table public.industri (
  id            uuid primary key default gen_random_uuid(),
  nama_industri text not null,
  alamat        text,
  latitude      double precision not null check (latitude between -90 and 90),
  longitude     double precision not null check (longitude between -180 and 180),
  radius_meter  int not null default 100 check (radius_meter > 0),
  hari_kerja    smallint[] not null default '{1,2,3,4,5}',  -- ISO: 1=Senin ... 7=Minggu
  created_at    timestamptz not null default now()
);

create table public.penempatan_pkl (
  id          uuid primary key default gen_random_uuid(),
  siswa_id    uuid not null unique references public.users(id) on delete cascade,
  guru_id     uuid references public.users(id) on delete set null,
  industri_id uuid references public.industri(id) on delete set null,
  tgl_mulai   date,
  tgl_selesai date,
  check (tgl_selesai >= tgl_mulai)
);
create index on public.penempatan_pkl (guru_id);

create table public.absensi (
  id               uuid primary key default gen_random_uuid(),
  penempatan_id    uuid not null references public.penempatan_pkl(id) on delete cascade,
  industri_id      uuid references public.industri(id) on delete set null, -- snapshot saat absen
  tanggal          date not null,
  mode_kerja       text check (mode_kerja in ('WFO','WFH')),
  status_kehadiran text not null check (status_kehadiran in ('hadir','izin','sakit')),
  keterangan       text,
  jam_masuk        timestamptz,
  lat_masuk        double precision,
  long_masuk       double precision,
  foto_masuk       text,
  jam_pulang       timestamptz,
  lat_pulang       double precision,
  long_pulang      double precision,
  foto_pulang      text,
  status_pulang    text check (status_pulang in ('Sudah Pulang','Tidak Absen Pulang')),
  bukti_izin       text,
  status_validasi  text check (status_validasi in ('pending','disetujui','ditolak')),
  unique (penempatan_id, tanggal)          -- anti dobel absen
);
create index on public.absensi (tanggal);

create table public.jurnal (
  id           uuid primary key default gen_random_uuid(),
  absensi_id   uuid not null unique references public.absensi(id) on delete cascade,
  kegiatan     text not null check (length(trim(kegiatan)) > 0),
  kendala      text not null default '',
  status_paraf text not null default 'pending' check (status_paraf in ('pending','disetujui','revisi')),
  catatan_guru text
);

-- ---------- TRIGGER PROFIL ----------
-- Role TIDAK diambil dari user_metadata (bisa diisi siapa saja saat signUp).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_username text;
begin
  v_username := lower(coalesce(nullif(new.raw_user_meta_data->>'username',''), split_part(new.email,'@',1)));
  if exists (select 1 from public.users where username = v_username) then
    v_username := v_username || '-' || left(new.id::text, 4);
  end if;
  insert into public.users (id, nama, username, email, role)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'nama',''), v_username),
          v_username, new.email,
          coalesce(new.raw_app_meta_data->>'role', 'siswa'));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------- HELPER ----------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.users where id = auth.uid() $$;

create or replace function public.hari_ini() returns date
language sql stable security definer set search_path = '' as
$$ select (now() at time zone zona_waktu)::date from public.pengaturan_sekolah where id = 1 $$;

create or replace function public.jarak_meter(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8 language sql immutable as $$
  select 2 * 6371000 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
$$;

create or replace function public.guru_membimbing(p_siswa uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.penempatan_pkl
                 where siswa_id = p_siswa and guru_id = auth.uid())
     and public.my_role() = 'guru'
$$;

create or replace function public.guru_saya() returns uuid
language sql stable security definer set search_path = '' as
$$ select guru_id from public.penempatan_pkl where siswa_id = auth.uid() $$;

-- Penempatan siswa yang login, hanya jika hari ini dalam periode PKL
create or replace function public.penempatan_aktif() returns public.penempatan_pkl
language plpgsql stable security definer set search_path = '' as $$
declare p public.penempatan_pkl; d date := public.hari_ini();
begin
  if public.my_role() is distinct from 'siswa' then raise exception 'Hanya untuk siswa'; end if;
  select * into p from public.penempatan_pkl where siswa_id = auth.uid();
  if p.id is null or p.tgl_mulai is null or p.tgl_selesai is null then
    raise exception 'Jadwal PKL belum diatur. Hubungi guru pembimbing.'; end if;
  if d < p.tgl_mulai then raise exception 'PKL baru dimulai tanggal %', to_char(p.tgl_mulai,'DD-MM-YYYY'); end if;
  if d > p.tgl_selesai then raise exception 'Masa PKL sudah berakhir'; end if;
  return p;
end $$;

-- File harus milik siswa sendiri, diunggah untuk hari ini, dan benar-benar ada
create or replace function public.cek_foto(p_path text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_path is null
     or p_path not like auth.uid()::text || '/' || public.hari_ini()::text || '/%'
     or not exists (select 1 from storage.objects where bucket_id = 'pkl-foto' and name = p_path)
  then raise exception 'Foto tidak valid, ambil ulang foto'; end if;
end $$;

-- ---------- AKSI SISWA (validasi di server) ----------
create or replace function public.absen_masuk(p_mode text, p_lat float8, p_lng float8, p_foto text)
returns public.absensi language plpgsql security definer set search_path = '' as $$
declare
  p public.penempatan_pkl := public.penempatan_aktif();
  v_lat float8; v_lng float8; v_radius int; v_jarak float8; r public.absensi;
begin
  if p_mode = 'WFO' then
    select latitude, longitude, radius_meter into v_lat, v_lng, v_radius
      from public.industri where id = p.industri_id;
  elsif p_mode = 'WFH' then
    select latitude, longitude, radius_meter into v_lat, v_lng, v_radius
      from public.pengaturan_sekolah where id = 1;
  else raise exception 'Mode kerja tidak valid';
  end if;
  if v_lat is null or v_lng is null then raise exception 'Titik lokasi % belum diatur', p_mode; end if;
  if p_lat is null or p_lng is null then raise exception 'Lokasi GPS kosong'; end if;
  v_jarak := public.jarak_meter(p_lat, p_lng, v_lat, v_lng);
  if v_jarak > v_radius then
    raise exception 'Di luar radius: jarak % m, maksimal % m', round(v_jarak), v_radius; end if;
  perform public.cek_foto(p_foto);

  insert into public.absensi as a
    (penempatan_id, industri_id, tanggal, mode_kerja, status_kehadiran, jam_masuk, lat_masuk, long_masuk, foto_masuk)
  values (p.id, p.industri_id, public.hari_ini(), p_mode, 'hadir', now(), p_lat, p_lng, p_foto)
  on conflict (penempatan_id, tanggal) do update set   -- hanya boleh menimpa izin yang DITOLAK
    industri_id = excluded.industri_id, mode_kerja = excluded.mode_kerja, status_kehadiran = 'hadir',
    jam_masuk = excluded.jam_masuk, lat_masuk = excluded.lat_masuk, long_masuk = excluded.long_masuk,
    foto_masuk = excluded.foto_masuk, keterangan = null, bukti_izin = null, status_validasi = null
    where a.status_validasi = 'ditolak'
  returning * into r;
  if r.id is null then raise exception 'Anda sudah absen / mengajukan izin hari ini'; end if;
  return r;
end $$;

create or replace function public.ajukan_izin(p_jenis text, p_bukti text, p_keterangan text)
returns public.absensi language plpgsql security definer set search_path = '' as $$
declare p public.penempatan_pkl := public.penempatan_aktif(); r public.absensi;
begin
  if p_jenis not in ('izin','sakit') then raise exception 'Jenis tidak valid'; end if;
  if coalesce(trim(p_keterangan),'') = '' then raise exception 'Keterangan wajib diisi'; end if;
  perform public.cek_foto(p_bukti);
  insert into public.absensi as a
    (penempatan_id, industri_id, tanggal, status_kehadiran, keterangan, bukti_izin, status_validasi)
  values (p.id, p.industri_id, public.hari_ini(), p_jenis, trim(p_keterangan), p_bukti, 'pending')
  on conflict (penempatan_id, tanggal) do update set
    status_kehadiran = excluded.status_kehadiran, keterangan = excluded.keterangan,
    bukti_izin = excluded.bukti_izin, status_validasi = 'pending'
    where a.status_validasi = 'ditolak'
  returning * into r;
  if r.id is null then raise exception 'Anda sudah absen / mengajukan izin hari ini'; end if;
  return r;
end $$;

create or replace function public.simpan_jurnal(p_absensi uuid, p_kegiatan text, p_kendala text)
returns public.jurnal language plpgsql security definer set search_path = '' as $$
declare a public.absensi; j public.jurnal;
begin
  select ab.* into a from public.absensi ab
    join public.penempatan_pkl p on p.id = ab.penempatan_id
   where ab.id = p_absensi and p.siswa_id = auth.uid() and ab.status_kehadiran = 'hadir';
  if a.id is null then raise exception 'Data absensi tidak ditemukan'; end if;
  select * into j from public.jurnal where absensi_id = p_absensi;
  if j.status_paraf = 'disetujui' then raise exception 'Jurnal sudah diparaf, tidak bisa diubah'; end if;
  if a.tanggal <> public.hari_ini() and j.status_paraf is distinct from 'revisi' then
    raise exception 'Jurnal hanya bisa diisi pada hari yang sama'; end if;
  insert into public.jurnal (absensi_id, kegiatan, kendala)
  values (p_absensi, trim(p_kegiatan), trim(coalesce(p_kendala,'')))
  on conflict (absensi_id) do update
    set kegiatan = excluded.kegiatan, kendala = excluded.kendala, status_paraf = 'pending'
  returning * into j;
  return j;
end $$;

create or replace function public.absen_pulang(p_lat float8, p_lng float8, p_foto text)
returns public.absensi language plpgsql security definer set search_path = '' as $$
declare p public.penempatan_pkl := public.penempatan_aktif(); a public.absensi;
begin
  select * into a from public.absensi
   where penempatan_id = p.id and tanggal = public.hari_ini() and status_kehadiran = 'hadir'
   for update;
  if a.id is null then raise exception 'Anda belum absen masuk hari ini'; end if;
  if a.jam_pulang is not null then raise exception 'Anda sudah absen pulang'; end if;
  if not exists (select 1 from public.jurnal where absensi_id = a.id) then
    raise exception 'Isi jurnal kegiatan terlebih dahulu'; end if;
  if p_lat is null or p_lng is null then raise exception 'Lokasi GPS kosong'; end if;
  perform public.cek_foto(p_foto);
  update public.absensi set jam_pulang = now(), lat_pulang = p_lat, long_pulang = p_lng,
         foto_pulang = p_foto, status_pulang = 'Sudah Pulang'
   where id = a.id returning * into a;
  return a;
end $$;

-- ---------- AKSI GURU ----------
create or replace function public.siswa_tanpa_pembimbing() returns setof public.users
language sql stable security definer set search_path = '' as $$
  select u.* from public.users u
  left join public.penempatan_pkl p on p.siswa_id = u.id
  where u.role = 'siswa' and p.guru_id is null and public.my_role() in ('guru','superadmin')
  order by u.nama
$$;

create or replace function public.tambah_bimbingan(p_siswa uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'guru' then raise exception 'Hanya untuk guru'; end if;
  if not exists (select 1 from public.users where id = p_siswa and role = 'siswa') then
    raise exception 'Siswa tidak ditemukan'; end if;
  insert into public.penempatan_pkl as p (siswa_id, guru_id) values (p_siswa, auth.uid())
  on conflict (siswa_id) do update set guru_id = auth.uid() where p.guru_id is null;
  if not found then raise exception 'Siswa sudah punya pembimbing'; end if;
end $$;

create or replace function public.hapus_bimbingan(p_siswa uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.guru_membimbing(p_siswa) then raise exception 'Bukan siswa bimbingan Anda'; end if;
  update public.penempatan_pkl set guru_id = null where siswa_id = p_siswa;  -- riwayat tetap ada
end $$;

create or replace function public.atur_jadwal(p_siswa uuid, p_mulai date, p_selesai date, p_industri uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.guru_membimbing(p_siswa) then raise exception 'Bukan siswa bimbingan Anda'; end if;
  if p_mulai is null or p_selesai is null or p_selesai < p_mulai then
    raise exception 'Rentang tanggal tidak valid'; end if;
  update public.penempatan_pkl
     set tgl_mulai = p_mulai, tgl_selesai = p_selesai, industri_id = p_industri
   where siswa_id = p_siswa;
end $$;

create or replace function public.boleh_validasi(p_absensi uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role() = 'superadmin', false) or exists (
    select 1 from public.absensi a join public.penempatan_pkl p on p.id = a.penempatan_id
    where a.id = p_absensi and public.guru_membimbing(p.siswa_id))
$$;

create or replace function public.validasi_izin(p_absensi uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.boleh_validasi(p_absensi) then raise exception 'Tidak berwenang'; end if;
  if p_status not in ('disetujui','ditolak') then raise exception 'Status tidak valid'; end if;
  update public.absensi set status_validasi = p_status
   where id = p_absensi and status_kehadiran in ('izin','sakit');
end $$;

create or replace function public.paraf_jurnal(p_jurnal uuid, p_status text, p_catatan text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_abs uuid;
begin
  select absensi_id into v_abs from public.jurnal where id = p_jurnal;
  if v_abs is null or not public.boleh_validasi(v_abs) then raise exception 'Tidak berwenang'; end if;
  if p_status not in ('disetujui','revisi') then raise exception 'Status tidak valid'; end if;
  update public.jurnal set status_paraf = p_status, catatan_guru = nullif(trim(p_catatan),'')
   where id = p_jurnal;
end $$;

-- ---------- LUPA ABSEN PULANG ----------
create or replace function public.tandai_tidak_absen_pulang() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.absensi set status_pulang = 'Tidak Absen Pulang'
   where jam_masuk is not null and jam_pulang is null
     and status_pulang is null and tanggal < public.hari_ini();
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- VIEW LAPORAN (tetap tunduk pada RLS) ----------
create view public.v_absensi with (security_invoker = true) as
select a.id, a.penempatan_id, a.tanggal, a.mode_kerja, a.status_kehadiran, a.keterangan,
       a.jam_masuk, a.lat_masuk, a.long_masuk, a.foto_masuk,
       a.jam_pulang, a.lat_pulang, a.long_pulang, a.foto_pulang,
       a.bukti_izin, a.status_validasi,
       -- cadangan bila pg_cron belum aktif: status dihitung saat dibaca
       coalesce(a.status_pulang, case when a.jam_masuk is not null and a.jam_pulang is null
                and a.tanggal < public.hari_ini() then 'Tidak Absen Pulang' end) as status_pulang,
       p.siswa_id, p.guru_id, a.industri_id,
       s.nama as nama_siswa, s.nomor_induk as nis, s.kelas, s.jurusan,
       i.nama_industri,
       j.id as jurnal_id, j.kegiatan, j.kendala, j.status_paraf, j.catatan_guru
from public.absensi a
join public.penempatan_pkl p on p.id = a.penempatan_id
join public.users s on s.id = p.siswa_id
left join public.industri i on i.id = a.industri_id
left join public.jurnal j on j.absensi_id = a.id;

-- ---------- ROW LEVEL SECURITY ----------
alter table public.users              enable row level security;
alter table public.pengaturan_sekolah enable row level security;
alter table public.industri           enable row level security;
alter table public.penempatan_pkl     enable row level security;
alter table public.absensi            enable row level security;
alter table public.jurnal             enable row level security;

create policy users_select on public.users for select to authenticated using (
  id = auth.uid() or public.my_role() = 'superadmin'
  or public.guru_membimbing(id) or id = public.guru_saya());
create policy users_admin_update on public.users for update to authenticated
  using (public.my_role() = 'superadmin') with check (public.my_role() = 'superadmin');

create policy sekolah_select on public.pengaturan_sekolah for select to authenticated using (true);
create policy sekolah_admin on public.pengaturan_sekolah for update to authenticated
  using (public.my_role() = 'superadmin') with check (public.my_role() = 'superadmin');

create policy industri_select on public.industri for select to authenticated using (true);
create policy industri_admin on public.industri for all to authenticated
  using (public.my_role() = 'superadmin') with check (public.my_role() = 'superadmin');

create policy penempatan_select on public.penempatan_pkl for select to authenticated using (
  siswa_id = auth.uid() or guru_id = auth.uid() or public.my_role() = 'superadmin');
create policy penempatan_admin on public.penempatan_pkl for all to authenticated
  using (public.my_role() = 'superadmin') with check (public.my_role() = 'superadmin');

-- Siswa & guru TIDAK punya policy insert/update: semua penulisan lewat fungsi di atas.
create policy absensi_select on public.absensi for select to authenticated using (
  exists (select 1 from public.penempatan_pkl p where p.id = penempatan_id));
create policy absensi_admin on public.absensi for all to authenticated
  using (public.my_role() = 'superadmin') with check (public.my_role() = 'superadmin');

create policy jurnal_select on public.jurnal for select to authenticated using (
  exists (select 1 from public.absensi a where a.id = absensi_id));
create policy jurnal_admin on public.jurnal for all to authenticated
  using (public.my_role() = 'superadmin') with check (public.my_role() = 'superadmin');

-- ---------- HAK AKSES ----------
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
revoke execute on function public.tandai_tidak_absen_pulang() from authenticated;

-- Realtime untuk dashboard guru
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.absensi, public.jurnal;
  end if;
end $$;
