// HolidaysBoard: HR's list of holidays by year. They show in red on Scheduling, jobs on them say "Holiday work", and
// the DTR counts the hours as holiday hours. National ones are seeded each year; HR adds local days (San Pedro,
// Laguna) and declared special days, or removes one that was moved.
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarPlus, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  Badge, Button, Field, IconButton, Input, Modal, Page, PageHeader, Select, Table, TableBody, TableCell, TableContainer,
  TableEmptyState, TableHead, TableHeaderCell, TableRow, Tabs, useToast,
} from '@/components/ui'

type Row = { id: string; holiday_date: string; name: string; holiday_type: string | null }
const TYPES = [{ value: 'regular', label: 'Regular holiday' }, { value: 'special', label: 'Special (non-working) day' }]
const dateLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

export function HolidaysBoard() {
  const supabase = useMemo(() => createClient(), [])
  const toast = useToast()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(String(thisYear))
  const [rows, setRows] = useState<Row[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ holiday_date: '', name: '', holiday_type: 'special' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('holidays').select('id, holiday_date, name, holiday_type').eq('is_active', true).order('holiday_date')
    if (error) return toast.error(`Couldn't load the holidays: ${error.message}`)
    setRows(data ?? [])
  }, [supabase, toast])
  useEffect(() => { load() }, [load])

  const years = [...new Set([String(thisYear), String(thisYear + 1), ...(rows ?? []).map((r) => r.holiday_date.slice(0, 4))])].sort()
  const shown = (rows ?? []).filter((r) => r.holiday_date.startsWith(year))

  async function add() {
    if (!form.holiday_date || form.name.trim().length < 3) return setError('Pick the date and write its name.')
    setBusy(true)
    const { error } = await supabase.from('holidays').insert({ holiday_date: form.holiday_date, name: form.name.trim(), holiday_type: form.holiday_type })
    setBusy(false)
    if (error) return setError(error.code === '23505' ? 'That date already has a holiday.' : error.message)
    toast.success(`${form.name.trim()} added`)
    setAdding(false); setForm({ holiday_date: '', name: '', holiday_type: 'special' }); setYear(form.holiday_date.slice(0, 4)); load()
  }
  async function remove(r: Row) {
    if (!window.confirm(`Remove ${r.name} (${dateLabel(r.holiday_date)})? It will be a normal working day again.`)) return
    const { error } = await supabase.from('holidays').delete().eq('id', r.id)
    if (error) return toast.error(`Couldn't remove it: ${error.message}`)
    toast.success(`${r.name} removed`); load()
  }

  return (
    <Page>
      <PageHeader title="Holidays" subtitle="Shown in red on Scheduling. The DTR counts work on these days as holiday hours."
        actions={<Button variant="primary" icon={CalendarPlus} onClick={() => { setError(null); setAdding(true) }}>Add a holiday</Button>} />
      <Tabs label="Year" value={year} onChange={setYear} items={years.map((y) => ({ value: y, label: y, count: (rows ?? []).filter((r) => r.holiday_date.startsWith(y)).length }))} />
      <TableContainer>
        <Table>
          <TableHead><TableRow><TableHeaderCell>Date</TableHeaderCell><TableHeaderCell>Holiday</TableHeaderCell><TableHeaderCell>Kind</TableHeaderCell><TableHeaderCell><span className="sr-only">Remove</span></TableHeaderCell></TableRow></TableHead>
          <TableBody>
            {rows && !shown.length && <TableEmptyState title={`No holidays for ${year} yet`} description="Add them from the year's proclamation." />}
            {shown.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="tabular-nums text-danger">{dateLabel(r.holiday_date)}</TableCell>
                <TableCell className="font-medium text-ink">{r.name}</TableCell>
                <TableCell><Badge tone={r.holiday_type === 'regular' ? 'danger' : 'warning'}>{r.holiday_type === 'regular' ? 'Regular' : 'Special'}</Badge></TableCell>
                <TableCell className="text-right"><IconButton icon={Trash2} label={`Remove ${r.name}`} variant="ghost" size="sm" onClick={() => remove(r)} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Modal isOpen={adding} onClose={() => setAdding(false)} title="Add a holiday" subtitle="For a local or newly declared day, e.g. San Pedro Day."
        footer={<><Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" loading={busy} onClick={add}>Add holiday</Button></>}>
        <div className="flex flex-col gap-stack">
          <Field label="Date" htmlFor="hol-date" required><Input id="hol-date" type="date" value={form.holiday_date} onChange={(e) => { setError(null); setForm({ ...form, holiday_date: e.target.value }) }} /></Field>
          <Field label="Name" htmlFor="hol-name" required error={error ?? undefined}><Input id="hol-name" value={form.name} placeholder="San Pedro Day" onChange={(e) => { setError(null); setForm({ ...form, name: e.target.value }) }} /></Field>
          <Field label="Kind" htmlFor="hol-type"><Select id="hol-type" value={form.holiday_type} onChange={(e) => setForm({ ...form, holiday_type: e.target.value })} options={TYPES} /></Field>
        </div>
      </Modal>
    </Page>
  )
}
