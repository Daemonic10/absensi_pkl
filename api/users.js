// Vercel Serverless Function: kelola akun guru & siswa. Hanya superadmin.
import { createClient } from '@supabase/supabase-js'

const DOMAIN = process.env.LOGIN_DOMAIN || 'pkl.local'

export default async function handler(req, res) {
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const fail = (status, error) => res.status(status).json({ error })

  const token = req.headers.authorization?.replace('Bearer ', '')
  const { data: auth } = token ? await db.auth.getUser(token) : { data: {} }
  if (!auth?.user) return fail(401, 'Silakan login ulang')
  const { data: me } = await db.from('users').select('role').eq('id', auth.user.id).single()
  if (me?.role !== 'superadmin') return fail(403, 'Hanya superadmin')

  const b = req.body || {}
  try {
    if (req.method === 'DELETE') {
      if (b.id === auth.user.id) return fail(400, 'Tidak bisa menghapus akun sendiri')
      // Kumpulkan file foto siswa sebelum datanya terhapus (cascade)
      const { data: rows } = await db.from('v_absensi')
        .select('foto_masuk,foto_pulang,bukti_izin').eq('siswa_id', b.id)
      const files = (rows || []).flatMap((r) => [r.foto_masuk, r.foto_pulang, r.bukti_izin]).filter(Boolean)
      const { error } = await db.auth.admin.deleteUser(b.id)
      if (error) throw error
      if (files.length) await db.storage.from('pkl-foto').remove(files)
      return res.json({ ok: true })
    }

    if (req.method !== 'POST' && req.method !== 'PATCH') return fail(405, 'Metode tidak didukung')
    if (!['guru', 'siswa'].includes(b.role)) return fail(400, 'Role tidak valid')
    const username = String(b.username || '').trim().toLowerCase()
    if (!b.nama?.trim() || !/^[a-z0-9._-]{3,}$/.test(username))
      return fail(400, 'Nama wajib; username minimal 3 karakter (huruf, angka, . _ -)')
    if (b.password && b.password.length < 8) return fail(400, 'Password minimal 8 karakter')
    const email = String(b.email || '').trim().toLowerCase() || `${username}@${DOMAIN}`
    const profile = {
      nama: b.nama.trim(), username, email, role: b.role,
      nomor_induk: b.nomor_induk || null, kelas: b.kelas || null, jurusan: b.jurusan || null,
    }

    let id = b.id
    if (req.method === 'POST') {
      if (!b.password) return fail(400, 'Password wajib diisi')
      const { data: dup } = await db.from('users').select('id').eq('username', username).maybeSingle()
      if (dup) return fail(400, 'Username sudah dipakai')
      const { data, error } = await db.auth.admin.createUser({
        email, password: b.password, email_confirm: true,
        user_metadata: { nama: profile.nama, username },
        app_metadata: { role: b.role },
      })
      if (error) throw error
      id = data.user.id
    } else {
      const { data: target } = await db.from('users').select('role').eq('id', id).single()
      if (!target || target.role === 'superadmin') return fail(400, 'Akun tidak bisa diubah')
      const { error } = await db.auth.admin.updateUserById(id, {
        email, email_confirm: true, ...(b.password && { password: b.password }),
      })
      if (error) throw error
    }

    const { error } = await db.from('users').update(profile).eq('id', id)
    if (error) {
      if (req.method === 'POST') await db.auth.admin.deleteUser(id)
      throw error
    }
    return res.json({ ok: true, id })
  } catch (e) {
    return fail(400, e.message)
  }
}
