// AdjustCreditsModal: HR adds or subtracts vacation or sick leave credits with a required reason (HR ID-299).
'use client'

import { useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { adjustLeaveCredits } from '@/app/actions/leaveCredits'
import { Button, Field, Input, Modal, Tabs, Textarea } from '@/components/ui'
import type { EmployeeFile } from './requirements'

export function AdjustCreditsModal({
  employee,
  onClose,
  onSaved,
}: {
  employee: EmployeeFile | null
  onClose: () => void
  onSaved: () => void
}) {
  const [creditType, setCreditType] = useState<'vacation' | 'sick'>('vacation')
  const [direction, setDirection] = useState<'add' | 'sub'>('add')
  const [days, setDays] = useState('1')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [lastId, setLastId] = useState<string | undefined>(undefined)
  if (employee?.id !== lastId) {
    setLastId(employee?.id)
    setCreditType('vacation')
    setDirection('add')
    setDays('1')
    setReason('')
    setError(null)
  }

  if (!employee) return null

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!employee) return
    const n = Number(days)
    if (!Number.isInteger(n) || n < 1 || n > 30) {
      return setError('Enter a whole number of days (1 to 30).')
    }
    if (reason.trim().length < 10) {
      return setError('Write a reason of at least 10 characters.')
    }
    setSaving(true)
    setError(null)
    const res = await adjustLeaveCredits({
      personId: employee.id,
      creditType,
      delta: direction === 'add' ? n : -n,
      reason: reason.trim(),
    })
    setSaving(false)
    if (!res.success) return setError(res.error || "Couldn't save the credit adjustment.")
    onSaved()
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      icon={CalendarPlus}
      title="Adjust leave credits"
      subtitle={`${employee.full_name} · recorded in Activity history`}
      maxWidth="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="adjust-credits-form" variant="primary" loading={saving}>Save adjustment</Button>
        </>
      }
    >
      <form id="adjust-credits-form" onSubmit={save} className="flex flex-col gap-stack">
        <Field label="Kind of leave" htmlFor="adj-kind">
          <Tabs
            size="sm"
            label="Kind of leave"
            value={creditType}
            onChange={setCreditType}
            items={[
              { value: 'vacation', label: 'Vacation' },
              { value: 'sick', label: 'Sick' },
            ]}
          />
        </Field>
        <div className="grid grid-cols-1 gap-stack sm:grid-cols-2">
          <Field label="Change" htmlFor="adj-dir">
            <Tabs
              size="sm"
              label="Change"
              value={direction}
              onChange={setDirection}
              items={[
                { value: 'add', label: 'Add (+)' },
                { value: 'sub', label: 'Take away (−)' },
              ]}
            />
          </Field>
          <Field label="Days" htmlFor="adj-days">
            <Input
              id="adj-days"
              type="number"
              min={1}
              max={30}
              step={1}
              value={days}
              onChange={(e) => { setDays(e.target.value); setError(null) }}
            />
          </Field>
        </div>
        <Field label="Reason" htmlFor="adj-reason" required error={error} hint="At least 10 characters. Shown in the 201 file and Activity history.">
          <Textarea
            id="adj-reason"
            rows={3}
            value={reason}
            onChange={(e) => { setReason(e.target.value); setError(null) }}
            placeholder="Carry-over credit approved by management"
          />
        </Field>
      </form>
    </Modal>
  )
}
