/**
 * db.js — data layer for L'apprenti UPM: PostgreSQL on Supabase, through Prisma.
 *
 * The tables are defined in prisma/schema.prisma. This file keeps the same small
 * API the rest of the server used with the old JSON file — all / find / insert /
 * update / remove — but every call is now async (returns a Promise).
 *
 * Records keep the shapes the website expects:
 *   - bookings come back with a nested `customer` object ({ name, phone, email, ... }),
 *     stored as customerName / customerPhone / ... columns
 *   - all('meals')  -> { appetizer: [...], main: [...], dessert: [...], drinks: [...] }
 *   - all('themes') -> { malay: {...}, hawaiian: {...}, ... }
 *   - all('availabilityOverrides') -> { '2026-12-01': 'booked', ... }
 */
require('./env');
const { PrismaClient, Prisma } = require('@prisma/client');

// one client per server copy; Vercel re-uses it between requests while the copy is warm
const prisma = globalThis.__lapPrisma || (globalThis.__lapPrisma = new PrismaClient());

/* collection name (as used across the app) -> Prisma model */
const MODELS = {
  admins: 'Admin', menu: 'MenuItem', eventTypes: 'EventType', packages: 'Package', meals: 'Meal',
  events: 'Event', themes: 'Theme', faq: 'Faq', bookings: 'Booking', inquiries: 'Inquiry', messages: 'Message',
  availabilityOverrides: 'AvailabilityOverride', hallHours: 'HallHours', holidays: 'Holiday',
};
const delegate = col => {
  const model = MODELS[col];
  if (!model) throw new Error('Unknown collection: ' + col);
  return prisma[model.charAt(0).toLowerCase() + model.slice(1)];
};

/* the columns of each table, read from the schema: { fieldName: { type, isList, isRequired } } */
const FIELDS = {};
for (const m of Prisma.dmmf.datamodel.models) {
  FIELDS[m.name] = {};
  for (const f of m.fields) if (f.kind === 'scalar' || f.kind === 'enum') FIELDS[m.name][f.name] = f;
}
const KEY = { Theme: 'key', AvailabilityOverride: 'date', Holiday: 'date', OtpCode: 'email' };   // tables whose id column has another name
const INTERNAL = ['seq'];   // never written from, or sent to, the website

/* booking.customer.{name,...}  <->  booking.customer{Name,...} columns */
const CUSTOMER = { name: 'customerName', phone: 'customerPhone', email: 'customerEmail', ic: 'customerIc', company: 'customerCompany', job: 'customerJob', bill: 'customerBill', address: 'customerAddress' };

/* turn whatever the website sent into values that fit the column types; unknown keys are dropped */
function toRow(col, rec, { partial = false } = {}) {
  const model = MODELS[col];
  const src = { ...rec };
  if (col === 'bookings' && src.customer && typeof src.customer === 'object') {
    for (const [k, column] of Object.entries(CUSTOMER)) if (src.customer[k] !== undefined) src[column] = src.customer[k];
  }
  const row = {};
  for (const [name, f] of Object.entries(FIELDS[model])) {
    if (INTERNAL.includes(name)) continue;
    const v = src[name];
    if (v === undefined) continue;
    if (partial && name === (KEY[model] || 'id')) continue;   // never change a record's id
    row[name] = coerce(v, f);
  }
  return row;
}
function coerce(v, f) {
  if (f.isList) return Array.isArray(v) ? v.map(String) : (v ? [String(v)] : []);
  if (v === null || v === '') {
    if (!f.isRequired) return null;                       // optional columns: empty -> NULL
    if (f.type === 'String') return '';
  }
  switch (f.type) {
    case 'Int': return parseInt(v) || 0;
    case 'Float': return parseFloat(v) || 0;
    case 'Boolean': return v === true || v === 'true' || v === 1;
    case 'DateTime': return new Date(v);
    case 'Json': return v;
    default: return String(v);
  }
}

/* database row -> the shape the website expects */
function fromRow(col, row) {
  if (!row) return null;
  const out = { ...row };
  INTERNAL.forEach(k => delete out[k]);
  if (col === 'bookings') {
    out.customer = {};
    for (const [k, column] of Object.entries(CUSTOMER)) { if (out[column]) out.customer[k] = out[column]; delete out[column]; }
    if (!out.meal) out.meal = {};
  }
  return out;
}

const newId = col => col.slice(0, 3) + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const ORDER = { orderBy: { seq: 'asc' } };

const db = {
  prisma,

  /* every record (optionally filtered with a Prisma `where`) */
  async all(col, where) {
    const rows = await delegate(col).findMany({ where, ...ORDER });
    if (col === 'meals') {
      const out = { appetizer: [], main: [], dessert: [], drinks: [] };
      rows.forEach(({ course, id, emoji, name, desc }) => (out[course] = out[course] || []).push({ id, emoji, name, desc }));
      return out;
    }
    if (col === 'themes') return Object.fromEntries(rows.map(({ key, seq, ...t }) => [key, t]));   // eslint-disable-line no-unused-vars
    if (col === 'availabilityOverrides') return Object.fromEntries(rows.map(r => [r.date, r.status]));
    return rows.map(r => fromRow(col, r));
  },

  async find(col, id) {
    if (!id) return null;
    return fromRow(col, await delegate(col).findUnique({ where: { [KEY[MODELS[col]] || 'id']: String(id) } }));
  },

  async count(col, where) { return delegate(col).count({ where }); },

  async insert(col, record) {
    const data = toRow(col, record);
    const key = KEY[MODELS[col]] || 'id';
    if (!data[key]) data[key] = newId(col);
    return fromRow(col, await delegate(col).create({ data }));
  },

  /* returns the updated record, or null when there is no record with that id */
  async update(col, id, patch) {
    try {
      return fromRow(col, await delegate(col).update({ where: { [KEY[MODELS[col]] || 'id']: String(id) }, data: toRow(col, patch, { partial: true }) }));
    } catch (e) {
      if (e.code === 'P2025') return null;
      throw e;
    }
  },

  async remove(col, id) {
    const { count } = await delegate(col).deleteMany({ where: { [KEY[MODELS[col]] || 'id']: String(id) } });
    return count > 0;
  },

  /* ---------- database functions (defined in prisma/security.sql) ---------- */

  /* book seats for an event in one locked step; throws { seatsLeft } when there is not enough room */
  async reserveEventSeats({ eventId, guests, name, phone, email, special, payment, account }) {
    const id = newId('bookings');
    const ref = 'LAP-' + Math.random().toString(36).slice(2, 7).toUpperCase();
    try {
      const rows = await prisma.$queryRaw`SELECT * FROM public.reserve_event_seats(
        ${eventId}, ${guests}::int, ${id}, ${ref}, ${name}, ${phone}, ${email}, ${special}, ${payment}, ${account})`;
      return fromRow('bookings', rows[0]);
    } catch (e) {
      const m = /SEATS_LEFT:(\d+)/.exec(e.message || '');
      if (m) { const err = new Error('Not enough seats'); err.seatsLeft = parseInt(m[1]); throw err; }
      throw e;
    }
  },

  /* the admin dashboard totals in one query */
  async dashboardStats() {
    const [row] = await prisma.$queryRaw`SELECT public.admin_dashboard_stats() AS stats`;
    return row.stats;
  },

  /* used by the seed script: rows in the same shapes the website uses */
  toRow,
};

module.exports = db;
