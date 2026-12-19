import { CheckCircle2, Download, RefreshCw, Smartphone, X } from 'lucide-react'
import {
  bukaPanduan, muatUlangPwa, pasangPwa, perangkatPwa, tundaTawaran, tutupPanduan, usePwa,
} from '../lib/pwa'
import { Alert, Button, Modal } from './ui'

const PANDUAN = {
  ios: {
    judul: 'iPhone / iPad (Safari)',
    langkah: [
      'Buka situs ini di Safari (jika belum, salin tautannya ke Safari).',
      'Ketuk tombol Bagikan — ikon kotak dengan panah ke atas.',
      'Gulir lalu pilih Tambah ke Layar Utama, kemudian ketuk Tambah.',
    ],
  },
  android: {
    judul: 'Android (Chrome)',
    langkah: [
      'Ketuk menu browser (biasanya tiga titik ⋮ di kanan atas).',
      'Pilih Instal aplikasi atau Tambahkan ke layar utama.',
      'Ketuk Pasang / Tambah untuk menyimpan ikon di layar utama.',
    ],
  },
  desktop: {
    judul: 'Laptop / Komputer (Chrome atau Edge)',
    langkah: [
      'Klik ikon Instal di sebelah kanan kolom alamat, atau buka menu browser.',
      'Pilih Instal Absensi PKL / Instal aplikasi.',
      'Klik Pasang untuk membuka aplikasi dalam jendela sendiri.',
    ],
  },
}

function PanduanPasang() {
  const { panduan, prompt, terpasang } = usePwa()
  if (!panduan) return null
  const jenis = perangkatPwa()
  const utama = PANDUAN[jenis]
  const lain = Object.entries(PANDUAN).filter(([k]) => k !== jenis)

  return (
    <Modal judul="Pasang Aplikasi" onClose={tutupPanduan}>
      <div className="space-y-4 text-sm">
        <div className="flex items-center gap-3 rounded-2xl bg-surface p-3">
          <img src="/icons/icon-192.png" alt="" width="56" height="56" className="size-14 shrink-0 rounded-2xl" />
          <div className="min-w-0">
            <p className="font-semibold leading-tight">Absensi &amp; Jurnal PKL</p>
            <p className="mt-0.5 text-xs text-neutral-500">Buka lebih cepat dari layar utama, tanpa membuka browser.</p>
          </div>
        </div>

        {terpasang ? (
          <Alert warna="green"><CheckCircle2 className="mr-1 inline size-4" aria-hidden="true" />Aplikasi sudah terpasang di perangkat ini. Buka lewat ikonnya di layar utama.</Alert>
        ) : (
          <>
            {prompt && (
              <Button className="w-full" onClick={pasangPwa}><Download className="size-4" aria-hidden="true" />Pasang sekarang</Button>
            )}
            <div className="rounded-2xl border border-black/10 p-4">
              <h3 className="font-semibold">Langkah di {utama.judul}</h3>
              <ol className="mt-2 list-decimal space-y-2 pl-5 text-neutral-700">
                {utama.langkah.map((teks, i) => <li key={i}>{teks}</li>)}
              </ol>
            </div>
            <details className="rounded-2xl border border-black/10 p-3">
              <summary className="cursor-pointer text-xs font-semibold text-neutral-600">Petunjuk perangkat lain</summary>
              <div className="mt-3 space-y-3">
                {lain.map(([k, g]) => (
                  <div key={k}>
                    <p className="text-xs font-semibold">{g.judul}</p>
                    <ol className="mt-1 list-decimal space-y-1 pl-5 text-xs text-neutral-600">
                      {g.langkah.map((teks, i) => <li key={i}>{teks}</li>)}
                    </ol>
                  </div>
                ))}
              </div>
            </details>
            <p className="text-xs text-neutral-500">Setelah tersimpan, aplikasi dibuka lewat ikon di layar utama. Akun dan data tetap sama.</p>
          </>
        )}
      </div>
    </Modal>
  )
}

/** Banner tawaran pemasangan, pemberitahuan update, dan modal panduan pemasangan. */
export default function Pwa() {
  const { prompt, terpasang, menunggu, ditunda } = usePwa()
  if (!import.meta.env.PROD) return null

  const jenis = perangkatPwa()
  const tawaranManual = jenis === 'ios'
  const tampilTawaran = !menunggu && !terpasang && !ditunda && (prompt || tawaranManual)

  return (
    <>
      {tampilTawaran && (
        <div className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[1300] px-4 print:hidden md:bottom-6">
          <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-black/10 bg-white p-3 shadow-xl shadow-black/10">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand">
              {prompt ? <Download className="size-5" aria-hidden="true" /> : <Smartphone className="size-5" aria-hidden="true" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">{prompt ? 'Pasang aplikasi' : 'Simpan ke Layar Utama'}</p>
              <p className="text-xs text-neutral-500">{prompt ? 'Buka lebih cepat dari layar utama.' : 'Agar seperti aplikasi biasa, cukup 3 langkah.'}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button className="!min-h-9 !px-4" onClick={prompt ? pasangPwa : bukaPanduan}>
                {prompt ? 'Pasang' : 'Cara pasang'}
              </Button>
              <button type="button" onClick={tundaTawaran} aria-label="Tutup tawaran pemasangan"
                className="grid size-9 place-items-center rounded-full text-neutral-500 hover:bg-black/5 hover:text-black">
                <X className="size-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {menunggu && (
        <div className="fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[1300] px-4 print:hidden md:bottom-6">
          <div role="status" aria-live="polite" className="mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-black/10 bg-white p-3 shadow-xl shadow-black/10">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand"><RefreshCw className="size-5" aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-tight">Versi baru tersedia</p>
              <p className="text-xs text-neutral-500">Muat ulang untuk memakai pembaruan aplikasi.</p>
            </div>
            <Button className="shrink-0 !min-h-9 !px-4" onClick={muatUlangPwa}>Muat ulang</Button>
          </div>
        </div>
      )}

      <PanduanPasang />
    </>
  )
}
