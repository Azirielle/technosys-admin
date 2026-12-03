// NeedsYou: every open problem in plain words, grouped Today / Coming up / Past days (each dated), with the next step
// as a button: call the person, replace someone or change the lead (opens the job form), pick an acting lead on the
// Today board, or open a job to mark it done. It doesn't depend on the day shown: a problem stays until it's fixed
// (the panel, 3 Dec 2026). Red first. HR's read-only view shows only "Call" and "Open job".
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Copy, Phone } from 'lucide-react'
import { cx, useToast } from '@/components/ui'
import type { Job } from '@/components/jobs/jobTypes'
import type { Sched } from './scheduleMath'
import { NEEDS_YOU_EVENT, openNeeds, type DatedNeed, type NeedAction } from './scheduleStatus'
import { PanelSection } from './PanelSection'

type Props = { S: Sched; today: string; now: number; readOnly: boolean; onOpenJob: (job: Job) => void; onEditJob: (job: Job) => void; onPickDay: (d: string) => void }

const BTN = 'inline-flex items-center gap-1 rounded-pill bg-surface px-2.5 py-1 text-micro font-semibold text-ink ring-1 ring-inset ring-line-strong hover:bg-surface-hover'

const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const byTone = (a: DatedNeed, b: DatedNeed) => Number(b.tone === 'danger') - Number(a.tone === 'danger')

export function NeedsYou({ S, today, now, readOnly, onOpenJob, onEditJob, onPickDay }: Props) {
  const toast = useToast()
  const [allPast, setAllPast] = useState(false)
  const groups = openNeeds(S, today, now)
  const all = [...groups.today, ...groups.upcoming, ...groups.past]
  useEffect(() => { window.dispatchEvent(new CustomEvent(NEEDS_YOU_EVENT, { detail: all.length })) }, [all.length])
  if (!all.length) return null

  function action(a: NeedAction, i: number) {
    // Call opens the PC's dialer (if any); the number is shown and can be copied to dial on a phone
    if (a.kind === 'call') return (
      <span key={i} className="inline-flex items-center gap-1">
        <a href={`tel:${a.phone}`} className={BTN}><Phone className="size-3" aria-hidden />{a.label} · {a.phone}</a>
        <button type="button" className={BTN} aria-label={`Copy ${a.phone}`} title="Copy number"
          onClick={() => navigator.clipboard.writeText(a.phone).then(() => toast.success('Number copied'), () => toast.error("Couldn't copy"))}>
          <Copy className="size-3" aria-hidden />
        </button>
      </span>
    )
    if (a.kind === 'today') return readOnly ? null : <Link key={i} href="/coordinator/today" className={BTN}>{a.label}</Link>
    if (readOnly) return <button key={i} type="button" className={BTN} onClick={() => onOpenJob(a.job)}>Open job</button>
    return <button key={i} type="button" className={BTN} onClick={() => (a.kind === 'edit' ? onEditJob(a.job) : onOpenJob(a.job))}>{a.label}</button>
  }

  const item = (n: DatedNeed) => (
    <div key={n.key} className={cx('flex flex-col gap-2 rounded-chip px-2.5 py-2 text-caption', n.tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning')}>
      {n.date !== today && <button type="button" onClick={() => onPickDay(n.date)} className="self-start text-micro font-semibold underline-offset-2 hover:underline">{dayLabel(n.date)}</button>}
      <p>{n.text}</p>
      {n.actions.length > 0 && <div className="flex flex-wrap gap-1.5">{n.actions.map(action)}</div>}
    </div>
  )
  // Past days can pile up: the 2 most recent, the rest behind "Show N more" so the panel stays short
  const group = (title: string, ns: DatedNeed[], fold = false) => ns.length > 0 && (
    <div className="flex flex-col gap-1.5">
      <p className="text-micro font-semibold tracking-wide text-ink-3 uppercase">{title} · {ns.length}</p>
      {ns.sort(byTone).slice(0, fold && !allPast ? 2 : undefined).map(item)}
      {fold && ns.length > 2 && (
        <button type="button" onClick={() => setAllPast(!allPast)} className="self-start text-caption font-medium text-ink-2 hover:text-ink">
          {allPast ? 'Show fewer' : `Show ${ns.length - 2} more`}
        </button>
      )}
    </div>
  )

  return (
    <PanelSection title="Needs you" count={all.length} countTone={all.some((n) => n.tone === 'danger') ? 'danger' : undefined}>
      {group('Today', groups.today)}
      {group('Coming up', groups.upcoming)}
      {group('Past days', groups.past, true)}
    </PanelSection>
  )
}
