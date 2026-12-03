// DayBoard: one day, one row per person, hours across the top (6 AM–7 PM, wider when a job starts earlier or ends
// later). The hours always fit the width (bars are placed by %), and every row has the same height so the
// board can show people in pages instead of scrolling. Jobs are bars from start to end. Click a job, a name or an
// empty spot in a row.
'use client'

import { useState, type CSSProperties } from 'react'
import { cx } from '@/components/ui'
import type { Job, Person } from '@/components/jobs/jobTypes'
import { boardHours, endOn, jobsOf, leaveOf, mins, shortClock, tailsOf, type Sched } from './scheduleMath'
import { isNightShift } from '@/components/jobs/shifts'
import { dayOffWork } from '@/components/jobs/dayOff'
import { clashesOf } from './scheduleStatus'
import { PersonHeader } from './PersonHeader'
import { DayJobCard } from './DayJobCard'

export const DAY_ROW = 68 // px, every person's row
export const DAY_HEAD = 41 // px, the hours row
const NAME = 210 // px, the names column
const LEAVE = 20 // px, the "leave waiting for HR" strip at the top of a row

type Props = {
  S: Sched; people: Person[]; total: number; date: string; today: string; now: number
  onOpenJob: (job: Job) => void; onOpenPerson: (p: Person) => void; onNew?: (p: Person, time: string) => void // none = read-only
}

export function DayBoard({ S, people, total, date, today, now, onOpenJob, onOpenPerson, onNew }: Props) {
  const [hover, setHover] = useState<string | null>(null)
  const { start, end } = boardHours(S, date)
  const hours = end - start
  const pct = (m: number) => ((m - start * 60) / (hours * 60)) * 100

  if (!people.length) return <p className="p-8 text-center text-small text-ink-2">No one matches. Clear the search or the filter.</p>

  function rowClick(e: React.MouseEvent<HTMLDivElement>, p: Person) {
    if (!onNew || e.target !== e.currentTarget) return
    const r = e.currentTarget.getBoundingClientRect()
    const m = start * 60 + Math.floor(((e.clientX - r.left) / r.width) * hours * 2) * 30
    onNew(p, `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  }

  return (
    <div className="grid w-full" style={{ gridTemplateColumns: `${NAME}px minmax(0, 1fr)`, gridTemplateRows: `${DAY_HEAD}px`, gridAutoRows: DAY_ROW }}>
      {/* Hours across the top */}
      <div className="flex items-center border-b border-r border-line bg-surface-soft px-3 text-caption text-ink-2">{total} technicians</div>
      <div className="flex border-b border-line bg-surface-soft">
        {Array.from({ length: hours }, (_, i) => (
          <span key={i} className="min-w-0 flex-1 truncate border-l border-line px-1.5 py-2 text-caption tabular-nums text-ink-2">{shortClock(`${start + i}:00`)}m</span>
        ))}
      </div>

      {people.map((p) => {
        const leave = leaveOf(S, p.id, date), away = !!leave && !leave.pending
        const js = jobsOf(S, p.id, date).filter((j) => j.work_type !== 'in_house'), clash = clashesOf(S, p.id, date)
        const tails = tailsOf(S, p.id, date).filter((j) => j.work_type !== 'in_house')
        const lanes = laneOf(js), count = Math.max(1, ...[...lanes.values()].map((l) => l + 1))
        const top = leave?.pending ? LEAVE + 4 : 4, laneH = (DAY_ROW - top - 4) / count
        return [
          <PersonHeader key={`${p.id}-name`} S={S} person={p} date={date} today={today} now={now} onOpen={onOpenPerson} />,
          <div key={p.id} onClick={(e) => rowClick(e, p)} title={onNew && !away ? 'Click an empty spot to schedule a job' : undefined}
            className={cx('relative overflow-hidden border-b border-line', onNew && !away && 'cursor-copy', away && 'bg-surface-soft/60')} style={lines(hours)}>
            {leave && (
              <span className={cx('pointer-events-none absolute inset-x-1 top-1 flex items-center truncate rounded-chip border-l-[3px] px-2 text-micro font-medium',
                leave.pending ? 'border-l-warning bg-warning-soft text-warning' : 'border-l-ink-3 bg-surface-soft text-ink-2')} style={{ height: leave.pending ? LEAVE : DAY_ROW - 8 }}>
                {leave.type} leave{leave.pending ? ' · waiting for HR' : ''}
              </span>
            )}
            {js.map((j) => {
              const from = Math.max(start * 60, mins(j.start_time)), to = Math.min(end * 60, Math.max(endOn(j), from + 60))
              const multi = [isNightShift(j.start_time, j.end_time) ? 'Night shift' : null, dayOffWork(j, S.holidays),
                j.end_date > j.start_date ? `Day ${daysBetween(j.start_date, date) + 1} of ${daysBetween(j.start_date, j.end_date) + 1}` : null].filter(Boolean).join(' · ') || null
              return (
                <DayJobCard key={j.id} S={S} job={j} personId={p.id} personName={p.full_name} date={date} today={today} now={now} clashWith={clash.get(j.id)}
                  highlighted={hover === j.id && j.members.length > 1} onHover={setHover} onOpen={onOpenJob} dayOf={multi} compact={count > 1}
                  style={{ left: `calc(${pct(from)}% + 2px)`, width: `calc(${pct(to) - pct(from)}% - 4px)`, top: top + (lanes.get(j.id) ?? 0) * laneH, height: laneH - 2 }} />
              )
            })}
            {/* The early-morning part of last night's shift */}
            {tails.map((j) => (
              <DayJobCard key={`tail-${j.id}`} S={S} job={j} personId={p.id} personName={p.full_name} date={date} today={today} now={now}
                highlighted={false} onHover={setHover} onOpen={onOpenJob} dayOf="from last night" compact={count > 1}
                style={{ left: 2, width: `calc(${pct(mins(j.end_time))}% - 4px)`, top, height: laneH - 2 }} />
            ))}
            {date === today && now > start * 60 && now < end * 60 && (
              <div className="pointer-events-none absolute inset-y-0 z-[2] w-0.5 bg-danger" style={{ left: `${pct(now)}%` }} />
            )}
          </div>,
        ]
      })}
    </div>
  )
}

/** Lanes for bars that would cover each other (only a clash; the rules don't allow two jobs at once). Jobs come sorted by start. */
function laneOf(js: Job[]): Map<string, number> {
  const ends: number[] = [], out = new Map<string, number>()
  for (const j of js) {
    let lane = ends.findIndex((e) => e <= mins(j.start_time))
    if (lane < 0) lane = ends.length
    ends[lane] = Math.max(mins(j.end_time), mins(j.start_time) + 60)
    out.set(j.id, lane)
  }
  return out
}

// Hour and half-hour lines behind a row, in step with the hours across the top
const lines = (hours: number): CSSProperties => ({
  backgroundImage: 'linear-gradient(90deg, var(--tc-line) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--tc-line) 55%, transparent) 1px, transparent 1px)',
  backgroundSize: `calc(100% / ${hours}) 100%, calc(100% / ${hours * 2}) 100%`,
})
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)
