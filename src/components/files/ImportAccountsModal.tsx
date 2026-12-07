// ImportAccountsModal: preview an .xlsx employee sheet, skip bad rows with reasons, and create valid accounts (HR ID-298).
'use client'

import { useRef, useState } from 'react'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { createAccount } from '@/app/actions/accounts'
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  useToast,
} from '@/components/ui'
import { downloadImportTemplate, parseImportWorkbook, type ImportPreviewRow } from './importAccounts'
import type { EmployeeFile } from './requirements'

type RowOutcome = { ok: boolean; note: string }

export function ImportAccountsModal({
  open,
  employees,
  onClose,
  onImported,
}: {
  open: boolean
  employees: EmployeeFile[]
  onClose: () => void
  onImported: () => void
}) {
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [rows, setRows] = useState<ImportPreviewRow[]>([])
  const [outcomes, setOutcomes] = useState<Record<number, RowOutcome>>({})
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)

  if (!open) return null

  const validRows = rows.filter((r) => r.account !== null)
  const skippedCount = rows.length - validRows.length

  function reset() {
    setFileName(null)
    setParseError(null)
    setRows([])
    setOutcomes({})
    setDone(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  function close() {
    if (running) return
    reset()
    onClose()
  }

  async function onFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setParseError(null)
    setOutcomes({})
    setDone(false)
    const buf = await file.arrayBuffer()
    const parsed = await parseImportWorkbook(buf, employees)
    if (parsed.error) setParseError(parsed.error)
    setRows(parsed.rows)
  }

  async function runImport() {
    if (!validRows.length) return
    setRunning(true)
    const next: Record<number, RowOutcome> = {}
    let created = 0
    for (const r of validRows) {
      const res = await createAccount(r.account!)
      if (res.error) {
        next[r.rowNum] = { ok: false, note: res.error }
      } else {
        created++
        next[r.rowNum] = { ok: true, note: 'Created' }
      }
      setOutcomes({ ...next })
    }
    setRunning(false)
    setDone(true)
    if (created > 0) {
      toast.success(`Made ${created} ${created === 1 ? 'account' : 'accounts'}${skippedCount ? ` (${skippedCount} skipped)` : ''}.`)
      onImported()
    } else {
      toast.error('No accounts were made. Check the row errors.')
    }
  }

  return (
    <Modal
      isOpen
      onClose={close}
      icon={FileSpreadsheet}
      title="Import employees"
      subtitle="Upload an .xlsx spreadsheet with Full name, Role, Mobile number and Level."
      maxWidth="3xl"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={running}>
            {done ? 'Close' : 'Cancel'}
          </Button>
          {!done && (
            <Button
              variant="primary"
              loading={running}
              disabled={validRows.length === 0 || !!parseError}
              onClick={runImport}
            >
              Make {validRows.length} {validRows.length === 1 ? 'account' : 'accounts'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-soft p-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={onFilePicked}
              className="hidden"
              aria-label="Choose spreadsheet"
            />
            <Button size="sm" variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()} disabled={running}>
              {fileName ? 'Choose another file' : 'Choose .xlsx file'}
            </Button>
            {fileName && <span className="text-small text-ink-2">{fileName}</span>}
          </div>
          <Button size="sm" variant="ghost" icon={Download} onClick={downloadImportTemplate}>
            Download template
          </Button>
        </div>

        {parseError && (
          <p role="alert" className="rounded-control bg-danger-soft p-3 text-small text-danger">
            {parseError}
          </p>
        )}

        {!parseError && rows.length === 0 && (
          <EmptyState
            icon={FileSpreadsheet}
            title="No file loaded yet"
            description="Download the template, fill in employees, then choose the .xlsx file to preview rows before making accounts."
          />
        )}

        {rows.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-small text-ink-2">
              {validRows.length} ready · {skippedCount} skipped
            </p>
            <div className="max-h-72 overflow-y-auto rounded-control border border-line">
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell>Row</TableHeaderCell>
                    <TableHeaderCell>Full name</TableHeaderCell>
                    <TableHeaderCell>Role / Level</TableHeaderCell>
                    <TableHeaderCell>Mobile</TableHeaderCell>
                    <TableHeaderCell>Username</TableHeaderCell>
                    <TableHeaderCell>Result</TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {rows.map((r) => {
                    const out = outcomes[r.rowNum]
                    return (
                      <TableRow key={r.rowNum}>
                        <TableCell mono>{r.rowNum}</TableCell>
                        <TableCell className="font-medium">{r.fullName}</TableCell>
                        <TableCell className="text-ink-2">{r.roleLabel} · {r.levelLabel}</TableCell>
                        <TableCell mono>{r.mobile}</TableCell>
                        <TableCell mono className="text-ink-2">{r.username}</TableCell>
                        <TableCell>
                          {out ? (
                            <Badge tone={out.ok ? 'success' : 'danger'}>{out.note}</Badge>
                          ) : r.skipReason ? (
                            <span className="text-caption text-danger">Skipped: {r.skipReason}</span>
                          ) : (
                            <Badge tone="info">Ready</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
