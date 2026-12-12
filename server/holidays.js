/**
 * holidays.js — Malaysian public holidays, loaded from Google's public "Holidays in Malaysia"
 * calendar with the same service account as the staff calendar (GOOGLE_SERVICE_ACCOUNT_EMAIL +
 * GOOGLE_PRIVATE_KEY in .env — no extra set-up).
 *
 *   Kept:     national public holidays + those of HOLIDAY_STATE (default Selangor, where UPM is)
 *   Skipped:  observances (not days off) and other states' holidays
 *
 * Saved in the holidays table; hours.js treats a holiday like a weekly closed day, so staff can
 * still open the hall that day (Admin -> Availability -> "Open this day").
 * Refreshed weekly by the daily cron (vercel.json), and by "Sync now" in the admin page.
 */
const db = require('./db');
const dates = require('./dates');
const calendar = require('./calendar');

const HOLIDAY_CALENDAR = 'en.malaysia#holiday@group.v.calendar.google.com';
const state = () => (process.env.HOLIDAY_STATE || 'Selangor').trim();
const WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * Is this Google holiday a day off here? Google writes it in the description:
 *   "Public holiday"                          -> national: keep
 *   "Public holiday in Kedah, Kelantan, ..."  -> regional: keep only if our state is listed
 *   "Observance"                              -> not a day off: skip
 */
function keep(ev, st = state()) {
  const text = `${ev.description || ''} ${ev.summary || ''}`;
  if (!/public holiday|cuti umum/i.test(text) || /observance/i.test(ev.description || '')) return false;
  const regional = /public holiday in ([^\n.]+)/i.exec(ev.description || '') || /\(regional holiday\)/i.test(ev.summary || '');
  if (!regional) return true;
  return new RegExp(`\\b${st.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(ev.description || '');
}

/* Google events -> { 'YYYY-MM-DD': 'Name' } (multi-day holidays give every day; same-day names joined) */
function toDays(events, st = state()) {
  const out = {};
  for (const ev of events) {
    if (!ev.start?.date || !keep(ev, st)) continue;
    const name = String(ev.summary || 'Public holiday').replace(/\s*\(regional holiday\)\s*/i, '').trim();
    const last = ev.end?.date ? dates.addDays(ev.end.date, -1) : ev.start.date;   // Google's end date is exclusive
    for (let d = ev.start.date; d <= last; d = dates.addDays(d, 1)) {
      out[d] = out[d] && !out[d].includes(name) ? `${out[d]} / ${name}` : (out[d] || name);
    }
  }
  return out;
}

/* load the next ~13 months from Google into the holidays table */
async function sync() {
  if (!calendar.googleEnabled()) return { ok: false, error: 'Google is not connected (GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY).' };
  const today = dates.todayMY();
  const events = await calendar.listEvents(HOLIDAY_CALENDAR, {
    timeMin: `${today}T00:00:00+08:00`, timeMax: `${dates.addDays(today, 400)}T00:00:00+08:00`,
    singleEvents: 'true', orderBy: 'startTime', maxResults: '250',
  });
  const days = toDays(events);
  const now = new Date();
  for (const [date, name] of Object.entries(days)) {
    await db.prisma.holiday.upsert({ where: { date }, create: { date, name, syncedAt: now }, update: { name, syncedAt: now } });
  }
  // upcoming holidays Google no longer lists (moved or removed) go too; past ones stay as history
  await db.prisma.holiday.deleteMany({ where: { date: { gte: today }, syncedAt: { lt: now } } });
  await db.prisma.hallHours.upsert({ where: { id: 'hall' }, create: { id: 'hall', holidaysSyncedAt: now }, update: { holidaysSyncedAt: now } });
  return { ok: true, count: Object.keys(days).length, syncedAt: now, state: state() };
}

/* the cron calls this daily; it only goes to Google once a week */
async function syncIfDue() {
  if (!calendar.googleEnabled()) return null;
  const row = await db.find('hallHours', 'hall').catch(() => null);
  if (row?.holidaysSyncedAt && Date.now() - new Date(row.holidaysSyncedAt).getTime() < WEEK) return null;
  return sync();
}

module.exports = { HOLIDAY_CALENDAR, keep, toDays, sync, syncIfDue, state };
