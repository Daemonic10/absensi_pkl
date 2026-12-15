-- =====================================================================
-- 005: catat jarak saat absen masuk dan tandai "di luar radius"
--   Absen di luar radius tetap DITERIMA (lihat 004); guru hanya diberi tanda.
--   jarak_masuk    : jarak ke titik WFO / sekolah dalam meter (NULL bila tidak dihitung)
--   di_luar_radius : true / false; NULL untuk WFH_RUMAH, izin/sakit, dan data lama
-- Jalankan SETELAH 004. Aman dijalankan ulang.
-- =====================================================================

alter table public.absensi add column if not exists jarak_masuk    int;
alter table public.absensi add column if not exists di_luar_radius boolean;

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
    jarak_masuk = excluded.jarak_masuk, di_luar_radius = excluded.di_luar_radius
    where a.status_validasi = 'ditolak'
  returning * into r;
  if r.id is null then raise exception 'Anda sudah absen / mengajukan izin hari ini'; end if;
  return r;
end $$;

-- View laporan: kolom baru ditambahkan di AKHIR (syarat create or replace view)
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
       a.jarak_masuk, a.di_luar_radius
from public.absensi a
join public.penempatan_pkl p on p.id = a.penempatan_id
join public.users s on s.id = p.siswa_id
left join public.industri i on i.id = a.industri_id
left join public.jurnal j on j.absensi_id = a.id;
