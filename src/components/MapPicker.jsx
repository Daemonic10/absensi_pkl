import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Circle, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { LocateFixed } from 'lucide-react'
import { ambilPosisi } from '../lib/haversine'
import { Button, Field, inputCls } from './ui'

const pin = L.divIcon({
  className: '',
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#0f766e;border:3px solid #fff;box-shadow:0 0 6px #0006"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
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
  const { latitude: lat, longitude: lng, radius_meter: radius } = value
  const ada = lat !== '' && lng !== '' && lat != null && lng != null
  const posisi = ada ? [Number(lat), Number(lng)] : null
  const pilih = (a, b) => onChange({ ...value, latitude: +a.toFixed(7), longitude: +b.toFixed(7) })
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value })

  return (
    <div className="space-y-2">
      <div className="relative z-0 h-64 overflow-hidden rounded-lg border border-slate-300">
        <MapContainer center={posisi || [-2.5, 118]} zoom={posisi ? 16 : 4} className="h-full w-full">
          <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <Kontrol posisi={posisi} onPick={pilih} />
          {posisi && (
            <>
              <Marker position={posisi} icon={pin} draggable
                eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); pilih(p.lat, p.lng) } }} />
              <Circle center={posisi} radius={Number(radius) || 0} pathOptions={{ color: '#0f766e' }} />
            </>
          )}
        </MapContainer>
      </div>
      <p className="text-xs text-slate-500">Klik peta atau geser penanda untuk memilih titik.</p>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Latitude"><input required type="number" step="any" min="-90" max="90" className={inputCls} value={lat ?? ''} onChange={set('latitude')} /></Field>
        <Field label="Longitude"><input required type="number" step="any" min="-180" max="180" className={inputCls} value={lng ?? ''} onChange={set('longitude')} /></Field>
        <Field label="Radius (m)"><input required type="number" min="10" className={inputCls} value={radius} onChange={set('radius_meter')} /></Field>
      </div>
      <Button variant="secondary" onClick={() => ambilPosisi().then((p) => pilih(p.lat, p.lng), (e) => setError(e.message))}>
        <LocateFixed className="size-4" />Pakai lokasi saya
      </Button>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
