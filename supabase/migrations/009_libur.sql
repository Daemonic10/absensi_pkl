-- =====================================================================
-- 009: fitur hari libur fleksibel
--   1) Tabel hari_libur: dikelola superadmin (libur nasional / khusus industri)
--   2) RPC atur_hari_kerja_industri: guru boleh mengubah hari_kerja
--      industri tempat siswa bimbingannya PKL (khusus hari_kerja saja)
--   3) Status 'libur' (Libur Shift / Perusahaan Tutup) pada absensi & koreksi
--      izin_susulan; foto bukti opsional khusus untuk 'libur'
-- Jalankan SETELAH 008. Aman dijalankan ulang.
-- =====================================================================

-- ---------- 1) Tabel hari_libur ----------
create table if not exists public.hari_libur (
  id          uuid primary key default gen_random_uuid(),
  tanggal     date not null,
  keterangan  text not null check (length(trim(keterangan)) > 0),
  industri_id uuid references public.industri(id) on delete cascade, -- NULL = semua industri (libur nasional)
  created_at  timestamptz not null default now()
);

create unique index if not exists hari_libur_nasional_unik
  on public.hari_libur (tanggal) where industri_id is null;
create unique index if not exists hari_libur_industri_unik
  on public.hari_libur (tanggal, industri_id) where industri_id is not null;

alter table public.hari_libur enable row level security;
drop policy if exists hari_libur_select on public.hari_libur;
create policy hari_libur_select on public.hari_libur for select to authenticated using (true);
drop policy if exists hari_libur_admin on public.hari_libur;
create policy hari_libur_admin on public.hari_libur for all to authenticated
  using (public.my_role() = 'superadmin') with check (public.my_role() = 'superadmin');

revoke all on public.hari_libur from public, anon;
grant select, insert, update, delete on public.hari_libur to authenticated;
grant all on public.hari_libur to service_role;

-- ---------- 2) Guru boleh atur hari_kerja industri bimbingannya ----------
create or replace function public.atur_hari_kerja_industri(p_industri uuid, p_hari smallint[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hari smallint[];
  v_role text := public.my_role();
begin
  if p_industri is null then raise exception 'Industri tidak ditemukan'; end if;
  if v_role = 'superadmin' then
    null;
  elsif v_role = 'guru' then
    if not exists (
      select 1 from public.penempatan_pkl
       where guru_id = auth.uid() and industri_id = p_industri
    ) then
      raise exception 'Bukan industri tempat siswa bimbingan Anda';
    end if;
  else
    raise exception 'Tidak berwenang';
  end if;

  select array_agg(distinct x order by x) into v_hari
    from unnest(coalesce(p_hari, '{}'::smallint[])) as x
   where x between 1 and 7;
  if coalesce(array_length(v_hari, 1), 0) = 0 then
    raise exception 'Pilih minimal satu hari kerja';
  end if;

  update public.industri set hari_kerja = v_hari where id = p_industri;
  if not found then raise exception 'Industri tidak ditemukan'; end if;
end $$;

revoke execute on function public.atur_hari_kerja_industri(uuid, smallint[]) from public, anon;
grant execute on function public.atur_hari_kerja_industri(uuid, smallint[]) to authenticated, service_role;

-- ---------- 3) Status 'libur' pada absensi & koreksi ----------
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.absensi'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%status_kehadiran%'
  loop
    execute format('alter table public.absensi drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.absensi add constraint absensi_status_kehadiran_check
  check (status_kehadiran in ('hadir', 'izin', 'sakit', 'libur'));

do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.koreksi_absensi'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%jenis_izin%'
  loop
    execute format('alter table public.koreksi_absensi drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.koreksi_absensi add constraint koreksi_absensi_jenis_izin_check
  check (jenis_izin in ('izin', 'sakit', 'libur'));

-- ajukan_izin: terima 'libur' (foto bukti opsional untuk 'libur')
create or replace function public.ajukan_izin(p_jenis text, p_bukti text, p_keterangan text)
returns public.absensi language plpgsql security definer set search_path = '' as $$
declare p public.penempatan_pkl := public.penempatan_aktif(); r public.absensi;
begin
  if p_jenis not in ('izin','sakit','libur') then raise exception 'Jenis tidak valid'; end if;
  if coalesce(trim(p_keterangan),'') = '' then raise exception 'Keterangan wajib diisi'; end if;
  if p_jenis <> 'libur' or p_bukti is not null then
    perform public.cek_foto(p_bukti);
  end if;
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

-- validasi_izin: izinkan memvalidasi 'libur'
create or replace function public.validasi_izin(p_absensi uuid, p_status text, p_catatan text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_catatan text := nullif(trim(coalesce(p_catatan, '')), '');
begin
  if not public.boleh_validasi(p_absensi) then raise exception 'Tidak berwenang'; end if;
  if p_status not in ('disetujui', 'ditolak') then raise exception 'Status tidak valid'; end if;
  if p_status = 'ditolak' and v_catatan is null then
    raise exception 'Alasan penolakan wajib diisi'; end if;
  update public.absensi set status_validasi = p_status, catatan_validasi = v_catatan
   where id = p_absensi and status_kehadiran in ('izin', 'sakit', 'libur');
end $$;

-- ajukan_koreksi: izinkan jenis_izin = 'libur' pada izin_susulan (bukti opsional untuk 'libur')
create or replace function public.ajukan_koreksi(
  p_tanggal date, p_jenis text, p_alasan text, p_bukti text default null,
  p_mode text default null, p_jenis_izin text default null, p_jam_pulang time default null,
  p_kegiatan text default null, p_kendala text default null, p_jam_masuk time default null)
returns public.koreksi_absensi language plpgsql security definer set search_path = '' as $$
declare
  v_batas constant int := 14;
  v_batas_lupa constant int := 3;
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

  if p_jenis = 'lupa_absen' then
    if p_tanggal >= v_hari then raise exception 'Untuk hari ini gunakan Absen Masuk biasa'; end if;
    if p_tanggal < v_hari - v_batas_lupa then
      raise exception 'Koreksi lupa absen hanya bisa diajukan maksimal % hari ke belakang', v_batas_lupa; end if;
    if v_a.id is not null then
      raise exception 'Tanggal ini sudah tercatat (%). Gunakan jenis koreksi lain.', v_a.status_kehadiran; end if;
    if coalesce(p_mode, '') not in ('WFO', 'WFH_SEKOLAH', 'WFH_RUMAH') then
      raise exception 'Mode kerja tidak valid'; end if;
    if p_mode = 'WFO' and v_p.industri_id is null then
      raise exception 'Industri belum ditentukan. Hubungi guru pembimbing.'; end if;
    if p_jam_masuk is null then raise exception 'Jam masuk wajib diisi'; end if;
    if p_jam_pulang is null then raise exception 'Jam pulang wajib diisi'; end if;
    if p_jam_pulang <= p_jam_masuk then raise exception 'Jam pulang harus setelah jam masuk'; end if;
    if coalesce(trim(p_kegiatan), '') = '' then raise exception 'Kegiatan hari itu wajib diisi'; end if;
    if p_bukti is null then raise exception 'Foto bukti kehadiran wajib dilampirkan'; end if;

  elsif p_jenis = 'izin_susulan' then
    if p_tanggal >= v_hari then raise exception 'Untuk hari ini gunakan menu Izin/Libur'; end if;
    if coalesce(p_jenis_izin, '') not in ('izin', 'sakit', 'libur') then raise exception 'Jenis izin tidak valid'; end if;
    if p_jenis_izin <> 'libur' and p_bukti is null then
      raise exception 'Bukti (surat izin / surat dokter) wajib dilampirkan'; end if;
    if v_a.id is not null and not (v_a.status_kehadiran in ('izin', 'sakit', 'libur') and v_a.status_validasi = 'ditolak') then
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
      (penempatan_id, tanggal, jenis, alasan, bukti, mode_baru, jenis_izin, jam_masuk_baru, jam_pulang_baru, kegiatan, kendala)
    values (v_p.id, p_tanggal, p_jenis, trim(p_alasan), p_bukti,
            case when p_jenis in ('ubah_mode', 'lupa_absen') then p_mode end,
            case when p_jenis = 'izin_susulan' then p_jenis_izin end,
            case when p_jenis = 'lupa_absen' then p_jam_masuk end,
            case when p_jenis in ('lengkapi_pulang', 'lupa_absen') then p_jam_pulang end,
            case when p_jenis = 'lupa_absen' or (p_jenis = 'lengkapi_pulang' and not v_ada_jurnal) then trim(p_kegiatan) end,
            case when p_jenis = 'lupa_absen' or (p_jenis = 'lengkapi_pulang' and not v_ada_jurnal) then trim(coalesce(p_kendala, '')) end)
    returning * into v_k;
  exception when unique_violation then
    raise exception 'Koreksi sejenis untuk tanggal ini masih menunggu persetujuan guru';
  end;
  return v_k;
end $$;

-- proses_koreksi: izinkan menimpa 'libur' yang ditolak pada izin_susulan
create or replace function public.proses_koreksi(p_koreksi uuid, p_status text, p_catatan text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_k public.koreksi_absensi; v_p public.penempatan_pkl; v_a public.absensi;
  v_catatan text := nullif(trim(coalesce(p_catatan, '')), '');
  v_lama jsonb; v_lat float8; v_lng float8; v_radius int; v_jarak float8; v_luar boolean;
  v_tz text; v_ts_masuk timestamptz; v_ts timestamptz; n int;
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

  select * into v_a from public.absensi where penempatan_id = v_k.penempatan_id and tanggal = v_k.tanggal for update;

  if v_k.jenis = 'lupa_absen' then
    if v_a.id is not null then
      raise exception 'Absensi pada tanggal ini sudah berubah. Tolak koreksi ini.'; end if;
    if v_k.mode_baru = 'WFO' and v_p.industri_id is null then
      raise exception 'Industri belum ditentukan. Tolak koreksi ini.'; end if;
    if v_k.jam_masuk_baru is null or v_k.jam_pulang_baru is null or v_k.kegiatan is null then
      raise exception 'Data koreksi lupa absen tidak lengkap. Tolak koreksi ini.'; end if;
    select zona_waktu into v_tz from public.pengaturan_sekolah where id = 1;
    v_ts_masuk := (v_k.tanggal + v_k.jam_masuk_baru) at time zone v_tz;
    v_ts := (v_k.tanggal + v_k.jam_pulang_baru) at time zone v_tz;
    if v_ts <= v_ts_masuk then raise exception 'Jam pulang harus setelah jam masuk'; end if;
    insert into public.absensi
      (penempatan_id, industri_id, tanggal, mode_kerja, status_kehadiran, jam_masuk, foto_masuk, jam_pulang, status_pulang, dikoreksi)
    values (v_p.id, v_p.industri_id, v_k.tanggal, v_k.mode_baru, 'hadir', v_ts_masuk, v_k.bukti, v_ts, 'Sudah Pulang', true)
    returning * into v_a;
    insert into public.jurnal (absensi_id, kegiatan, kendala, status_paraf)
    values (v_a.id, v_k.kegiatan, coalesce(v_k.kendala, ''), 'disetujui');

  elsif v_k.jenis = 'izin_susulan' then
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
      where x.status_kehadiran in ('izin', 'sakit', 'libur') and x.status_validasi = 'ditolak';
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
