// JobChecksList: what the database's save checks found for the people and vehicle picked. Red rows block
// saving (on leave or leave waiting for HR, already booked, vehicle busy); yellow rows are warnings (no phone yet,
// rest day after a night shift). Leave waiting for HR has "Ask HR to decide" (the panel, 3 Dec 2026).
// On a VIP job, "already booked" is yellow: saving moves that person here.
'use client'

import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, Send, XCircle } from 'lucide-react'
import { Button, useToast } from '@/components/ui'
import { askHrAboutLeave } from '@/app/actions/askHr'
import { blocks, type SaveCheck } from './jobTypes'

type Props = { checks: SaveCheck[] | null; checking: boolean; extra: string[]; vip?: boolean; days: { from: string; to: string } }

export function JobChecksList({ checks, checking, extra, vip = false, days }: Props) {
  const toast = useToast()
  const [asked, setAsked] = useState<Set<string>>(new Set())
  const [asking, setAsking] = useState<string | null>(null)
  async function ask(personId: string) {
    setAsking(personId)
    const r = await askHrAboutLeave(personId, days.from, days.to)
    setAsking(null)
    if (!r.ok) return toast.error(r.error)
    setAsked(new Set([...asked, personId]))
    toast.success('HR was asked. Your bell tells you when they decide.')
  }
  if (checking) {
    return <p className="flex items-center gap-2 text-small text-ink-3"><Loader2 className="size-4 animate-spin" aria-hidden /> Checking the crew…</p>
  }
  const rows = [...(checks ?? []).map((c) => (c.blocking && !blocks(c, vip) ? { ...c, blocking: false, detail: `${c.detail} Saving this VIP job moves them here.` } : c)), ...extra.map((detail) => ({ blocking: false, detail, kind: 'form', person_id: null, vehicle_id: null }))]
  if (checks && rows.length === 0) {
    return <p className="flex items-center gap-2 text-small text-success"><CheckCircle2 className="size-4" aria-hidden /> No clashes. Everyone is free.</p>
  }
  return (
    <ul className="flex flex-col gap-2" aria-live="polite">
      {rows.sort((a, b) => Number(b.blocking) - Number(a.blocking)).map((c, i) => (
        <li key={i} className={`flex items-start gap-2 rounded-control px-3 py-2 text-small ${c.blocking ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'}`}>
          {c.blocking ? <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span className="flex-1">{c.detail}</span>
          {c.kind === 'pending_leave' && c.person_id && (asked.has(c.person_id)
            ? <span className="shrink-0 text-caption font-medium">HR asked</span>
            : <Button size="sm" variant="secondary" icon={Send} loading={asking === c.person_id} onClick={() => ask(c.person_id!)}>Ask HR to decide</Button>)}
        </li>
      ))}
    </ul>
  )
}
