/**
 * dashboard.js — everything the admin Dashboard page shows, worked out in one call
 * (GET /api/admin/dashboard?range=today|week|month).
 *
 *   period     today / this week (from Monday) / this month (from the 1st), in Malaysia time,
 *              compared with the same stretch of the period before (yesterday, last week, last month)
 *   stats      new bookings, expected revenue (pay at the venue, so "expected"), chat questions, messages
 *   today      hall and event reservations taking place today
 *   attention  bookings in the next 3 days (to call the customer if needed), unread Contact Us
 *              messages, chat questions Léa could not answer
 *   charts     bookings per day, popular packages, booking status
 *   chatbot    most asked questions and the ones Léa could not answer
 */
const db = require('./db');
const dates = require('./dates');

const DAY = 24 * 60 * 60 * 1000;
const RANGES = ['today', 'week', 'month'];
const COMPARE = { today: 'yesterday', week: 'last week', month: 'last month' };

const startOfMY = iso => new Date(`${iso}T00:00:00+08:00`);                       // midnight in Malaysia
const myDate = d => new Date(new Date(d).getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);

/* [from, to) of the chosen period and of the same stretch before it */
function periods(range, now = new Date()) {
  const today = myDate(now);
  let start, prevStart;
  if (range === 'today') {
    start = startOfMY(today);
    prevStart = new Date(start.getTime() - DAY);
  } else if (range === 'week') {
    const back = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;            // days since Monday
    start = startOfMY(dates.addDays(today, -back));
    prevStart = new Date(start.getTime() - 7 * DAY);
  } else {
    start = startOfMY(today.slice(0, 8) + '01');
    const [y, m] = today.split('-').map(Number);
    const prev = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
    prevStart = startOfMY(prev);
  }
  const elapsed = now.getTime() - start.getTime();
  const prevEnd = new Date(Math.min(prevStart.getTime() + elapsed, start.getTime()));
  return { today, cur: [start, now], prev: [prevStart, prevEnd] };
}

const within = (d, [a, b]) => { const t = new Date(d).getTime(); return t >= a.getTime() && t < b.getTime(); };
const sum = (list, f) => list.reduce((n, x) => n + (Number(f(x)) || 0), 0);
const stat = (cur, prev) => ({ value: cur, prev, change: prev ? Math.round(((cur - prev) / prev) * 100) : (cur ? null : 0) });
const norm = q => String(q || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

/* a hall booking with no 3-course choice = a chef's-menu package (buffet / hi-tea) */
const needsMenu = b => b.kind === 'hall' && !(b.meal && b.meal.main) && !b.menuConfirmed;
const FINAL_PAX_DAYS = require('./catalogue').RULES.finalPaxDays;

async function build(rangeIn) {
  const range = RANGES.includes(rangeIn) ? rangeIn : 'week';
  const now = new Date();
  const { today, cur, prev } = periods(range, now);
  const since = prev[0];
  const trendDays = range === 'month' ? 30 : 7;
  const trendFrom = startOfMY(dates.addDays(today, -(trendDays - 1)));
  const earliest = new Date(Math.min(since.getTime(), trendFrom.getTime()));

  const soonTo = dates.addDays(today, 3);   // tomorrow … 3 days ahead (today has its own list)
  const soonWhere = { date: { gt: today, lte: soonTo }, status: { not: 'cancelled' } };
  const [recent, todays, soon, packages, eventTypes, msgs, unreadCount, inqs, unanswered, unansweredCount, soonCount] = await Promise.all([
    db.all('bookings', { createdAt: { gte: earliest } }),
    db.all('bookings', { date: today, status: { not: 'cancelled' } }),
    db.prisma.booking.findMany({ where: soonWhere, orderBy: [{ date: 'asc' }, { time: 'asc' }], take: 5 }),
    db.all('packages'),
    db.all('eventTypes').catch(() => []),
    db.prisma.message.findMany({ where: { replied: false }, orderBy: { at: 'desc' }, take: 5 }),
    db.count('messages', { replied: false }),
    db.prisma.inquiry.findMany({ where: { at: { gte: since } }, orderBy: { at: 'desc' } }),
    db.prisma.inquiry.findMany({ where: { answered: false, handled: false }, orderBy: { at: 'desc' }, take: 5 }),
    db.count('inquiries', { answered: false, handled: false }),
    db.count('bookings', soonWhere),
  ]);
  /* chef's-menu bookings (buffet / hi-tea: no 3-course choice saved) whose menu staff still have to agree with the customer */
  const menuTodo = (await db.prisma.booking.findMany({
    where: { kind: 'hall', status: { not: 'cancelled' }, menuConfirmed: false, date: { gte: today } },
    orderBy: [{ date: 'asc' }, { time: 'asc' }],
  })).filter(needsMenu);
  const msgCounts = await Promise.all([cur, prev].map(([a, b]) => db.count('messages', { at: { gte: a, lt: b } })));

  /* ---- stat cards ---- */
  const live = b => b.status !== 'cancelled';
  const inCur = recent.filter(b => within(b.createdAt, cur));
  const inPrev = recent.filter(b => within(b.createdAt, prev));
  const curInq = inqs.filter(q => within(q.at, cur));
  const prevInq = inqs.filter(q => within(q.at, prev));
  const stats = {
    bookings: stat(inCur.filter(live).length, inPrev.filter(live).length),
    revenue: stat(sum(inCur.filter(live), b => b.total), sum(inPrev.filter(live), b => b.total)),
    questions: stat(curInq.length, prevInq.length),
    messages: stat(msgCounts[0], msgCounts[1]),
  };

  const typeName = Object.fromEntries(eventTypes.map(e => [e.id, e.name]));   // "Full Day Meeting", not meeting-full

  /* ---- today's reservations ---- */
  const todayList = todays
    .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
    .map(b => ({
      id: b.id, ref: b.ref, time: b.time, kind: b.kind, status: b.status, guests: b.guests,
      title: b.kind === 'event' ? (b.eventName || 'Event seats') : (b.eventName || typeName[b.eventType] || b.eventType || 'Hall booking'),
      type: b.kind === 'event' ? 'Event seats' : typeName[b.eventType] || b.eventType, name: b.customer?.name || '', phone: b.customer?.phone || '',
    }));

  /* ---- charts ---- */
  const trend = [];
  for (let i = trendDays - 1; i >= 0; i--) {
    const iso = dates.addDays(today, -i);
    const day = recent.filter(b => myDate(b.createdAt) === iso);
    trend.push({ date: iso, bookings: day.filter(live).length, revenue: sum(day.filter(live), b => b.total) });
  }
  const pkgName = Object.fromEntries(packages.map(p => [p.id, p.name]));
  const byPkg = {};
  for (const b of inCur.filter(b => live(b) && b.kind !== 'event' && b.packageId)) {
    const k = pkgName[b.packageId] || b.packageId;
    byPkg[k] = byPkg[k] || { name: k, bookings: 0, revenue: 0 };
    byPkg[k].bookings++; byPkg[k].revenue += b.total || 0;
  }
  const eventSeats = inCur.filter(b => live(b) && b.kind === 'event');
  if (eventSeats.length) byPkg['Event seats'] = { name: 'Event seats', bookings: eventSeats.length, revenue: sum(eventSeats, b => b.total) };
  const status = ['confirmed', 'cancelled'].map(s => ({ status: s, count: inCur.filter(b => b.status === s).length }));

  /* ---- chatbot insights ---- */
  const groups = {};
  for (const q of curInq) {
    const k = norm(q.question);
    if (!k) continue;
    groups[k] = groups[k] || { question: q.question.trim(), count: 0, answered: 0 };
    groups[k].count++; if (q.answered) groups[k].answered++;
  }
  const topQuestions = Object.values(groups).sort((a, b) => b.count - a.count).slice(0, 6);
  const missed = curInq.filter(q => !q.answered);

  return {
    range, compareTo: COMPARE[range], today,
    period: { from: cur[0], to: cur[1] },
    stats,
    todayList,
    attention: {
      menu: { count: menuTodo.length, items: menuTodo.slice(0, 5).map(b => ({
        id: b.id, ref: b.ref, date: b.date, time: b.time, name: b.customerName, phone: b.customerPhone, guests: b.guests,
        title: b.eventName || typeName[b.eventType] || b.eventType, pkg: pkgName[b.packageId] || b.packageId || '',
        confirmBy: dates.addDays(b.date, -FINAL_PAX_DAYS),   // the same day the final guest count is due
      })) },
      upcoming: { count: soonCount, items: soon.map(b => ({ id: b.id, ref: b.ref, date: b.date, time: b.time, name: b.customerName, phone: b.customerPhone, guests: b.guests, title: b.eventName || typeName[b.eventType] || b.eventType })) },
      messages: { count: unreadCount, items: msgs.map(m => ({ id: m.id, name: m.name, text: m.message.slice(0, 90), at: m.at })) },
      inquiries: { count: unansweredCount, items: unanswered.map(q => ({ id: q.id, question: q.question.slice(0, 120), at: q.at })) },
    },
    charts: { trend, trendDays, packages: Object.values(byPkg).sort((a, b) => b.bookings - a.bookings), status },
    chatbot: {
      total: curInq.length,
      answeredRate: curInq.length ? Math.round(((curInq.length - missed.length) / curInq.length) * 100) : null,
      topQuestions,
      unanswered: missed.slice(0, 6).map(q => ({ id: q.id, question: q.question, at: q.at, handled: q.handled })),
      unansweredCount: missed.length,
    },
  };
}

module.exports = { build, periods, needsMenu };
