/**
 * setup-db.js — prepares your Supabase project for L'apprenti UPM:
 *   1. tables          from prisma/schema.prisma
 *   2. security        Row Level Security + database functions (prisma/security.sql)
 *   3. starting data   fills any EMPTY table
 *   4. staff sign-in   a Supabase Auth account for each admin (password: ADMIN_PASSWORD,
 *                      or admin123 if not set) — needs SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *
 *   npm run db:setup    all of the above (safe to run again)
 *   npm run db:reset    same, but first DELETES all data and refills it from the starting data
 *
 * Starting data: if the old server/data/database.json exists, its data is copied over (so
 * menu, event and booking changes made before the move to Supabase are kept). Otherwise
 * the defaults in seed-data.js are used.
 *
 * Needs DATABASE_URL and DIRECT_URL in server/.env (see server/.env.example).
 */
require('./env');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const reset = process.argv.includes('--reset');

if (!process.env.DATABASE_URL) {
  console.error('\n  DATABASE_URL is missing. Add your Supabase connection strings to server/.env first (see server/.env.example).\n');
  process.exit(1);
}
if (!process.env.DIRECT_URL) process.env.DIRECT_URL = process.env.DATABASE_URL;

const ROOT = path.join(__dirname, '..');
const run = (cmd, env = process.env) => spawnSync(cmd, { cwd: ROOT, stdio: 'inherit', shell: true, env }).status === 0;

// build the Prisma client from the schema first (before it is loaded — Windows locks the file once loaded)
if (!run('npx prisma generate')) { console.error('\n  prisma generate failed (see above).\n'); process.exit(1); }
const db = require('./db');
const auth = require('./auth');
const { seedData, seedEvents } = require('./seed-data');
const catalogue = require('./catalogue');

/* ---------- 1) tables ---------- */
async function tables() {
  console.log('\n  1/4  Creating tables in the database…');
  // retire what Supabase Auth replaced (old sign-in codes table, plain-text staff passwords)
  await db.prisma.$executeRawUnsafe('DROP TABLE IF EXISTS public.otp_codes');
  await db.prisma.$executeRawUnsafe('ALTER TABLE IF EXISTS public.admins DROP COLUMN IF EXISTS password');
  if (!run('npx prisma db push --skip-generate')) throw new Error('Could not create the tables (see the error above).');
}

/* ---------- 2) Row Level Security + database functions (on the direct connection) ---------- */
function security() {
  console.log('\n  2/4  Turning on Row Level Security and adding database functions…');
  const ok = run('npx prisma db execute --file prisma/security.sql --schema prisma/schema.prisma',
    { ...process.env, DATABASE_URL: process.env.DIRECT_URL });
  if (!ok) throw new Error('Could not apply prisma/security.sql (see the error above).');
  console.log('       done (prisma/security.sql)');
}

/* ---------- 3) starting data ---------- */
function startingData() {
  const file = path.join(__dirname, 'data', 'database.json');
  if (!fs.existsSync(file)) return { data: seedData(), from: 'seed-data.js' };
  const data = { ...seedData(), ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  if (!Array.isArray(data.events) || data.events.some(e => !e.date)) data.events = seedEvents();   // very old format
  return { data, from: 'server/data/database.json' };
}

/* collections in an order that keeps links valid (bookings point at events and packages) */
const ORDER = ['admins', 'menu', 'eventTypes', 'packages', 'meals', 'events', 'themes', 'faq', 'availabilityOverrides', 'bookings', 'inquiries'];
const DELETE_ORDER = [...ORDER].reverse();
const MODEL = { admins: 'admin', menu: 'menuItem', eventTypes: 'eventType', packages: 'package', meals: 'meal', events: 'event', themes: 'theme', faq: 'faq', bookings: 'booking', inquiries: 'inquiry', availabilityOverrides: 'availabilityOverride' };

function rowsFor(col, data) {
  const v = data[col];
  if (col === 'meals') return Object.entries(v || {}).flatMap(([course, list]) => list.map(m => ({ ...m, course })));
  if (col === 'themes') return Object.entries(v || {}).map(([key, t]) => ({ key, ...t }));
  if (col === 'availabilityOverrides') return Object.entries(v || {}).map(([date, status]) => ({ date, status }));
  if (col === 'bookings') {
    const events = new Set((data.events || []).map(e => e.id));
    const pkgs = new Set((data.packages || []).map(p => p.id));
    return (v || []).map(b => ({
      ...b,
      eventId: events.has(b.eventId) ? b.eventId : null,
      packageId: pkgs.has(b.packageId) ? b.packageId : null,
      ref: b.ref || 'LAP-' + Math.random().toString(36).slice(2, 7).toUpperCase(),
    }));
  }
  return v || [];
}

async function fill(data, from) {
  console.log(`\n  3/4  ${reset ? 'Resetting' : 'Filling empty tables'} (starting data from ${from})…`);
  if (reset) for (const col of DELETE_ORDER) await db.prisma[MODEL[col]].deleteMany();
  for (const col of ORDER) {
    const model = db.prisma[MODEL[col]];
    const have = await model.count();
    if (have > 0) { console.log(`       ${col.padEnd(22)} kept (${have} rows already)`); continue; }
    const rows = rowsFor(col, data).map((r, i) => {
      const row = db.toRow(col, r);
      if (!row.id && 'id' in model.fields) row.id = col.slice(0, 3) + i + Date.now().toString(36);
      return row;
    });
    if (rows.length) await model.createMany({ data: rows, skipDuplicates: true });
    console.log(`       ${col.padEnd(22)} added ${rows.length}`);
  }
}

/* ---------- 4) a Supabase Auth account for every staff member in the admins table ---------- */
async function staffAccounts(data) {
  console.log('\n  4/4  Staff sign-in accounts (Supabase Auth)…');
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.log('       skipped — add SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY to server/.env and run again,');
    console.log('       or add each admin in Supabase -> Authentication -> Users -> Add user (tick "Auto Confirm User").');
    return;
  }
  const oldPasswords = Object.fromEntries((data.admins || []).map(a => [String(a.email).toLowerCase(), a.password]));
  for (const a of await db.all('admins')) {
    const password = process.env.ADMIN_PASSWORD || oldPasswords[a.email.toLowerCase()] || 'admin123';
    const result = await auth.createStaffUser(a.email, password);
    console.log(`       ${a.email.padEnd(30)} ${result === 'created' ? 'created' : 'already exists (password unchanged)'}`);
  }
}

(async () => {
  await tables();
  security();
  const { data, from } = startingData();
  await fill(data, from);
  console.log('\n       Event types, packages and FAQs from the staff Q&A…');
  await catalogue.update(db.prisma, msg => console.log('       ' + msg));
  await staffAccounts(data);
  console.log('\n  Done. Start the app with:  npm run server\n');
  await db.prisma.$disconnect();
})().catch(async e => {
  console.error('\n  Setup failed:', e.message, '\n');
  await db.prisma.$disconnect();
  process.exit(1);
});
