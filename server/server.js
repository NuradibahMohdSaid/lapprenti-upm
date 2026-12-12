/**
 * server.js — L'apprenti UPM reservation system API (Express).
 *
 * Runs two ways:
 *   - on your computer:  npm run build && npm start   ->  http://localhost:3000
 *     (Express also serves the built website from dist/)
 *   - on Vercel:  api/index.js exports this app as a serverless function for /api/*,
 *     and Vercel serves the website itself.
 *
 * Data lives in PostgreSQL on Supabase (see db.js and prisma/schema.prisma) and sign-in uses
 * Supabase Auth (see auth.js), so nothing
 * here is kept in server memory between requests — Vercel may answer each request
 * with a different copy of the server.
 */
require('./env');
const express = require('express');
const cors = require('cors');
const path = require('path');

const db = require('./db');
const ai = require('./ai');
const dates = require('./dates');
const meals = require('./meals');
const mailer = require('./mailer');
const reminders = require('./reminders');
const storage = require('./storage');
const auth = require('./auth');
const calendar = require('./calendar');
const hours = require('./hours');
const { RULES } = require('./catalogue');   // booking rules from the staff Q&A (2 weeks' notice, minimum guests ...)
const holidays = require('./holidays');
const dashboard = require('./dashboard');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '5mb' }));   // room for a base64 event poster (Vercel's cap is 4.5 MB)
// built website (local only — on Vercel these folders are not part of the function)
const DIST = path.join(__dirname, '..', 'dist');
app.use(express.static(DIST));
app.use('/uploads', express.static(storage.LOCAL_DIR));   // posters saved locally when Supabase Storage is not set

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const sameEmail = email => ({ equals: String(email || '').trim(), mode: 'insensitive' });

/* Express 4 does not catch errors in async routes — this passes them to the error handler */
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* =========================================================
   SESSIONS — Supabase Auth access tokens (see auth.js)
   The website sends "Authorization: Bearer <access token>"; Supabase says who it belongs to.
========================================================= */
const findAdmin = email => db.prisma.admin.findFirst({ where: { email: sameEmail(email) } });

/* signed-in customer (or staff) — 401 when missing/expired */
const requireUser = wrap(async (req, res, next) => {
  const user = await auth.getUser(auth.tokenOf(req));
  if (!user || !user.email) return res.status(401).json({ error: 'Please sign in again.' });
  req.user = user;
  next();
});
/* staff only: a valid session whose email is in the admins table */
const requireAdmin = wrap(async (req, res, next) => {
  const user = await auth.getUser(auth.tokenOf(req));
  const admin = user && user.email && await findAdmin(user.email);
  if (!admin) return res.status(401).json({ error: 'Unauthorized — admin login required.' });
  req.admin = { id: admin.id, name: admin.name, email: admin.email };
  next();
});

/* =========================================================
   PUBLIC CATALOGUE
========================================================= */
app.get('/api/menu', wrap(async (req, res) => res.json(await db.all('menu'))));
app.get('/api/event-types', wrap(async (req, res) => res.json(await db.all('eventTypes'))));
app.get('/api/packages', wrap(async (req, res) => res.json(await db.all('packages'))));
/* the Meal step's choices come from the real menu (see meals.js) */
app.get('/api/meals', wrap(async (req, res) => res.json(await meals.mealOptions())));
app.get('/api/faq', wrap(async (req, res) => res.json(await db.all('faq'))));

/* =========================================================
   EVENTS  — public listing, detail and per-pax seat reservations
========================================================= */
/* event dates/times are Malaysia time */
const myTime = (date, time) => new Date(`${date}T${time || '00:00'}:00+08:00`);
const activeEventBookings = where => db.all('bookings', { kind: 'event', status: { not: 'cancelled' }, ...where });
function withSeats(e, bookings) {
  const taken = bookings.filter(b => b.eventId === e.id).reduce((s, b) => s + (parseInt(b.guests) || 0), 0);
  return { ...e, seatsTaken: taken, seatsLeft: Math.max(0, (parseInt(e.seats) || 0) - taken) };
}
/* why reservations are closed, or '' when open */
function closedReason(e, now = Date.now()) {
  if (myTime(e.date, e.start) <= now) return 'over';
  if (e.deadline && new Date(`${e.deadline}:00+08:00`) <= now) return 'deadline';
  if (e.seatsLeft <= 0) return 'full';
  return '';
}
app.get('/api/events', wrap(async (req, res) => {
  const [events, bookings] = await Promise.all([db.all('events'), activeEventBookings()]);
  const list = events.map(e => withSeats(e, bookings)).map(e => ({ ...e, closed: closedReason(e) }));
  res.json(list.sort((a, b) => myTime(a.date, a.start) - myTime(b.date, b.start)));
}));
app.get('/api/events/:id', wrap(async (req, res) => {
  const e = await db.find('events', req.params.id);
  if (!e) return res.status(404).json({ error: 'Event not found.' });
  const full = withSeats(e, await activeEventBookings({ eventId: e.id }));
  res.json({ ...full, closed: closedReason(full) });
}));
app.post('/api/events/:id/reserve', requireUser, wrap(async (req, res) => {
  const found = await db.find('events', req.params.id);
  if (!found) return res.status(404).json({ error: 'Event not found.' });
  const e = withSeats(found, await activeEventBookings({ eventId: found.id }));
  const why = closedReason(e);
  if (why) return res.status(400).json({ error: { over: 'This event has already started.', deadline: 'Reservations for this event have closed.', full: 'This event is fully booked.' }[why] });

  const b = req.body || {};
  const name = String(b.name || '').trim(), phone = String(b.phone || '').trim(), email = String(b.email || '').trim();
  const guests = parseInt(b.guests);
  if (!name || !phone) return res.status(400).json({ error: 'Name and phone number are required.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Invalid email address.' });
  if (!(guests >= 1)) return res.status(400).json({ error: 'Enter at least 1 guest.' });
  if (guests > e.seatsLeft) return res.status(400).json({ error: `Only ${e.seatsLeft} seat(s) left.` });
  if (b.agreePolicy !== true) return res.status(400).json({ error: 'Please agree to the reservation and cancellation policy.' });

  // reserve_event_seats() (prisma/security.sql) locks the event row, re-counts the seats and
  // inserts the booking in one step, so two people can never take the same last seats
  try {
    const booking = await db.reserveEventSeats({
      eventId: e.id, guests, name, phone, email,
      special: String(b.dietary || ''), payment: 'counter', account: req.user.email,   // paid at the restaurant on the day
    });
    await showInCalendar(e.id);   // the team's calendar shows the new seat count
    res.json({ ok: true, booking });
  } catch (err) {
    if (err.seatsLeft !== undefined) return res.status(400).json({ error: `Only ${err.seatsLeft} seat(s) left.` });
    throw err;
  }
}));

/* admin: save an uploaded poster (sent as a base64 data URL) and return its URL */
const POSTER_MAX = 3 * 1024 * 1024;
app.post('/api/admin/upload', requireAdmin, wrap(async (req, res) => {
  const m = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/.exec((req.body || {}).dataUrl || '');
  if (!m) return res.status(400).json({ error: 'Upload a PNG, JPG, WEBP or GIF image.' });
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > POSTER_MAX) return res.status(400).json({ error: 'Image must be 3 MB or smaller.' });
  const url = await storage.savePoster(buf, m[2] === 'jpeg' ? 'jpg' : m[2], m[1]);
  res.json({ url });
}));

/* =========================================================
   AVAILABILITY  (mock Google Calendar)
   GET /api/availability?year=2026&month=5   (month 0-indexed)
========================================================= */
app.get('/api/availability', wrap(async (req, res) => {
  const year = parseInt(req.query.year);
  const month = parseInt(req.query.month);
  if (!(year > 2000) || !(month >= 0 && month <= 11)) return res.status(400).json({ error: 'year and month (0-11) are required.' });
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const [hrs, booked] = await Promise.all([hours.loadHours(), hours.bookedDates({ date: { startsWith: prefix } })]);
  const days = new Date(year, month + 1, 0).getDate();
  const result = {}, notes = {}, blocks = {};
  for (let d = 1; d <= days; d++) {
    const iso = prefix + String(d).padStart(2, '0');
    result[iso] = hours.dayStatus(iso, hrs, booked);
    const h = hours.dayHours(iso, hrs);
    if (h.note) notes[iso] = h.note;
    if (h.block) blocks[iso] = h.block;
  }
  // ?details=1 also sends the hall hours, reasons and part-day closures (the booking form uses them)
  if (req.query.details) return res.json({ days: result, notes, blocks, openFrom: hrs.openFrom, openTo: hrs.openTo, noticeDays: RULES.noticeDays });
  res.json(result);
}));

/* =========================================================
   AUTH  — Supabase Auth
   customers: 6-digit email code · staff: email + password (stored hashed by Supabase)
========================================================= */
/* Supabase Auth errors carry the HTTP status to return */
const authRoute = fn => wrap(async (req, res) => {
  try { await fn(req, res); }
  catch (e) {
    if (e instanceof auth.AuthError) return res.status(e.status).json({ error: e.message });
    throw e;
  }
});

app.post('/api/auth/guest/send-otp', authRoute(async (req, res) => {
  const email = String((req.body || {}).email || '').trim();
  if (!email) return res.status(400).json({ error: 'Email address required.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Invalid email address.' });
  // staff email -> no code; the pop-up asks for the admin password instead
  if (await findAdmin(email)) return res.json({ admin: true });
  await auth.sendOtp(email);   // Supabase emails the code (via the SMTP set in the Supabase dashboard)
  res.json({ sent: true, message: 'Code sent to your email.' });
}));

app.post('/api/auth/guest/verify', authRoute(async (req, res) => {
  const { email, code } = req.body || {};
  if (!email || !/^\d{6,10}$/.test(String(code || ''))) return res.status(400).json({ error: 'Enter the code from your email.' });
  const { user, session } = await auth.verifyOtp(String(email).trim(), code);
  res.json({ verified: true, user: { type: 'guest', email: user.email }, session });
}));

/* new access token from a refresh token (sessions last about an hour) */
app.post('/api/auth/refresh', authRoute(async (req, res) => {
  const { refresh_token } = req.body || {};
  if (!refresh_token) return res.status(400).json({ error: 'refresh_token required.' });
  res.json({ session: await auth.refresh(refresh_token) });
}));

app.post('/api/auth/logout', wrap(async (req, res) => {
  const token = auth.tokenOf(req);
  if (token) await auth.logout(token);
  res.json({ ok: true });
}));

/* staff login: Supabase checks the password, our admins table says who is staff */
app.post('/api/admin/login', authRoute(async (req, res) => {
  const { email, password } = req.body || {};
  const admin = email && await findAdmin(email);
  if (!admin || !password) return res.status(401).json({ error: 'Invalid admin credentials.' });
  const { session } = await auth.passwordLogin(admin.email, password);
  res.json({ token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at,
    admin: { id: admin.id, name: admin.name, email: admin.email } });
}));

/* =========================================================
   AI MENU RECOMMENDATION
   POST { theme } -> 3-course suggestion
========================================================= */
async function matchTheme(theme) {
  const themes = await db.all('themes');
  const s = (theme || '').toLowerCase();
  for (const key of Object.keys(themes)) {
    if (themes[key].match.some(w => s.includes(w))) return { key, ...themes[key] };
  }
  const key = themes.western ? 'western' : Object.keys(themes)[0];
  return { key, ...themes[key] };
}
/* without Gemini: pick the real menu dishes that share the most words with the theme
   (and with the example dishes of the closest theme in the `themes` table) */
async function keywordRecommend(theme) {
  const m = await matchTheme(theme);
  const options = await meals.mealOptions();
  const examples = m ? [m.appetizer, m.main, m.dessert].filter(Boolean).map(d => d.slice(1).join(' ')).join(' ') : '';
  const words = `${theme} ${examples}`.toLowerCase().match(/[a-zà-ÿ]{3,}/g) || [];
  const score = d => words.filter(w => `${d.name} ${d.desc}`.toLowerCase().includes(w)).length;
  const pick = course => {
    const list = options[course];
    if (!list.length) return { name: '—', desc: '' };
    return list.reduce((best, d) => (score(d) > score(best) ? d : best), list[0]);
  };
  return {
    theme,
    matched: m ? m.key : 'custom',
    appetizer: pick('appetizer'),
    main: pick('main'),
    dessert: pick('dessert'),
    source: 'keyword'
  };
}
app.post('/api/recommend', wrap(async (req, res) => {
  const { theme } = req.body || {};
  if (!theme) return res.status(400).json({ error: 'Theme required.' });
  if (ai.aiEnabled()) {
    try { return res.json(await ai.recommendMenu({ theme })); }
    catch (e) { console.warn('AI recommend failed, using fallback:', e.message); }
  }
  res.json(await keywordRecommend(theme));
}));

/* =========================================================
   RAG-STYLE CHATBOT
   POST { message, lang } -> retrieves from FAQ/menu/events, generates reply
========================================================= */
async function keywordChat(message, L) {
  const s = (message || '').toLowerCase();
  const en = L === 'en';

  // 0) a date in the question -> answer from the calendar (past dates are flagged)
  const checked = await ai.checkDates(message);
  if (checked.length) {
    const word = { available: en ? 'available' : 'tersedia', pending: en ? 'on hold (pending)' : 'ditahan (menunggu)', booked: en ? 'already booked' : 'sudah ditempah', closed: en ? 'closed' : 'ditutup' };
    const lines = checked.map(c => {
      const day = dates.pretty(c.iso, L);
      if (c.when === 'past') return en
        ? `${day} has already passed (${-c.days} day${c.days === -1 ? '' : 's'} ago), so it can't be booked.`
        : `${day} sudah berlalu (${-c.days} hari lalu), jadi tidak boleh ditempah.`;
      const why = c.note ? ` (${c.note})` : '';
      const part = c.block && c.status !== 'closed' ? (en ? `, but no events can start from ${c.block[0]} to ${c.block[1]}` : `, tetapi tiada acara boleh bermula dari ${c.block[0]} hingga ${c.block[1]}`) : '';
      return en ? `${day}: the hall is ${word[c.status] || c.status}${part}${why}.` : `${day}: dewan ${word[c.status] || c.status}${part}${why}.`;
    });
    const tail = checked.some(c => c.when === 'past' || c.status !== 'available')
      ? (en ? ' Please pick another upcoming date. The "See Availability" calendar on the Reservation page shows open days.' : ' Sila pilih tarikh lain yang akan datang. Kalendar "Lihat Ketersediaan" di halaman Tempahan menunjukkan hari kosong.')
      : (en ? ' You can reserve it on the Reservation page.' : ' Anda boleh menempah di halaman Tempahan.');
    return lines.join('\n') + tail;
  }

  // 1) retrieval over FAQ knowledge base
  const faq = (await db.all('faq')).find(f => f.keywords.split(' ').some(k => k && s.includes(k)));

  if (/upcoming|event|acara|happening/.test(s)) {
    const upcoming = ai.upcomingEvents(await db.all('events'));
    if (!upcoming.length) return L === 'en' ? 'There are no upcoming events right now. Please check the Events page again soon.' : 'Tiada acara akan datang buat masa ini. Sila semak halaman Acara nanti.';
    const closed = L === 'en' ? ' (reservations closed)' : ' (tempahan ditutup)';
    const list = upcoming.map(e => `• ${e.title} — ${e.date}, ${e.start}–${e.end} · ${e.venue} · RM${e.price}/pax${e.reservationsClosed ? closed : ''}`).join('\n');
    return (L === 'en' ? 'Upcoming events:\n' : 'Acara akan datang:\n') + list;
  }
  if (/recommend|theme|tema|cadang|menu for|hawaii|malay|melayu|garden/.test(s)) {
    const m = await keywordRecommend(s);
    return L === 'en'
      ? `Based on your theme I'd suggest: ${m.appetizer.name} (appetizer), ${m.main.name} (main) and ${m.dessert.name} (dessert). Open "AI Menu Recommendation" to apply it.`
      : `Berdasarkan tema anda: ${m.appetizer.name} (pembuka), ${m.main.name} (utama) dan ${m.dessert.name} (pencuci mulut).`;
  }
  if (faq) return L === 'en' ? faq.answer_en : faq.answer_bm;
  if (/menu|food|makan|hidang/.test(s)) {
    return L === 'en'
      ? 'Our à-la-carte menu spans starters, mains, desserts and beverages. Visit the Menu page for the full list.'
      : 'Menu à-la-carte kami merangkumi pembuka, utama, pencuci mulut dan minuman. Lawati halaman Menu.';
  }
  if (/hello|hi|hai|salam|help|tolong/.test(s)) {
    return L === 'en'
      ? "Hi! I can help with availability, menus, event types, packages and bookings. What would you like to know?"
      : 'Hai! Saya boleh bantu dengan ketersediaan, menu, acara dan tempahan.';
  }
  return NO_ANSWER[L];
}
/* the reply when nothing matched: such questions are flagged for staff on the dashboard */
const NO_ANSWER = {
  en: "I couldn't find that in our menus, event calendar or FAQ. Could you rephrase, or reach our team at lapprentirestaurant.upm@gmail.com or +60 13-585 8669?",
  bm: 'Saya tidak menemui jawapan dalam menu, kalendar atau FAQ kami. Cuba tanya semula, atau hubungi kami di lapprentirestaurant.upm@gmail.com atau +60 13-585 8669.',
};

app.post('/api/chat', wrap(async (req, res) => {
  const { message, lang, history } = req.body || {};
  const L = lang === 'bm' ? 'bm' : 'en';

  let reply, source = 'keyword';
  if (ai.aiEnabled()) {
    try { reply = await ai.chatReply({ message, lang: L, history }); source = 'ai'; }
    catch (e) { console.warn('AI chat failed, using fallback:', e.message); }
  }
  if (!reply) reply = await keywordChat(message, L);

  // Léa could not answer: the AI adds [NO_ANSWER], the keyword fallback uses its "couldn't find" reply
  const answered = !/\[NO_ANSWER\]/.test(reply) && reply !== NO_ANSWER[L];
  reply = reply.replace(/\s*\[NO_ANSWER\]\s*/g, ' ').trim();

  // log the inquiry for the admin dashboard
  await db.insert('inquiries', { question: String(message || ''), reply, lang: L, source, answered, handled: false });
  res.json({ reply, source });
}));

/* =========================================================
   BOOKINGS
========================================================= */
app.post('/api/bookings', requireUser, wrap(async (req, res) => {   // customers must sign in, so reminders go to a checked email
  const b = req.body || {};
  if (!b.eventType || !b.packageId) return res.status(400).json({ error: 'Event type and package are required.' });
  const pkg = await db.find('packages', b.packageId);
  if (!pkg) return res.status(400).json({ error: 'That package is no longer available. Please pick another.' });
  /* the website checks these too; the server checks again so a bad request can't save an empty booking */
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) return res.status(400).json({ error: 'Please pick an event date.' });
  if (!/^\d{2}:\d{2}$/.test(b.time || '')) return res.status(400).json({ error: 'Please pick a start time.' });
  const delivery = b.service === 'delivery';   // catering delivered to the customer's venue (staff Q15)
  const guests = parseInt(b.guests) || 0;
  const minGuests = delivery ? RULES.minDeliveryGuests : RULES.minGuests;
  if (guests < minGuests) return res.status(400).json({ error: delivery ? `Catering delivery is for at least ${minGuests} guests.` : `Please enter at least ${minGuests} guests.` });
  if (delivery && !String(b.venue || '').trim()) return res.status(400).json({ error: 'Please tell us the venue to deliver to.' });
  const vip = Math.max(0, parseInt(b.vip) || 0), vegetarian = Math.max(0, parseInt(b.vegetarian) || 0);
  if (vip > guests || vegetarian > guests) return res.status(400).json({ error: 'VIP guests and vegetarian meals cannot be more than the total number of guests.' });
  const raw = b.customer || {};
  const cust = {
    name: raw.name, phone: raw.phone, ic: raw.ic,
    email: req.user.email,   // the signed-in account's email, not a typed one
    // billing-invoice details (older versions of the form sent jobId / billAddr)
    company: raw.company || '', address: raw.address || '',   // department / organisation and address (staff Q9)
    job: raw.job || raw.jobId || '', bill: raw.bill || raw.billAddr || '',   // billing-invoice extras
  };
  if (!String(cust.name || '').trim() || !String(cust.phone || '').trim() || !/^\S+@\S+\.\S+$/.test(String(cust.email || '').trim()))
    return res.status(400).json({ error: 'Please fill in your name, phone number and a valid email.' });
  if (!String(cust.company).trim() || !String(cust.address).trim())
    return res.status(400).json({ error: 'Please fill in your department / organisation and address.' });
  if (b.agreePolicy !== true) return res.status(400).json({ error: 'Please agree to the reservation and cancellation policy.' });
  const [day] = await ai.checkDates(b.date);
  if (!day) return res.status(400).json({ error: 'That date is not valid.' });
  if (day.when === 'past') return res.status(400).json({ error: 'That date has already passed. Please pick an upcoming date.' });
  if (day.days < RULES.noticeDays) return res.status(400).json({ error: `Bookings must be made at least ${RULES.noticeDays / 7} weeks (${RULES.noticeDays} days) before the event. For an earlier date, please contact us.` });
  if (day.status === 'booked') return res.status(400).json({ error: 'That date is already fully booked. Please pick another date.' });
  if (day.status === 'closed') return res.status(400).json({ error: `The restaurant is closed on that date${day.note ? ` (${day.note})` : ''}. Please pick another date.` });
  const timeProblem = hours.timeProblem(b.date, b.time, await hours.loadHours());
  if (timeProblem) return res.status(400).json({ error: timeProblem });
  const booking = await db.insert('bookings', {
    ref: 'LAP-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
    kind: 'hall', status: 'confirmed', total: pkg.price * guests,
    eventType: b.eventType, eventName: b.eventName || '', date: b.date || '', time: b.time || '',
    duration: b.duration || '', guests, special: b.special || '',
    packageId: pkg.id, meal: pkg.pickMeal === false ? {} : (b.meal || {}),   // buffet / hi-tea: the chef sets the menu
    service: delivery ? 'delivery' : 'hall',
    venue: delivery ? String(b.venue).trim() : '',
    serviceStyle: delivery ? String(b.serviceStyle || '') : '',
    budget: delivery ? String(b.budget || '') : '',
    seating: delivery ? '' : String(b.seating || ''),
    equipment: Array.isArray(b.equipment) ? b.equipment.map(String).slice(0, 10) : [],
    vip, vegetarian, invoice: b.invoice === true,
    customer: cust, payment: 'counter',   // paid at the restaurant on the event day
    account: req.user.email,   // the signed-in customer (from their Supabase session)
  });
  booking.calendarEventId = await addToCalendar(booking, pkg);   // the team's Google Calendar (skipped when not set up)
  res.json({ ok: true, booking });
}));

/* add or refresh a restaurant event's entry in the team's Google Calendar, with its seats booked so far */
async function showInCalendar(eventId) {
  if (!calendar.calendarEnabled() || !eventId) return;
  const e = await db.find('events', eventId).catch(() => null);
  if (!e) return;
  const taken = (await activeEventBookings({ eventId: e.id })).reduce((s, b) => s + (parseInt(b.guests) || 0), 0);
  await calendar.syncShow(e, taken);
}

/* put a hall booking in the restaurant's Google Calendar and remember the event, so a cancel can remove it */
async function addToCalendar(booking, pkg) {
  if (!calendar.calendarEnabled() || booking.kind === 'event') return '';
  const type = booking.eventType ? await db.find('eventTypes', booking.eventType).catch(() => null) : null;
  if (!pkg && booking.packageId) pkg = await db.find('packages', booking.packageId).catch(() => null);
  const eventId = await calendar.addBooking(booking, { typeName: type?.name || '', packageName: pkg?.name || '' });
  if (eventId) await db.update('bookings', booking.id, { calendarEventId: eventId });
  return eventId;
}
/* the signed-in customer's own bookings (profile page) — matched by login email or contact email */
app.get('/api/my-bookings', requireUser, wrap(async (req, res) => {
  const email = req.user.email;   // from the session — you can only see your own bookings
  res.json(await db.all('bookings', { OR: [{ account: sameEmail(email) }, { customerEmail: sameEmail(email) }] }));
}));
app.get('/api/bookings', requireAdmin, wrap(async (req, res) => res.json(await db.all('bookings'))));
app.put('/api/bookings/:id', requireAdmin, wrap(async (req, res) => {
  const { calendarEventId, ...changes } = req.body || {};   // eslint-disable-line no-unused-vars -- only the server sets this
  const before = await db.find('bookings', req.params.id);
  if (!before) return res.status(404).json({ error: 'Not found.' });
  let updated = await db.update('bookings', req.params.id, changes);
  /* keep the Google Calendar in step: a cancelled booking leaves it, a re-confirmed one comes back */
  if (changes.status === 'cancelled' && before.calendarEventId) {
    if (await calendar.removeEvent(before.calendarEventId)) updated = await db.update('bookings', updated.id, { calendarEventId: '' });
  } else if (changes.status && changes.status !== 'cancelled' && before.status === 'cancelled' && !before.calendarEventId) {
    updated.calendarEventId = await addToCalendar(updated);
  }
  if (before.kind === 'event' && changes.status && changes.status !== before.status) await showInCalendar(before.eventId);   // seat count changed
  res.json(updated);
}));

/* staff delete a booking once it is over (date passed) or cancelled — never an upcoming active one */
app.delete('/api/bookings/:id', requireAdmin, wrap(async (req, res) => {
  const b = await db.find('bookings', req.params.id);
  if (!b) return res.status(404).json({ error: 'Not found.' });
  const past = b.date && b.date < dates.todayMY();
  if (!past && b.status !== 'cancelled')
    return res.status(400).json({ error: 'Only past or cancelled bookings can be deleted. Cancel it first if it will not go ahead.' });
  if (b.calendarEventId) await calendar.removeEvent(b.calendarEventId);   // tidy the staff calendar too
  await db.remove('bookings', b.id);
  res.json({ deleted: true });
}));

/* =========================================================
   ADMIN AVAILABILITY  — hall hours, closed days, closures for a date
========================================================= */
app.get('/api/admin/availability', requireAdmin, wrap(async (req, res) => {
  const [h, hall] = await Promise.all([hours.loadHours(), db.find('hallHours', 'hall').catch(() => null)]);
  const today = dates.todayMY();
  res.json({
    openFrom: h.openFrom, openTo: h.openTo, closedDays: h.closedDays, overrides: Object.values(h.overrides),
    holidays: Object.entries(h.holidays).filter(([d]) => d >= today).sort().map(([date, name]) => ({ date, name })),
    holidaysSyncedAt: hall?.holidaysSyncedAt || null, holidaysConnected: calendar.googleEnabled(), holidayState: holidays.state(),
  });
}));
/* load public holidays from Google now (it also happens once a week by itself) */
app.post('/api/admin/holidays/sync', requireAdmin, wrap(async (req, res) => {
  try {
    const r = await holidays.sync();
    res.status(r.ok ? 200 : 400).json(r);
  } catch (e) {
    console.warn('Holiday sync failed:', e.message);
    res.status(502).json({ ok: false, error: 'Could not load holidays from Google: ' + e.message });
  }
}));
app.put('/api/admin/hall-hours', requireAdmin, wrap(async (req, res) => {
  const b = req.body || {};
  const openFrom = hours.TIME.test(b.openFrom) ? b.openFrom : hours.DEFAULT.openFrom;
  const openTo = hours.TIME.test(b.openTo) ? b.openTo : hours.DEFAULT.openTo;
  if (openFrom > openTo) return res.status(400).json({ error: 'The earliest start time must be before the latest.' });
  const closedDays = hours.parseDays((b.closedDays || []).join(',')).join(',');
  const data = { openFrom, openTo, closedDays };
  await db.prisma.hallHours.upsert({ where: { id: 'hall' }, create: { id: 'hall', ...data }, update: data });
  res.json({ ok: true, ...data, closedDays: hours.parseDays(closedDays) });
}));
app.put('/api/admin/availability/:date', requireAdmin, wrap(async (req, res) => {
  const date = req.params.date, b = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'Pick a date.' });
  const partial = hours.TIME.test(b.blockFrom) && hours.TIME.test(b.blockTo);
  if (partial && b.blockFrom >= b.blockTo) return res.status(400).json({ error: 'The closing time must be after the opening time.' });
  const status = partial ? 'available' : (['closed', 'booked', 'pending', 'available'].includes(b.status) ? b.status : 'closed');
  const data = { status, note: String(b.note || '').trim().slice(0, 120), blockFrom: partial ? b.blockFrom : '', blockTo: partial ? b.blockTo : '' };
  const row = await db.prisma.availabilityOverride.upsert({ where: { date }, create: { date, ...data }, update: data });
  res.json(row);
}));
app.delete('/api/admin/availability/:date', requireAdmin, wrap(async (req, res) => {
  await db.prisma.availabilityOverride.deleteMany({ where: { date: req.params.date } });
  res.json({ deleted: true });
}));

/* =========================================================
   ADMIN CRUD  (menu / events / packages / faq)
========================================================= */
['menu', 'events', 'packages', 'faq'].forEach(col => {
  app.post(`/api/admin/${col}`, requireAdmin, wrap(async (req, res) => {
    const saved = await db.insert(col, req.body || {});
    if (col === 'events') await showInCalendar(saved.id);
    res.json(saved);
  }));
  app.put(`/api/admin/${col}/:id`, requireAdmin, wrap(async (req, res) => {
    const u = await db.update(col, req.params.id, req.body || {});
    if (u && col === 'events') await showInCalendar(u.id);
    u ? res.json(u) : res.status(404).json({ error: 'Not found.' });
  }));
  app.delete(`/api/admin/${col}/:id`, requireAdmin, wrap(async (req, res) => {
    const deleted = await db.remove(col, req.params.id);
    if (col === 'events' && calendar.calendarEnabled()) await calendar.removeShow(req.params.id);
    res.json({ deleted });
  }));
});
app.get('/api/admin/inquiries', requireAdmin, wrap(async (req, res) => res.json(await db.all('inquiries'))));
app.put('/api/admin/inquiries/:id', requireAdmin, wrap(async (req, res) => {
  res.json(await db.update('inquiries', req.params.id, { handled: !!(req.body || {}).handled }));
}));

/* everything the Dashboard page shows, in one call: ?range=today|week|month (see dashboard.js) */
app.get('/api/admin/dashboard', requireAdmin, wrap(async (req, res) => res.json(await dashboard.build(req.query.range))));

/* =========================================================
   CONTACT US FORM  ->  messages table  ->  admin "Messages"
========================================================= */
app.post('/api/contact', wrap(async (req, res) => {
  const b = req.body || {};
  const clean = (v, max) => String(v || '').trim().slice(0, max);
  const msg = { name: clean(b.name, 100), phone: clean(b.phone, 30), email: clean(b.email, 150), message: clean(b.message, 2000), lang: b.lang === 'bm' ? 'bm' : 'en' };
  const en = msg.lang === 'en';
  if (!msg.name) return res.status(400).json({ error: en ? 'Please enter your name.' : 'Sila masukkan nama anda.' });
  if (!/^\S+@\S+\.\S+$/.test(msg.email)) return res.status(400).json({ error: en ? 'Please enter a valid email.' : 'Sila masukkan e-mel yang sah.' });
  if (!msg.message) return res.status(400).json({ error: en ? 'Please write your message.' : 'Sila tulis mesej anda.' });
  await db.insert('messages', msg);
  res.json({ ok: true });
}));
/* numbers for the admin sidebar badges:
   bookings / inquiries made after the time this staff member last opened that section (?bookings=ISO&inquiries=ISO),
   and Contact Us messages that are not marked as replied yet */
app.get('/api/admin/new-counts', requireAdmin, wrap(async (req, res) => {
  const since = v => { const d = new Date(String(v || '')); return isNaN(d) ? new Date() : d; };
  const [bookings, inquiries, messages] = await Promise.all([
    db.count('bookings', { createdAt: { gt: since(req.query.bookings) } }),
    db.count('inquiries', { at: { gt: since(req.query.inquiries) } }),
    db.count('messages', { replied: false }),
  ]);
  res.json({ bookings, inquiries, messages });
}));
app.get('/api/admin/messages', requireAdmin, wrap(async (req, res) => res.json(await db.all('messages'))));
app.put('/api/admin/messages/:id', requireAdmin, wrap(async (req, res) => {
  const u = await db.update('messages', req.params.id, { replied: !!(req.body || {}).replied });
  u ? res.json(u) : res.status(404).json({ error: 'Not found.' });
}));
app.delete('/api/admin/messages/:id', requireAdmin, wrap(async (req, res) => res.json({ deleted: await db.remove('messages', req.params.id) })));
app.get('/api/admin/stats', requireAdmin, wrap(async (req, res) => {
  res.json(await db.dashboardStats());   // admin_dashboard_stats() in prisma/security.sql
}));

/* =========================================================
   REMINDER EMAILS — Vercel Cron calls this once a day (see vercel.json).
   Vercel sends "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set.
========================================================= */
app.get('/api/cron/reminders', wrap(async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized.' });
  // public holidays from Google: refreshed here once a week (a failure never stops the reminders)
  const hol = await holidays.syncIfDue().catch(e => ({ ok: false, error: e.message }));
  if (!mailer.mailEnabled()) return res.json({ sent: [], holidays: hol, note: 'Email is not configured (GMAIL_USER / GMAIL_APP_PASSWORD).' });
  res.json({ sent: await reminders.checkReminders({ db, mailer }), holidays: hol });
}));

/* unknown /api route -> JSON 404 (instead of the website's HTML) */
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

/* local: the admin page of the built site */
app.get('/admin', (req, res) => res.sendFile(path.join(DIST, 'admin.html')));

/* any error in a route -> JSON message (details only in the server log) */
app.use((err, req, res, next) => {   // eslint-disable-line no-unused-vars
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large.' });
  console.error(`${req.method} ${req.originalUrl} failed:`, err.message);
  // the code expects a table or column the database doesn't have yet (schema changed, db:setup not run)
  if (err.code === 'P2021' || err.code === 'P2022')
    return res.status(500).json({ error: 'The database needs updating for this version. Run "npm run db:setup", then try again.' });
  res.status(500).json({ error: 'Server error — please try again.' });
});

module.exports = app;

/* `npm start` / `npm run server` on your computer */
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n  L'apprenti UPM running:`);
    console.log(`   Customer  ->  http://localhost:${PORT}`);
    console.log(`   Admin     ->  http://localhost:${PORT}/admin`);
    console.log(`   Database  ->  ${process.env.DATABASE_URL ? 'Supabase PostgreSQL (DATABASE_URL)' : 'NOT SET — add DATABASE_URL to server/.env, then run npm run db:setup'}`);
    console.log(`   Sign-in   ->  ${auth.authEnabled() ? 'Supabase Auth' : 'NOT SET — add SUPABASE_URL + SUPABASE_ANON_KEY to server/.env'}`);
    console.log(`   Posters   ->  ${storage.storageEnabled() ? 'Supabase Storage' : 'saved on this computer (set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY for Supabase Storage)'}`);
    console.log(`   AI (Léa)  ->  ${ai.aiEnabled()
      ? `ENABLED — Gemini ${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}`
      : 'offline fallback (set GEMINI_API_KEY in .env for real AI — free at aistudio.google.com/apikey)'}`);
    console.log(`   Reminders ->  ${mailer.mailEnabled()
      ? 'ON — emails customers the day before their event (checked every 15 min while running)'
      : 'off (needs the same Gmail settings)'}`);
    console.log(`   Calendar  ->  ${calendar.calendarEnabled()
      ? `ON — hall bookings and restaurant events go into Google Calendar ${process.env.GOOGLE_CALENDAR_ID}`
      : 'off (set GOOGLE_CALENDAR_ID + GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY)'}\n`);
    reminders.startReminders({ db, mailer });
  });
}
