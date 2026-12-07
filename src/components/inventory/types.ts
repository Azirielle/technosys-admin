// Types and plain labels for the Inventory page (tools, borrowings, conditions).
import type { Tone } from '@/components/ui'

export type Tool = {
  id: string
  name: string
  description: string | null
  image_url: string | null
  category: string
  serial_number: string | null
  is_serialized: boolean
  status: 'active' | 'maintenance' | 'retired'
  total_stock: number
  available_stock: number
  min_stock: number | null
  created_at: string
}

export type Borrowing = {
  id: string
  tool_id: string
  technician_id: string
  quantity: number
  handed_over_at: string
  returned_at: string | null
  status: 'checked_out' | 'returned' | 'damaged' | 'lost'
  condition_on_return: 'good' | 'minor_wear' | 'damaged' | 'lost' | null
  condition_notes: string | null
  notes: string | null
  profiles?: { full_name: string; role: string; avatar_url: string | null }
  tool_catalog?: { name: string; category: string; image_url: string | null; serial_number: string | null }
  /** The tool's own ID (tool_units), and how it got to them */
  unit_id?: string | null
  unit?: { tag: string } | null
  delivery?: 'pickup' | 'driver' | null
}

/** One physical tool with its own ID (e.g. TC-DEW-0003). */
export type ToolUnit = { id: string; tool_id: string; tag: string; status: 'available' | 'lent' | 'needs_check' | 'lost' | 'retired' }

export type Person = { id: string; full_name: string; role: string; avatar_url: string | null }

export const CATEGORIES = ['HVAC / Refrigeration', 'Diagnostics & Testing', 'Power Tools', 'Hand Tools', 'Safety Gear', 'General Tools']

/** A tool is "low" when warehouse stock drops below its "Warn me below" number (empty = no warning). */
export function isLowStock(tool: { status: string | null; available_stock: number | null; min_stock: number | null }) {
  return tool.status === 'active' && tool.min_stock != null && (tool.available_stock ?? 0) < tool.min_stock
}
/** A borrowed tool is overdue after this many days. */
export const OVERDUE_DAYS = 3

export const TOOL_STATUS: Record<Tool['status'], { label: string; tone: Tone }> = {
  active: { label: 'In service', tone: 'success' }, // usable (vs being repaired / retired), not "lent out"
  maintenance: { label: 'Being repaired', tone: 'warning' },
  retired: { label: 'Retired', tone: 'neutral' },
}

export const BORROW_STATUS: Record<Borrowing['status'], { label: string; tone: Tone }> = {
  checked_out: { label: 'Borrowed', tone: 'info' },
  returned: { label: 'Returned', tone: 'success' },
  damaged: { label: 'Damaged', tone: 'warning' },
  lost: { label: 'Lost', tone: 'danger' },
}

export const CONDITIONS = [
  { value: 'good', label: 'Good', hint: 'Goes back on the shelf' },
  { value: 'minor_wear', label: 'Some wear', hint: 'Still usable; add a note' },
  { value: 'damaged', label: 'Damaged', hint: 'Not counted as available' },
  { value: 'lost', label: 'Lost', hint: 'Removed from stock' },
] as const

export type Condition = (typeof CONDITIONS)[number]['value']

// Calendar days in Manila (lent Mon 7:30 AM → Thu = 3 days), the same count the overview shows
const manilaDay = (d: Date) => Date.parse(d.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))

export function daysOut(b: Borrowing) {
  const end = b.returned_at ? new Date(b.returned_at) : new Date()
  return Math.round((manilaDay(end) - manilaDay(new Date(b.handed_over_at))) / 86400000)
}

export function isOverdue(b: Borrowing) {
  return b.status === 'checked_out' && daysOut(b) > OVERDUE_DAYS
}

/** Asset tag for a new serialized tool, e.g. TC-EQP-4821. */
export function newAssetTag() {
  return `TC-EQP-${Math.floor(1000 + Math.random() * 9000)}`
}


/** Most units of one tool (each gets its own tag row) */
export const MAX_TOOL_UNITS = 1000
const MAX_PHOTO_MB = 5

/** Why a chosen tool photo can't be used, or null when it can (or none was chosen) */
export function toolPhotoProblem(file: File | null): string | null {
  if (!file || !file.size) return null
  if (!file.type.startsWith('image/')) return 'Pick a photo (JPG or PNG).'
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) return `Pick a photo under ${MAX_PHOTO_MB} MB.`
  return null
}
