/**
 * calendar-sync.js — puts every upcoming restaurant event into the team's Google Calendar.
 * New and edited events are synced automatically; run this once after setting up the calendar,
 * so the events that were published before it are added too:   npm run calendar:sync
 * Safe to run again: each event has one calendar entry, which is updated, never doubled.
 */
require('./env');
const db = require('./db');
const calendar = require('./calendar');

(async () => {
  if (!calendar.calendarEnabled()) {
    console.log('\n  Google Calendar is off: set GOOGLE_CALENDAR_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY in server/.env first.\n');
    process.exit(1);
  }
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);   // Malaysia date
  const events = (await db.all('events')).filter(e => e.date >= today);
  const bookings = await db.all('bookings', { kind: 'event', status: { not: 'cancelled' } });
  console.log(`\n  Adding ${events.length} upcoming event(s) to Google Calendar…`);
  let ok = 0;
  for (const e of events) {
    const taken = bookings.filter(b => b.eventId === e.id).reduce((s, b) => s + (parseInt(b.guests) || 0), 0);
    const done = await calendar.syncShow(e, taken);
    if (done) ok++;
    console.log(`   ${done ? 'ok  ' : 'FAIL'}  ${e.date}  ${e.title}`);
  }
  console.log(`\n  ${ok} of ${events.length} saved.\n`);
  await db.prisma.$disconnect();
  process.exit(ok === events.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
