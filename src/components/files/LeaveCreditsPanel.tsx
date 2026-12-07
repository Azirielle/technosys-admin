// LeaveCreditsPanel: the "Leave credits" tab of a 201 file — current year balance and HR adjustment history.
'use client'

import { useEffect, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import {
  getEmployeeLeaveCredits,
  type LeaveCreditAdjustment,
  type LeaveCreditBalance,
} from '@/app/actions/leaveCredits'
import { formatDay } from '@/lib/format'
import { Badge, Button, SkeletonText, useToast } from '@/components/ui'
import type { EmployeeFile } from './requirements'

export function LeaveCreditsPanel({
  employee,
  onAdjust,
}: {
  employee: EmployeeFile
  onAdjust: () => void
}) {
  const toast = useToast()
  const [balance, setBalance] = useState<LeaveCreditBalance | null>(null)
  const [adjustments, setAdjustments] = useState<LeaveCreditAdjustment[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    getEmployeeLeaveCredits(employee.id).then((res) => {
      if (cancelled) return
      setLoading(false)
      if (!res.success || !res.balance) {
        toast.error(res.error || "Couldn't load leave credits.")
        return
      }
      setBalance(res.balance)
      setAdjustments(res.adjustments ?? [])
    })
    return () => { cancelled = true }
  }, [employee.id, toast])

  if (loading || !balance) return <SkeletonText lines={4} />

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-control bg-surface-soft p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-small font-medium text-ink">Leave credits ({balance.year})</h3>
            <p className="mt-1 text-small text-ink-2">
              Vacation: <span className="font-medium text-ink">{balance.vacation_left}</span> of {balance.vacation_total} left · Sick:{' '}
              <span className="font-medium text-ink">{balance.sick_left}</span> of {balance.sick_total} left
            </p>
            {balance.without_credits > 0 && (
              <p className="mt-1 text-caption text-warning">{balance.without_credits} day(s) without credits this year</p>
            )}
          </div>
          <Button variant="secondary" size="sm" icon={CalendarPlus} onClick={onAdjust}>
            Adjust credits
          </Button>
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-caption font-medium text-ink-3">Adjustments this year</h3>
        {adjustments.length === 0 ? (
          <p className="text-small text-ink-3">No manual credit adjustments this year.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {adjustments.map((a) => (
              <li key={a.id} className="rounded-control bg-surface-soft px-3 py-2.5 text-small">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <Badge tone={a.delta > 0 ? 'success' : 'warning'}>
                      {a.delta > 0 ? `+${a.delta}` : a.delta} {Math.abs(a.delta) === 1 ? 'day' : 'days'}
                    </Badge>
                    {a.credit_type === 'vacation' ? 'Vacation' : 'Sick'}
                  </span>
                  <span className="text-caption text-ink-3">{formatDay(a.created_at)}</span>
                </div>
                <p className="mt-1 text-ink-2">{a.reason}</p>
                {a.actor_name && <p className="mt-0.5 text-caption text-ink-3">By {a.actor_name}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
