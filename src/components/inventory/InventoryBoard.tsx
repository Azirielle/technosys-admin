// InventoryBoard: the Coordinator's Inventory page — tools in the warehouse, tools lent out to crews, and tool requests
// from the phone (Requests tab).
'use client'

import { ToolRequestsTable } from './ToolRequestsTable'
import { REQUEST_FIELDS, toRequest, type ToolRequest } from './toolRequests'
import { finishTicket } from '@/components/tickets/ticketActions'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePageCommand } from '@/components/commands/pageCommands'
import { Box, HandHelping, Package, Plus, QrCode, Search, ShieldAlert, Wrench, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { getTechnicians } from '@/app/actions/inventory'
import { Button, Input, Page, PageHeader, Pagination, Select, StatRow, StatTile, TableContainer, Tabs, useToast, useFitRows } from '@/components/ui'
import { ToolsTable } from './ToolsTable'
import { BorrowingsTable } from './BorrowingsTable'
import { ToolFormModal } from './ToolFormModal'
import { LendToolModal } from './LendToolModal'
import { ToolUnitsModal } from './ToolUnitsModal'
import { ReturnToolModal } from './ReturnToolModal'
import { BorrowingDetailModal } from './BorrowingDetailModal'
import { DeleteToolModal } from './DeleteToolModal'
import { ScanToolModal } from './ScanToolModal'
import { CATEGORIES, isLowStock, isOverdue, type Borrowing, type Person, type Tool, type ToolUnit } from './types'

type Tab = 'tools' | 'borrowed' | 'requests'
type BorrowFilter = 'checked_out' | 'overdue' | 'returned' | 'problems' | 'all'

const BORROW_EMPTY: Record<BorrowFilter, string> = {
  checked_out: 'No tools are out with crews right now.',
  overdue: 'Nothing is overdue.',
  returned: 'No tools have been returned yet.',
  problems: 'No damaged or lost tools.',
  all: 'Lend a tool from the Tools tab and it shows up here.',
}

/** tab / stock: where to open (task 5: the Coordinator overview's "Tools out" opens ?tab=borrowed, "Out of stock" ?stock=out) */
export function InventoryBoard({ tab: openTab, stock }: { tab?: string; stock?: string }) {
  const supabase = useMemo(() => createClient(), [])
  const toast = useToast()
  const [tools, setTools] = useState<Tool[]>([])
  const [borrowings, setBorrowings] = useState<Borrowing[]>([])
  // Open "Tool problem" reports from the phone, by person and tool name → what's wrong
  const [reports, setReports] = useState<Map<string, string>>(new Map())
  const [people, setPeople] = useState<Person[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>(openTab === 'borrowed' || openTab === 'requests' ? openTab : 'tools')
  const [onlyOutOfStock, setOnlyOutOfStock] = useState(stock === 'out')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [borrowFilter, setBorrowFilter] = useState<BorrowFilter>('checked_out')
  const [page, setPage] = useState(1)
  const [tableRef, perPage] = useFitRows() // as many rows as fit on the screen: pages, no scroll
  const [toolForm, setToolForm] = useState<{ open: boolean; tool: Tool | null }>({ open: false, tool: null })
  const [lending, setLending] = useState<Tool | 'all' | null>(null)
  const [deleting, setDeleting] = useState<Tool | null>(null)
  const [returning, setReturning] = useState<Borrowing | null>(null)
  const [viewing, setViewing] = useState<Borrowing | null>(null)
  const [requests, setRequests] = useState<ToolRequest[]>([])
  const [lendingFor, setLendingFor] = useState<ToolRequest | null>(null) // a request being lent
  const [units, setUnits] = useState<ToolUnit[]>([])
  const [unitsOf, setUnitsOf] = useState<Tool | null>(null) // the tool whose IDs are shown
  const [scanOpen, setScanOpen] = useState(false)
  const [scanUnitId, setScanUnitId] = useState<string | undefined>(undefined)

  // Quick actions and the N shortcut: add a tool, or open "Lend" for a tool once the list has loaded.
  const [pendingLend, setPendingLend] = useState<string | null>(null)
  usePageCommand(['new', 'lend'], (command, id) => {
    if (command === 'new') setToolForm({ open: true, tool: null })
    else if (id) setPendingLend(id)
  })
  if (pendingLend && !loading) {
    // Adjusting state while rendering (React's pattern for this): runs once, when the tools are ready.
    setPendingLend(null)
    const tool = tools.find((t) => t.id === pendingLend)
    if (tool) {
      setTab('tools')
      setLending(tool)
    }
  }

  const load = useCallback(async () => {
    const [toolsRes, borrowRes, staff, reportRes, requestRes, unitRes] = await Promise.all([
      supabase.from('tools').select('*').order('name'),
      supabase
        .from('tool_borrowings')
        .select('*, profiles!technician_id(full_name, role, avatar_url), tool_catalog:tools!tool_id(name, category, image_url, serial_number), unit:tool_units!unit_id(tag)')
        .order('handed_over_at', { ascending: false }),
      getTechnicians(),
      supabase.from('tickets').select('employee_id, title, description').eq('category', 'Equipment / Tools').neq('status', 'resolved'),
      supabase.from('tickets').select(REQUEST_FIELDS).eq('category', 'Tool request').in('status', ['open', 'in_progress']).order('created_at'),
      supabase.from('tool_units').select('id, tool_id, tag, status').order('tag'),
    ])
    if (toolsRes.error || borrowRes.error) toast.error("Couldn't load the inventory. Refresh the page.")
    setTools((toolsRes.data ?? []) as Tool[])
    setBorrowings((borrowRes.data ?? []) as unknown as Borrowing[])
    setPeople((staff ?? []) as Person[])
    setUnits((unitRes.data ?? []) as ToolUnit[])
    setRequests(((requestRes.data ?? []) as unknown as Parameters<typeof toRequest>[0][]).map(toRequest))
    // shortcut: matched by the ticket title "Tool problem: <name>" (the phone's report has no borrowing id)
    setReports(new Map((reportRes.data ?? []).map((r) => [`${r.employee_id}|${r.title.replace(/^Tool problem: /, '')}`,
      r.description.split('\n').find((l: string) => l.startsWith('Problem: '))?.slice(9) ?? 'Problem reported'])))
    setLoading(false)
  }, [supabase, toast])

  useEffect(() => {
    load()
  }, [load])

  async function declineRequest(r: ToolRequest, reason: string) {
    try { await finishTicket(supabase, r, 'closed', `Not lent: ${reason.trim()}`, 'the Coordinator'); done('Request declined', () => {}) }
    catch (err) { toast.error(`Couldn't decline: ${(err as Error).message}`) }
  }

  function done(message: string, close: () => void) {
    close()
    toast.success(message)
    load()
  }

  const totals = useMemo(() => {
    const out = borrowings.filter((b) => b.status === 'checked_out')
    return {
      owned: tools.reduce((n, t) => n + (t.total_stock || 0), 0),
      inWarehouse: tools.reduce((n, t) => n + (t.available_stock || 0), 0),
      low: tools.filter((t) => isLowStock(t)).length,
      out: out.length, // borrowings, the rows the Borrowed list shows (task 5: the number = the list)
      pieces: out.reduce((n, b) => n + (b.quantity || 1), 0),
      overdue: out.filter(isOverdue).length,
      problems: borrowings.filter((b) => b.status === 'damaged' || b.status === 'lost').length,
    }
  }, [tools, borrowings])

  const toCheck = useMemo(() => units.reduce<Record<string, number>>((m, u) => (u.status === 'needs_check' ? { ...m, [u.tool_id]: (m[u.tool_id] ?? 0) + 1 } : m), {}), [units])
  const q = search.trim().toLowerCase()
  const shownTools = tools.filter(
    (t) => (!onlyOutOfStock || (t.status === 'active' && (t.available_stock ?? 0) <= 0)) && (!category || t.category === category) && (!q || [t.name, t.description, t.serial_number, t.category].some((v) => (v || '').toLowerCase().includes(q))),
  )
  const shownBorrowings = borrowings.filter((b) => {
    const matchFilter =
      borrowFilter === 'all' ||
      (borrowFilter === 'overdue' ? isOverdue(b) : borrowFilter === 'problems' ? b.status === 'damaged' || b.status === 'lost' : b.status === borrowFilter)
    return matchFilter && (!q || [b.tool_catalog?.name, b.profiles?.full_name, b.tool_catalog?.serial_number, b.unit?.tag].some((v) => (v || '').toLowerCase().includes(q)))
  })
  const rows = tab === 'requests' ? 0 : tab === 'tools' ? shownTools.length : shownBorrowings.length // requests: a short list, no pages
  const show = (t: Tab, filter?: BorrowFilter) => { setTab(t); if (filter) setBorrowFilter(filter); setSearch(''); setPage(1) }

  function handleScanTag(rawTag: string): string | undefined {
    const clean = rawTag.trim().toUpperCase()
    const unit = units.find((u) => u.tag.toUpperCase() === clean)
    if (!unit) return `No tool with ID "${rawTag.trim()}" found.`
    const tool = tools.find((t) => t.id === unit.tool_id)
    setScanOpen(false)
    if (unit.status === 'available') {
      if (!tool || tool.status !== 'active') {
        if (tool) setUnitsOf(tool)
        toast.show(`${unit.tag} isn't active and can't be lent right now.`, 'info')
        return
      }
      setScanUnitId(unit.id)
      setLending(tool)
      return
    }
    if (unit.status === 'lent') {
      const active = borrowings.find((b) => b.unit_id === unit.id && b.status === 'checked_out')
      if (active) {
        setReturning(active)
        return
      }
    }
    if (tool) setUnitsOf(tool)
    toast.show(`${unit.tag} needs checking or isn't in the warehouse.`, 'info')
  }

  return (
    <Page wide>
      <PageHeader
        title="Inventory"
        subtitle="Tools in the warehouse, and who has them. Lend a tool from the Tools tab; check it in from Borrowed."
        actions={<>
          <Button variant="secondary" icon={QrCode} onClick={() => setScanOpen(true)}>Scan</Button>
          <Button variant="secondary" icon={HandHelping} onClick={() => { setScanUnitId(undefined); setLending('all') }}>Lend tools</Button>
          <Button variant="primary" icon={Plus} onClick={() => setToolForm({ open: true, tool: null })}>Add tool</Button>
        </>}
      />

      {/* Each number opens the list behind it */}
      <StatRow>
        <StatTile loading={loading} icon={Package} label="Tools owned" onClick={() => show('tools')} value={totals.owned} hint={`${tools.length} kinds of tools`} />
        <StatTile loading={loading} icon={Box} label="In the warehouse" onClick={() => show('tools')} value={totals.inWarehouse} hint={totals.low ? `${totals.low} running low` : 'Stock looks fine'} tone={totals.low ? 'warning' : 'success'} />
        <StatTile loading={loading} icon={Wrench} label="Out with crews" onClick={() => show('borrowed', 'checked_out')} value={totals.out} hint={`${totals.pieces} piece${totals.pieces === 1 ? '' : 's'} · ${totals.overdue ? `${totals.overdue} overdue` : 'none overdue'}`} tone={totals.overdue ? 'danger' : 'neutral'} />
        <StatTile loading={loading} icon={ShieldAlert} label="Damaged or lost" onClick={() => show('borrowed', 'problems')} value={totals.problems} hint="Checked in as damaged or lost" tone={totals.problems ? 'warning' : 'neutral'} />
      </StatRow>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          label="Inventory section"
          value={tab}
          onChange={(v) => { setTab(v); setPage(1) }}
          items={[
            { value: 'tools', label: 'Tools', count: tools.length },
            { value: 'borrowed', label: 'Borrowed', count: totals.out },
            { value: 'requests', label: 'Requests', count: requests.length },
          ]}
        />
        {tab === 'tools' && onlyOutOfStock && (
          <Button size="sm" variant="secondary" icon={X} onClick={() => { setOnlyOutOfStock(false); setPage(1) }}>Only out of stock · show all</Button>
        )}
        {tab === 'requests' ? null : tab === 'tools' ? (
          <Select aria-label="Category" className="w-52" placeholder="All categories" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1) }} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        ) : (
          <Select
            aria-label="Show"
            className="w-52"
            value={borrowFilter}
            onChange={(e) => { setBorrowFilter(e.target.value as BorrowFilter); setPage(1) }}
            options={[
              { value: 'checked_out', label: 'Out now' },
              { value: 'overdue', label: `Overdue (${totals.overdue})` },
              { value: 'problems', label: 'Damaged or lost' },
              { value: 'returned', label: 'Returned' },
              { value: 'all', label: 'All' },
            ]}
          />
        )}
        <Input icon={Search} className="ml-auto w-full sm:w-64" aria-label="Search" placeholder={tab === 'tools' ? 'Search tool or tag' : 'Search tool or person'} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
      </div>

      <TableContainer ref={tableRef}>
        {tab === 'requests' ? (
          <ToolRequestsTable requests={requests} onDecline={declineRequest}
            onLend={(r) => { const tool = tools.find((x) => x.name === r.tool); if (tool) { setLendingFor(r); setLending(tool) } else toast.error(`"${r.tool}" isn't in the tool list any more.`) }} />
        ) : tab === 'tools' ? (
          <ToolsTable
            tools={shownTools.slice((page - 1) * perPage, page * perPage)}
            loading={loading}
            filtered={Boolean(q || category || onlyOutOfStock)}
            onLend={setLending}
            onOpen={setUnitsOf}
            toCheck={toCheck}
            onEdit={(t) => setToolForm({ open: true, tool: t })}
            onDelete={setDeleting}
          />
        ) : (
          <BorrowingsTable
            borrowings={shownBorrowings.slice((page - 1) * perPage, page * perPage)}
            loading={loading}
            emptyText={q ? 'Try another search.' : BORROW_EMPTY[borrowFilter]}
            onOpen={setViewing}
            onReturn={setReturning}
            reports={reports}
          />
        )}
        {rows > perPage && (
          <Pagination currentPage={page} totalPages={Math.ceil(rows / perPage)} totalItems={rows} itemsPerPage={perPage} onPageChange={setPage} itemNamePlural={tab === 'tools' ? 'tools' : 'records'} />
        )}
      </TableContainer>

      <ToolFormModal isOpen={toolForm.open} tool={toolForm.tool} onClose={() => setToolForm({ open: false, tool: null })} onSaved={() => done('Tool saved', () => setToolForm({ open: false, tool: null }))} />
      <LendToolModal tool={lending} people={people} preselectUnitId={scanUnitId} start={lendingFor ? { personId: lendingFor.employee_id, qty: lendingFor.howMany, delivery: lendingFor.delivery } : undefined}
        onClose={() => { setLending(null); setLendingFor(null); setScanUnitId(undefined) }}
        onDone={async (tags) => {
          // A request: tell the technician in their chat (with the tool IDs) and close it
          if (lendingFor) await finishTicket(supabase, lendingFor, 'resolved', `Approved: ${lending !== 'all' && lending?.name} (${tags.join(', ')}) is lent to you. It shows under My tools.`, 'the Coordinator').catch(() => null)
          done(tags.length > 1 ? `${tags.length} tools lent` : 'Tool lent', () => { setLending(null); setLendingFor(null); setScanUnitId(undefined) })
        }} />
      <ScanToolModal isOpen={scanOpen} onClose={() => setScanOpen(false)} onScanTag={handleScanTag} />
      <ToolUnitsModal tool={unitsOf} units={units.filter((u) => u.tool_id === unitsOf?.id)} borrowings={borrowings} onClose={() => setUnitsOf(null)} onChanged={load} />
      <DeleteToolModal tool={deleting} onClose={() => setDeleting(null)} onDone={() => done('Tool deleted', () => setDeleting(null))} />
      <BorrowingDetailModal borrowing={returning ? null : viewing} onClose={() => setViewing(null)} onReturn={(b) => { setViewing(null); setReturning(b) }} />
      <ReturnToolModal borrowing={returning} onClose={() => setReturning(null)} onDone={() => done('Tool checked in', () => setReturning(null))} />
    </Page>
  )
}
