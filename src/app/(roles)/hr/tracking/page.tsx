import TrackingPage from "@/app/(roles)/coordinator/tracking/page";
import { requireLentPage } from '@/lib/lentPage'

export default async function HRTrackingPage() {
  await requireLentPage('hr', 'coordinator_tracking')
  return <TrackingPage />;
}
