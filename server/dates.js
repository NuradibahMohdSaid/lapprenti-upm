/**
 * dates.js — finds the dates a user wrote in a chat message and checks them,
 * so the chatbot never guesses about past or far-away dates.
 *
 * Understands (day first, the Malaysian way):
 *   3/12/25, 3/12/2025, 3-12-2025, 3.12.25, 3/12 (no year = next time that date comes),
 *   2025-12-03, 3 Dec 2025, 3rd December, December 3, 2025, 3hb Disember (Bahasa Melayu)
 *
 * All "today" checks use Malaysia time (UTC+8), also on Vercel whose servers run on UTC.
 */

const MONTHS = {
  jan: 1, january: 1, januari: 1,
  feb: 2, february: 2, februari: 2,
  mar: 3, march: 3, mac: 3,
  apr: 4, april: 4,
  may: 5, mei: 5,
  jun: 6, june: 6,
  jul: 7, july: 7, julai: 7,
  aug: 8, august: 8, ogos: 8, ogo: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, okt: 10, oktober: 10,
  nov: 11, november: 11,
  dec: 12, december: 12, dis: 12, disember: 12,
};
const MONTH_WORD = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');

const pad = n => String(n).padStart(2, '0');
const toIso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

/** today's date in Malaysia, as YYYY-MM-DD */
function todayMY() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** YYYY-MM-DD plus n days */
function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

function daysBetween(fromIso, toIsoStr) {
  const a = Date.parse(fromIso + 'T00:00:00Z'), b = Date.parse(toIsoStr + 'T00:00:00Z');
  return Math.round((b - a) / 86400000);
}

/** "Wed, 3 Dec 2025" */
function pretty(iso, lang = 'en') {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(lang === 'bm' ? 'ms-MY' : 'en-GB',
    { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function valid(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function fullYear(y) {
  if (y === undefined) return undefined;
  const n = Number(y);
  return n < 100 ? 2000 + n : n;
}

/** no year written -> the next time that day comes (this year, or next year if it has passed) */
function withYear(y, m, d, today) {
  if (y !== undefined) return y;
  const thisYear = Number(today.slice(0, 4));
  return toIso(thisYear, m, d) < today ? thisYear + 1 : thisYear;
}

/**
 * Returns [{ text, iso, guessedYear }] for every date in the message (no duplicates).
 */
function findDates(message, today = todayMY()) {
  const s = String(message || '');
  const found = [];
  const seen = new Set();
  const taken = []; // character ranges already used, so "2025-12-03" isn't also read as "12-03"
  const add = (text, start, y, m, d) => {
    if (taken.some(([a, b]) => start < b && start + text.length > a)) return;
    const guessedYear = y === undefined;
    const year = withYear(y, m, d, today);
    if (!valid(year, m, d)) return;
    taken.push([start, start + text.length]);
    const iso = toIso(year, m, d);
    if (seen.has(iso)) return;
    seen.add(iso);
    found.push({ text: text.trim(), iso, guessedYear });
  };
  let r;

  // 2025-12-03
  const isoRe = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;
  while ((r = isoRe.exec(s))) add(r[0], r.index, +r[1], +r[2], +r[3]);

  // 3/12/25, 3-12-2025, 3.12.25, 3/12
  const numRe = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?\b/g;
  while ((r = numRe.exec(s))) {
    if (r[0].includes('.') && !r[3]) continue; // "1.5 hours", "RM3.50" are not dates
    add(r[0], r.index, fullYear(r[3]), +r[2], +r[1]);
  }

  // 3 Dec 2025, 3rd December, 3hb Disember, 15 June
  const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th|hb)?\\s+(?:of\\s+)?(${MONTH_WORD})\\.?(?:,?\\s+(\\d{4}))?\\b`, 'gi');
  while ((r = dayFirst.exec(s))) add(r[0], r.index, fullYear(r[3]), MONTHS[r[2].toLowerCase()], +r[1]);

  // December 3, 2025 / June 15
  const monthFirst = new RegExp(`\\b(${MONTH_WORD})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, 'gi');
  while ((r = monthFirst.exec(s))) add(r[0], r.index, fullYear(r[3]), MONTHS[r[1].toLowerCase()], +r[2]);

  return found;
}

/** 'past' | 'today' | 'future', plus how many days away */
function timing(iso, today = todayMY()) {
  const diff = daysBetween(today, iso);
  return { when: diff < 0 ? 'past' : diff === 0 ? 'today' : 'future', days: diff };
}

module.exports = { todayMY, addDays, pretty, findDates, timing };
