// JobSiteFields: the "where" part of the job form: client, address search, the pin on the map and the
// time-in circle the crew must be inside. Uses the admin's address search (/api/geocode) and pin map. Pasting
// coordinates (e.g. from Google Maps) moves the pin there, and the box then asks for the real address of that spot (the
// phone shows it instead of the numbers). ▼ lists the sites used in the last 30 days (the panel, 3 Dec 2026).
'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { ChevronDown, Crosshair, MapPin, Maximize2, Search, X } from 'lucide-react'
import { Button, Field, IconButton, Input, Modal, Select, Skeleton } from '@/components/ui'
import { parseCoords } from './coords'
import { SCOPES, type Scope } from './jobTypes'
import type { SavedSite } from './savedEntries'

const GeofenceMap = dynamic(() => import('@/components/dashboard/GeofenceMap'), {
  ssr: false,
  loading: () => <Skeleton className="h-56 w-full rounded-control" />,
})

export type SiteValue = { client_name: string; scope: Scope | ''; address: string; site_lat: number; site_lon: number; site_radius_m: number }
type Found = { place_id?: string | number; display_name: string; lat: string; lon: string }

type Props = { value: SiteValue; onChange: (patch: Partial<SiteValue>) => void; pinned: boolean; saved: SavedSite[] }

export function JobSiteFields({ value, onChange, pinned, saved }: Props) {
  const [found, setFound] = useState<Found[]>([])
  const [spot, setSpot] = useState<string | null>(null) // the coordinates the pin came from; the box then wants the real address
  const [list, setList] = useState(false) // the saved sites list
  // An older job saved with coordinates as its address opens asking for the real address, with the pin where it was
  const oldCoords = !spot && parseCoords(value.address) ? value.address.trim() : null
  const shownSpot = spot ?? oldCoords
  const pinAt = (text: string, c: [number, number]) => { setFound([]); setSpot(text.trim()); onChange({ address: '', site_lat: c[0], site_lon: c[1] }) }
  const [big, setBig] = useState(false) // the large map window
  const map = (
    <GeofenceMap lat={value.site_lat} lon={value.site_lon} radius={value.site_radius_m}
      onPositionChange={([lat, lon]) => onChange({ site_lat: lat, site_lon: lon })} />
  )

  async function search(q: string) {
    if (oldCoords) setSpot(oldCoords) // keep the chip once they start typing the real address
    onChange({ address: q })
    if (spot || oldCoords || q.trim().length < 3 || parseCoords(q)) return setFound([]) // coordinates aren't searched (Enter pins them); nor the real address of a pinned spot
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`)
      const data = await res.json()
      setFound(Array.isArray(data) ? data.slice(0, 6) : [])
    } catch {
      setFound([])
    }
  }

  return (
    <div className="flex flex-col gap-stack">
      <div className="grid grid-cols-1 gap-stack sm:grid-cols-2">
        <Field label="Client" htmlFor="job-client" required hint="Building / tenant, e.g. Insular / Technocycle">
          <Input id="job-client" value={value.client_name} onChange={(e) => onChange({ client_name: e.target.value })} placeholder="Insular / Technocycle" />
        </Field>
        <Field label="Scope of work" htmlFor="job-scope" required>
          <Select id="job-scope" value={value.scope} onChange={(e) => onChange({ scope: e.target.value as Scope })} options={SCOPES} placeholder="Pick one" />
        </Field>
      </div>

      {shownSpot && (
        <p className="-mb-2 flex items-center gap-2 text-small text-ink-2">
          <span className="flex items-center gap-1.5 rounded-pill bg-info-soft py-1 pr-1 pl-3 font-medium text-info">
            <Crosshair className="size-3.5" aria-hidden />Pinned at {shownSpot}
            <button type="button" onClick={() => { setSpot(null); if (oldCoords) onChange({ address: '' }) }} aria-label="Search an address instead" className="cursor-pointer rounded-pill p-1 hover:bg-surface"><X className="size-3.5" aria-hidden /></button>
          </span>
        </p>
      )}
      <Field label={shownSpot ? "What's the real address of this spot?" : 'Address'} htmlFor="job-address" required
        hint={shownSpot ? 'The crew sees this on their phone instead of the coordinates. The pin stays where the coordinates put it.'
          : "Can't find it? Type the full address, search a nearby landmark or barangay to move the map, then click the exact spot. Or paste coordinates (14.3439, 121.0617 · 14.334444° N, 121.029167° E · 14°20′04″N 121°01′45″E) and the pin moves; typed ones move it when you press Enter."}>
        <div className="relative flex gap-2">
          {saved.length > 0 && (
            <Button variant="secondary" icon={ChevronDown} aria-expanded={list} onClick={() => { setFound([]); setList(!list) }} title="Sites used in the last 30 days">Saved</Button>
          )}
          <Input id="job-address" icon={shownSpot ? MapPin : Search} value={oldCoords ? '' : value.address} onChange={(e) => search(e.target.value)}
            // Pasted coordinates (e.g. from Google Maps) move the pin; only on paste, so typing is never affected
            onPaste={(e) => {
              const text = e.clipboardData.getData('text')
              const c = parseCoords(text)
              if (c) {
                e.preventDefault()
                pinAt(text, c)
              }
            }}
            // Enter on typed coordinates moves the pin (and never submits the form)
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const c = parseCoords(value.address)
                if (c) {
                  e.preventDefault()
                  pinAt(value.address, c)
                }
              }
            }}
            placeholder={shownSpot ? 'Blk 5 Lot 2, Pacita Complex, San Pedro, Laguna' : 'Search an address or building'} autoComplete="off" />
          {list && (
            <ul className="absolute top-full right-0 left-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-control bg-surface p-1 shadow-raised">
              {saved.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => { setList(false); setSpot(null); onChange({ client_name: s.name, address: s.address, site_lat: s.site_lat, site_lon: s.site_lon }) }}
                    className="flex w-full cursor-pointer flex-col rounded-chip px-3 py-2 text-left hover:bg-surface-soft">
                    <b className="text-small font-semibold text-ink">{s.name}</b>
                    <span className="truncate text-caption text-ink-2">{s.address}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {found.length > 0 && (
            <ul className="absolute top-full right-0 left-0 z-30 mt-1 max-h-52 overflow-y-auto rounded-control bg-surface p-1 shadow-raised">
              {found.map((r, i) => (
                <li key={`${r.place_id ?? i}-${i}`}>
                  <button type="button"
                    onClick={() => { onChange({ address: r.display_name, site_lat: parseFloat(r.lat), site_lon: parseFloat(r.lon) }); setFound([]) }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-chip px-3 py-2 text-left text-small text-ink hover:bg-surface-soft">
                    <MapPin className="size-3.5 shrink-0 text-ink-3" aria-hidden />
                    <span className="truncate">{r.display_name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Field>

      <div className="flex flex-col gap-2">
        <div className="relative h-56 overflow-hidden rounded-control">
          {!big && map}
          <IconButton icon={Maximize2} label="Bigger map" variant="secondary" size="sm"
            onClick={() => setBig(true)} className="absolute top-2 right-2 z-10 shadow-raised" />
        </div>
        <Modal isOpen={big} onClose={() => setBig(false)} title="Place the pin" maxWidth="5xl" contentHeight="h-[90vh]"
          subtitle="Click the exact spot or drag the pin. The circle is where the crew can time in."
          footer={<Button variant="primary" onClick={() => setBig(false)}>Done</Button>}>
          <div className="relative h-full min-h-80 overflow-hidden rounded-control">{map}</div>
        </Modal>
        {!pinned && <p className="text-caption text-warning">Search the address or click the map to place the pin.</p>}
        <label className="flex items-center gap-3 text-small text-ink-2" htmlFor="job-radius">
          <span className="shrink-0">Time-in circle</span>
          <input id="job-radius" type="range" min={50} max={1000} step={25} value={value.site_radius_m}
            onChange={(e) => onChange({ site_radius_m: Number(e.target.value) })} className="w-full cursor-pointer accent-[var(--tc-action)]" />
          <span className="w-16 shrink-0 text-right font-medium text-ink tabular-nums">{value.site_radius_m} m</span>
        </label>
      </div>
    </div>
  )
}
