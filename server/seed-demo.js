/**
 * seed-demo.js — sample data so every part of the admin Dashboard has something to show
 * (for demos and the FYP presentation).
 *
 *   npm run seed:demo            adds ~40 bookings over the last 45 days (a few today), chat
 *                                questions (some Léa could not answer) and Contact Us messages
 *   npm run seed:demo -- --remove   deletes all of it again
 *
 * Everything it adds is marked: bookings have refs "DEMO-…", other rows have ids "demo-…".
 * Demo bookings never block a date on the customer calendar and never get reminder emails.
 * Running it again first removes the old demo rows, so it never piles up.
 */
require('./env');
const db = require('./db');
const dates = require('./dates');

const remove = process.argv.includes('--remove');
const DAY = 24 * 60 * 60 * 1000;

const NAMES = ['Aisyah Rahman', 'Daniel Lim', 'Nurul Huda', 'Arjun Nair', 'Siti Aminah', 'Hafiz Zulkifli', 'Mei Ling Tan', 'Farah Izzati', 'Kumar Selvam', 'Amirul Hakim'];
const TITLES = {
  'meeting-full': ['Faculty Board Meeting', 'Annual Planning Retreat'],
  'meeting-half': ['Department Monthly Meeting', 'Research Committee Meeting'],
  'hi-tea': ['Graduate Welcome Hi-Tea', 'Staff Appreciation Hi-Tea'],
  'fine-dining': ['Dean’s Dinner for Visiting Professors', 'Alumni Gala Lunch'],
  'training': ['Food Safety Workshop', 'Postgraduate Research Seminar', 'Leadership Training'],
};
const FACULTIES = ['Faculty of Food Science and Technology', 'Faculty of Computer Science and IT', 'Faculty of Economics and Management', 'School of Business and Economics', 'Registrar Office, UPM'];
const VENUES = ['Dewan Kuliah 3, Faculty of Computer Science and IT, UPM', 'Seminar Room 2, Faculty of Economics and Management, UPM', 'Bilik Senat, Chancellery Building, UPM'];
const QUESTIONS = [
  ['What catering packages are available?', true], ['What catering packages are available?', true], ['what catering packages are available', true],
  ['Is the hall free on 20 January?', true], ['Is the hall free on 20 January?', true], ['Is the hall free on 20 January?', true],
  ['How do I pay?', true], ['How do I pay?', true], ['Show upcoming events', true], ['Show upcoming events', true],
  ['Recommend a menu for a Hawaiian theme', true], ['Berapa harga pakej hi-tea?', true], ['Berapa harga pakej hi-tea?', true],
  ['Can I bring my own cake?', false], ['Is there parking for 80 cars?', false], ['Do you provide a DJ?', false],
  ['Boleh bawa katering luar?', false], ['Can we extend until midnight?', false],
];
const MESSAGES = [
  ['Nurul Huda', 'Hi, can we visit the hall before booking? We are planning a wedding reception in March.'],
  ['Arjun Nair', 'Do you offer vegetarian set menus for 60 guests?'],
  ['Mei Ling Tan', 'Can the faculty pay by LO (local order) on the event day?'],
];

const myDate = t => new Date(t + 8 * 3600 * 1000).toISOString().slice(0, 10);
const pick = (list, i) => list[i % list.length];

async function clear() {
  const [b, q, m] = await Promise.all([
    db.prisma.booking.deleteMany({ where: { ref: { startsWith: 'DEMO-' } } }),
    db.prisma.inquiry.deleteMany({ where: { id: { startsWith: 'demo-' } } }),
    db.prisma.message.deleteMany({ where: { id: { startsWith: 'demo-' } } }),
  ]);
  return b.count + q.count + m.count;
}

async function add() {
  const now = Date.now();
  const today = dates.todayMY();
  const pkgs = (await db.all('packages')).filter(p => p.id);
  if (!pkgs.length) throw new Error('No packages in the database yet. Run npm run db:setup first.');
  const events = await db.all('events');
  const types = Object.keys(TITLES);

  const bookings = [];
  const MIX = ['exec-lunch-serve', 'exec-hitea-buffet', 'exec-lunch-serve', 'exec-lunch-buffet', 'exec-hitea-serve', 'exec-lunch-serve'];   // served lunch a little more popular
  for (let i = 0; i < 36; i++) {
    const daysAgo = (i * 37) % 45;                                   // spread over the last 45 days (so "vs last month" has data)
    const created = now - daysAgo * DAY - ((i * 5) % 9) * 3600 * 1000;
    const type = pick(types, i);
    const pkg = pkgs.find(p => p.id === pick(MIX, i)) || pick(pkgs, i);
    const guests = 20 + ((i * 13) % 7) * 10;
    // most events are 1–6 weeks after booking; three are today so "Today's reservations" has entries
    const eventDate = i < 3 ? today : dates.addDays(myDate(created), 7 + ((i * 11) % 35));
    const status = i % 9 === 4 ? 'cancelled' : 'confirmed';   // bookings are confirmed straight away; staff cancel if needed
    const name = pick(NAMES, i);
    bookings.push({
      ref: `DEMO-${String(i + 1).padStart(3, '0')}`, kind: 'hall', status,
      eventType: type, eventName: pick(TITLES[type], i), date: eventDate, time: pick(['10:00', '12:30', '14:00', '19:00', '19:30'], i),
      duration: type === 'meeting-full' ? '8' : '4', guests, packageId: pkg.id, total: guests * (pkg.price || 50), payment: 'counter',
      // about one in five is catering delivered to a faculty; the rest are at the hall
      ...(i % 5 === 2
        ? { service: 'delivery', venue: pick(VENUES, i), serviceStyle: pick(['Buffet set-up', 'Drop-off only', 'Served by our staff'], i) }
        : { seating: pick(['Classroom', 'Banquet (round tables)', 'Theatre', 'U-shape'], i), equipment: i % 2 ? ['Projector & screen', 'Microphone'] : [] }),
      vip: i % 3 ? 0 : 4, vegetarian: (i * 3) % 7,
      // served 3-course package: a chosen meal; buffet / hi-tea: the menu is agreed later (some already confirmed)
      ...(pkg.pickMeal === false
        ? { meal: {}, menuConfirmed: i % 3 === 0, menuNote: i % 3 === 0 ? 'Chef’s buffet: nasi minyak, ayam masak merah, kuih, teh tarik' : '' }
        : { meal: { appetizer: 'Caesar Salad', main: pick(['Grilled Chicken', 'Beef Lasagna', 'Nasi Minyak Ayam'], i), dessert: 'Creme Brulee', drinks: 'Teh Tarik' } }),
      customer: { name, phone: `01${(i % 9) + 1}-${String(2000000 + i * 7919).slice(0, 3)} ${String(4000 + i * 37).slice(0, 4)}`, email: `${name.split(' ')[0].toLowerCase()}.demo@example.com`,
        company: pick(FACULTIES, i), address: 'Universiti Putra Malaysia, 43400 UPM Serdang, Selangor' },
      createdAt: new Date(created),
    });
  }
  // a few event-seat reservations, if there is an event to attach them to
  const ev = events.find(e => e.date >= today) || events[0];
  if (ev) for (let i = 0; i < 4; i++) {
    const created = now - (i * 3 + 1) * DAY;
    bookings.push({
      ref: `DEMO-E${i + 1}`, kind: 'event', status: 'confirmed', eventId: ev.id, eventName: ev.title, date: ev.date, time: ev.start,
      guests: 1 + (i % 3), total: (1 + (i % 3)) * (ev.price || 50), payment: 'counter',
      customer: { name: pick(NAMES, i + 4), phone: '017-555 01' + i, email: `seat${i}.demo@example.com` }, createdAt: new Date(created),
    });
  }
  for (const b of bookings) await db.insert('bookings', b);

  for (const [i, [q, ok]] of QUESTIONS.entries()) {
    await db.insert('inquiries', {
      id: `demo-q${i + 1}`, question: q, lang: /berapa|boleh/i.test(q) ? 'bm' : 'en', source: 'ai', answered: ok, handled: false,
      reply: ok ? '(sample answer)' : "I couldn't find that in our menus, event calendar or FAQ. Please contact our team.",
      at: new Date(now - ((i * 5) % 12) * DAY - i * 1800 * 1000),   // the last ~2 weeks
    });
  }
  for (const [i, [name, message]] of MESSAGES.entries()) {
    await db.insert('messages', { id: `demo-m${i + 1}`, name, email: `${name.split(' ')[0].toLowerCase()}.demo@example.com`, phone: '', message, replied: false, at: new Date(now - i * 2 * DAY) });
  }
  return { bookings: bookings.length, questions: QUESTIONS.length, messages: MESSAGES.length };
}

(async () => {
  const removed = await clear();
  if (remove) { console.log(`\n  Removed ${removed} demo rows.\n`); return; }
  const n = await add();
  console.log(`\n  Added demo data: ${n.bookings} bookings, ${n.questions} chat questions, ${n.messages} messages.`);
  console.log('  Remove it any time with: npm run seed:demo -- --remove\n');
})()
  .catch(e => { console.error('\n  ' + e.message + '\n'); process.exitCode = 1; })
  .finally(() => db.prisma.$disconnect());
