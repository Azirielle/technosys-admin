// importAccounts: parse & validate .xlsx employee spreadsheets and download the template (HR ID-298).
import type { NewAccount } from '@/app/actions/accounts'
import { normalizePhMobile } from '@/lib/phone'
import type { EmployeeFile } from './requirements'

export type ImportPreviewRow = {
  rowNum: number
  fullName: string
  roleLabel: string
  levelLabel: string
  mobile: string
  username: string
  account: NewAccount | null
  skipReason: string | null
}

const todayManila = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)

export async function downloadImportTemplate() {
  const XLSX = await import('xlsx')
  const rows = [
    ['Full name', 'Role', 'Mobile number', 'Level'],
    ['[QA-AUTO] Juan Dela Cruz', 'Technician', '09990000001', 'Technician'],
  ]
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!cols'] = [{ wch: 28 }, { wch: 14 }, { wch: 16 }, { wch: 18 }]
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Employees')
  XLSX.writeFile(book, 'technocycle_employees_template.xlsx')
}

function normalizeHeader(h: unknown): string {
  return String(h ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function parseLevel(roleRaw: string, levelRaw: string): { level: 'senior' | 'technician' | 'helper' | null; error?: string } {
  const role = roleRaw.trim().toLowerCase()
  const level = levelRaw.trim().toLowerCase()
  if (role !== 'technician' && role !== 'helper') {
    return { level: null, error: 'Role must be Technician or Helper.' }
  }
  if (role === 'helper') {
    if (!level || level === 'helper') return { level: 'helper' }
    return { level: null, error: 'Helpers must have level Helper.' }
  }
  if (level === 'senior' || level === 'senior technician') return { level: 'senior' }
  if (level === 'technician') return { level: 'technician' }
  return { level: null, error: 'Level must be Senior, Technician, or Helper.' }
}

function parseStatus(raw: string): 'regular' | 'provisionary' | 'contractual' | 'ojt' | null {
  const s = raw.trim().toLowerCase()
  if (!s || s === 'ojt') return 'ojt'
  if (s === 'regular') return 'regular'
  if (s === 'probationary' || s === 'provisionary') return 'provisionary'
  if (s === 'contractual') return 'contractual'
  return null
}

function deriveUsername(fullName: string, usedUsernames: Set<string>): string {
  const base0 = fullName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18) || 'tech'
  const base = base0.length < 3 ? `${base0}user`.slice(0, 18) : base0
  let candidate = base.slice(0, 20)
  let suffix = 2
  while (usedUsernames.has(candidate)) {
    const tail = String(suffix++)
    candidate = `${base.slice(0, 20 - tail.length)}${tail}`
  }
  usedUsernames.add(candidate)
  return candidate
}

export async function parseImportWorkbook(
  buffer: ArrayBuffer,
  existing: EmployeeFile[],
): Promise<{ error?: string; rows: ImportPreviewRow[] }> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(buffer, { type: 'array' })
  const firstSheet = wb.SheetNames[0]
  if (!firstSheet) return { error: 'The spreadsheet has no sheets.', rows: [] }
  const sheet = wb.Sheets[firstSheet]
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' })
  if (matrix.length < 2) return { error: 'Add at least one employee row under the header.', rows: [] }

  const headers = matrix[0].map(normalizeHeader)
  const col = (names: string[]) => headers.findIndex((h) => names.includes(h))
  const iName = col(['full name', 'name'])
  const iRole = col(['role'])
  const iMobile = col(['mobile number', 'mobile', 'phone', 'contact number'])
  const iLevel = col(['level', 'technician level'])
  const iUser = col(['username'])
  const iStatus = col(['employment status', 'status'])
  const iHired = col(['hire date', 'hired'])

  if (iName < 0 || iRole < 0 || iMobile < 0 || iLevel < 0) {
    return { error: 'Spreadsheet needs columns: Full name, Role, Mobile number, Level.', rows: [] }
  }

  const existingPhones = new Map<string, string>()
  for (const e of existing) {
    const n = normalizePhMobile(e.contact_number)
    if (n) existingPhones.set(n, e.full_name)
  }
  const seenPhones = new Set<string>()
  const usedUsernames = new Set<string>(['ceo', 'hr', 'coordinator', 'technician', 'senior', 'helper'])
  const today = todayManila()
  const rows: ImportPreviewRow[] = []

  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r] ?? []
    const vals = [iName, iRole, iMobile, iLevel].map((idx) => String(cells[idx] ?? '').trim())
    if (vals.every((v) => !v)) continue

    const [fullNameRaw, roleRaw, mobileRaw, levelRaw] = vals
    const fullName = fullNameRaw.replace(/\s+/g, ' ')
    const skip = (skipReason: string): ImportPreviewRow => ({
      rowNum: r + 1,
      fullName: fullName || '—',
      roleLabel: roleRaw || '—',
      levelLabel: levelRaw || '—',
      mobile: mobileRaw || '—',
      username: '—',
      account: null,
      skipReason,
    })

    if (fullName.length < 3) { rows.push(skip('Enter their full name (3+ characters).')); continue }
    const { level, error: levelErr } = parseLevel(roleRaw, levelRaw)
    if (!level) { rows.push(skip(levelErr || 'Invalid role or level.')); continue }

    const mobile = normalizePhMobile(mobileRaw)
    if (!mobile) { rows.push(skip('Enter an 11-digit mobile number, like 09171234567.')); continue }
    if (existingPhones.has(mobile)) { rows.push(skip(`${mobile} is already ${existingPhones.get(mobile)}'s number.`)); continue }
    if (seenPhones.has(mobile)) { rows.push(skip(`${mobile} appears twice in this file.`)); continue }

    const rawStatus = iStatus >= 0 ? String(cells[iStatus] ?? '') : ''
    const status = parseStatus(rawStatus)
    if (!status) { rows.push(skip(`Unknown employment status "${rawStatus.trim()}".`)); continue }

    let hireDate = today
    if (iHired >= 0 && cells[iHired] !== '' && cells[iHired] != null) {
      const cell = cells[iHired]
      if (typeof cell === 'number') {
        const d = XLSX.SSF.parse_date_code(cell)
        if (d) hireDate = `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`
      } else {
        const s = String(cell).trim()
        if (/^\d{4}-\d{2}-\d{2}$/.test(s)) hireDate = s
        else { rows.push(skip('Hire date must be YYYY-MM-DD.')); continue }
      }
    }

    const rawUser = iUser >= 0 ? String(cells[iUser] ?? '').trim().toLowerCase() : ''
    if (rawUser && !/^[a-z0-9]{3,20}$/.test(rawUser)) {
      rows.push(skip('Username: 3 to 20 small letters or numbers, no spaces.'))
      continue
    }
    if (rawUser && usedUsernames.has(rawUser)) {
      rows.push(skip(`Duplicate username "${rawUser}".`))
      continue
    }
    const username = rawUser ? (usedUsernames.add(rawUser), rawUser) : deriveUsername(fullName, usedUsernames)
    seenPhones.add(mobile)

    rows.push({
      rowNum: r + 1,
      fullName,
      roleLabel: roleRaw,
      levelLabel: levelRaw,
      mobile,
      username,
      account: {
        full_name: fullName,
        username,
        technician_level: level,
        employment_status: status,
        contact_number: mobile,
        hire_date: hireDate,
      },
      skipReason: null,
    })
  }

  return { rows }
}
