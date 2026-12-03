// Reads for the Coordinator's Scheduling page (Work v2): jobs (via jobsData), leave that is approved or waiting
// for HR, work days (time-ins) between two dates, and the temporary workers register.
import { createClient } from '@/lib/supabase/client'
import type { Holidays } from '@/components/jobs/dayOff'

type Client = ReturnType<typeof createClient>

export type LeaveDay = { person_id: string; type: string; start_date: string; end_date: string; pending: boolean }
export type DayLog = { person_id: string; work_date: string; time_in: string; time_out: string | null; late_minutes: number; status: string }

/** Leave (approved or waiting for HR) and work days that touch the dates from..to. */
export async function loadLeaveAndDays(supabase: Client, from: string, to: string): Promise<{ leaves: LeaveDay[]; days: DayLog[] }> {
  const [leaves, days] = await Promise.all([
    supabase.from('leaves').select('technician_id, leave_type, start_date, end_date, status')
      .in('status', ['approved', 'pending']).lte('start_date', to).gte('end_date', from),
    supabase.from('work_days').select('person_id, work_date, time_in, time_out, late_minutes, status')
      .gte('work_date', from).lte('work_date', to),
  ])
  if (leaves.error) throw leaves.error
  if (days.error) throw days.error
  return {
    leaves: (leaves.data ?? []).map((l) => ({
      person_id: l.technician_id, type: cap(String(l.leave_type).replace(/_/g, ' ')), start_date: l.start_date.slice(0, 10), end_date: l.end_date.slice(0, 10), pending: l.status === 'pending',
    })),
    days: (days.data ?? []) as DayLog[],
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Every active holiday (a few dozen rows), for the red days and "Holiday work" notes. */
export async function loadHolidays(supabase: Client): Promise<Holidays> {
  const { data, error } = await supabase.from('holidays').select('holiday_date, name, holiday_type').eq('is_active', true)
  if (error) throw error
  return new Map((data ?? []).map((h) => [h.holiday_date, { name: h.name, type: h.holiday_type ?? 'special' }]))
}

/** Calls `onChange` when a job, a crew list or a work day changes. Returns the unsubscribe. */
export function watchSchedule(supabase: Client, onChange: () => void): () => void {
  const channel = supabase.channel(`schedule-${Date.now()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'job_members' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'work_days' }, onChange)
    .subscribe()
  return () => { supabase.removeChannel(channel) }
}
