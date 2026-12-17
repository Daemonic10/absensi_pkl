---
name: audit-stabilitas
description: Audit kode React dan Supabase untuk memastikan fitur berjalan normal, aman, dan minim bug atau keluhan user
---

# Aturan Audit & Stabilitas Project (Absensi PKL)

Saat diminta mengaudit, memperbaiki bug, atau meninjau fitur, selalu ikuti checklist ini secara berurutan. Jangan mengubah kode sebelum menemukan akar masalahnya.

## 1. Alur Audit Frontend (React)
- **State & Loading:** Pastikan setiap aksi yang memanggil database memiliki indikator *loading* dan menonaktifkan tombol sementara (`disabled`) agar user tidak bisa klik berkali-kali (mencegah data ganda).
- **Error Handling & Feedback:** Jangan biarkan error hanya muncul di console. Pastikan setiap kegagalan menampilkan pesan yang jelas dan ramah untuk user (bahasa Indonesia).
- **Validasi Form:** Cek semua input (tanggal, waktu, alasan izin, upload gambar) agar tidak ada data kosong, format salah, atau ukuran file berlebih yang dikirim ke server.
- **Empty State & Edge Case:** Pastikan tampilan tidak rusak atau layar putih (*blank*) jika data masih kosong, koneksi lambat, atau respons API gagal.
- **Responsif:** Pastikan tombol aksi utama tetap mudah diklik di layar HP maupun desktop.

## 2. Alur Audit Backend & Database (Supabase)
- **Query & Filter:** Periksa apakah setiap query sudah menangani kondisi `error` dan `data === null`.
- **Keamanan (RLS):** Pastikan kebijakan *Row Level Security* (RLS) tidak memblokir aksi yang seharusnya boleh dilakukan siswa/admin, namun tetap mencegah user melihat atau mengubah data milik orang lain.
- **Migrasi SQL:** Jika memeriksa file `.sql`, pastikan tidak ada perintah berbahaya yang menghapus data lama tanpa alasan jelas.

## 3. Cara Melaporkan Hasil Audit
Setiap selesai mengaudit, selalu sajikan hasil dengan format:
1. **Temuan Kritis (Wajib diperbaiki):** Bug yang membuat fitur gagal, data ganda, atau error layar putih.
2. **Potensi Keluhan User (Disarankan):** UX kurang jelas, tidak ada loading, pesan error membingungkan.
3. **Saran Perbaikan:** Jelaskan file mana yang perlu diubah dan perubahan minimal yang paling aman.

## 4. Aturan Perubahan Kode
- Lakukan perbaikan sekecil dan sefokus mungkin pada masalah yang ditemukan.
- Jangan merombak ulang file atau menghapus fitur lain yang sudah berjalan normal.
- Setelah memperbaiki, selalu ingatkan langkah verifikasi (misalnya perintah test, build, atau alur klik untuk diuji manual).