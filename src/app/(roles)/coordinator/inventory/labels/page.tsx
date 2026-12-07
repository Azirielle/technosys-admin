// Printable QR labels page for one tool's physical unit IDs (Coordinator/ID-278).
import { ToolQrLabelsPrint } from '@/components/inventory/ToolQrLabelsPrint'

export default async function ToolLabelsPage({ searchParams }: { searchParams: Promise<{ toolId?: string }> }) {
  const { toolId } = await searchParams
  return <ToolQrLabelsPrint toolId={toolId} />
}
