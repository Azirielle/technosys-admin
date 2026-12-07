// Scheduling for HR, opened only when the CEO gives HR temporary access. HR can look; the Coordinator schedules.
import { ScheduleBoard } from '@/components/schedule/ScheduleBoard'
import { requireLentPage } from '@/lib/lentPage'

export default async function HRDispatchPage() {
  await requireLentPage('hr', 'coordinator_dispatch')
  return <ScheduleBoard readOnly />
}
