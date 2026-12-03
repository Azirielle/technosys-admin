'use server'
// Which HR nav items still have work waiting (NotifyDot in AdminDock). Same rules as the HR overview.
import { getOverview } from '@/lib/overview'

export async function hrNavDots(): Promise<{ leaves: boolean; tickets: boolean }> {
  const o = await getOverview()
  return { leaves: o.pendingLeaves.length > 0, tickets: o.openTickets.some((t) => t.waiting) }
}
