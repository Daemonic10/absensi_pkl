-- Bucket PRIVAT; foto dibuka lewat signed URL. Path: {siswa_id}/{tanggal}/{jenis}-{waktu}.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pkl-foto', 'pkl-foto', false, 524288, array['image/jpeg','image/webp'])
on conflict (id) do nothing;

create policy foto_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'pkl-foto' and public.my_role() = 'siswa'
  and (storage.foldername(name))[1] = auth.uid()::text);

create policy foto_select on storage.objects for select to authenticated using (
  bucket_id = 'pkl-foto' and (
    public.my_role() = 'superadmin'
    or (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.penempatan_pkl p
               where p.guru_id = auth.uid() and p.siswa_id::text = (storage.foldername(name))[1])));

-- Siswa hanya boleh menghapus unggahan yang gagal dipakai (belum tercatat di absensi)
create policy foto_delete on storage.objects for delete to authenticated using (
  bucket_id = 'pkl-foto' and (
    public.my_role() = 'superadmin'
    or ((storage.foldername(name))[1] = auth.uid()::text
        and not exists (select 1 from public.absensi a
                        where name in (a.foto_masuk, a.foto_pulang, a.bukti_izin)))));
