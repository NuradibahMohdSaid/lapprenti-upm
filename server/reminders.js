/**
 * reminders.js — emails each customer once, the day before their event.
 *
 * A booking gets its reminder when its event is TOMORROW (Malaysia time), or later
 * TODAY if it was booked too late for the day-before email. After sending, the booking
 * is marked with `reminderSent` so it is never emailed twice.
 *
 * Who runs the check:
 *   - on Vercel: Vercel Cron calls GET /api/cron/reminders once a day at 9:00 am
 *     Malaysia time (see vercel.json)
 *   - on your computer: `npm start` checks every 15 minutes while it is running
 * Only works when Gmail is configured (see mailer.js).
 */
const EVERY = 15 * 60 * 1000;
const MY = 8 * 60 * 60 * 1000;   // Malaysia is UTC+8

/* booking dates/times are Malaysia time, whatever time zone the server runs in */
const startOf = b => (b.date ? new Date(`${b.date}T${b.time || '00:00'}:00+08:00`) : null);
const myDate = ms => new Date(ms + MY).toISOString().slice(0, 10);   // 'YYYY-MM-DD' in Malaysia
const whenText = d => d.toLocaleString('en-MY', {
  timeZone: 'Asia/Kuala_Lumpur', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hour12: true,
});

/* bookings that should get their reminder now */
function dueBookings(bookings, now) {
  const today = myDate(now);
  const tomorrow = myDate(now + 24 * 60 * 60 * 1000);
  return bookings.filter(b => {
    const start = startOf(b);
    if (!start || isNaN(start) || b.status === 'cancelled' || b.reminderSent) return false;
    if (start <= now) return false;   // already started
    return b.date === tomorrow || b.date === today;
  });
}

let running = false;
async function checkReminders({ db, mailer, now = Date.now() }) {
  if (running || !mailer.mailEnabled()) return [];
  running = true;
  const sent = [];
  try {
    const today = myDate(now), tomorrow = myDate(now + 24 * 60 * 60 * 1000);
    const [types, bookings] = await Promise.all([
      db.all('eventTypes'),
      // only the bookings that could be due, instead of the whole table
      db.all('bookings', { date: { in: [today, tomorrow] }, reminderSent: null, status: { not: 'cancelled' }, NOT: { ref: { startsWith: 'DEMO-' } } }),   // demo data (seed-demo.js) gets no emails
    ]);
    for (const b of dueBookings(bookings, now)) {
      const to = b.account || (b.customer && b.customer.email);
      if (!to) continue;
      const type = types.find(t => t.id === b.eventType);
      try {
        await mailer.sendReminderEmail({
          to, booking: b,
          eventLabel: b.eventName || (type ? type.name : b.eventType),
          when: whenText(startOf(b)),
        });
        await db.update('bookings', b.id, { reminderSent: new Date(now).toISOString() });
        sent.push(b.ref);
        console.log(`   Reminder  ->  sent for ${b.ref} to ${to}`);
      } catch (e) {
        console.warn(`Reminder for ${b.ref} failed (will retry):`, e.message);
      }
    }
  } finally {
    running = false;
  }
  return sent;
}

/* local only: check now and every 15 minutes */
function startReminders({ db, mailer }) {
  const run = () => checkReminders({ db, mailer }).catch(e => console.warn('Reminder check failed:', e.message));
  run();
  setInterval(run, EVERY);
}

module.exports = { startReminders, checkReminders, dueBookings };
