// shifts: a job's daily shift can end after midnight (end time at or before the start time = ends the next morning).
// A full 9-hour duty that crosses midnight is a NIGHT SHIFT and counts as the next day's duty (client rule, 3 Dec 2026).
// Same rules as the database's job_shifts() / shift_is_night() (migration 20261203003818_night_shift).

const toMins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** Ends the next morning. */
export const crossesMidnight = (start: string, end: string) => toMins(end) <= toMins(start)

/** Minutes from start to end, across midnight when it crosses. */
export const shiftMinutes = (start: string, end: string) => toMins(end) - toMins(start) + (crossesMidnight(start, end) ? 1440 : 0)

/** 9 hours = a normal 8 AM – 5 PM duty with its 1-hour break. */
export const isNightShift = (start: string, end: string) => crossesMidnight(start, end) && shiftMinutes(start, end) >= 9 * 60

const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const dayName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** A short note for the form and the job: "Night shift · counts as Fri, Dec 4 duty" or "Ends the next morning (overtime)". */
export function shiftNote(start: string, end: string, startDate?: string): string | null {
  if (!start || !end || !crossesMidnight(start, end)) return null
  if (!isNightShift(start, end)) return 'Ends the next morning (overtime)'
  return startDate ? `Night shift · counts as ${dayName(addDay(startDate, 1))} duty` : 'Night shift · counts as the next day\'s duty'
}

type Times = { start_date: string; end_date: string; start_time: string; end_time: string }

/** Do two jobs' shifts overlap in time on any day (night shifts run into the next morning)? */
export function shiftsOverlap(a: Times, b: Times): boolean {
  const spans = (j: Times) => {
    const out: [number, number][] = []
    const len = shiftMinutes(j.start_time, j.end_time) * 60000
    for (let d = Date.parse(`${j.start_date}T00:00:00Z`); d <= Date.parse(`${j.end_date}T00:00:00Z`); d += 86400000) {
      const s = d + toMins(j.start_time) * 60000
      out.push([s, s + len])
    }
    return out
  }
  const bs = spans(b)
  return spans(a).some(([s1, e1]) => bs.some(([s2, e2]) => s1 < e2 && s2 < e1))
}
