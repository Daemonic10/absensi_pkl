import { useEffect, useState } from 'react'
import { Camera } from 'lucide-react'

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
    if (harusBaru && Date.now() - f.lastModified > 2 * 60 * 1000) {
      onChange(null)
      return setError('Gunakan foto langsung dari kamera, bukan dari galeri.')
    }
    setError('')
    onChange(f)
  }

  return (
    <div className="space-y-1">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
        {url ? <img src={url} alt="Pratinjau" className="max-h-56 rounded-lg" /> : <Camera className="size-8 text-teal-700" />}
        <span>{url ? 'Ulangi foto' : label}</span>
        <input type="file" accept="image/*" capture={capture} className="sr-only" onChange={pilih} />
      </label>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
