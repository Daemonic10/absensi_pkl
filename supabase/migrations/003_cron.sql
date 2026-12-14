-- Tandai "Tidak Absen Pulang" otomatis. Dijalankan tiap jam (menit ke-5) sehingga
-- berlaku untuk WIB, WITA, maupun WIT; hanya tanggal yang sudah lewat 23.59 yang kena.
create extension if not exists pg_cron;

select cron.schedule('tandai-tidak-absen-pulang', '5 * * * *',
                     $$ select public.tandai_tidak_absen_pulang() $$);
