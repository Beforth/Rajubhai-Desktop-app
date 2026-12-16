import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Loader2, Search } from 'lucide-react'

export interface LatLng {
  lat: number
  lng: number
}

interface Props {
  value: LatLng | null
  /** Where to centre the map when there is no pin yet. */
  fallback: LatLng
  /** Text to look up when the user presses search with an empty box. */
  initialQuery?: string
  onChange: (pin: LatLng, label?: string) => void
}

interface Hit {
  lat: string
  lon: string
  display_name: string
}

const PIN_ICON = L.divIcon({
  className: '',
  html: '<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;background:#e11d2e;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4);transform:rotate(-45deg)"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 22],
})

/**
 * A draggable map pin (OpenStreetMap tiles) with address lookup (Nominatim).
 * Click the map or drag the pin to set the exact drop point.
 */
export function MapPinPicker({ value, fallback, initialQuery = '', onChange }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const onChangeRef = useRef(onChange)
  const [query, setQuery] = useState(initialQuery)
  const [hits, setHits] = useState<Hit[]>([])
  const [searching, setSearching] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    if (!host.current || map.current) return
    const start = value ?? fallback
    const instance = L.map(host.current).setView([start.lat, start.lng], value ? 17 : 14)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(instance)
    const place = (pin: LatLng) => {
      if (marker.current) {
        marker.current.setLatLng([pin.lat, pin.lng])
        return
      }
      const created = L.marker([pin.lat, pin.lng], { draggable: true, icon: PIN_ICON }).addTo(instance)
      created.on('dragend', () => {
        const at = created.getLatLng()
        onChangeRef.current({ lat: at.lat, lng: at.lng })
      })
      marker.current = created
    }
    if (value) place(value)
    instance.on('click', (event: L.LeafletMouseEvent) => {
      place({ lat: event.latlng.lat, lng: event.latlng.lng })
      onChangeRef.current({ lat: event.latlng.lat, lng: event.latlng.lng })
    })
    map.current = instance
    return () => {
      instance.remove()
      map.current = null
      marker.current = null
    }
    // The map is created once; later pin changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep the marker in step when the pin is changed from outside (a search hit).
  useEffect(() => {
    const instance = map.current
    if (!instance || !value) return
    if (marker.current) marker.current.setLatLng([value.lat, value.lng])
    else {
      const created = L.marker([value.lat, value.lng], { draggable: true, icon: PIN_ICON }).addTo(instance)
      created.on('dragend', () => {
        const at = created.getLatLng()
        onChangeRef.current({ lat: at.lat, lng: at.lng })
      })
      marker.current = created
    }
    instance.setView([value.lat, value.lng], Math.max(instance.getZoom(), 16))
  }, [value])

  async function search() {
    const text = query.trim()
    if (!text) return
    setSearching(true)
    setMessage('')
    setHits([])
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&q=${encodeURIComponent(text)}`,
        { headers: { Accept: 'application/json' } },
      )
      const rows = (await response.json()) as Hit[]
      setHits(rows)
      if (rows.length === 0) setMessage('No place found. Try a shorter address, or click the map.')
    } catch {
      setMessage('Address lookup is not available. Click the map to place the pin.')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              void search()
            }
          }}
          placeholder="Search the address, e.g. Panchavati Nashik"
          className="h-9 min-w-0 flex-1 rounded-md border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={() => void search()}
          disabled={searching}
          aria-label="Search address"
          data-tooltip="Search address"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line bg-card text-ink hover:bg-page disabled:opacity-60"
        >
          {searching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}
        </button>
      </div>
      {hits.length > 0 && (
        <ul className="max-h-36 divide-y divide-line overflow-y-auto rounded-md border border-line bg-card text-sm">
          {hits.map((hit) => (
            <li key={`${hit.lat}-${hit.lon}`}>
              <button
                type="button"
                onClick={() => {
                  setHits([])
                  onChange({ lat: Number(hit.lat), lng: Number(hit.lon) }, hit.display_name)
                }}
                className="block w-full cursor-pointer px-3 py-2 text-left text-ink hover:bg-page"
              >
                {hit.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {message && <p className="text-xs text-muted">{message}</p>}
      <div ref={host} className="h-64 w-full overflow-hidden rounded-lg border border-line" />
      <p className="text-xs text-muted">Click the map or drag the pin to set the exact drop point.</p>
    </div>
  )
}
