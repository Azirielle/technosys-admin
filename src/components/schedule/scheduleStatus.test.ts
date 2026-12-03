// Run: npx tsx src/components/schedule/scheduleStatus.test.ts
import assert from 'node:assert/strict'
import type { Job, Person } from '../jobs/jobTypes'
import { addDays, type Sched } from './scheduleMath'
import { openNeeds } from './scheduleStatus'

const TODAY = '2026-12-03'
const NOW = 9 * 60 // 9:00 AM Manila

const makePerson = (id: string, full_name: string, overrides: Partial<Person> = {}): Person => ({
  id,
  full_name,
  role: 'technician',
  technician_level: 'senior',
  contact_number: '09171234501',
  avatar_url: null,
  ...overrides,
})

const makeJob = (id: string, overrides: Partial<Job> = {}): Job => ({
  id,
  client_name: 'Acme Corp',
  address: 'Pacita Complex, San Pedro',
  project_name: null,
  scope: 'cleaning',
  priority: 'medium',
  notes: null,
  site_lat: 14.342,
  site_lon: 121.06,
  site_radius_m: 150,
  start_date: TODAY,
  end_date: TODAY,
  start_time: '08:00',
  end_time: '12:00',
  work_type: 'on_site',
  report_to: 'site',
  hq_office_id: null,
  status: 'planned',
  cancel_reason: null,
  is_vip: false,
  vip_note: null,
  helper_names: [],
  members: [],
  ...overrides,
})

const makeSched = (overrides: Partial<Sched> = {}): Sched => ({
  jobs: [],
  leaves: [],
  days: [],
  people: [],
  holidays: new Map(),
  ...overrides,
})

// 1. A job that ended 3 days ago with status 'planned' appears in `past` with key `unfinished-<job id>`
{
  const d3 = addDays(TODAY, -3)
  const j1 = makeJob('j1', { start_date: d3, end_date: d3, status: 'planned' })
  const res = openNeeds(makeSched({ jobs: [j1] }), TODAY, NOW)
  assert.deepEqual(res.today, [])
  assert.deepEqual(res.upcoming, [])
  assert.equal(res.past.length, 1)
  assert.equal(res.past[0].key, 'unfinished-j1')
  assert.equal(res.past[0].date, d3)
}

// 2. The same job with status 'done' (completed) or 'cancelled' does NOT appear anywhere
{
  const d3 = addDays(TODAY, -3)
  const doneJob = makeJob('j1', { start_date: d3, end_date: d3, status: 'done' })
  const cancelledJob = makeJob('j2', { start_date: d3, end_date: d3, status: 'cancelled' })
  assert.deepEqual(openNeeds(makeSched({ jobs: [doneJob] }), TODAY, NOW), { today: [], upcoming: [], past: [] })
  assert.deepEqual(openNeeds(makeSched({ jobs: [cancelledJob] }), TODAY, NOW), { today: [], upcoming: [], past: [] })
}

// 3. A 'planned' job that ended 40 days ago does NOT appear (outside the 30-day window)
{
  const d40 = addDays(TODAY, -40)
  const oldJob = makeJob('j-old', { start_date: d40, end_date: d40, status: 'planned' })
  assert.deepEqual(openNeeds(makeSched({ jobs: [oldJob] }), TODAY, NOW), { today: [], upcoming: [], past: [] })
}

// 4. With no jobs at all, today, upcoming and past are all empty
{
  assert.deepEqual(openNeeds(makeSched(), TODAY, NOW), { today: [], upcoming: [], past: [] })
}

// 5. The same problem is never listed twice (keys are unique across the three groups)
{
  const ramon = makePerson('p1', 'Ramon Santos')
  const multi = makeJob('j-multi', {
    start_date: TODAY,
    end_date: addDays(TODAY, 3),
    status: 'planned',
    vip_note: 'VIP job took someone from this job.',
    members: [
      {
        id: 'm1',
        role: 'lead',
        person_id: ramon.id,
        temp_worker_id: null,
        vehicle_id: null,
        is_acting_lead: false,
        name: ramon.full_name,
        seen_at: null,
      },
    ],
  })
  const d3 = addDays(TODAY, -3)
  const pastJob = makeJob('j-past', { start_date: d3, end_date: d3, status: 'ongoing' })

  const res = openNeeds(makeSched({ jobs: [multi, pastJob], people: [ramon] }), TODAY, NOW)
  const allKeys = [...res.today, ...res.upcoming, ...res.past].map((n) => n.key)
  assert.equal(new Set(allKeys).size, allKeys.length)
  assert.equal(allKeys.filter((k) => k === 'check-j-multi-VIP job took someone from this job.').length, 1)
  assert.ok(allKeys.includes('late-j-multi'))
  assert.ok(allKeys.includes('unfinished-j-past'))
}

console.log('scheduleStatus: all checks passed')
