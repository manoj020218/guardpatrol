import { useEffect, useRef } from 'react'
import L from 'leaflet'

export type MapPin = { lat: number; lng: number; label: string; tone: 'ok' | 'warn' | 'bad' | 'info' | 'idle' | 'brand'; radius?: number; number?: number }

const COLOR = { ok: '#16A34A', warn: '#D97706', bad: '#DC2626', info: '#2563EB', idle: '#64748B', brand: '#16233F' }

/**
 * OpenStreetMap (Leaflet) map — same component in admin, supervisor and client screens.
 * Geofence = dashed circle; checkpoints = numbered pins with their own radius ring.
 */
export function MapView({ center, zoom = 17, fence, pins = [], height = 320, path, onPick }: {
  center: [number, number]; zoom?: number; fence?: number; pins?: MapPin[]; height?: number; path?: Array<[number, number]>
  /** Site editor: click on the map to move the site centre. */
  onPick?: (lat: number, lng: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const pick = useRef(onPick)
  pick.current = onPick
  useEffect(() => {
    if (!ref.current) return
    const map = L.map(ref.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView(center, zoom)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map)
    if (fence) L.circle(center, { radius: fence, color: '#16233F', weight: 2, dashArray: '6 6', fillColor: '#16233F', fillOpacity: 0.06 }).addTo(map)
    if (path && path.length > 1) L.polyline(path, { color: '#F5A623', weight: 3, dashArray: '2 8', lineCap: 'round' }).addTo(map)
    if (onPick) {
      L.circleMarker(center, { radius: 6, color: '#fff', weight: 2, fillColor: '#F5A623', fillOpacity: 1 }).addTo(map)
      map.on('click', (e: L.LeafletMouseEvent) => pick.current?.(e.latlng.lat, e.latlng.lng))
      ref.current.style.cursor = 'crosshair'
    }
    for (const p of pins) {
      const color = COLOR[p.tone]
      if (p.radius) L.circle([p.lat, p.lng], { radius: p.radius, color, weight: 1, fillOpacity: 0.12 }).addTo(map)
      const html = `<div style="background:${color};color:#fff;border:2px solid #fff;border-radius:999px;width:26px;height:26px;display:grid;place-items:center;font:700 12px Inter,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.35)">${p.number ?? ''}</div>`
      L.marker([p.lat, p.lng], { icon: L.divIcon({ html, className: '', iconSize: [26, 26], iconAnchor: [13, 13] }) }).bindTooltip(p.label).addTo(map)
    }
    return () => {
      map.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center[0], center[1], zoom, fence, pins, path, Boolean(onPick)])
  return <div className="z-0 w-full overflow-hidden rounded-2xl border border-line" ref={ref} style={{ height }} />
}
