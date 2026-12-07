// ScheduleToolbar: the one row above the Scheduling board, laid out like the reference: the title, the day
// (‹ Today › and the date) on the left; the views, "Find a person" (press / to jump there), "Free only", VIP squeeze-in and New job
// on the right. Every part is always drawn (disabled where it does nothing) so switching views never moves the buttons.
'use client'

import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, Download, Plus, Search, Zap } from 'lucide-react'
import { Button, IconButton, Input, Checkbox, Tabs, cx } from '@/components/ui'
import { HelpButton } from '@/components/help/HelpButton'

export type View = 'day' | 'week' | 'list' | 'vehicles'

type Props = {
  view: View; onView: (v: View) => void; vehicles: number
  dateLabel: string; dayOff: string | null; onBoard: boolean; freeOnly: boolean; onFreeOnly: (on: boolean) => void; onStep: (n: number) => void; onToday: () => void
  search: string; onSearch: (s: string) => void; canAdd: boolean; onNew: () => void; onVip: () => void
  canExportWeek?: boolean; onExportWeek?: () => void
}

export function ScheduleToolbar({ view, onView, vehicles, dateLabel, dayOff, onBoard, freeOnly, onFreeOnly, onStep, onToday, search, onSearch, canAdd, onNew, onVip, canExportWeek, onExportWeek }: Props) {
  const find = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && !t.isContentEditable) { e.preventDefault(); find.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const unit = view === 'week' ? 'week' : 'day'

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex items-center gap-1 pr-2"><h1 className="text-heading font-semibold text-ink">Scheduling</h1><HelpButton /></span>
      <div className={cx('flex items-center gap-1.5', !onBoard && 'opacity-40')} aria-disabled={!onBoard}>
        <IconButton icon={ChevronLeft} label={`Previous ${unit}`} variant="ghost" size="sm" disabled={!onBoard} onClick={() => onStep(-1)} />
        <Button variant="secondary" size="sm" disabled={!onBoard} onClick={onToday}>Today</Button>
        <IconButton icon={ChevronRight} label={`Next ${unit}`} variant="ghost" size="sm" disabled={!onBoard} onClick={() => onStep(1)} />
        <span className="w-[17rem] truncate pl-1.5 text-heading font-semibold text-ink">{dateLabel}</span>
        {/* Sundays and holidays in red, like a wall calendar (the panel, 3 Dec) */}
        <span className="w-36 truncate text-small font-semibold text-danger">{dayOff}</span>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Tabs label="View" size="sm" value={view} onChange={onView} items={[
          { value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'list', label: 'List' },
          { value: 'vehicles', label: 'Vehicles', count: vehicles },
        ]} />
        <Input ref={find} icon={Search} size="sm" className="w-full sm:w-48" placeholder="Find a person  ( / )" aria-label="Find a person" disabled={!onBoard} value={search} onChange={(e) => onSearch(e.target.value)} />
        <Checkbox label="Free only" className="items-center whitespace-nowrap" checked={freeOnly} disabled={!onBoard} onChange={(e) => onFreeOnly(e.target.checked)} />
        {view === 'week' && onExportWeek && (
          <Button variant="secondary" size="sm" icon={Download} disabled={!canExportWeek} onClick={onExportWeek}>Export Excel</Button>
        )}
        {canAdd && <Button variant="secondary" size="sm" icon={Zap} className="text-warning" onClick={onVip}>VIP squeeze-in</Button>}
        {canAdd && <Button variant="primary" size="sm" icon={Plus} onClick={onNew}>New job</Button>}
      </div>
    </div>
  )
}
