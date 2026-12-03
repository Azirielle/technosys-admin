// dayOff: Sundays and holidays (the `holidays` table, kept by HR). Shown in red on the calendars, and a job on one
// gets a neutral "Holiday work" / "Rest day work" note (not a warning: the work is allowed, the DTR counts it as
// holiday/Sunday hours). A night shift counts for the next day, so its note follows that day.
import { isNightShift } from './shifts'

export type Holiday = { name: string; type: string }
export type Holidays = Map<string, Holiday>

const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const isSunday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0

/** "Christmas Day", "Sunday", or null for a normal working day. */
export function dayOffName(date: string, holidays: Holidays): string | null {
  return holidays.get(date)?.name ?? (isSunday(date) ? 'Sunday' : null)
}

type Times = { start_date: string; end_date: string; start_time: string; end_time: string }

/** "Holiday work · Christmas Day", "Rest day work · Sunday", with "+2 more days" for a longer job; null if none. */
export function dayOffWork(j: Times, holidays: Holidays): string | null {
  const shift = isNightShift(j.start_time, j.end_time) ? 1 : 0
  const hits: { date: string; name: string; holiday: boolean }[] = []
  for (let d = j.start_date; d <= j.end_date; d = addDay(d, 1)) {
    const duty = addDay(d, shift), h = holidays.get(duty)
    if (h || isSunday(duty)) hits.push({ date: duty, name: h?.name ?? 'Sunday', holiday: !!h })
  }
  if (!hits.length) return null
  const first = hits.find((h) => h.holiday) ?? hits[0]
  return `${first.holiday ? 'Holiday work' : 'Rest day work'} · ${first.name}${hits.length > 1 ? ` +${hits.length - 1} more day${hits.length > 2 ? 's' : ''}` : ''}`
}
