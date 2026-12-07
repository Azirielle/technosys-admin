// exportWeekExcel: downloads one week's non-cancelled schedule as an Excel sheet (Coordinator/ID-277).
import { STATUS, clock, dateRange, type Job } from '@/components/jobs/jobTypes'
import { addDays, weekLabel } from './scheduleMath'

function crewText(job: Job, leadId: string | undefined): string {
  const members = job.members
    .filter((m) => m.id !== leadId)
    .map((m) => (m.role === 'driver' ? `${m.name} (Driver)` : m.name))
  const helpers = job.helper_names ?? []
  return [...members, ...helpers].join(', ') || '—'
}

export async function exportWeekExcel(monday: string, jobs: Job[]) {
  const XLSX = await import('xlsx')
  const label = weekLabel(monday)
  const rows = [
    ['Technocycle schedule'],
    ['Week', label],
    ['Generated', new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' })],
    [],
    ['Date', 'Start', 'End', 'Client', 'Location', 'Lead', 'Crew', 'Status'],
    ...jobs.map((j) => {
      const lead = j.members.find((m) => m.is_acting_lead) ?? j.members.find((m) => m.role === 'lead')
      return [
        dateRange(j.start_date, j.end_date),
        clock(j.start_time),
        clock(j.end_time),
        j.client_name,
        j.address,
        lead?.name ?? '—',
        crewText(j, lead?.id),
        STATUS[j.status]?.label ?? j.status,
      ]
    }),
  ]
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!cols'] = [{ wch: 16 }, { wch: 10 }, { wch: 10 }, { wch: 24 }, { wch: 36 }, { wch: 22 }, { wch: 30 }, { wch: 14 }]
  const book = XLSX.utils.book_new()
  const sheetName = label.replace(/[\\/?*[\]:]/g, '-').slice(0, 31) || `Week ${addDays(monday, 0)}`
  XLSX.utils.book_append_sheet(book, sheet, sheetName)
  XLSX.writeFile(book, `technocycle_schedule_${monday}.xlsx`)
}
