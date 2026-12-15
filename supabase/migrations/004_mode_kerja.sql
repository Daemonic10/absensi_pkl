-- =====================================================================
-- 004: tiga mode kerja + absen pulang tidak wajib GPS
--   WFO          : harus dalam radius industri
--   WFH_SEKOLAH  : harus dalam radius sekolah   (nama lama: 'WFH')
--   WFH_RUMAH    : tanpa radius, GPS tidak wajib
-- Aman dijalankan di database yang sudah berisi data dari 001-003.
-- Jalankan SEBELUM men-deploy kode klien yang baru.
-- =====================================================================

-- 1) Constraint mode_kerja: buang yang lama (nama bisa berbeda), ganti dengan tiga nilai
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.absensi'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%mode_kerja%'
  loop
    execute format('alter table public.absensi drop constraint %I', c.conname);
  end loop;
end $$;

update public.absensi set mode_kerja = 'WFH_SEKOLAH' where mode_kerja = 'WFH';

alter table public.absensi add constraint absensi_mode_kerja_check
  check (mode_kerja in ('WFO', 'WFH_SEKOLAH', 'WFH_RUMAH'));

-- 2) Absen masuk: radius hanya dicek untuk WFO dan WFH_SEKOLAH
create or replace function public.absen_masuk(p_mode text, p_lat float8, p_lng float8, p_foto text)
returns public.absensi language plpgsql security definer set search_path = '' as $$
declare
  p public.penempatan_pkl := public.penempatan_aktif();
  v_mode text := case when p_mode = 'WFH' then 'WFH_SEKOLAH' else p_mode end;  -- 'WFH' = nama lama (klien yang belum refresh)
  v_lat float8; v_lng float8; v_radius int; v_jarak float8; r public.absensi;
begin
  if v_mode = 'WFO' then
    select latitude, longitude, radius_meter into v_lat, v_lng, v_radius
      from public.industri where id = p.industri_id;
  elsif v_mode = 'WFH_SEKOLAH' then
    select latitude, longitude, radius_meter into v_lat, v_lng, v_radius
      from public.pengaturan_sekolah where id = 1;
  elsif v_mode is distinct from 'WFH_RUMAH' then
    raise exception 'Mode kerja tidak valid';
  end if;

  if v_mode <> 'WFH_RUMAH' then
    if v_lat is null or v_lng is null then raise exception 'Titik lokasi % belum diatur', v_mode; end if;
    if p_lat is null or p_lng is null then raise exception 'Lokasi GPS kosong'; end if;
    v_jarak := public.jarak_meter(p_lat, p_lng, v_lat, v_lng);
    if v_jarak > v_radius then
      raise exception 'Di luar radius: jarak % m, maksimal % m', round(v_jarak), v_radius; end if;
  end if;
  perform public.cek_foto(p_foto);

  insert into public.absensi as a
    (penempatan_id, industri_id, tanggal, mode_kerja, status_kehadiran, jam_masuk, lat_masuk, long_masuk, foto_masuk)
  values (p.id, p.industri_id, public.hari_ini(), v_mode, 'hadir', now(), p_lat, p_lng, p_foto)
  on conflict (penempatan_id, tanggal) do update set   -- hanya boleh menimpa izin yang DITOLAK
    industri_id = excluded.industri_id, mode_kerja = excluded.mode_kerja, status_kehadiran = 'hadir',
    jam_masuk = excluded.jam_masuk, lat_masuk = excluded.lat_masuk, long_masuk = excluded.long_masuk,
    foto_masuk = excluded.foto_masuk, keterangan = null, bukti_izin = null, status_validasi = null
    where a.status_validasi = 'ditolak'
  returning * into r;
  if r.id is null then raise exception 'Anda sudah absen / mengajukan izin hari ini'; end if;
  return r;
end $$;

-- 3) Absen pulang: tanpa radius dan GPS tidak wajib (koordinat dicatat bila ada).
--    Syarat tetap: sudah absen masuk, belum pulang, jurnal sudah TERSIMPAN (bukan harus diparaf).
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
  perform public.cek_foto(p_foto);
  update public.absensi set jam_pulang = now(), lat_pulang = p_lat, long_pulang = p_lng,
         foto_pulang = p_foto, status_pulang = 'Sudah Pulang'
   where id = a.id returning * into a;
  return a;
end $$;
