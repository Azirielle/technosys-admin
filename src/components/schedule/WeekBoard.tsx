// WeekBoard: one row per person, Monday to Sunday. Multi-day jobs stretch across their days, leave is shaded,
// and each day header shows how many are free; click a header to show only the people free that day.
// Click an empty cell to schedule that person on that day, a job to open it. Fits the width; every row has the
// same height so the board shows people in pages instead of scrolling.
'use client'

import type { CSSProperties } from 'react'
import { Moon, Star } from 'lucide-react'
import { dayOffName, dayOffWork } from '@/components/jobs/dayOff'
import { isNightShift } from '@/components/jobs/shifts'
import { Avatar, cx, initialsOf } from '@/components/ui'
import type { Job, Person } from '@/components/jobs/jobTypes'
import { addDays, atRisk, checksOf, dayNumber, isFree, jobsOf, leaveOf, roleOn, clock12, weekdayShort, type Sched } from './scheduleMath'
import { JOB_TONE, VIP_TONE } from './scheduleStyles'
import { VipTag } from '@/components/jobs/VipTag'
import { WorkTypeBadge } from '@/components/jobs/WorkTypeBadge'

export const WEEK_ROW = 68 // px, every person's row
export const WEEK_HEAD = 64 // px, the days row

type Props = {
  S: Sched; people: Person[]; total: number; monday: string; date: string; today: string; now: number; freeOn: string | null
  onToggleFree: (d: string) => void; onOpenJob: (job: Job) => void; onOpenPerson: (p: Person) => void; onNew?: (p: Person, day: string) => void // none = read-only
}

export function WeekBoard({ S, people, total, monday, date, today, now, freeOn, onToggleFree, onOpenJob, onOpenPerson, onNew }: Props) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const all = S.people.length
  const grid: CSSProperties = { gridTemplateColumns: '184px repeat(7, minmax(0, 1fr))', gridTemplateRows: `${WEEK_HEAD}px`, gridAutoRows: WEEK_ROW }

  return (
    <div className="grid w-full" style={grid}>
      <div className="sticky left-0 top-0 z-30 border-b border-line bg-surface-soft px-3 py-2 text-caption text-ink-2">{total} technicians</div>
      {days.map((d) => {
        const free = S.people.filter((p) => isFree(S, p.id, d)).length
        return (
          <button key={d} type="button" onClick={() => onToggleFree(d)} aria-pressed={freeOn === d} title={`Show only the people free on ${weekdayShort(d)} ${dayNumber(d)}`}
            className={cx('sticky top-0 z-20 border-b border-l border-line px-2.5 py-2 text-left hover:bg-surface-hover',
              freeOn === d ? 'bg-info-soft shadow-[inset_0_-2px_0_var(--tc-info)]' : 'bg-surface-soft')}>
            <b className={cx('block truncate text-small', dayOffName(d, S.holidays) ? 'text-danger' : d === today ? 'text-info' : 'text-ink', d === date && 'underline')}
              title={dayOffName(d, S.holidays) ?? undefined}>{weekdayShort(d)} {dayNumber(d)}{d === today ? ' · today' : S.holidays.get(d) ? ` · ${S.holidays.get(d)!.name}` : ''}</b>
            <span className={cx('text-caption font-semibold', free ? 'text-success' : 'text-danger')}>{free} of {all} free</span>
            <span className="mt-1 block h-1 overflow-hidden rounded-pill bg-line-strong"><span className="block h-full bg-success" style={{ width: `${all ? (free / all) * 100 : 0}%` }} /></span>
          </button>
        )
      })}

      {people.length === 0 && <p className="col-span-8 p-8 text-center text-small text-ink-2">No one matches. Clear the search or the filter.</p>}
      {people.map((p) => {
        const booked = days.filter((d) => jobsOf(S, p.id, d).length).length
        const cells = []
        for (const d of days) {
          const js = jobsOf(S, p.id, d).filter((j) => j.work_type !== 'in_house'), starts = js.filter((j) => j.start_date === d || d === monday)
          if (js.length && !starts.length) continue // drawn by a job that started on an earlier day of this week
          const span = Math.max(1, ...starts.map((j) => daysBetween(d, j.end_date < days[6] ? j.end_date : days[6]) + 1))
          const l = leaveOf(S, p.id, d), empty = !!onNew && !js.length && !(l && !l.pending)
          cells.push(
            <div key={d} onClick={empty ? () => onNew!(p, d) : undefined} style={{ gridColumn: `span ${span}` }}
              className={cx('relative flex min-w-0 flex-col gap-0.5 overflow-hidden border-b border-l border-line p-1', d === today && 'bg-info-soft/40',
                freeOn && d !== freeOn && 'opacity-40', empty && 'group cursor-pointer hover:bg-surface-hover')}>
              {l && <span className={cx('truncate rounded-chip px-1.5 py-0.5 text-caption', l.pending ? 'bg-warning-soft text-warning' : 'bg-surface-soft text-ink-2 ring-1 ring-inset ring-line-strong')}>{l.type} leave{l.pending ? ' · waiting for HR' : ''}</span>}
              {starts.map((j) => {
                const risk = atRisk(S, j, d, today, now).includes(p.full_name), check = checksOf(S, j, d).length > 0
                return (
                  <button key={j.id} type="button" onClick={() => onOpenJob(j)} title={`${j.client_name} · ${clock12(j.start_time)} – ${clock12(j.end_time)}`}
                    className={cx('flex min-w-0 flex-col rounded-chip px-1.5 py-0.5 text-left text-micro', JOB_TONE[j.status], j.is_vip && j.status !== 'cancelled' && VIP_TONE,
                      risk ? 'ring-2 ring-inset ring-danger' : check ? 'ring-2 ring-inset ring-warning' : '')}>
                    <b className="truncate text-caption font-semibold text-ink">{j.client_name}</b>
                    <span className="flex min-w-0 items-center gap-1 text-ink-2">
                      {roleOn(j, p.id) === 'lead' && <span className="shrink-0 rounded px-0.5 text-[9.5px] font-bold ring-1 ring-inset ring-line-strong">L</span>}
                      {j.is_vip && <VipTag />}
                      <WorkTypeBadge workType={j.work_type} iconOnly className="shrink-0 py-0 px-0.5" />
                      {dayOffWork(j, S.holidays) && <Star className="size-3 shrink-0 text-info" aria-label={dayOffWork(j, S.holidays)!} />}
                      {isNightShift(j.start_time, j.end_time) && <Moon className="size-3 shrink-0 text-info" aria-label="Night shift" />}
                      <span className="truncate font-mono text-[10px]">{clock12(j.start_time)}</span>
                    </span>
                  </button>
                )
              })}
              {empty && <span className="pointer-events-none absolute inset-1 hidden place-items-center rounded-chip border border-dashed border-line-strong text-caption text-ink-2 group-hover:grid">+ New job</span>}
            </div>,
          )
        }
        return [
          <button key={`${p.id}-name`} type="button" onClick={() => onOpenPerson(p)} title={p.full_name}
            className="sticky left-0 z-10 flex min-w-0 items-center gap-2 border-b border-line bg-surface px-2.5 text-left hover:bg-surface-hover">
            {p.avatar_url ? <Avatar name={p.full_name} src={p.avatar_url} size="xs" />
              : <span className="grid size-6 shrink-0 place-items-center rounded-pill bg-surface-soft text-[10px] font-semibold text-ink">{initialsOf(p.full_name)}</span>}
            <span className="min-w-0 truncate text-small font-medium text-ink">{p.full_name}</span>
            <span className="ml-auto shrink-0 text-micro text-ink-3">{booked}/7</span>
          </button>,
          ...cells,
        ]
      })}
    </div>
  )
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)
