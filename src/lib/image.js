import imageCompression from 'browser-image-compression'
import { supabase } from './supabaseClient'

// Dua profil kompresi. Naikkan/turunkan di sini bila kuota storage cepat penuh.
//   selfie  : foto absen masuk/pulang. Kecil sekali (wajah masih dikenali), jumlahnya ribuan.
//   dokumen : surat izin / surat dokter. Harus terbaca teksnya, jumlahnya sedikit.
export const OPSI_KOMPRESI = {
  selfie: {
    maxSizeMB: 0.02,
    maxWidthOrHeight: 400,
    useWebWorker: true,
    fileType: 'image/jpeg',
    initialQuality: 0.4,
  },
  dokumen: {
    maxSizeMB: 0.15,
    maxWidthOrHeight: 1000,
    useWebWorker: true,
    fileType: 'image/jpeg',
    initialQuality: 0.7,
  },
}

export async function kompresGambar(file, tipe = 'selfie') {
  if (!file?.type.startsWith('image/')) throw new Error('File harus berupa gambar')
  const opsi = OPSI_KOMPRESI[tipe]
  if (!opsi) throw new Error(`Profil kompresi tidak dikenal: ${tipe}`)
  return imageCompression(file, opsi)
}

/** Kompres lalu unggah. `tipe`: 'selfie' (bawaan) atau 'dokumen'. Mengembalikan path di bucket privat. */
export async function unggahFoto(file, siswaId, tanggal, jenis, tipe = 'selfie') {
  const hasil = await kompresGambar(file, tipe)
  const path = `${siswaId}/${tanggal}/${jenis}-${Date.now()}.jpg`
  const { error } = await supabase.storage.from('pkl-foto').upload(path, hasil, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

export const hapusFoto = (path) => supabase.storage.from('pkl-foto').remove([path])