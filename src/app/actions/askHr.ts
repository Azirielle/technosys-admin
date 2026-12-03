// "Ask HR to decide" (the panel, 3 Dec 2026): a technician's leave waiting for HR blocks scheduling them, so the
// Coordinator asks HR to decide it first. HR sees it at the top of Leaves and in the bell; the Coordinator's bell
// says when HR decided. Leaves are HR's table, so this writes with the service role after checking the Coordinator.
'use server'

import { verifyRoleAccess } from '@/lib/permissions'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { logActivity } from './activity'

const ymd = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d)
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)

/** Marks that person's leave waiting for HR on those days as "the Coordinator is waiting". */
export async function askHrAboutLeave(personId: string, from: string, to: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { authorized, userId } = await verifyRoleAccess('schedules', true)
  if (!authorized || !userId) return { ok: false, error: 'Only the Coordinator can ask HR about a leave.' }
  if (!ymd(from) || !ymd(to)) return { ok: false, error: 'Pick the job days first.' }

  const { data, error } = await supabaseAdmin.from('leaves')
    .update({ coordinator_asked_at: new Date().toISOString(), coordinator_asked_by: userId, coordinator_asked_for: from })
    // up to the day after: a night shift counts for the next day, which is where the save check found the leave
    .eq('technician_id', personId).eq('status', 'pending').lte('start_date', nextDay(to)).gte('end_date', from)
    .select('id')
  if (error) return { ok: false, error: error.message }
  if (!data?.length) return { ok: false, error: 'HR already decided that leave. Check the crew again.' }
  await logActivity({ category: 'leaves', action: 'Asked HR to decide', description: `Asked HR to decide a leave before a job on ${from}`, metadata: { leave_ids: data.map((l) => l.id) } })
  return { ok: true }
}
