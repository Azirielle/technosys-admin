// DTR and attendance page.
import { DtrBoard } from '@/components/dtr/DtrBoard'
import { requireLentPage } from '@/lib/lentPage'

export default async function DtrPage() {
  await requireLentPage('coordinator', 'hr_dtr')
  return <DtrBoard />
}
