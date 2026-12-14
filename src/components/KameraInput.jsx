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
    <div className="space-y-2">
      <label className="flex cursor-pointer flex-col items-center gap-3 rounded-3xl border border-dashed border-black/30 bg-[#F1F1EF] p-5 text-sm text-neutral-700 hover:border-black focus-within:border-black focus-within:ring-2 focus-within:ring-[#FFC629]">
        {url
          ? <img src={url} alt="Pratinjau" className="max-h-64 w-full rounded-2xl object-contain" />
          : <span className="grid size-14 place-items-center rounded-full bg-[#FFC629] text-black"><Camera className="size-7" /></span>}
        <span className="font-semibold">{url ? 'Ulangi foto' : label}</span>
        <input type="file" accept="image/*" capture={capture} className="sr-only" onChange={pilih} />
      </label>
      {error && <p className="rounded-xl bg-black px-3 py-2 text-xs font-medium text-white">{error}</p>}
    </div>
  )
}