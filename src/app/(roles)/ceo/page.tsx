// Company overview page: today at a glance, built only from the UI library.
// One row of 3 cards so the page fits the screen; every number and the Waiting for HR card open the list behind them.
import { getOverview } from '@/lib/overview'
import { OfficeAnnouncements } from '@/components/announcements/OfficeAnnouncements'
import { CeoToday } from '@/components/dashboard/CeoToday'
import { Page, PageHeader, ListCard, ListRow } from '@/components/ui'
import { formatAgo, formatLongDate } from '@/lib/format'

export const dynamic = 'force-dynamic'

export default async function CeoOverviewPage() {
  const o = await getOverview()

  return (
    <Page>
      <PageHeader eyebrow={formatLongDate(o.date)} title="Company overview" subtitle="Attendance, requests, jobs and tools across Technocycle today." />
      <CeoToday
        o={o}
        announcements={<OfficeAnnouncements href="/ceo/announcements" />}
        activity={
          <ListCard title="Activity this month" count={o.activityThisMonth} href="/ceo/activities" linkLabel="See all" empty="Nothing recorded this month yet.">
            {o.recentActivity.map((a) => (
              <ListRow key={a.id} primary={a.text} secondary={a.who} right={formatAgo(a.at)} />
            ))}
          </ListCard>
        }
      />
    </Page>
  )
}
