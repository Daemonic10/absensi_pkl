import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Circle, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { LocateFixed } from 'lucide-react'
import { ambilPosisi } from '../lib/haversine'
import { pesanGalat } from '../lib/galat'
import { Button, Field, inputCls } from './ui'

const pin = L.divIcon({
  className: '',
  html: '<div style="width:20px;height:20px;border-radius:50%;background:#FFC629;border:3px solid #111;box-shadow:0 0 0 2px #fff"></div>',
  iconSize: [20, 20],
  iconAnchor: [10, 10],
})

function Kontrol({ posisi, onPick }) {
  const map = useMap()
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) })
  useEffect(() => {
    if (posisi) map.setView(posisi, Math.max(map.getZoom(), 16))
  }, [posisi?.[0], posisi?.[1]])
  return null
}

/** value: { latitude, longitude, radius_meter } */
export default function MapPicker({ value, onChange }) {
  const [error, setError] = useState('')
  const [mencari, setMencari] = useState(false)
  const { latitude: lat, longitude: lng, radius_meter: radius } = value
  const latNum = Number(lat), lngNum = Number(lng)
  const ada = lat !== '' && lng !== '' && lat != null && lng != null && Number.isFinite(latNum) && Number.isFinite(lngNum)
  const posisi = ada ? [latNum, lngNum] : null
  const pilih = (a, b) => onChange((prev) => ({ ...prev, latitude: +a.toFixed(7), longitude: +b.toFixed(7) }))
  const set = (k) => (e) => {
    const val = e.target.value
    onChange((prev) => ({ ...prev, [k]: val }))
  }
  const pakaiLokasi = async () => {
    setMencari(true); setError('')
    try {
      const p = await ambilPosisi()
      pilih(p.lat, p.lng)
    } catch (e) {
      setError(pesanGalat(e?.message, 'Gagal membaca lokasi. Pastikan GPS aktif dan izin lokasi diberikan.', true))
    } finally {
      setMencari(false)
    }
  }

  return (
    <div className="space-y-3 tabular-nums">
      <div className="relative z-0 h-64 overflow-hidden rounded-3xl border border-black/10 sm:h-80">
        <MapContainer center={posisi || [-2.5, 118]} zoom={posisi ? 16 : 4} className="h-full w-full">
          <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <Kontrol posisi={posisi} onPick={pilih} />
          {posisi && (
            <>
              <Marker position={posisi} icon={pin} draggable
                eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); pilih(p.lat, p.lng) } }} />
              <Circle center={posisi} radius={Number(radius) || 0} pathOptions={{ color: '#111111', weight: 1.5, fillColor: '#FFC629', fillOpacity: 0.25 }} />
            </>
          )}
        </MapContainer>
      </div>
      <p className="text-xs text-neutral-500">Klik peta atau geser penanda untuk memilih titik.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Latitude"><input required type="number" step="any" min="-90" max="90" className={inputCls} value={lat ?? ''} onChange={set('latitude')} /></Field>
        <Field label="Longitude"><input required type="number" step="any" min="-180" max="180" className={inputCls} value={lng ?? ''} onChange={set('longitude')} /></Field>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Radius (m)"><input required type="number" min="10" className={inputCls} value={radius} onChange={set('radius_meter')} /></Field>
        </div>
      </div>
      <Button variant="secondary" className="w-full sm:w-auto" loading={mencari} onClick={pakaiLokasi}>
        <LocateFixed className="size-4" />Pakai lokasi saya
      </Button>
      {error && <p className="rounded-xl bg-black px-3 py-2 text-xs font-medium text-white">{error}</p>}
    </div>
  )
}