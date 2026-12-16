-- =====================================================================
-- 006: koreksi kesalahan manusia + alasan penolakan izin
--
--  B-3  absensi.catatan_validasi dan validasi_izin(..., p_catatan):
--       menolak izin/sakit WAJIB disertai alasan, dan siswa bisa membacanya.
--  B-1  tabel koreksi_absensi + ajukan_koreksi / proses_koreksi / batalkan_koreksi.
--       Siswa mengajukan (tanggal, alasan, bukti), guru pembimbing menyetujui.
--       Jenis koreksi:
--         izin_susulan    : izin/sakit untuk tanggal yang sudah lewat (surat baru ada hari ini)
--         ubah_mode       : salah memilih WFO / WFH Sekolah / WFH Rumah
--         ganti_foto      : salah foto saat absen masuk
--         lengkapi_pulang : lupa jurnal + lupa absen pulang pada hari yang sudah lewat
--       Setelah disetujui, absensi ditandai dikoreksi = true agar guru/laporan
--       tahu bahwa datanya pernah diubah. Nilai sebelum diubah disimpan di nilai_lama.
--
-- Jalankan SETELAH 005. Aman dijalankan ulang.
-- Jalankan SEBELUM men-deploy kode klien yang baru.
-- =====================================================================

alter table public.absensi add column if not exists catatan_validasi text;
alter table public.absensi add column if not exists dikoreksi boolean not null default false;

-- ---------- B-3: validasi_izin dengan catatan ----------
-- Versi 2 argumen dibuang agar tidak ada dua fungsi bernama sama.
drop function if exists public.validasi_izin(uuid, text);

create or replace function public.validasi_izin(p_absensi uuid, p_status text, p_catatan text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_catatan text := nullif(trim(coalesce(p_catatan, '')), '');
begin
  if not public.boleh_validasi(p_absensi) then raise exception 'Tidak berwenang'; end if;
  if p_status not in ('disetujui', 'ditolak') then raise exception 'Status tidak valid'; end if;
  if p_status = 'ditolak' and v_catatan is null then
    raise exception 'Alasan penolakan wajib diisi'; end if;
  update public.absensi set status_validasi = p_status, catatan_validasi = v_catatan
   where id = p_absensi and status_kehadiran in ('izin', 'sakit');
end $$;

-- Pengajuan ulang / absen masuk menggantikan izin yang ditolak: catatan lama dibersihkan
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
    bukti_izin = excluded.bukti_izin, status_validasi = 'pending', catatan_validasi = null
    where a.status_validasi = 'ditolak'
  returning * into r;
  if r.id is null then raise exception 'Anda sudah absen / mengajukan izin hari ini'; end if;
  return r;
end $$;

create or replace function public.absen_masuk(p_mode text, p_lat float8, p_lng float8, p_foto text)
returns public.absensi language plpgsql security definer set search_path = '' as $$
declare
  p public.penempatan_pkl := public.penempatan_aktif();
  v_mode text := case when p_mode = 'WFH' then 'WFH_SEKOLAH' else p_mode end;  -- 'WFH' = nama lama
  v_lat float8; v_lng float8; v_radius int; v_jarak float8; v_luar boolean;
  r public.absensi;
begin
  if coalesce(v_mode, '') not in ('WFO', 'WFH_SEKOLAH', 'WFH_RUMAH') then
    raise exception 'Mode kerja tidak valid'; end if;
  if v_mode = 'WFO' and p.industri_id is null then
    raise exception 'Industri belum ditentukan. Hubungi guru pembimbing.'; end if;
  if v_mode <> 'WFH_RUMAH' and (p_lat is null or p_lng is null) then
    raise exception 'Lokasi GPS kosong'; end if;
  perform public.cek_foto(p_foto);

  if v_mode = 'WFO' then
    select latitude, longitude, radius_meter into v_lat, v_lng, v_radius
      from public.industri where id = p.industri_id;
  elsif v_mode = 'WFH_SEKOLAH' then
    select latitude, longitude, radius_meter into v_lat, v_lng, v_radius
      from public.pengaturan_sekolah where id = 1;
  end if;
  -- hanya dicatat, tidak pernah menolak
  if v_lat is not null and v_lng is not null and p_lat is not null and p_lng is not null then
    v_jarak := public.jarak_meter(p_lat, p_lng, v_lat, v_lng);
    v_luar  := v_jarak > v_radius;
  end if;

  insert into public.absensi as a
    (penempatan_id, industri_id, tanggal, mode_kerja, status_kehadiran, jam_masuk, lat_masuk, long_masuk, foto_masuk,
     jarak_masuk, di_luar_radius)
  values (p.id, p.industri_id, public.hari_ini(), v_mode, 'hadir', now(), p_lat, p_lng, p_foto,
          round(v_jarak)::int, v_luar)
  on conflict (penempatan_id, tanggal) do update set   -- hanya boleh menimpa izin yang DITOLAK
    industri_id = excluded.industri_id, mode_kerja = excluded.mode_kerja, status_kehadiran = 'hadir',
    jam_masuk = excluded.jam_masuk, lat_masuk = excluded.lat_masuk, long_masuk = excluded.long_masuk,
    foto_masuk = excluded.foto_masuk, keterangan = null, bukti_izin = null, status_validasi = null,
    catatan_validasi = null,
    jarak_masuk = excluded.jarak_masuk, di_luar_radius = excluded.di_luar_radius
    where a.status_validasi = 'ditolak'
  returning * into r;
  if r.id is null then raise exception 'Anda sudah absen / mengajukan izin hari ini'; end if;
  return r;
end $$;

-- ---------- B-1: tabel koreksi ----------
create table if not exists public.koreksi_absensi (
  id              uuid primary key default gen_random_uuid(),
  penempatan_id   uuid not null references public.penempatan_pkl(id) on delete cascade,
  tanggal         date not null,
  jenis           text not null check (jenis in ('izin_susulan', 'ubah_mode', 'ganti_foto', 'lengkapi_pulang')),
  alasan          text not null check (length(trim(alasan)) > 0),
  bukti           text,                       -- path foto di bucket pkl-foto (diunggah hari ini)
  mode_baru       text check (mode_baru in ('WFO', 'WFH_SEKOLAH', 'WFH_RUMAH')),
  jenis_izin      text check (jenis_izin in ('izin', 'sakit')),
  jam_pulang_baru time,                       -- jam setempat (zona waktu sekolah)
  kegiatan        text,                       -- isi jurnal bila belum ada (lengkapi_pulang)
  kendala         text,
  status          text not null default 'pending' check (status in ('pending', 'disetujui', 'ditolak')),
  catatan_guru    text,
  nilai_lama      jsonb,                      -- isi absensi sebelum diubah (jejak audit)
  dibuat_pada     timestamptz not null default now(),
  diproses_pada   timestamptz
);
create index if not exists koreksi_absensi_penempatan_tanggal on public.koreksi_absensi (penempatan_id, tanggal);
-- satu koreksi yang menunggu per (tanggal, jenis): mencegah spam pengajuan
create unique index if not exists koreksi_satu_pending
  on public.koreksi_absensi (penempatan_id, tanggal, jenis) where status = 'pending';

alter table public.koreksi_absensi enable row level security;
drop policy if exists koreksi_select on public.koreksi_absensi;
create policy koreksi_select on public.koreksi_absensi for select to authenticated using (
  exists (select 1 from public.penempatan_pkl p where p.id = penempatan_id));
-- Tidak ada policy tulis: semua penulisan lewat fungsi di bawah.
revoke all on public.koreksi_absensi from public, anon, authenticated;
grant select on public.koreksi_absensi to authenticated;
grant all on public.koreksi_absensi to service_role;

create or replace view public.v_koreksi with (security_invoker = true) as
select k.id, k.penempatan_id, k.tanggal, k.jenis, k.alasan, k.bukti, k.mode_baru, k.jenis_izin,
       k.jam_pulang_baru, k.kegiatan, k.kendala, k.status, k.catatan_guru, k.dibuat_pada, k.diproses_pada,
       p.siswa_id, p.guru_id, s.nama as nama_siswa, s.kelas, i.nama_industri,
       a.id as absensi_id, a.status_kehadiran as status_kehadiran_saat_ini,
       a.mode_kerja as mode_saat_ini, a.jam_masuk, a.jam_pulang as jam_pulang_saat_ini,
       a.foto_masuk as foto_masuk_saat_ini,
       exists (select 1 from public.jurnal j where j.absensi_id = a.id) as ada_jurnal
from public.koreksi_absensi k
join public.penempatan_pkl p on p.id = k.penempatan_id
join public.users s on s.id = p.siswa_id
left join public.absensi a on a.penempatan_id = k.penempatan_id and a.tanggal = k.tanggal
left join public.industri i on i.id = coalesce(a.industri_id, p.industri_id);

revoke all on public.v_koreksi from public, anon, authenticated;
grant select on public.v_koreksi to authenticated;
grant all on public.v_koreksi to service_role;

-- ---------- B-1: siswa mengajukan koreksi ----------
create or replace function public.ajukan_koreksi(
  p_tanggal date, p_jenis text, p_alasan text, p_bukti text default null,
  p_mode text default null, p_jenis_izin text default null, p_jam_pulang time default null,
  p_kegiatan text default null, p_kendala text default null)
returns public.koreksi_absensi language plpgsql security definer set search_path = '' as $$
declare
  v_batas constant int := 14;                 -- maksimal berapa hari ke belakang
  v_hari date := public.hari_ini();
  v_p public.penempatan_pkl; v_a public.absensi; v_k public.koreksi_absensi;
  v_tz text; v_ts timestamptz; v_ada_jurnal boolean := false;
begin
  if public.my_role() is distinct from 'siswa' then raise exception 'Hanya untuk siswa'; end if;
  select * into v_p from public.penempatan_pkl where siswa_id = auth.uid();
  if v_p.id is null or v_p.tgl_mulai is null or v_p.tgl_selesai is null then
    raise exception 'Jadwal PKL belum diatur. Hubungi guru pembimbing.'; end if;
  if p_tanggal is null then raise exception 'Tanggal wajib diisi'; end if;
  if p_tanggal > v_hari then raise exception 'Tanggal tidak boleh di masa depan'; end if;
  if p_tanggal < v_hari - v_batas then
    raise exception 'Koreksi hanya bisa diajukan maksimal % hari ke belakang', v_batas; end if;
  if p_tanggal < v_p.tgl_mulai or p_tanggal > v_p.tgl_selesai then
    raise exception 'Tanggal di luar periode PKL'; end if;
  if coalesce(trim(p_alasan), '') = '' then raise exception 'Alasan wajib diisi'; end if;
  if p_bukti is not null then perform public.cek_foto(p_bukti); end if;

  select * into v_a from public.absensi where penempatan_id = v_p.id and tanggal = p_tanggal;

  if p_jenis = 'izin_susulan' then
    if p_tanggal >= v_hari then raise exception 'Untuk hari ini gunakan menu Izin/Sakit'; end if;
    if coalesce(p_jenis_izin, '') not in ('izin', 'sakit') then raise exception 'Jenis izin tidak valid'; end if;
    if p_bukti is null then raise exception 'Bukti (surat izin / surat dokter) wajib dilampirkan'; end if;
    if v_a.id is not null and not (v_a.status_kehadiran in ('izin', 'sakit') and v_a.status_validasi = 'ditolak') then
      raise exception 'Tanggal ini sudah tercatat (%). Gunakan jenis koreksi lain.', v_a.status_kehadiran; end if;

  elsif p_jenis = 'ubah_mode' then
    if v_a.id is null or v_a.status_kehadiran <> 'hadir' then
      raise exception 'Tidak ada absen masuk pada tanggal ini'; end if;
    if coalesce(p_mode, '') not in ('WFO', 'WFH_SEKOLAH', 'WFH_RUMAH') then
      raise exception 'Mode kerja tidak valid'; end if;
    if p_mode = v_a.mode_kerja then raise exception 'Mode kerja sudah sama dengan yang tercatat'; end if;
    if p_mode <> 'WFH_RUMAH' and (v_a.lat_masuk is null or v_a.long_masuk is null) then
      raise exception 'Absen ini tidak punya data GPS sehingga tidak bisa dipindah ke mode berbasis lokasi'; end if;
    if p_mode = 'WFO' and v_a.industri_id is null then
      raise exception 'Industri belum ditentukan. Hubungi guru pembimbing.'; end if;

  elsif p_jenis = 'ganti_foto' then
    if v_a.id is null or v_a.status_kehadiran <> 'hadir' then
      raise exception 'Tidak ada absen masuk pada tanggal ini'; end if;
    if p_bukti is null then raise exception 'Foto pengganti wajib diambil'; end if;

  elsif p_jenis = 'lengkapi_pulang' then
    if p_tanggal >= v_hari then raise exception 'Untuk hari ini gunakan Absen Pulang biasa'; end if;
    if v_a.id is null or v_a.status_kehadiran <> 'hadir' then
      raise exception 'Tidak ada absen masuk pada tanggal ini'; end if;
    if v_a.jam_pulang is not null then raise exception 'Absen pulang pada tanggal ini sudah tercatat'; end if;
    if p_jam_pulang is null then raise exception 'Jam pulang wajib diisi'; end if;
    select zona_waktu into v_tz from public.pengaturan_sekolah where id = 1;
    v_ts := (p_tanggal + p_jam_pulang) at time zone v_tz;
    if v_ts < v_a.jam_masuk then raise exception 'Jam pulang tidak boleh sebelum jam masuk'; end if;
    v_ada_jurnal := exists (select 1 from public.jurnal where absensi_id = v_a.id);
    if not v_ada_jurnal and coalesce(trim(p_kegiatan), '') = '' then
      raise exception 'Jurnal belum ada. Isi kegiatan hari itu.'; end if;

  else
    raise exception 'Jenis koreksi tidak valid';
  end if;

  begin
    insert into public.koreksi_absensi
      (penempatan_id, tanggal, jenis, alasan, bukti, mode_baru, jenis_izin, jam_pulang_baru, kegiatan, kendala)
    values (v_p.id, p_tanggal, p_jenis, trim(p_alasan), p_bukti,
            case when p_jenis = 'ubah_mode' then p_mode end,
            case when p_jenis = 'izin_susulan' then p_jenis_izin end,
            case when p_jenis = 'lengkapi_pulang' then p_jam_pulang end,
            case when p_jenis = 'lengkapi_pulang' and not v_ada_jurnal then trim(p_kegiatan) end,
            case when p_jenis = 'lengkapi_pulang' and not v_ada_jurnal then trim(coalesce(p_kendala, '')) end)
    returning * into v_k;
  exception when unique_violation then
    raise exception 'Koreksi sejenis untuk tanggal ini masih menunggu persetujuan guru';
  end;
  return v_k;
end $$;

-- Siswa boleh membatalkan koreksi yang belum diproses (mis. salah ketik)
create or replace function public.batalkan_koreksi(p_koreksi uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.koreksi_absensi k
   where k.id = p_koreksi and k.status = 'pending'
     and exists (select 1 from public.penempatan_pkl p where p.id = k.penempatan_id and p.siswa_id = auth.uid());
  if not found then raise exception 'Koreksi tidak ditemukan atau sudah diproses'; end if;
end $$;

-- ---------- B-1: guru menyetujui / menolak ----------
create or replace function public.proses_koreksi(p_koreksi uuid, p_status text, p_catatan text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_k public.koreksi_absensi; v_p public.penempatan_pkl; v_a public.absensi;
  v_catatan text := nullif(trim(coalesce(p_catatan, '')), '');
  v_lama jsonb; v_lat float8; v_lng float8; v_radius int; v_jarak float8; v_luar boolean;
  v_tz text; v_ts timestamptz; n int;
begin
  select * into v_k from public.koreksi_absensi where id = p_koreksi for update;
  if v_k.id is null then raise exception 'Koreksi tidak ditemukan'; end if;
  select * into v_p from public.penempatan_pkl where id = v_k.penempatan_id;
  if not (public.my_role() = 'superadmin' or public.guru_membimbing(v_p.siswa_id)) then
    raise exception 'Tidak berwenang'; end if;
  if v_k.status <> 'pending' then raise exception 'Koreksi ini sudah diproses'; end if;
  if p_status not in ('disetujui', 'ditolak') then raise exception 'Status tidak valid'; end if;

  if p_status = 'ditolak' then
    if v_catatan is null then raise exception 'Alasan penolakan wajib diisi'; end if;
    update public.koreksi_absensi set status = 'ditolak', catatan_guru = v_catatan, diproses_pada = now()
     where id = v_k.id;
    return;
  end if;

  -- disetujui: terapkan ke absensi (kondisi dicek ulang karena data bisa berubah sejak diajukan)
  select * into v_a from public.absensi where penempatan_id = v_k.penempatan_id and tanggal = v_k.tanggal for update;

  if v_k.jenis = 'izin_susulan' then
    if v_a.id is not null then
      v_lama := jsonb_build_object('status_kehadiran', v_a.status_kehadiran, 'status_validasi', v_a.status_validasi);
    end if;
    insert into public.absensi as x
      (penempatan_id, industri_id, tanggal, status_kehadiran, keterangan, bukti_izin, status_validasi,
       catatan_validasi, dikoreksi)
    values (v_p.id, v_p.industri_id, v_k.tanggal, v_k.jenis_izin, v_k.alasan, v_k.bukti, 'disetujui', v_catatan, true)
    on conflict (penempatan_id, tanggal) do update set
      status_kehadiran = excluded.status_kehadiran, keterangan = excluded.keterangan,
      bukti_izin = excluded.bukti_izin, status_validasi = 'disetujui',
      catatan_validasi = excluded.catatan_validasi, dikoreksi = true
      where x.status_kehadiran in ('izin', 'sakit') and x.status_validasi = 'ditolak';
    get diagnostics n = row_count;
    if n = 0 then raise exception 'Absensi pada tanggal ini sudah berubah. Tolak koreksi ini.'; end if;

  elsif v_k.jenis = 'ubah_mode' then
    if v_a.id is null or v_a.status_kehadiran <> 'hadir' then
      raise exception 'Absensi pada tanggal ini sudah berubah. Tolak koreksi ini.'; end if;
    v_lama := jsonb_build_object('mode_kerja', v_a.mode_kerja, 'jarak_masuk', v_a.jarak_masuk,
                                 'di_luar_radius', v_a.di_luar_radius);
    if v_k.mode_baru = 'WFO' then
      select latitude, longitude, radius_meter into v_lat, v_lng, v_radius
        from public.industri where id = v_a.industri_id;
    elsif v_k.mode_baru = 'WFH_SEKOLAH' then
      select latitude, longitude, radius_meter into v_lat, v_lng, v_radius
        from public.pengaturan_sekolah where id = 1;
    end if;
    -- jarak dihitung ulang dari koordinat yang tercatat saat absen; WFH Rumah tidak punya radius
    if v_lat is not null and v_lng is not null and v_a.lat_masuk is not null and v_a.long_masuk is not null then
      v_jarak := public.jarak_meter(v_a.lat_masuk, v_a.long_masuk, v_lat, v_lng);
      v_luar := v_jarak > v_radius;
    end if;
    update public.absensi set mode_kerja = v_k.mode_baru, jarak_masuk = round(v_jarak)::int,
           di_luar_radius = v_luar, dikoreksi = true
     where id = v_a.id;

  elsif v_k.jenis = 'ganti_foto' then
    if v_a.id is null or v_a.status_kehadiran <> 'hadir' then
      raise exception 'Absensi pada tanggal ini sudah berubah. Tolak koreksi ini.'; end if;
    v_lama := jsonb_build_object('foto_masuk', v_a.foto_masuk);
    update public.absensi set foto_masuk = v_k.bukti, dikoreksi = true where id = v_a.id;

  elsif v_k.jenis = 'lengkapi_pulang' then
    if v_a.id is null or v_a.status_kehadiran <> 'hadir' or v_a.jam_pulang is not null then
      raise exception 'Absensi pada tanggal ini sudah berubah. Tolak koreksi ini.'; end if;
    select zona_waktu into v_tz from public.pengaturan_sekolah where id = 1;
    v_ts := (v_k.tanggal + v_k.jam_pulang_baru) at time zone v_tz;
    if v_ts < v_a.jam_masuk then raise exception 'Jam pulang tidak boleh sebelum jam masuk'; end if;
    if not exists (select 1 from public.jurnal where absensi_id = v_a.id) then
      if v_k.kegiatan is null then raise exception 'Jurnal pada koreksi ini kosong. Tolak koreksi ini.'; end if;
      -- isi jurnal sudah dibaca guru di layar persetujuan, jadi langsung berstatus diparaf
      insert into public.jurnal (absensi_id, kegiatan, kendala, status_paraf)
      values (v_a.id, v_k.kegiatan, coalesce(v_k.kendala, ''), 'disetujui');
    end if;
    v_lama := jsonb_build_object('jam_pulang', v_a.jam_pulang, 'status_pulang', v_a.status_pulang);
    update public.absensi set jam_pulang = v_ts, status_pulang = 'Sudah Pulang', dikoreksi = true
     where id = v_a.id;
  end if;

  update public.koreksi_absensi
     set status = 'disetujui', catatan_guru = v_catatan, nilai_lama = v_lama, diproses_pada = now()
   where id = v_k.id;
end $$;

-- ---------- View laporan: kolom baru di AKHIR ----------
create or replace view public.v_absensi with (security_invoker = true) as
select a.id, a.penempatan_id, a.tanggal, a.mode_kerja, a.status_kehadiran, a.keterangan,
       a.jam_masuk, a.lat_masuk, a.long_masuk, a.foto_masuk,
       a.jam_pulang, a.lat_pulang, a.long_pulang, a.foto_pulang,
       a.bukti_izin, a.status_validasi,
       coalesce(a.status_pulang, case when a.jam_masuk is not null and a.jam_pulang is null
                and a.tanggal < public.hari_ini() then 'Tidak Absen Pulang' end) as status_pulang,
       p.siswa_id, p.guru_id, a.industri_id,
       s.nama as nama_siswa, s.nomor_induk as nis, s.kelas, s.jurusan,
       i.nama_industri,
       j.id as jurnal_id, j.kegiatan, j.kendala, j.status_paraf, j.catatan_guru,
       a.jarak_masuk, a.di_luar_radius,
       a.catatan_validasi, a.dikoreksi
from public.absensi a
join public.penempatan_pkl p on p.id = a.penempatan_id
join public.users s on s.id = p.siswa_id
left join public.industri i on i.id = a.industri_id
left join public.jurnal j on j.absensi_id = a.id;

-- ---------- Storage: bukti koreksi & foto lama ikut dilindungi dari penghapusan ----------
drop policy if exists foto_delete on storage.objects;
create policy foto_delete on storage.objects for delete to authenticated using (
  bucket_id = 'pkl-foto' and (
    public.my_role() = 'superadmin'
    or ((storage.foldername(name))[1] = auth.uid()::text
        and not exists (select 1 from public.absensi a
                        where name in (a.foto_masuk, a.foto_pulang, a.bukti_izin))
        and not exists (select 1 from public.koreksi_absensi k
                        where name = k.bukti or name = k.nilai_lama ->> 'foto_masuk'))));

-- ---------- Hak akses fungsi baru ----------
revoke execute on function public.validasi_izin(uuid, text, text) from public, anon;
revoke execute on function public.ajukan_koreksi(date, text, text, text, text, text, time, text, text) from public, anon;
revoke execute on function public.batalkan_koreksi(uuid) from public, anon;
revoke execute on function public.proses_koreksi(uuid, text, text) from public, anon;
grant execute on function public.validasi_izin(uuid, text, text) to authenticated, service_role;
grant execute on function public.ajukan_koreksi(date, text, text, text, text, text, time, text, text) to authenticated, service_role;
grant execute on function public.batalkan_koreksi(uuid) to authenticated, service_role;
grant execute on function public.proses_koreksi(uuid, text, text) to authenticated, service_role;
