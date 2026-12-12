/**
 * ai.js — free-tier LLM integration (Google Gemini) for L'apprenti UPM.
 *
 * Uses Google's Gemini API (free tier via Google AI Studio — no credit card needed)
 * through its REST endpoint with the built-in `fetch` (Node 18+), so there is NO extra
 * SDK dependency. Get a free key at https://aistudio.google.com/apikey
 *
 * Two capabilities, both grounded in the live database (db.js -> Supabase PostgreSQL):
 *   - chatReply()      RAG-style chatbot: retrieves the menu / packages / events /
 *                      FAQ / availability knowledge base, hands it to the model, and
 *                      generates a grounded, multilingual reply.
 *   - recommendMenu()  AI menu recommendation: reads the real menu + meal options
 *                      and curates a themed three-course menu (JSON output).
 *
 * Graceful degradation: if GEMINI_API_KEY is not set (or a call fails/times out), the
 * caller falls back to the offline keyword logic in server.js, so the prototype still
 * runs end-to-end on a machine with no API key.
 */
const db = require('./db');
const dates = require('./dates');
const hours = require('./hours');
const { RULES } = require('./catalogue');
const { mealOptions } = require('./meals');

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function aiEnabled() { return !!process.env.GEMINI_API_KEY; }

/* ---------- low-level call to Gemini generateContent ---------- */
async function generate({ system, contents, json }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('AI disabled');

  const body = {
    contents,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: json ? 900 : 1024,
      // Gemini 2.5 Flash "thinks" by default and can consume the whole output
      // budget; disable it for fast, complete replies.
      thinkingConfig: { thinkingBudget: 0 }
    }
  };
  if (system) body.system_instruction = { parts: [{ text: system }] };
  if (json) body.generationConfig.responseMimeType = 'application/json';

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  let res;
  try {
    res = await fetch(`${API_BASE}/${MODEL}:generateContent?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
  } finally { clearTimeout(timer); }

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Gemini ${res.status}: ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || [])
    .map(p => p.text || '').join('').trim();
  if (!text) throw new Error('Empty AI reply');
  return text;
}

/* events from today on, soonest first; reservationsClosed = the reservation deadline has passed */
function upcomingEvents(list, now = new Date()) {
  const today = dates.todayMY();
  return list
    .filter(e => e.date && e.date >= today)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
    .map(e => ({ ...e, reservationsClosed: !!e.deadline && new Date(`${e.deadline}:00+08:00`) <= now }));
}

/* ---------- knowledge base (stable system instruction) ---------- */
async function knowledgeBase() {
  const money = n => `RM${n}`;
  const [menu, packageList, eventTypeList, eventList, faqList] = await Promise.all([
    db.all('menu'), db.all('packages'), db.all('eventTypes'), db.all('events'), db.all('faq'),
  ]);
  const meals = await mealOptions(menu);
  const byCat = c => menu.filter(m => m.category === c)
    .map(m => `  - ${m.name} (${money(m.price)}): ${m.desc}`).join('\n');
  const packages = packageList
    .map(p => `  - ${p.name} ${money(p.price)}/pax — includes: ${p.includes.join(', ')}${p.pickMeal === false ? ' (menu set by the chef; no 3-course choice)' : ' (the customer picks the 3-course meal)'}`).join('\n');
  const eventTypes = eventTypeList.map(e => `  - ${e.name}: ${e.desc}`).join('\n');
  // only events that have not happened yet (Malaysia date); past ones are left out completely
  const upcoming = upcomingEvents(eventList);
  const events = upcoming.length
    ? upcoming.map(e => `  - ${e.title} (by ${e.organiser}) — ${e.date}, ${e.start}–${e.end} at ${e.venue}, ${money(e.price)}/pax${
        e.reservationsClosed ? ', RESERVATIONS CLOSED (the reservation deadline has passed)' : e.deadline ? ', reserve by ' + e.deadline.replace('T', ' ') : ''}`).join('\n')
    : '  (no upcoming events are listed right now)';
  const course = key => (meals[key] || []).map(m => `${m.name}`).join(', ');
  const faq = faqList
    .map(f => `  - Q: ${f.keywords.split(' ').slice(0, 5).join(' ')}…\n    A: ${f.answer_en}`).join('\n');

  return `L'APPRENTI UPM — Restaurant & Event Catering knowledge base.
L'apprenti is a training restaurant at Universiti Putra Malaysia (UPM Serdang, Selangor),
operating since 1989. It offers fine dining plus event & catering services in an event hall
(seats up to ~300 guests) with staging, lighting and AV.

CONTACT: +60 13-585 8669 · lapprentirestaurant.upm@gmail.com · Faculty of Food Science and Technology, UPM Serdang.
HOURS: Monday–Friday 8am–5pm .
HALL HOURS: ${hours.describeHours(await hours.loadHours())}
PAYMENT: No online payment. Customers pay at the restaurant counter on the event day (hall bookings and event seats), by QR payment or bank transfer at the counter. There is no payment choice in the booking form.
POLICY (customers read it and tick that they agree before confirming):
  - Bookings must be made at least ${RULES.noticeDays} days (2 weeks) before the event; dates sooner than that cannot be booked online, so the customer should contact the restaurant.
  - The final number of guests must be confirmed at least ${RULES.finalPaxDays} days before the event.
  - Cancellations must be made at least ${RULES.cancelDays} days before the event; later cancellations may incur charges.
WHERE: events at L'apprenti's own hall (at least ${RULES.minGuests} guests), or catering delivered to the customer's venue on UPM Serdang campus (at least ${RULES.minDeliveryGuests} guests; service style: drop-off only, buffet set-up, or served by our staff).
EVENT DETAILS ASKED: event name, type, date, start time, duration (2 or 3 hours, half day or full day), number of guests incl. VIP guests and vegetarian meals,
seating arrangement (theatre, classroom, banquet, U-shape, boardroom, cocktail), equipment needed (projector & screen, microphone, PA system, rostrum,
whiteboard / flipchart, Wi-Fi), food & beverage notes, package. Customer details: full name, phone, email, department / organisation, address; billing-invoice details if needed.
SEASONAL MENUS: L'apprenti offers seasonal and themed menus from time to time (e.g. Ramadan buffet, Merdeka, Hari Raya open house, Mother's Day, Teacher's Day); they appear in UPCOMING EVENTS when available.
HOW TO BOOK: Reservation page → pick an event type → choose at our hall or catering delivered → fill details → choose a package →
select a 3-course meal (served-lunch package only) → enter contact info → review, read and agree to the policy and confirm (payment is made at the restaurant on the event day). A "See Availability" calendar
(live from the booking system) shows open, full and closed dates; an "AI Menu Recommendation" tool curates a menu by theme.

EVENT TYPES:
${eventTypes}

EXECUTIVE PACKAGE (price per pax):
${packages}

3-COURSE MEAL OPTIONS (for the served 3-course package the guest picks one of each):
  - Appetizers: ${course('appetizer')}
  - Mains: ${course('main')}
  - Desserts: ${course('dessert')}
  - Drinks: ${course('drinks')}

À LA CARTE MENU:
 Starters:
${byCat('starters')}
 Mains:
${byCat('mains')}
 Desserts:
${byCat('desserts')}
 Beverages:
${byCat('beverages')}

UPCOMING EVENTS (only these; never mention events that are not in this list):
${events}

FREQUENTLY ASKED (reference answers):
${faq}`;
}

/* ---------- availability snapshot (volatile context) ---------- */
/* the hall's hours, staff closures and real bookings, read once (see hours.js) */
async function availabilityData() {
  const [hrs, booked] = await Promise.all([hours.loadHours(), hours.bookedDates()]);
  return { hours: hrs, bookedDates: booked };
}
/* "closed (Emergency closing)", "available, except 08:00-12:00 (Staff training)" ... */
function dayLine(iso, a) {
  const status = hours.dayStatus(iso, a.hours, a.bookedDates);
  const h = hours.dayHours(iso, a.hours);
  let line = status;
  if (h.block && status !== 'closed') line += `, except ${h.block[0]}-${h.block[1]} (no events can start then)`;
  if (h.note) line += ` (reason: ${h.note})`;
  return line;
}
function availabilitySnapshot(a, today, days = 45) {
  const lines = [];
  for (let i = 0; i < days; i++) {
    const iso = dates.addDays(today, i);
    lines.push(`${iso} (${dates.pretty(iso)}): ${dayLine(iso, a)}${i < RULES.noticeDays ? ' [under 2 weeks away: not bookable online]' : ''}`);
  }
  return lines.join('\n');
}

/**
 * The dates the user wrote, checked by code (not guessed by the AI):
 * past dates are marked as passed, future ones get their real status, however far away.
 */
async function checkDates(message, avail, today = dates.todayMY()) {
  const found = dates.findDates(message, today);
  if (!found.length) return [];
  const a = avail || await availabilityData();
  return found.map(f => {
    const { when, days } = dates.timing(f.iso, today);
    const h = hours.dayHours(f.iso, a.hours);
    return {
      ...f,
      when,
      days,
      status: when === 'past' ? 'passed' : hours.dayStatus(f.iso, a.hours, a.bookedDates),
      note: h.note,
      block: h.block,
      line: when === 'past' ? '' : dayLine(f.iso, a),
    };
  });
}

function describeChecked(list) {
  return list.map(c => {
    const label = `"${c.text}" = ${c.iso} (${dates.pretty(c.iso)})${c.guessedYear ? ' [no year written, so the next one]' : ''}`;
    if (c.when === 'past') return `${label}: IN THE PAST (${-c.days} day${c.days === -1 ? '' : 's'} ago). Cannot be booked or checked.`;
    if (c.when === 'today') return `${label}: TODAY. Cannot be booked online (bookings need 2 weeks' notice). Hall status: ${c.line}.`;
    if (c.days < RULES.noticeDays) return `${label}: ${c.days} day${c.days === 1 ? '' : 's'} from today, LESS THAN ${RULES.noticeDays} DAYS AWAY: it cannot be booked online (bookings need 2 weeks' notice); suggest contacting the restaurant. Hall status: ${c.line}.`;
    return `${label}: ${c.days} day${c.days === 1 ? '' : 's'} from today. Hall status: ${c.line}.`;
  }).join('\n');
}

/* =========================================================
   CHATBOT  — grounded, multilingual reply
========================================================= */
const CHAT_SYSTEM_RULES = `You are Léa, the friendly AI assistant for L'apprenti UPM (a restaurant & event-catering service).
Answer questions about hall availability, menus, event types, catering packages, payment, booking steps and general FAQs.

Rules:
- Write plain text only: never use emojis or emoticons.
- Ground every answer ONLY in the knowledge base and the availability snapshot provided. Never invent prices, dates, dishes or packages.
- Dates are written day first (Malaysian style): 3/12/25 means 3 December 2025.
- When "DATES IN THE QUESTION" is given, it was checked by the system against today's date and the calendar. Trust it over your own reading.
- If a date asked about is IN THE PAST, say clearly that the date has already passed (mention how long ago if helpful), so it can't be booked, and invite the user to choose an upcoming date. Do not give a hall status for past dates.
- For upcoming dates, state the status (available / pending / booked / closed). If booked or closed, suggest picking another date (give the reason if one is listed); if pending, say it's on hold and may open up. If some hours are blocked, say which start times are not possible that day. Encourage using the "See Availability" calendar on the Reservation page for the live view.
- If the user asks about availability without giving a date, ask which date they have in mind.
- For menu-recommendation requests, briefly suggest a fitting 3-course menu and point the user to the "AI Menu Recommendation" button on the Reservation page.
- Be concise and warm: 2–5 sentences, no markdown headings.
- Reply in the user's language. If lang=bm, reply in Bahasa Melayu; if lang=en, reply in English; otherwise match the language the user wrote in.
- If a question is outside L'apprenti's scope or the data, say so briefly and point them to lapprentirestaurant.upm@gmail.com or +60 13-585 8669, then end the reply with the exact tag [NO_ANSWER] (the system removes it and shows the question to staff).
- Respond with the final answer only — no preamble or meta-commentary.`;

async function chatReply({ message, lang, history }) {
  const L = lang === 'bm' ? 'bm' : 'en';
  const today = dates.todayMY();
  const avail = await availabilityData();
  const checked = await checkDates(message, avail, today);

  const contents = [];
  // rolling history for multi-turn coherence (Gemini roles: user / model)
  (history || []).slice(-6).forEach(h => {
    if (h && h.role && h.text) contents.push({ role: h.role === 'bot' ? 'model' : 'user', parts: [{ text: String(h.text) }] });
  });
  while (contents.length && contents[0].role === 'model') contents.shift(); // must start with a user turn

  contents.push({
    role: 'user',
    parts: [{ text:
`[lang=${L}] [today=${today} (${dates.pretty(today)}), Malaysia time]

HALL AVAILABILITY (next 45 days):
${availabilitySnapshot(avail, today)}
${checked.length ? `\nDATES IN THE QUESTION (checked by the system):\n${describeChecked(checked)}\n` : ''}
User question: ${message}` }]
  });

  return generate({ system: `${CHAT_SYSTEM_RULES}\n\n${await knowledgeBase()}`, contents });
}

/* =========================================================
   MENU RECOMMENDATION  — themed 3-course menu from the real menu DB
========================================================= */
const REC_SYSTEM = `You are the menu designer for L'apprenti UPM. Given an event theme, choose a cohesive
three-course menu (appetizer, main, dessert) that fits the theme.
You may ONLY choose dishes from the lists below, which are the restaurant's real menu. Never invent a dish
or change a dish's name. If nothing fits the theme well, pick the closest dishes from the lists.
Copy each chosen dish name exactly as written.
Return ONLY a JSON object in exactly this shape:
{"matched":"<short theme label>","appetizer":"<dish name>","main":"<dish name>","dessert":"<dish name>"}`;

async function recommendMenu({ theme }) {
  const options = await mealOptions();
  const courses = ['appetizer', 'main', 'dessert'];
  if (courses.some(c => !options[c].length)) throw new Error('The menu has no dishes for every course');
  const catalogue = courses
    .map(c => `${c.toUpperCase()} OPTIONS:\n${options[c].map(d => `  - ${d.name}: ${d.desc}`).join('\n')}`)
    .join('\n');

  const text = await generate({
    system: `${REC_SYSTEM}\n\n${catalogue}`,
    contents: [{ role: 'user', parts: [{ text: `Event theme: "${theme}". Choose the three-course menu as JSON.` }] }],
    json: true
  });

  const parsed = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  /* look the answer up in the real menu, so the card shows the menu's own name and description */
  const norm = v => String((v && v.name) || v || '').trim().toLowerCase();
  const find = course => {
    const want = norm(parsed[course]);
    const dish = options[course].find(d => d.name.toLowerCase() === want)
      || options[course].find(d => want && (d.name.toLowerCase().includes(want) || want.includes(d.name.toLowerCase())));
    if (!dish) throw new Error(`AI picked a dish that is not on the menu: ${want}`);
    return dish;
  };
  return {
    theme,
    matched: parsed.matched || 'custom',
    appetizer: find('appetizer'),
    main: find('main'),
    dessert: find('dessert'),
    source: 'ai'
  };
}

module.exports = { aiEnabled, chatReply, recommendMenu, checkDates, upcomingEvents };
