/**
 * catalogue.js — the event types, packages and booking FAQs L'apprenti's staff asked for
 * (staff Q&A: event types Q2, Executive Package Q6, policy Q13–14, catering Q15).
 *
 * Used twice:
 *   - seed-data.js, for a brand-new database
 *   - setup-db.js (npm run db:setup), to bring an existing database up to date: it adds what is
 *     missing, removes the old sample types and packages, and never overwrites a price or text
 *     that staff have already changed in the admin dashboard. Safe to run again.
 */

const EVENT_TYPES = [
  { id: 'meeting-full', icon: '', name: 'Full Day Meeting', desc: 'A full working day in our hall, with meals and breaks looked after.' },
  { id: 'meeting-half', icon: '', name: 'Half Day Meeting', desc: 'A morning or afternoon meeting, with a meal or hi-tea.' },
  { id: 'hi-tea', icon: '', name: 'Hi-Tea', desc: 'Sweets, savouries, coffee and tea for receptions and gatherings.' },
  { id: 'fine-dining', icon: '', name: 'Fine Dining & Special Dining Experience', desc: 'A plated dinner or lunch for guests of honour and special occasions.' },
  { id: 'training', icon: '', name: 'Educational & Training Event', desc: 'Seminars, workshops, courses and talks.' },
];

/* the Executive Package, in four styles. Prices are starting values: staff set the real ones in
   the admin dashboard -> Packages. pickMeal: the customer chooses the 3-course meal themselves */
const PACKAGES = [
  { id: 'exec-lunch-serve', name: 'Executive Lunch – Served 3-Course', price: 50, featured: true, pickMeal: true,
    includes: ['Starter, main course and dessert served at the table', 'Drinks', 'Table set-up'] },
  { id: 'exec-lunch-buffet', name: 'Executive Lunch – Buffet', price: 45, featured: false, pickMeal: false,
    includes: ["Lunch buffet set by our chef", 'Drinks', 'Buffet line set-up'] },
  { id: 'exec-hitea-serve', name: 'Executive Hi-Tea – Served', price: 25, featured: false, pickMeal: false,
    includes: ['Sweets and savouries served at the table', 'Coffee and tea'] },
  { id: 'exec-hitea-buffet', name: 'Executive Hi-Tea – Buffet', price: 30, featured: false, pickMeal: false,
    includes: ['Hi-tea buffet of sweets and savouries', 'Coffee and tea'] },
];

const OLD_EVENT_TYPES = ['birthday', 'engagement', 'corporate'];
const OLD_PACKAGES = ['silver', 'gold', 'platinum'];

/* booking rules (staff Q13–14), also used by the booking check, the form and Léa */
const RULES = {
  noticeDays: 14,        // the event date must be confirmed at least 2 weeks before
  finalPaxDays: 3,       // final number of guests: at least 3 days before
  cancelDays: 5,         // cancel at least 5 days before; later cancellations may be charged
  minGuests: 10,         // at the hall
  minDeliveryGuests: 20, // catering delivered to the customer's venue
};

const FAQ = [
  { id: 'f3', keywords: 'pay payment bayar qr bank transfer pindahan kaunter counter',
    answer_en: 'There is no online payment. You pay at the restaurant counter on the event day, by QR payment or bank transfer.',
    answer_bm: 'Tiada bayaran dalam talian. Anda bayar di kaunter restoran pada hari acara, melalui bayaran QR atau pindahan bank.',
    replaces: 'We accept QR payment' },   // old answer said you choose online at the last booking step
  { id: 'f2', keywords: 'package pakej catering katering price harga cost executive buffet hi-tea',
    answer_en: 'Our Executive Package comes in four styles: Lunch Served 3-Course, Lunch Buffet, Hi-Tea Served and Hi-Tea Buffet. The price per pax of each is shown on the Reservation page.',
    answer_bm: 'Pakej Eksekutif kami ada empat jenis: Makan Tengah Hari 3 Hidangan, Bufet Makan Tengah Hari, Minum Petang (Hidang) dan Bufet Minum Petang. Harga seorang ada di halaman Tempahan.',
    replaces: 'Our catering packages: Silver' },
  { id: 'f4', keywords: 'reserve book tempah how do i book',
    answer_en: 'To book: go to Reservation, choose an event type, say whether the event is at our hall or catering delivered to your venue, fill in the details, choose a package and meal, enter your contact details, read the policy and confirm. Bookings must be made at least 2 weeks before the event.',
    answer_bm: 'Untuk tempah: ke Tempahan, pilih jenis acara, pilih sama ada di dewan kami atau katering dihantar ke lokasi anda, isi maklumat, pilih pakej dan hidangan, isi maklumat hubungan, baca polisi dan sahkan. Tempahan mesti dibuat sekurang-kurangnya 2 minggu sebelum acara.',
    replaces: 'To book: go to Reservation, pick an event type' },
  { id: 'f5', keywords: 'cancel batal cancellation pembatalan policy polisi change ubah guests pax',
    answer_en: 'Bookings must be made at least 2 weeks before the event. Please confirm the final number of guests at least 3 days before. Cancellations must be made at least 5 days before the event; later cancellations may incur charges.',
    answer_bm: 'Tempahan mesti dibuat sekurang-kurangnya 2 minggu sebelum acara. Sila sahkan jumlah tetamu akhir sekurang-kurangnya 3 hari sebelum. Pembatalan mesti dibuat sekurang-kurangnya 5 hari sebelum acara; pembatalan lewat mungkin dikenakan caj.' },
  { id: 'f6', keywords: 'deliver delivery hantar penghantaran outside luar venue lokasi catering katering',
    answer_en: 'Yes, we can deliver catering to your venue on UPM Serdang campus for at least 20 guests. Choose "Catering delivered to my venue" when you book, and tell us the venue and how you would like it served.',
    answer_bm: 'Ya, kami boleh hantar katering ke lokasi anda di kampus UPM Serdang untuk sekurang-kurangnya 20 tetamu. Pilih "Katering dihantar ke lokasi saya" semasa menempah, dan beritahu lokasi serta cara hidangan.' },
];

/* bring an existing database up to the staff's catalogue (see the top of this file) */
async function update(prisma, log = () => {}) {
  for (const t of EVENT_TYPES) {
    if (!(await prisma.eventType.findUnique({ where: { id: t.id } }))) { await prisma.eventType.create({ data: t }); log(`event type added: ${t.name}`); }
  }
  const goneTypes = await prisma.eventType.deleteMany({ where: { id: { in: OLD_EVENT_TYPES } } });
  if (goneTypes.count) log(`old event types removed: ${goneTypes.count}`);

  for (const p of PACKAGES) {
    if (!(await prisma.package.findUnique({ where: { id: p.id } }))) { await prisma.package.create({ data: p }); log(`package added: ${p.name}`); }
  }
  const gonePkgs = await prisma.package.deleteMany({ where: { id: { in: OLD_PACKAGES } } });   // old bookings keep their total; their package link is cleared
  if (gonePkgs.count) log(`old packages removed: ${gonePkgs.count}`);

  for (const { replaces, ...f } of FAQ) {
    const have = await prisma.faq.findUnique({ where: { id: f.id } });
    if (!have) { await prisma.faq.create({ data: f }); log(`FAQ added: ${f.id}`); }
    else if (replaces && String(have.answer_en || '').startsWith(replaces)) { await prisma.faq.update({ where: { id: f.id }, data: f }); log(`FAQ updated: ${f.id}`); }
  }
}

module.exports = { EVENT_TYPES, PACKAGES, RULES, FAQ, update };
