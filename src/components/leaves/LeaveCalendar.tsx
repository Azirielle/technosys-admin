// LeaveCalendar: month calendar view of approved leaves (HR ID-300). Fits one screen with no page scroll.
'use client'

import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { LEAVE_LABELS } from '@/lib/labels'
import { Avatar, Button, Card, IconButton, SkeletonText, cx } from '@/components/ui'
import { applicantName, type LeaveRecord } from './types'
import { todayManila } from './exportLeaves'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const addDays = (ymd: string, n: number) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-PH', { month: 'long', year: 'numeric', timeZone: 'UTC' })

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000)

function buildWeeks(month: string): string[][] {
  const first = `${month}-01`
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const last = `${month}-${String(lastDay).padStart(2, '0')}`
  const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7 // Mon = 0 .. Sun = 6
  const start = addDays(first, -offset)
  const totalWeeks = Math.ceil((offset + lastDay) / 7)
  return Array.from({ length: totalWeeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)),
  ).filter((w) => w[0] <= last)
}

type LaneBar = { leave: LeaveRecord; startCol: number; span: number; lane: number }

function layoutWeek(week: string[], approved: LeaveRecord[]): { bars: LaneBar[]; laneCount: number } {
  const wStart = week[0]
  const wEnd = week[6]
  const hits = approved
    .filter((l) => l.start_date <= wEnd && l.end_date >= wStart)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || b.end_date.localeCompare(a.end_date))

  const laneEnds: number[] = []
  const bars: LaneBar[] = []
  for (const leave of hits) {
    const startCol = Math.max(0, daysBetween(wStart, leave.start_date))
    const endCol = Math.min(6, daysBetween(wStart, leave.end_date))
    let lane = laneEnds.findIndex((e) => e < startCol)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = endCol
    bars.push({ leave, startCol, span: endCol - startCol + 1, lane })
  }
  return { bars, laneCount: laneEnds.length }
}

export function LeaveCalendar({
  leaves,
  loading,
  month,
  onMonthChange,
  onOpen,
}: {
  leaves: LeaveRecord[]
  loading: boolean
  month: string
  onMonthChange: (m: string) => void
  onOpen: (leave: LeaveRecord) => void
}) {
  const today = todayManila()
  const approved = useMemo(() => leaves.filter((l) => l.status === 'approved'), [leaves])
  const weeks = useMemo(() => buildWeeks(month), [month])
  const layouts = useMemo(() => weeks.map((w) => layoutWeek(w, approved)), [weeks, approved])

  return (
    <Card padded={false} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-1.5" role="group" aria-label="Month">
          <IconButton icon={ChevronLeft} label="Previous month" size="sm" variant="ghost" onClick={() => onMonthChange(shiftMonth(month, -1))} />
          <Button size="sm" variant="secondary" onClick={() => onMonthChange(today.slice(0, 7))}>Today</Button>
          <IconButton icon={ChevronRight} label="Next month" size="sm" variant="ghost" onClick={() => onMonthChange(shiftMonth(month, 1))} />
          <span className="pl-1.5 text-heading font-semibold text-ink">{monthLabel(month)}</span>
        </div>
        <span className="text-caption text-ink-3">Approved leaves · click a bar to view details</span>
      </div>

      <div className="grid shrink-0 grid-cols-7 border-b border-line bg-surface-soft">
        {WEEKDAYS.map((d) => (
          <div key={d} className="border-l border-line px-2.5 py-1.5 text-caption font-medium text-ink-2 first:border-l-0">
            {d}
          </div>
        ))}
      </div>

      {loading ? (
        <div className="p-6"><SkeletonText lines={6} /></div>
      ) : (
        <div className="grid min-h-0 flex-1" style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
          {weeks.map((week, wi) => {
            const { bars, laneCount } = layouts[wi]
            return (
              <div key={week[0]} className="relative grid min-h-0 grid-cols-7 border-b border-line last:border-b-0">
                {week.map((day) => {
                  const inMonth = day.slice(0, 7) === month
                  const isToday = day === today
                  return (
                    <div
                      key={day}
                      className={cx(
                        'min-h-0 border-l border-line px-2 pt-1.5 first:border-l-0',
                        !inMonth && 'bg-surface-soft/50',
                        isToday && 'bg-info-soft/40',
                      )}
                    >
                      <span
                        className={cx(
                          'inline-flex size-6 items-center justify-center rounded-pill text-caption tabular-nums',
                          isToday ? 'bg-action font-semibold text-on-action' : inMonth ? 'font-medium text-ink' : 'text-ink-3',
                        )}
                      >
                        {Number(day.slice(8, 10))}
                      </span>
                    </div>
                  )
                })}

                {laneCount > 0 && (
                  <div
                    className="pointer-events-none absolute inset-x-0 top-8 bottom-1 grid grid-cols-7 content-start gap-y-1 overflow-y-auto px-1 [scrollbar-width:thin]"
                    style={{ gridAutoRows: '24px' }}
                  >
                    {bars.map(({ leave, startCol, span, lane }) => {
                      const name = applicantName(leave)
                      const typeLabel = LEAVE_LABELS[leave.leave_type] ?? leave.leave_type
                      return (
                        <button
                          key={`${leave.id}-${week[0]}`}
                          type="button"
                          onClick={() => onOpen(leave)}
                          title={`${name} · ${typeLabel} (${leave.start_date} – ${leave.end_date})`}
                          style={{ gridColumn: `${startCol + 1} / span ${span}`, gridRow: lane + 1 }}
                          className="pointer-events-auto mx-0.5 flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded-chip bg-success-soft px-2 text-left text-caption font-medium text-success transition-shadow hover:shadow-raised focus-visible:outline-2 focus-visible:outline-focus"
                        >
                          <Avatar name={name} size="xs" className="size-4 text-[9px]" />
                          <span className="truncate">{name}</span>
                          <span className="hidden shrink-0 text-micro text-ink-2 sm:inline">· {typeLabel}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
