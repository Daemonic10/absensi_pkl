import { Component } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'

/** Penangkap error render/lazy chunk agar aplikasi tidak menampilkan layar putih. */
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Kesalahan tampilan aplikasi:', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="grid min-h-dvh place-items-center bg-neutral-100 p-4 text-neutral-900">
        <div role="alert" className="w-full max-w-md space-y-4 rounded-3xl border border-black/10 bg-white p-6 shadow-sm">
          <TriangleAlert className="size-10 text-amber-600" aria-hidden="true" />
          <div className="space-y-2">
            <h1 className="text-lg font-semibold tracking-tight">Terjadi kesalahan pada tampilan aplikasi</h1>
            <p className="text-sm text-neutral-600">
              Data Anda tetap tersimpan di server. Muat ulang halaman untuk melanjutkan.
            </p>
          </div>
          {import.meta.env.DEV && (
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-2xl bg-neutral-100 p-3 text-xs text-neutral-700">
              {String(this.state.error?.message || this.state.error)}
            </pre>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-black bg-black px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Muat ulang halaman
          </button>
        </div>
      </div>
    )
  }
}
