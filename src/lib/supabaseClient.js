import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) {
  if (typeof document !== 'undefined') {
    const root = document.getElementById('root')
    if (root) {
      root.innerHTML = ''
      const kotak = document.createElement('div')
      kotak.setAttribute('role', 'alert')
      kotak.style.cssText = 'max-width:28rem;margin:3rem auto;padding:1.5rem;border:1px solid #fca5a5;border-radius:1rem;background:#fef2f2;color:#7f1d1d;font:500 14px/1.6 system-ui,sans-serif'
      kotak.textContent = 'Aplikasi belum dapat dimuat karena konfigurasi server belum lengkap. Hubungi admin untuk memeriksa pengaturan aplikasi.'
      root.appendChild(kotak)
    }
  }
  throw new Error('Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di file .env')
}

export const supabase = createClient(url, key)
