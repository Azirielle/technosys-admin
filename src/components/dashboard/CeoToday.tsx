// CeoToday: the CEO overview's numbers and the Waiting for HR card. Each one opens the exact list it counts in a
// side panel, read-only: the CEO has no HR or Service Dept pages to send them to.
'use client'
import { useState, type ReactNode } from 'react'
import { Users, CalendarOff, Inbox, Briefcase } from 'lucide-react'
import { StatRow, StatTile, ListCard, ListRow, Badge, Avatar, Drawer } from '@/components/ui'
import { formatTime, formatDayRange, formatAgo } from '@/lib/format'
import { LEAVE_LABELS, JOB_STATUS } from '@/lib/labels'
import type { Overview } from '@/lib/overview'

type Panel = 'working' | 'leave' | 'waiting' | 'jobs'

/** A titled group of rows inside the panel. */
function Group({ title, count, empty, children }: { title: string; count: number; empty: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="px-6 pt-5 pb-2 text-caption font-semibold uppercase tracking-wide text-ink-3">{title} · {count}</h3>
      {count ? <ul className="divide-y divide-line border-y border-line">{children}</ul> : <p className="px-6 pb-2 text-small text-ink-3">{empty}</p>}
    </section>
  )
}

export function CeoToday({ o, announcements, activity }: { o: Overview; announcements: ReactNode; activity: ReactNode }) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const waiting = o.pendingLeaves.length + o.openTickets.length
  const leaveRow = (l: Overview['pendingLeaves'][number]) => (
    <ListRow key={`l-${l.id}`} leading={<Avatar name={l.name} />} primary={l.name} secondary={`${LEAVE_LABELS[l.type] || l.type} · ${formatDayRange(l.start, l.end)}`} right={formatAgo(l.filed)} badge={<Badge>Leave</Badge>} />
  )
  const ticketRow = (t: Overview['openTickets'][number]) => (
    <ListRow key={`t-${t.id}`} primary={t.name} secondary={t.title} right={formatAgo(t.filed)} badge={<Badge>{t.category}</Badge>} />
  )

  const panels: Record<Panel, { title: string; subtitle: string; body: ReactNode }> = {
    working: {
      title: 'Timed in now',
      subtitle: `${o.timedIn.length} of ${o.fieldStaff} field staff are at work.`,
      body: (
        <Group title="Timed in" count={o.timedIn.length} empty="No one has timed in yet today.">
          {o.timedIn.map((p) => (
            <ListRow key={p.id} leading={<Avatar name={p.name} />} primary={p.name} right={`Since ${formatTime(p.since)}`} badge={p.flagged ? <Badge tone="warning">Check punch</Badge> : <Badge tone="success">In geofence</Badge>} />
          ))}
        </Group>
      ),
    },
    leave: {
      title: 'On leave today',
      subtitle: 'Approved leave that covers today.',
      body: (
        <Group title="On leave" count={o.onLeaveToday.length} empty="Everyone is available today.">
          {o.onLeaveToday.map((l) => (
            <ListRow key={l.id} leading={<Avatar name={l.name} />} primary={l.name} right={LEAVE_LABELS[l.type] || l.type} />
          ))}
        </Group>
      ),
    },
    waiting: {
      title: 'Waiting for HR',
      subtitle: `HR answers these on their pages.${o.pendingOvertime ? ` Also ${o.pendingOvertime} overtime request${o.pendingOvertime === 1 ? '' : 's'}.` : ''}`,
      body: (
        <>
          <Group title="Leave requests" count={o.pendingLeaves.length} empty="No leave requests waiting.">{o.pendingLeaves.map(leaveRow)}</Group>
          <Group title="Tickets" count={o.openTickets.length} empty="No tickets waiting.">{o.openTickets.map(ticketRow)}</Group>
        </>
      ),
    },
    jobs: {
      title: 'Jobs today',
      subtitle: 'Scheduled by Service Dept for today, and the tools out with crews.',
      body: (
        <>
          <Group title="Jobs" count={o.jobsToday.length} empty="No jobs scheduled for today.">
            {o.jobsToday.map((j) => (
              <ListRow
                key={j.id}
                primary={j.client}
                secondary={`${j.lead}${j.crew ? ` + ${j.crew} crew` : ''}${j.location ? ` · ${j.location}` : ''}`}
                right={formatTime(j.start)}
                badge={<Badge tone={JOB_STATUS[j.status]?.tone}>{JOB_STATUS[j.status]?.label || j.status}</Badge>}
              />
            ))}
          </Group>
          <Group title="Tools out with crews" count={o.toolsOut.length} empty="All tools are in the warehouse.">
            {o.toolsOut.map((t) => (
              <ListRow key={t.id} primary={`${t.qty > 1 ? `${t.qty} × ` : ''}${t.tool}`} secondary={t.name} right={formatAgo(t.since)} />
            ))}
          </Group>
        </>
      ),
    },
  }
  const open = panel && panels[panel]

  return (
    <>
      <StatRow>
        <StatTile
          icon={Users}
          label="Timed in now"
          value={o.timedIn.length} total={o.fieldStaff}
          hint={o.flaggedPunchesToday ? `${o.flaggedPunchesToday} punch${o.flaggedPunchesToday === 1 ? '' : 'es'} flagged for HR` : 'No flagged punches today'}
          tone={o.flaggedPunchesToday ? 'warning' : 'success'}
          onClick={() => setPanel('working')}
        />
        <StatTile icon={CalendarOff} label="On leave today" value={o.onLeaveToday.length} hint={o.onLeaveToday.length ? o.onLeaveToday.map((l) => l.name).join(', ') : 'Everyone is available'} onClick={() => setPanel('leave')} />
        <StatTile icon={Inbox} label="Waiting for HR" value={waiting} hint={`${o.pendingLeaves.length} leave · ${o.openTickets.length} tickets${o.pendingOvertime ? ` · + ${o.pendingOvertime} overtime` : ''}`} tone={waiting ? 'warning' : 'success'} onClick={() => setPanel('waiting')} />
        <StatTile icon={Briefcase} label="Jobs today" value={o.jobsToday.length} hint={`${o.toolsOut.length} tool${o.toolsOut.length === 1 ? '' : 's'} out with crews`} onClick={() => setPanel('jobs')} />
      </StatRow>

      <div className="grid grid-cols-1 gap-section lg:grid-cols-3">
        {announcements}
        <ListCard title="Waiting for HR" count={waiting} onOpen={() => setPanel('waiting')} linkLabel="See all" className="h-full" pageSize={3} itemName="requests" empty="Nothing is waiting for HR.">
          {[...o.pendingLeaves.map(leaveRow), ...o.openTickets.map(ticketRow)]}
        </ListCard>
        {activity}
      </div>

      <Drawer isOpen={!!open} onClose={() => setPanel(null)} title={open?.title} subtitle={open?.subtitle} width="md">
        {open && <div className="pb-6">{open.body}</div>}
      </Drawer>
    </>
  )
}
