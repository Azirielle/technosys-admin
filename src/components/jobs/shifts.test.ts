// Run: npx tsx src/components/jobs/shifts.test.ts
import assert from 'node:assert/strict'
import { crossesMidnight, isNightShift, shiftMinutes, shiftNote, shiftsOverlap } from './shifts'

assert.equal(crossesMidnight('08:00', '17:00'), false)
assert.equal(crossesMidnight('17:00', '02:00'), true)
assert.equal(shiftMinutes('17:00', '02:00'), 540)
assert.equal(isNightShift('17:00', '02:00'), true) // the client's 5 PM – 2 AM example
assert.equal(isNightShift('17:00', '23:00'), false) // overtime, same day
assert.equal(isNightShift('20:00', '01:00'), false) // past midnight but only 5 h: overtime
assert.equal(shiftNote('17:00', '02:00', '2026-12-07'), 'Night shift · counts as Tue, Dec 8 duty')
assert.equal(shiftNote('20:00', '01:00'), 'Ends the next morning (overtime)')
assert.equal(shiftNote('08:00', '17:00'), null)

const day = { start_date: '2026-12-08', end_date: '2026-12-08', start_time: '08:00', end_time: '17:00' }
const night = { start_date: '2026-12-07', end_date: '2026-12-07', start_time: '17:00', end_time: '02:00' }
assert.equal(shiftsOverlap(day, night), false) // Mon night ends 2 AM Tue, Tue day job starts 8 AM
assert.equal(shiftsOverlap({ ...day, start_time: '01:00', end_time: '05:00' }, night), true)
assert.equal(shiftsOverlap({ ...day, start_date: '2026-12-07', end_date: '2026-12-07', start_time: '20:00', end_time: '23:00' }, night), true)
console.log('shifts: all checks passed')
