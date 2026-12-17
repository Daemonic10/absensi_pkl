const CADANGAN = 'Terjadi kesalahan. Coba lagi beberapa saat lagi.'

const POLA = [
  [/failed to fetch|networkerror|network request failed|load failed|fetch failed|err_network|internet disconnected/i, 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'],
  [/timeout|timed out|waktu habis/i, 'Permintaan terlalu lama. Periksa koneksi internet lalu coba lagi.'],
  [/invalid login credentials|invalid credentials/i, 'Email/username atau kata sandi salah.'],
  [/email not confirmed/i, 'Email belum dikonfirmasi. Buka tautan konfirmasi di email Anda.'],
  [/user already registered|already been registered|already registered|email.*already.*(used|exists)|user.*already.*exists/i, 'Email tersebut sudah terdaftar.'],
  [/new password should be different|same.*password|password.*different.*old/i, 'Kata sandi baru harus berbeda dari kata sandi lama.'],
  [/password should be at least|password should contain at least|password.*too short|weak password|password.*too weak/i, 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter.'],
  [/unable to validate email|invalid email|email address.*invalid/i, 'Format email tidak valid.'],
  [/rate limit|too many requests|over_email_send_rate_limit/i, 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.'],
  [/signups? not allowed/i, 'Pendaftaran akun baru tidak diizinkan. Hubungi admin.'],
  [/jwt expired|invalid jwt|auth session missing|session.*missing|refresh token.*(not found|expired|invalid)/i, 'Sesi Anda sudah berakhir. Silakan masuk kembali.'],
  [/row-level security|permission denied|insufficient privilege|not authorized|unauthorized/i, 'Anda tidak memiliki akses untuk tindakan ini.'],
  [/duplicate key|unique constraint|already exists/i, 'Data tersebut sudah ada.'],
  [/payload too large|file size|exceeded the maximum allowed size/i, 'Ukuran file terlalu besar.'],
  [/mime type|invalid.*mime|unsupported.*type/i, 'Jenis file tidak didukung.'],
]

/** Ubah pesan error teknis (umumnya berbahasa Inggris) menjadi pesan yang ramah pengguna. */
export function pesanGalat(pesan, cadangan = CADANGAN, pakaiCadangan = false) {
  const teks = String(pesan ?? '').trim()
  if (!teks) return cadangan
  for (const [pola, hasil] of POLA) {
    if (pola.test(teks)) return hasil
  }
  return pakaiCadangan ? cadangan : teks
}
