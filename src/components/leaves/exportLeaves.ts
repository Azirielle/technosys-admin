// exportLeavesExcel: exports the current Leave requests tab to Excel.
import { formatDay } from '@/lib/format'
import { formatLeaveDuration } from '@/lib/hr-status'
import { LEAVE_LABELS, REQUEST_STATUS } from '@/lib/labels'
import { applicantName, type LeaveFilter, type LeaveRecord } from './types'

export const TAB_NAMES: Record<LeaveFilter, string> = {
  pending: 'Waiting',
  approved: 'Approved',
  rejected: 'Declined',
  all: 'All',
}

export const todayManila = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)

export async function exportLeavesExcel(filter: LeaveFilter, rowsData: LeaveRecord[]) {
  const XLSX = await import('xlsx')
  const tabName = TAB_NAMES[filter]
  const rows = [
    ['Technocycle leave requests'],
    ['Status', tabName],
    ['Generated', new Date().toLocaleString('en-PH', { timeZone: 'Asia/Manila' })],
    [],
    ['Employee', 'Leave type', 'Dates', 'Days', 'Reason', 'Status', 'Decision reason', 'Date filed'],
    ...rowsData.map((l) => {
      const { dateRangeStr, daysCount } = formatLeaveDuration(l.start_date, l.end_date)
      const status = (REQUEST_STATUS[l.status] ?? REQUEST_STATUS.pending).label
      return [
        applicantName(l),
        LEAVE_LABELS[l.leave_type] ?? l.leave_type,
        dateRangeStr,
        daysCount,
        l.reason || '',
        status,
        l.rejection_reason || '',
        l.created_at ? formatDay(l.created_at) : '',
      ]
    }),
  ]
  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!cols'] = [{ wch: 24 }, { wch: 16 }, { wch: 22 }, { wch: 8 }, { wch: 40 }, { wch: 12 }, { wch: 40 }, { wch: 14 }]
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Leave requests')
  XLSX.writeFile(book, `technocycle_leave_requests_${tabName.toLowerCase()}_${todayManila()}.xlsx`)
}
