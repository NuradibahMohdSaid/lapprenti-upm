/**
 * calendar.js — puts hall bookings into the restaurant's Google Calendar.
 *
 * A new hall booking becomes a calendar event (title, time, guests, package, meal and the
 * customer's contact details); cancelling the booking in the admin dashboard deletes it.
 * Each restaurant event the team publishes gets one entry too, showing how many seats are booked.
 *
 * Signs in to Google as a service account (no extra npm package: the token request is signed
 * with Node's own crypto). Needs, in server/.env or Vercel's Environment Variables:
 *   GOOGLE_CALENDAR_ID            the calendar's ID (Google Calendar -> Settings -> Integrate calendar)
 *   GOOGLE_SERVICE_ACCOUNT_EMAIL  ...@...iam.gserviceaccount.com (the calendar must be shared with it:
 *                                 "Make changes and see all event details")
 *   GOOGLE_PRIVATE_KEY            "private_key" from the service account's JSON key file
 * Without them, nothing is sent and bookings work as before.
 *
 * Calendar problems never stop a booking: errors are logged and the booking is still saved.
 */
const crypto = require('crypto');

const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/calendar/v3/calendars/';
const TZ = 'Asia/Kuala_Lumpur';

const calendarEnabled = () => !!(process.env.GOOGLE_CALENDAR_ID && process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY);

/* the key may be pasted with real line breaks, or as one line with \n in it (usual in .env files) */
const privateKey = () => String(process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n').replace(/^["']|["']$/g, '');

/* ---------- sign-in: a signed JWT is swapped for an access token (valid 1 hour, cached) ---------- */
let cached = null;   // { token, expires }
const b64url = v => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

function signedAssertion(now = Math.floor(Date.now() / 1000)) {
  const head = b64url({ alg: 'RS256', typ: 'JWT' });
  const claims = b64url({ iss: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 });
  const signature = crypto.createSign('RSA-SHA256').update(`${head}.${claims}`).sign(privateKey()).toString('base64url');
  return `${head}.${claims}.${signature}`;
}

async function accessToken() {
  if (cached && cached.expires > Date.now() + 60 * 1000) return cached.token;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: signedAssertion() }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status}): ${json.error_description || json.error?.message || json.error || 'unknown error'}`);
  cached = { token: json.access_token, expires: Date.now() + (json.expires_in || 3600) * 1000 };
  return cached.token;
}

/* the service account can sign in (the holiday calendar is public, so the staff calendar ID isn't needed) */
const googleEnabled = () => !!(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY);

/* read events from another calendar, e.g. Google's public holiday calendar */
async function listEvents(calendarId, query) {
  const res = await fetch(API + encodeURIComponent(calendarId) + '/events?' + new URLSearchParams(query), {
    headers: { Authorization: 'Bearer ' + await accessToken() },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google Calendar read failed (${res.status}): ${json.error?.message || 'unknown error'}`);
  return json.items || [];
}

async function call(method, path, body) {
  const res = await fetch(API + encodeURIComponent(process.env.GOOGLE_CALENDAR_ID) + path, {
    method,
    headers: { Authorization: 'Bearer ' + await accessToken(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Google Calendar ${method} failed (${res.status}): ${json.error?.message || 'unknown error'}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/* ---------- booking -> calendar event ---------- */
const pad = n => String(n).padStart(2, '0');
/* 'YYYY-MM-DD' + 'HH:MM' + hours -> Malaysia-time start and end, e.g. 2026-12-20T19:00:00 */
function times(date, time, hours) {
  const start = new Date(`${date}T${time}:00Z`);   // read as a plain clock time; the time zone goes in separately
  const end = new Date(start.getTime() + (parseFloat(hours) || 4) * 3600 * 1000);
  const fmt = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00`;
  return { start: { dateTime: fmt(start), timeZone: TZ }, end: { dateTime: fmt(end), timeZone: TZ } };
}

function eventFor(b, { typeName = '', packageName = '' } = {}) {
  const c = b.customer || {};
  const m = b.meal || {};
  const what = b.eventName || typeName || b.eventType || 'Hall booking';
  const lines = [
    `Booking reference: ${b.ref}`,
    `Event: ${what}${typeName && b.eventName ? ` (${typeName})` : ''}`,
    b.service === 'delivery' ? `CATERING DELIVERY to: ${b.venue || '-'}${b.serviceStyle ? ` (${b.serviceStyle})` : ''}` : 'At the L\'apprenti hall',
    `Guests: ${b.guests} pax${b.vip ? ` (VIP: ${b.vip})` : ''}${b.vegetarian ? ` · vegetarian meals: ${b.vegetarian}` : ''}`,
    b.seating ? `Seating: ${b.seating}` : null,
    (b.equipment || []).length ? `Equipment: ${b.equipment.join(', ')}` : null,
    `Package: ${packageName || b.packageId || '-'}`,
    `Total: RM ${(Number(b.total) || 0).toLocaleString('en-MY')}`,
    `Payment: ${b.payment || '-'}`,
    '',
    ...(m.appetizer || m.main ? [
      'Meal',
      `  Appetizer: ${m.appetizer || '-'}`,
      `  Main: ${m.main || '-'}`,
      `  Dessert: ${m.dessert || '-'}`,
      `  Drink: ${m.drinks || '-'}`,
    ] : ['Meal: set by the chef (buffet / hi-tea package); marketing team to confirm the menu with the customer']),
    '',
    'Customer',
    `  Name: ${c.name || '-'}`,
    `  Phone: ${c.phone || '-'}`,
    `  Email: ${c.email || '-'}`,
    c.company ? `  Department: ${c.company}` : null,
    c.address ? `  Address: ${c.address}` : null,
    b.special ? `\nSpecial requests: ${b.special}` : null,
    '',
    'Added automatically by the L\'apprenti booking system. Cancel the booking in the admin dashboard to remove this event.',
  ].filter(l => l !== null);
  return {
    summary: `${b.service === 'delivery' ? 'Catering delivery: ' : ''}${what} – ${b.guests} pax – ${b.ref}`,
    location: b.venue || "L'apprenti Restaurant, UPM",
    description: lines.join('\n'),
    ...times(b.date, b.time, b.duration),
    extendedProperties: { private: { bookingRef: String(b.ref) } },
  };
}

/* add a hall booking; returns the calendar event id, or '' when the calendar is off or Google fails */
async function addBooking(b, names) {
  if (!calendarEnabled() || b.kind === 'event' || !b.date || !b.time) return '';
  try {
    const ev = await call('POST', '/events', eventFor(b, names));
    return ev.id || '';
  } catch (e) {
    console.error('[calendar] could not add', b.ref, '-', e.message);
    return '';
  }
}

/* delete a booking's event; true when it is gone (already deleted counts as gone) */
async function removeEvent(eventId) {
  if (!calendarEnabled() || !eventId) return false;
  try {
    await call('DELETE', '/events/' + encodeURIComponent(eventId));
    return true;
  } catch (e) {
    if (e.status === 404 || e.status === 410) return true;
    console.error('[calendar] could not delete', eventId, '-', e.message);
    return false;
  }
}

/* ---------- restaurant events (published in the admin "Events" section) ----------
   One calendar entry per event, kept up to date: edited when staff edit the event or seats are
   reserved, deleted when the event is deleted. The calendar entry's id comes from the event's own
   id, so no extra database column is needed to find it again. */
const showId = id => 'lapevt' + Buffer.from(String(id)).toString('hex');   // Google allows 0-9 and a-v

function showFor(e, taken = 0) {
  const seats = parseInt(e.seats) || 0;
  const lines = [
    `Restaurant event${e.organiser ? ` by ${e.organiser}` : ''}`,
    `Seats booked: ${taken}${seats ? ` / ${seats}` : ''}`,
    `Price: RM ${(Number(e.price) || 0).toLocaleString('en-MY')} per person`,
    e.deadline ? `Reserve by: ${e.deadline.replace('T', ' ')}` : null,
    e.contact ? `Contact: ${e.contact}` : null,
    e.menu ? `\nMenu\n${String(e.menu).split('\n').map(l => l.trim()).filter(Boolean).map(l => '  ' + l).join('\n')}` : null,
    e.description ? `\n${e.description}` : null,
    '',
    'Added automatically by the L\'apprenti booking system. Edit or delete the event in the admin dashboard to change this entry.',
  ].filter(l => l !== null);
  const hours = (() => {
    if (!e.end) return 3;
    const [h1, m1] = e.start.split(':').map(Number), [h2, m2] = e.end.split(':').map(Number);
    const diff = (h2 * 60 + m2 - h1 * 60 - m1) / 60;
    return diff > 0 ? diff : 3;
  })();
  return {
    summary: `${e.title} – ${taken}${seats ? `/${seats}` : ''} seats booked`,
    location: e.venue || "L'apprenti Restaurant, UPM",
    description: lines.join('\n'),
    ...times(e.date, e.start, hours),
    status: 'confirmed',
    colorId: '5',   // yellow, so restaurant events stand apart from hall bookings
    extendedProperties: { private: { restaurantEvent: String(e.id) } },
  };
}

/* add or update an event's calendar entry; true when it worked */
async function syncShow(e, taken) {
  if (!calendarEnabled() || !e || !e.date || !e.start) return false;
  const body = showFor(e, taken);
  try {
    try {
      await call('PUT', '/events/' + showId(e.id), body);   // already there (a deleted one comes back too)
    } catch (err) {
      if (err.status !== 404) throw err;
      await call('POST', '/events', { id: showId(e.id), ...body });   // first time
    }
    return true;
  } catch (err) {
    console.error('[calendar] could not save event', e.title, '-', err.message);
    return false;
  }
}

const removeShow = id => removeEvent(showId(id));

module.exports = { calendarEnabled, googleEnabled, listEvents, addBooking, removeEvent, eventFor, syncShow, removeShow, showFor, showId, signedAssertion, _resetToken: () => { cached = null; } };
