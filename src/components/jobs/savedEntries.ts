// savedEntries: job sites and helper names the Coordinator used in the last 30 days (saved when a job is saved, by
// app/actions/jobs.ts; unused ones are deleted nightly). The job form offers them so nobody types them again.
'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export type SavedSite = { id: string; name: string; address: string; site_lat: number; site_lon: number }

export function useSavedEntries(open: boolean) {
  const supabase = useMemo(() => createClient(), [])
  const [sites, setSites] = useState<SavedSite[]>([])
  const [helpers, setHelpers] = useState<string[]>([])
  useEffect(() => {
    if (!open) return
    const since = new Date(Date.now() - 30 * 86400000).toISOString()
    supabase.from('saved_entries').select('id, kind, name, address, site_lat, site_lon').gte('last_used_at', since)
      .order('last_used_at', { ascending: false })
      .then(({ data }) => {
        const rows = data ?? []
        setSites(rows.filter((r) => r.kind === 'site').map((r) => ({ id: r.id, name: r.name, address: r.address ?? '', site_lat: r.site_lat ?? 0, site_lon: r.site_lon ?? 0 })))
        setHelpers(rows.filter((r) => r.kind === 'helper').map((r) => r.name))
      })
  }, [supabase, open])
  return { sites, helpers }
}
