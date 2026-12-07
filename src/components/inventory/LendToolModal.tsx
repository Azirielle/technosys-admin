// LendToolModal: hand tools to a technician or helper: who, WHICH ones (each tool has its own ID, e.g. TC-DEW-0003),
// how it gets there (picks up at the office / driver delivers) and notes. From a tool request the borrower is the
// person who asked (locked) and the number they asked for is ticked first. tool = 'all': bulk lend, any IDs of any tools.
'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import { HandHelping } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { lendUnits } from '@/app/actions/toolUnits'
import { Button, Field, Input, Modal, SearchSelect, Tabs, cx } from '@/components/ui'
import type { Person, Tool } from './types'

const ROLE: Record<string, string> = { technician: 'Technician', helper: 'Helper' }
type Unit = { id: string; tag: string; tools?: { name: string } | null }

export function LendToolModal({
  tool,
  people,
  onClose,
  onDone,
  start,
  preselectUnitId,
}: {
  tool: Tool | 'all' | null
  people: Person[]
  /** From a tool request: who asked (locked) and how many they asked for */
  start?: { personId: string; qty: number; delivery?: 'pickup' | 'driver' }
  /** Pre-select a specific scanned tool unit ID. */
  preselectUnitId?: string
  onClose: () => void
  /** `tags`: the IDs that were lent */
  onDone: (tags: string[]) => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const [personId, setPersonId] = useState(start?.personId ?? '')
  const [units, setUnits] = useState<Unit[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [delivery, setDelivery] = useState<'pickup' | 'driver'>('pickup')
  const [notes, setNotes] = useState('')
  const [tried, setTried] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()

  // Start fresh for every tool: the units in the warehouse, the first ones ticked
  useEffect(() => {
    if (!tool) return
    setPersonId(start?.personId ?? '')
    setUnits(null)
    setDelivery(start?.delivery ?? 'pickup')
    setNotes('')
    setTried(false)
    setServerError(null)
    const all = tool === 'all'
    const q = supabase.from('tool_units').select('id, tag, tools(name)').eq('status', 'available').order('tag')
    ;(all ? q : q.eq('tool_id', tool.id))
      .then(({ data }) => {
        const list = (data ?? []) as unknown as Unit[]
        setUnits(list)
        setPicked(
          all
            ? []
            : preselectUnitId && list.some((u) => u.id === preselectUnitId)
              ? [preselectUnitId]
              : list.slice(0, Math.max(1, start?.qty ?? 1)).map((u) => u.id),
        )
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool === 'all' ? 'all' : tool?.id, preselectUnitId])

  if (!tool) return null
  const all = tool === 'all'
  // Bulk: the IDs under each tool's name
  const groups = Object.entries(Object.groupBy(units ?? [], (u) => (all ? u.tools?.name ?? 'Other' : '')))
  const requester = start ? people.find((p) => p.id === start.personId) : null
  const personError = tried && !personId ? 'Choose who is borrowing it.' : null
  const pickError = tried && !picked.length ? (all ? 'Add at least one tool.' : 'Tick at least one tool ID.') : null
  const toggle = (id: string) => { setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])); setServerError(null) }

  function save() {
    setTried(true)
    setServerError(null)
    if (!personId || !picked.length) return
    startSaving(async () => {
      const res = await lendUnits(personId, picked, notes, delivery)
      if (res.error) setServerError(res.error)
      else onDone(res.tags ?? [])
    })
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={HandHelping}
      title={all ? 'Lend tools' : `Lend ${tool.name}`}
      subtitle={units === null ? 'Loading…' : units.length ? `${units.length} in the warehouse` : 'None left in the warehouse'}
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={saving} disabled={!units?.length} onClick={save}>
            {picked.length > 1 ? `Lend ${picked.length} tools` : 'Lend tool'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-stack">
        <Field label="Borrowed by" htmlFor="lend-person" required error={personError}
          hint={requester ? 'The person who asked for it in a tool request.' : undefined}>
          {requester ? (
            <p id="lend-person" className="rounded-control bg-surface-soft px-3 py-2 text-small text-ink">{requester.full_name} · {ROLE[requester.role] ?? requester.role}</p>
          ) : (
            <SearchSelect
              id="lend-person"
              value={personId}
              onChange={(id) => { setPersonId(id); setServerError(null) }}
              options={people.map((p) => ({ value: p.id, label: p.full_name, hint: ROLE[p.role] ?? p.role }))}
              placeholder="Type a name"
              emptyText="No technician or helper with that name."
              invalid={!!personError}
              autoFocus
            />
          )}
        </Field>
        <Field label={all ? `How many (${picked.length} tools)` : `Which ones (${picked.length} picked)`} htmlFor="lend-units" required error={pickError}
          hint={start && start.qty > 1 ? `They asked for ${start.qty}.` : all ? 'Set how many of each. The tool IDs are picked for you.' : 'Tick the tool IDs you hand over.'}>
          <div id="lend-units" role="group" className={all ? 'flex flex-col gap-2' : 'flex flex-wrap gap-2'}>
            {all ? groups.map(([name, list = []]) => {
              // Bulk: just how many of each; the system hands over the lowest available IDs (TC-DEW-0003, then 0004…)
              const n = list.filter((u) => picked.includes(u.id)).length
              const setCount = (want: number) => {
                const k = Math.max(0, Math.min(list.length, want))
                const mine = new Set(list.map((u) => u.id))
                setPicked((p) => [...p.filter((id) => !mine.has(id)), ...list.slice(0, k).map((u) => u.id)])
                setServerError(null)
              }
              const step = 'flex size-8 items-center justify-center rounded-control border border-line bg-surface text-ink hover:bg-surface-soft disabled:opacity-40'
              return (
                <div key={name} className={cx('flex items-center justify-between gap-3 rounded-control border px-3 py-2', n ? 'border-action bg-surface-soft' : 'border-line')}>
                  <div className="min-w-0">
                    <p className="truncate text-small font-semibold text-ink">{name}</p>
                    <p className="text-caption text-ink-3">{n ? list.slice(0, n).map((u) => u.tag).join(', ') : `${list.length} in the warehouse`}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button type="button" className={step} aria-label={`One less ${name}`} disabled={!n} onClick={() => setCount(n - 1)}>−</button>
                    <span className="w-6 text-center text-small font-semibold tabular-nums" aria-live="polite">{n}</span>
                    <button type="button" className={step} aria-label={`One more ${name}`} disabled={n >= list.length} onClick={() => setCount(n + 1)}>+</button>
                  </div>
                </div>
              )
            }) : (units ?? []).map((u) => {
              const on = picked.includes(u.id)
              return (
                <button key={u.id} type="button" aria-pressed={on} onClick={() => toggle(u.id)}
                  className={cx('rounded-control border px-2.5 py-1 font-mono text-small transition-colors',
                    on ? 'border-action bg-action text-on-action' : 'border-line bg-surface text-ink hover:bg-surface-soft')}>
                  {u.tag}
                </button>
              )
            })}
          </div>
        </Field>
        <Field label="How it gets there" htmlFor="lend-delivery">
          <Tabs label="How it gets there" value={delivery} onChange={setDelivery}
            items={[{ value: 'pickup', label: 'Picks up at the office' }, { value: 'driver', label: 'Driver delivers' }]} />
        </Field>
        <Field label="Notes" htmlFor="lend-notes" hint="Optional, e.g. the job or site">
          <Input id="lend-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="For the SM Southmall job" />
        </Field>
        {serverError && (
          <p role="alert" className="rounded-control bg-danger-soft p-3 text-small text-danger">{serverError}</p>
        )}
      </div>
    </Modal>
  )
}
