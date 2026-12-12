/**
 * hours.js — when the hall can be booked. One place for the rules, used by the calendar,
 * the booking check and Léa:
 *   - normal hours: earliest / latest start time, and weekly closed days   (hall_hours table)
 *   - staff changes for a date: closed (e.g. emergency), booked, pending or available,
 *     with a reason, and optionally only part of the day blocked          (availability_overrides)
 *   - real bookings, then a sample pattern for the remaining days so the prototype calendar looks lived-in
 * Staff set all of this in the admin dashboard -> Availability.
 */
const db = require('./db');

const DEFAULT = { openFrom: '08:00', openTo: '22:00', closedDays: [] };
const TIME = /^\d{2}:\d{2}$/;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const parseDays = v => String(v || '').split(',').map(s => parseInt(s, 10)).filter(n => n >= 0 && n <= 6);
const weekday = iso => new Date(`${iso}T00:00:00Z`).getUTCDay();

/* everything the rules need, read once */
async function loadHours() {
  const [row, rows] = await Promise.all([
    db.find('hallHours', 'hall').catch(() => null),
    db.prisma.availabilityOverride.findMany({ orderBy: { date: 'asc' } }),
  ]);
  return {
    openFrom: row && TIME.test(row.openFrom) ? row.openFrom : DEFAULT.openFrom,
    openTo: row && TIME.test(row.openTo) ? row.openTo : DEFAULT.openTo,
    closedDays: row ? parseDays(row.closedDays) : DEFAULT.closedDays,
    overrides: Object.fromEntries(rows.map(r => [r.date, r])),
  };
}

/* sample pattern for days nobody has booked or set (prototype only) */
function sample(iso) {
  const [, m, d] = iso.split('-').map(Number);
  const r = (d * 7 + (m - 1) * 3) % 9;
  if (r === 0 || r === 4) return 'booked';
  if (r === 2) return 'pending';
  return 'available';
}

/* a day's status: closed | booked | pending | available */
function dayStatus(iso, hours, bookedDates) {
  const o = hours.overrides[iso];
  if (o && o.status === 'closed' && !o.blockFrom) return 'closed';   // staff closed the whole day
  if (bookedDates.has(iso)) return 'booked';                         // a real booking
  if (o && o.status) return o.status === 'closed' ? 'available' : o.status;   // staff set it (beats the weekly closed day); part-day closures stay bookable outside the blocked hours
  if (hours.closedDays.includes(weekday(iso))) return 'closed';      // normal closed day
  return sample(iso);
}

/* the start times allowed on a day, and the part of the day blocked (if any) */
function dayHours(iso, hours) {
  const o = hours.overrides[iso];
  const block = o && TIME.test(o.blockFrom) && TIME.test(o.blockTo) ? [o.blockFrom, o.blockTo] : null;
  return { openFrom: hours.openFrom, openTo: hours.openTo, block, note: (o && o.note) || '' };
}

/* '' when the start time is fine, otherwise why not */
function timeProblem(iso, time, hours) {
  const h = dayHours(iso, hours);
  if (time < h.openFrom || time > h.openTo) return `Events can start between ${h.openFrom} and ${h.openTo}.`;
  if (h.block && time >= h.block[0] && time < h.block[1])
    return `The hall is not available from ${h.block[0]} to ${h.block[1]} on that day${h.note ? ` (${h.note})` : ''}. Please pick another time.`;
  return '';
}

/* the dates real (not cancelled) bookings take */
async function bookedDates(where = {}) {
  const rows = await db.all('bookings', { status: { not: 'cancelled' }, date: { not: '' }, ...where });
  return new Set(rows.map(b => b.date));
}

/* one line for Léa's knowledge base */
function describeHours(hours) {
  const closed = hours.closedDays.map(d => DAY_NAMES[d]);
  return `Events can start between ${hours.openFrom} and ${hours.openTo}.${closed.length ? ` The hall is normally closed on ${closed.join(', ')}.` : ''}`;
}

module.exports = { DEFAULT, TIME, loadHours, dayStatus, dayHours, timeProblem, bookedDates, describeHours, parseDays };
