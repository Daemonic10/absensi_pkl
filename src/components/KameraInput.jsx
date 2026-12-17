import { useEffect, useState } from 'react'
import { Camera } from 'lucide-react'

const BATAS_FOTO_BARU_MS = 10 * 60 * 1000

/**
 * capture="user" membuka kamera depan di HP, tetapi hanya "petunjuk" bagi browser.
 * Karena itu foto lama (dari galeri) juga ditolak lewat waktu file.
 */
export default function KameraInput({ file, onChange, label = 'Ambil foto selfie', capture = 'user', harusBaru = true }) {
  const [url, setUrl] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!file) return setUrl(null)
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])

  const pilih = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (harusBaru && f.lastModified > 0 && Date.now() - f.lastModified > BATAS_FOTO_BARU_MS) {
      onChange(null)
      return setError('Gunakan foto yang baru diambil langsung dari kamera, bukan dari galeri.')
    }
    setError('')
    onChange(f)
  }

  return (
    <div className="space-y-2">
      <label className="flex cursor-pointer flex-col items-center gap-3 rounded-3xl border border-dashed border-black/30 bg-surface p-5 text-sm text-neutral-700 min-h-11 hover:border-black focus-within:border-black focus-within:ring-2 focus-within:ring-brand">
        {url
          ? <img src={url} alt="Pratinjau" className="max-h-64 w-full rounded-2xl object-contain" />
          : <span className="grid size-14 place-items-center rounded-full bg-brand text-black"><Camera className="size-7" /></span>}
        <span className="font-semibold">{url ? 'Ulangi foto' : label}</span>
        <input type="file" accept="image/*" capture={capture} className="sr-only" onChange={pilih} />
      </label>
      {error && <p className="rounded-xl bg-black px-3 py-2 text-xs font-medium text-white">{error}</p>}
    </div>
  )
}