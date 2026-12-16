// Vercel Serverless Function: kelola akun guru & siswa. Hanya superadmin.
import { createClient } from '@supabase/supabase-js'

const DOMAIN = process.env.LOGIN_DOMAIN || 'pkl.local'

export default async function handler(req, res) {
  const fail = (status, error) => res.status(status).json({ error })
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY)
    return fail(500, 'Konfigurasi server Supabase belum lengkap')
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const token = req.headers.authorization?.replace('Bearer ', '')
  const { data: auth } = token ? await db.auth.getUser(token) : { data: {} }
  if (!auth?.user) return fail(401, 'Silakan login ulang')
  const { data: me } = await db.from('users').select('role').eq('id', auth.user.id).single()
  if (me?.role !== 'superadmin') return fail(403, 'Hanya superadmin')

  const b = req.body || {}
  try {
    if (req.method === 'DELETE') {
      if (!b.id) return fail(400, 'ID akun wajib diisi')
      if (b.id === auth.user.id) return fail(400, 'Tidak bisa menghapus akun sendiri')
      // Kumpulkan seluruh file foto siswa (absensi + bukti/jejak koreksi) sebelum datanya terhapus (cascade)
      const [{ data: rows }, { data: pen }] = await Promise.all([
        db.from('v_absensi').select('foto_masuk,foto_pulang,bukti_izin').eq('siswa_id', b.id),
        db.from('penempatan_pkl').select('id').eq('siswa_id', b.id).maybeSingle(),
      ])
      const { data: kor } = pen?.id
        ? await db.from('koreksi_absensi').select('bukti,nilai_lama').eq('penempatan_id', pen.id)
        : { data: [] }
      const files = [...new Set([
        ...(rows || []).flatMap((r) => [r.foto_masuk, r.foto_pulang, r.bukti_izin]),
        ...(kor || []).flatMap((k) => [k.bukti, k.nilai_lama?.foto_masuk]),
      ].filter(Boolean))]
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
      const [{ data: dup }, { data: dupEmail }] = await Promise.all([
        db.from('users').select('id').eq('username', username).maybeSingle(),
        db.from('users').select('id').eq('email', email).maybeSingle(),
      ])
      if (dup) return fail(400, 'Username sudah dipakai')
      if (dupEmail) return fail(400, 'Email sudah dipakai akun lain')
      const { data, error } = await db.auth.admin.createUser({
        email, password: b.password, email_confirm: true,
        user_metadata: { nama: profile.nama, username },
        app_metadata: { role: b.role },
      })
      if (error) throw error
      id = data.user.id
    } else {
      if (!id) return fail(400, 'ID akun wajib diisi')
      const { data: target } = await db.from('users').select('role').eq('id', id).single()
      if (!target || target.role === 'superadmin') return fail(400, 'Akun tidak bisa diubah')
      if (target.role !== b.role) return fail(400, 'Role tidak bisa diubah')
      const [{ data: dup }, { data: dupEmail }] = await Promise.all([
        db.from('users').select('id').eq('username', username).neq('id', id).maybeSingle(),
        db.from('users').select('id').eq('email', email).neq('id', id).maybeSingle(),
      ])
      if (dup) return fail(400, 'Username sudah dipakai')
      if (dupEmail) return fail(400, 'Email sudah dipakai akun lain')
      const { error } = await db.auth.admin.updateUserById(id, {
        email, email_confirm: true,
        user_metadata: { nama: profile.nama, username },
        ...(b.password && { password: b.password }),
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
