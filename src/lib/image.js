import imageCompression from 'browser-image-compression'
import { supabase } from './supabaseClient'

// Turunkan maxSizeMB / maxWidthOrHeight di sini bila kuota storage cepat penuh.
export const OPSI_KOMPRESI = {
  maxSizeMB: 0.02,   
  maxWidthOrHeight: 400,  
  useWebWorker: true,
  fileType: 'image/jpeg',  
  initialQuality: 0.4,     
}

export async function kompresGambar(file) {
  if (!file?.type.startsWith('image/')) throw new Error('File harus berupa gambar')
  return imageCompression(file, OPSI_KOMPRESI)
}

/** Kompres lalu unggah. Mengembalikan path di bucket privat. */
export async function unggahFoto(file, siswaId, tanggal, jenis) {
  const hasil = await kompresGambar(file)
  const path = `${siswaId}/${tanggal}/${jenis}-${Date.now()}.jpg`
  const { error } = await supabase.storage.from('pkl-foto').upload(path, hasil, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

export const hapusFoto = (path) => supabase.storage.from('pkl-foto').remove([path])
