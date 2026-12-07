'use server'
// Server actions for HR leave credit balance lookup and manual adjustments (F3 / HR ID-299).

import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { verifyRoleAccess } from '@/lib/permissions'
import { logActivity } from './activity'

export type LeaveCreditBalance = {
  year: number
  sick_total: number
  vacation_total: number
  sick_left: number
  vacation_left: number
  without_credits: number
}

export type LeaveCreditAdjustment = {
  id: string
  credit_type: 'sick' | 'vacation'
  delta: number
  reason: string
  created_at: string
  actor_name: string | null
}

const manilaYear = () => Number(new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4))

export async function getEmployeeLeaveCredits(
  personId: string,
  year = manilaYear(),
): Promise<{ success: boolean; error?: string; balance?: LeaveCreditBalance; adjustments?: LeaveCreditAdjustment[] }> {
  const { authorized } = await verifyRoleAccess('employees', false)
  if (!authorized) return { success: false, error: 'Only office staff can view leave credits.' }

  const supabase = await createClient()
  const [balRes, adjRes] = await Promise.all([
    supabase.rpc('leave_credits', { p_person: personId, p_year: year }),
    supabaseAdmin
      .from('leave_credit_adjustments')
      .select('id, credit_type, delta, reason, created_at, actor:profiles!leave_credit_adjustments_created_by_fkey(full_name)')
      .eq('technician_id', personId)
      .eq('year', year)
      .order('created_at', { ascending: false }),
  ])

  if (balRes.error) return { success: false, error: balRes.error.message }
  if (adjRes.error) return { success: false, error: adjRes.error.message }

  const adjustments: LeaveCreditAdjustment[] = (adjRes.data ?? []).map((r) => ({
    id: r.id,
    credit_type: r.credit_type as 'sick' | 'vacation',
    delta: r.delta,
    reason: r.reason,
    created_at: r.created_at,
    actor_name: (r.actor as { full_name?: string } | null)?.full_name ?? null,
  }))

  return { success: true, balance: balRes.data as LeaveCreditBalance, adjustments }
}

export async function adjustLeaveCredits(input: {
  personId: string
  creditType: 'sick' | 'vacation'
  delta: number
  reason: string
}): Promise<{ success: boolean; error?: string }> {
  const { authorized, userId } = await verifyRoleAccess('employees', true)
  if (!authorized || !userId) return { success: false, error: 'Only HR can adjust leave credits.' }

  if (!['sick', 'vacation'].includes(input.creditType)) return { success: false, error: 'Pick sick or vacation leave.' }
  if (!Number.isInteger(input.delta) || input.delta === 0 || Math.abs(input.delta) > 30) {
    return { success: false, error: 'Enter a whole number of days (1 to 30).' }
  }
  const reason = input.reason.trim()
  if (reason.length < 10) return { success: false, error: 'Write a reason of at least 10 characters.' }

  const { data: person } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, role')
    .eq('id', input.personId)
    .maybeSingle()
  if (!person || !['technician', 'helper'].includes(person.role)) {
    return { success: false, error: 'Only technician and helper leave credits can be adjusted.' }
  }

  const year = manilaYear()
  const { error } = await supabaseAdmin.from('leave_credit_adjustments').insert({
    technician_id: person.id,
    year,
    credit_type: input.creditType,
    delta: input.delta,
    reason,
    created_by: userId,
  })
  if (error) return { success: false, error: "Couldn't save the credit adjustment. Try again." }

  const signed = input.delta > 0 ? `+${input.delta}` : String(input.delta)
  const unit = Math.abs(input.delta) === 1 ? 'day' : 'days'
  await logActivity(
    'leave_credit_adjusted',
    'employee',
    `Adjusted ${input.creditType} leave credits (${signed} ${unit}) for ${person.full_name}: ${reason}`,
  )

  return { success: true }
}
