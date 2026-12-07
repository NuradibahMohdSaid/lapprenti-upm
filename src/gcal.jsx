/* gcal.js — "Add to Google Calendar" link for a customer's booking.
   Opens Google Calendar with the event already filled in; the customer just presses Save.
   No sign-in or API key needed: it is a plain link to calendar.google.com. */

const pad = n => String(n).padStart(2, '0')
/* plain clock time -> 20261220T190000 (the time zone is sent separately, so it is right anywhere) */
const stamp = d => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`

/**
 * b: { date 'YYYY-MM-DD', time 'HH:MM', title, venue, bookingRef, guests }
 * end: 'HH:MM' end time (events), or hours: length in hours (hall bookings, default 4)
 * Returns '' when the booking has no date or time yet.
 */
export function googleCalendarUrl({ date, time, end, hours, title, venue, bookingRef, guests, details = '' }) {
  if (!date || !time) return ''
  const start = new Date(`${date}T${time}:00Z`)
  if (isNaN(start)) return ''
  let finish = end ? new Date(`${date}T${end}:00Z`) : null
  if (!finish || isNaN(finish) || finish <= start) finish = new Date(start.getTime() + (parseFloat(hours) || 4) * 3600000)
  const lines = [
    bookingRef && `Booking reference: ${bookingRef}`,
    guests && `Guests: ${guests} pax`,
    details,
    "L'apprenti Restaurant, UPM · https://lapprenti-upm.vercel.app",
  ].filter(Boolean)
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: title || "L'apprenti booking",
    dates: `${stamp(start)}/${stamp(finish)}`,
    ctz: 'Asia/Kuala_Lumpur',
    location: venue || "L'apprenti Restaurant, UPM",
    details: lines.join('\n'),
  })
  return 'https://calendar.google.com/calendar/render?' + q
}

/* the button itself: opens in a new tab */
export function AddToCalendar({ label, className = 'btn btn-ghost', ...booking }) {
  const url = googleCalendarUrl(booking)
  if (!url) return null
  return <a className={className} href={url} target="_blank" rel="noopener noreferrer">{label}</a>
}
