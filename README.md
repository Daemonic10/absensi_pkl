# Sistem Informasi Absensi & Jurnal PKL

React (Vite) + Tailwind CSS + Supabase, siap deploy di Vercel.

## 1. Siapkan Supabase
1. Buat project baru di supabase.com.
2. **SQL Editor**: jalankan berurutan isi `supabase/migrations/001_schema.sql` sampai `009_libur.sql`.
   - Bila `003_cron.sql` gagal, aktifkan ekstensi **pg_cron** di Database > Extensions lalu jalankan lagi.
3. **Authentication > Sign In / Providers**: matikan **Allow new users to sign up** (akun hanya dibuat admin).
4. **Custom SMTP (disarankan):** jika user mengubah email sendiri lewat pengaturan akun (mis. ke `@gmail.com` baru), aktifkan **Custom SMTP** di **Project Settings > Authentication > SMTP Settings** agar tidak terkena batas kirim email bawaan Supabase (`email rate limit exceeded`).
5. Buat superadmin pertama: **Authentication > Users > Add user** (centang *Auto Confirm*),
   misalnya `admin@pkl.local`, lalu jalankan:
   ```sql
   update public.users set role = 'superadmin', nama = 'Koordinator PKL', username = 'admin'
   where email = 'admin@pkl.local';
   ```
6. Salin Project URL, anon/publishable key, dan service_role/secret key.

## 2. Jalankan lokal
```bash
npm install
cp .env.example .env      # isi nilainya
npx vercel dev            # frontend + API /api/users
```
`npm run dev` juga bisa, tetapi tambah/ubah/hapus akun tidak berfungsi karena `/api` tidak dijalankan.

## 3. Deploy ke Vercel
1. Push folder ini ke GitHub, lalu **Import Project** di Vercel (preset: Vite).
2. Isi semua variabel dari `.env.example` di **Settings > Environment Variables**.
   `SUPABASE_SERVICE_ROLE_KEY` rahasia: jangan pernah diberi awalan `VITE_`.
3. Deploy. GPS hanya berfungsi di HTTPS (Vercel sudah HTTPS) atau localhost.

## 4. Urutan pengisian data
1. Menu **Sekolah**: nama, zona waktu (WIB/WITA/WIT), titik koordinat, radius.
2. Menu **Industri**: titik koordinat, radius, hari kerja.
3. Menu **Guru**, lalu **Siswa** (industri, pembimbing, tanggal PKL).
4. Guru bisa mengambil siswa tanpa pembimbing dan mengatur jadwal serta industrinya.

Login: ketik email akun (mis. `nama@gmail.com`), atau username jika akun memakai domain bawaan (`VITE_LOGIN_DOMAIN` dan `LOGIN_DOMAIN` harus sama).

## Struktur folder
```
absensi-pkl/
├── api/users.js               # serverless: kelola akun (service role)
├── supabase/
│   ├── migrations/            # 001 skema+RLS, 002 storage, 003 cron, 004-009 fitur lanjutan
│   └── tests/rls.test.mjs     # npm test
└── src/
    ├── lib/                   # supabaseClient, haversine, image, date, data, mode, koreksi
    ├── context/AuthContext.jsx
    ├── components/            # ProtectedRoute, Layout, MapPicker, KameraInput, Laporan, PengaturanAkun, ui
    └── pages/
        ├── Login.jsx
        ├── admin/             # Industri, Akun (guru & siswa), Sekolah
        ├── guru/              # Monitoring, Bimbingan, Validasi
        └── siswa/             # Beranda, Izin, Riwayat, Koreksi
```
Rekap admin dan laporan guru memakai `components/Laporan.jsx`.

## 5. PWA (aplikasi bisa dipasang)
- `public/manifest.webmanifest` + ikon di `public/icons/` membuat aplikasi bisa dipasang ke layar utama.
- `public/sw.js` mendaftar otomatis hanya di build produksi: halaman memakai network-first (fallback ke cache/`offline.html`), aset statis cache-first, sedangkan request Supabase/API tidak pernah di-cache.
- Cara memasang dibuat mudah untuk siswa/guru:
  - banner **Pasang aplikasi** muncul otomatis di Android/Chrome (dialog bawaan browser) dan **Cara pasang** di iPhone/iPad (panduan 3 langkah);
  - banner bisa ditutup dan kembali muncul setelah 3 hari; tombol ikon unduh di header siswa (dan `sm+` untuk guru/admin) serta tab **Aplikasi** di menu Pengaturan Akun selalu tersedia untuk memasang atau membuka panduan;
  - panduan berisi langkah sesuai perangkat (Safari iOS, Chrome Android, Chrome/Edge desktop).
- Banner "Versi baru tersedia" muncul saat ada deploy baru; tombol **Muat ulang** mengganti service worker.
- Uji lokal: `npm run build` lalu `npm run preview` (bukan `npm run dev`, karena service worker sengaja tidak aktif di mode dev).

## Keputusan desain
- Siswa dan guru tidak bisa menulis langsung ke tabel. Semua aksi lewat fungsi PostgreSQL yang
  memeriksa ulang radius, periode PKL, jam server, anti-dobel, dan kewajiban jurnal.
- Bucket foto privat, dibuka lewat signed URL.
- PDF memakai dialog cetak browser (pilih **Simpan sebagai PDF**).
- Izin yang ditolak boleh diganti absen masuk atau pengajuan ulang di hari yang sama.
- Peringatan "belum absen" hanya muncul pada hari kerja industri dalam periode PKL (di luar tanggal di `hari_libur`).
- Hari yang bukan hari kerja industri (mis. Sabtu/Minggu) otomatis diperlakukan seperti libur nasional: muncul info libur, tidak dihitung "belum absen", dan tercatat sebagai Libur.
- Guru dapat mengatur hari kerja rutin industri tempat siswa bimbingannya PKL.
- Siswa yang shift atau perusahaannya tutup mendadak dapat mengajukan **Libur** (bukti foto opsional) untuk disetujui guru, terpisah dari **Izin/Sakit**.

## Batasan yang perlu diketahui
- **GPS palsu** (fake GPS) tidak bisa dideteksi aplikasi web. Cocokkan dengan foto selfie.
- **Kamera:** `capture="user"` hanya petunjuk bagi browser. Di laptop tetap muncul pemilih file.
  Aplikasi menolak file berumur lebih dari 10 menit, tetapi ini masih bisa diakali.
- **Kapasitas:** pada 200 KB per foto, 1 GB memuat sekitar 5.000 foto. 100 siswa x 2 foto x 22 hari
  = 4.400 foto (hingga ±880 MB) per bulan. Kecilkan `OPSI_KOMPRESI` di `src/lib/image.js`,
  arsipkan foto lama, atau pakai paket berbayar.
- "Alpa" tidak dihitung otomatis; hari libur nasional/khusus diinput admin di menu **Sekolah**.
- Guru hanya melihat riwayat siswa yang saat ini menjadi bimbingannya.
- Satu siswa memiliki satu penempatan. Jika pindah industri, riwayat lama tetap mencatat industri lama.
- Tile peta OpenStreetMap punya kebijakan pemakaian wajar.
