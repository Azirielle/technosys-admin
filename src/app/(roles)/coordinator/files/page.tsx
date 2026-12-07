// 201 files page. ?show=incomplete (or another tab) opens on that tab (task 5: the overview's numbers open their list).
import { FilesBoard } from '@/components/files/FilesBoard'
import { requireLentPage } from '@/lib/lentPage'

export default async function FilesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireLentPage('coordinator', 'hr_files')
  return <FilesBoard show={(await searchParams).show} />
}
