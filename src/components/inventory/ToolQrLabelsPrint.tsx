// ToolQrLabelsPrint: printable sheet of QR labels for every active unit of one tool.
'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Printer, QrCode } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { createClient } from '@/lib/supabase/client'
import { Button, EmptyState, SkeletonText } from '@/components/ui'

type LabelUnit = { id: string; tag: string; status: string }
type LoadedLabels = {
  toolId: string
  toolName: string | null
  category: string | null
  units: LabelUnit[]
  error: string | null
}

/** Renders printable QR label cards for all non-retired/non-lost units of a tool. */
export function ToolQrLabelsPrint({ toolId }: { toolId?: string }) {
  const supabase = useMemo(() => createClient(), [])
  const [loaded, setLoaded] = useState<LoadedLabels | null>(null)

  useEffect(() => {
    if (!toolId) return
    let cancelled = false

    Promise.all([
      supabase.from('tools').select('id, name, category').eq('id', toolId).maybeSingle(),
      supabase
        .from('tool_units')
        .select('id, tag, status')
        .eq('tool_id', toolId)
        .in('status', ['available', 'lent', 'needs_check'])
        .order('tag'),
    ]).then(([toolRes, unitRes]) => {
      if (cancelled) return
      if (toolRes.error || unitRes.error) {
        setLoaded({
          toolId,
          toolName: null,
          category: null,
          units: [],
          error: toolRes.error?.message ?? unitRes.error?.message ?? "Couldn't load tool labels.",
        })
        return
      }
      setLoaded({
        toolId,
        toolName: toolRes.data?.name ?? null,
        category: toolRes.data?.category ?? null,
        units: (unitRes.data ?? []) as LabelUnit[],
        error: null,
      })
    })

    return () => {
      cancelled = true
    }
  }, [supabase, toolId])

  if (!toolId) {
    return (
      <div className="p-6">
        <EmptyState icon={QrCode} title="No tool selected" description="Open a tool's IDs in Inventory and click Print QR labels." />
      </div>
    )
  }

  const loading = loaded?.toolId !== toolId

  return (
    <div className="flex h-full flex-col overflow-y-auto p-6 print:h-auto print:overflow-visible print:p-4">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4 print:hidden">
        <div>
          <h1 className="text-heading font-semibold text-ink">
            {loading ? 'Loading labels…' : loaded.toolName ? `${loaded.toolName} · QR labels` : 'QR labels'}
          </h1>
          <p className="text-small text-ink-2">
            {loading
              ? 'Getting tool IDs…'
              : `${loaded.units.length} label${loaded.units.length === 1 ? '' : 's'}${loaded.category ? ` · ${loaded.category}` : ''}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/coordinator/inventory">
            <Button variant="ghost" icon={ArrowLeft}>Back to Inventory</Button>
          </Link>
          <Button variant="primary" icon={Printer} disabled={loading || loaded.units.length === 0} onClick={() => window.print()}>
            Print labels
          </Button>
        </div>
      </div>

      {loading ? (
        <SkeletonText lines={4} />
      ) : loaded.error ? (
        <p className="text-small text-danger">{loaded.error}</p>
      ) : loaded.units.length === 0 ? (
        <EmptyState icon={QrCode} title="No labels to print" description="This tool has no active unit IDs." />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 print:grid-cols-3 print:gap-4">
          {loaded.units.map((u) => (
            <div
              key={u.id}
              className="flex break-inside-avoid flex-col items-center gap-2 rounded-card border border-line bg-surface p-4 text-center"
            >
              <QRCodeSVG value={u.tag} size={112} level="M" />
              <span className="font-mono text-small font-semibold text-ink">{u.tag}</span>
              <span className="line-clamp-2 text-caption text-ink-2">{loaded.toolName}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
