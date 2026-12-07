// HR Tickets and leave, lent to the Coordinator through Temporary access.
import { TicketsBoard } from '@/components/tickets/TicketsBoard'
import { LeavesBoard } from '@/components/leaves/LeavesBoard'
import { requireLentPage } from '@/lib/lentPage'

export default async function CoordinatorTicketsPage() {
  await requireLentPage('coordinator', 'hr_tickets')
  return (
    <>
      <TicketsBoard />
      <LeavesBoard />
    </>
  )
}
