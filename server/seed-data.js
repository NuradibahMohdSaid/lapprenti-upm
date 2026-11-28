/**
 * seed-data.js — the starting data for a new database (used by `npm run db:setup`).
 * Edit here to change what a fresh Supabase database starts with; after that, the
 * admin dashboard edits the live data.
 */


function seedData() {
  return {
    // --- à la carte menu (Menu page) ---
    menu: [
      { id: 'm1', category: 'starters', name: 'Tomato Bruschetta', desc: 'Toasted sourdough, vine tomato, basil', price: 18 },
      { id: 'm2', category: 'starters', name: 'Cheese Plate', desc: 'Selection of cured cheeses & crackers', price: 28 },
      { id: 'm3', category: 'starters', name: 'Eggs Benedict', desc: 'Poached egg, hollandaise, muffin', price: 22 },
      { id: 'm4', category: 'starters', name: 'Guacamole with Nachos', desc: 'Fresh avocado, lime, corn chips', price: 20 },
      { id: 'm5', category: 'starters', name: 'Baked Potato Skins', desc: 'Cheddar, chives, sour cream', price: 19 },
      { id: 'm6', category: 'starters', name: 'Jamon Iberico', desc: 'Aged Iberian ham, melon', price: 34 },
      { id: 'm7', category: 'mains', name: 'Grilled Salmon', desc: 'Lemon butter, seasonal greens', price: 48 },
      { id: 'm8', category: 'mains', name: 'Beef Wellington', desc: 'Tenderloin, mushroom duxelles', price: 62 },
      { id: 'm9', category: 'mains', name: 'Ayam Masak Merah', desc: 'Spiced tomato chicken, nasi minyak', price: 38 },
      { id: 'm10', category: 'mains', name: 'Mushroom Risotto', desc: 'Arborio, porcini, parmesan', price: 36 },
      { id: 'm11', category: 'mains', name: 'Lamb Shank', desc: 'Slow-braised, rosemary jus', price: 56 },
      { id: 'm12', category: 'mains', name: 'Nasi Minyak Set', desc: 'Ghee rice, acar, dalca', price: 32 },
      { id: 'm13', category: 'desserts', name: 'Creme Brulee', desc: 'Vanilla custard, caramel crust', price: 18 },
      { id: 'm14', category: 'desserts', name: 'Chocolate Fondant', desc: 'Molten centre, vanilla ice cream', price: 20 },
      { id: 'm15', category: 'desserts', name: 'Kuih Melayu Assortment', desc: 'Traditional Malay sweets', price: 16 },
      { id: 'm16', category: 'desserts', name: 'Tiramisu', desc: 'Espresso, mascarpone, cocoa', price: 19 },
      { id: 'm17', category: 'beverages', name: 'Fresh Orange Juice', desc: 'Cold-pressed', price: 12 },
      { id: 'm18', category: 'beverages', name: 'Sirap Bandung', desc: 'Rose & milk', price: 9 },
      { id: 'm19', category: 'beverages', name: 'Teh Tarik', desc: 'Pulled milk tea', price: 8 },
      { id: 'm20', category: 'beverages', name: 'Artisan Coffee', desc: 'Single origin', price: 11 }
    ],

    // --- reservation event types (Event Info step) ---
    eventTypes: [
      { id: 'birthday', icon: '🎂', name: 'Birthday Celebration', desc: 'Celebrate your special day with your loved ones.' },
      { id: 'engagement', icon: '💍', name: 'Engagement Ceremony', desc: 'Celebrate your engagement in a beautiful setting.' },
      { id: 'corporate', icon: '💼', name: 'Corporate Event', desc: 'Host your company event with full presentation.' }
    ],

    // --- packages (Package step) ---
    packages: [
      { id: 'silver', name: 'Silver', price: 70, featured: false, includes: ['3-course meal', 'Soft drinks', 'Standard decoration'] },
      { id: 'gold', name: 'Gold', price: 90, featured: true, includes: ['3-course meal', 'Soft drinks', 'Premium decoration', 'Basic AV system'] },
      { id: 'platinum', name: 'Platinum', price: 120, featured: false, includes: ['3-course meal', 'Free-flow drinks', 'Premium decoration', 'Full AV system', 'Overnight set-up'] }
    ],

    // --- 3-course meal options (Meal step) ---
    meals: {
      appetizer: [
        { id: 'a1', emoji: '🥗', name: 'Caesar Salad', desc: 'Romaine, parmesan, caesar dressing' },
        { id: 'a2', emoji: '🍲', name: 'Mushroom Soup', desc: 'Creamy mushroom, garlic bread' },
        { id: 'a3', emoji: '🥖', name: 'Garlic Bread', desc: 'Toasted, herb butter' }
      ],
      main: [
        { id: 'b1', emoji: '🍗', name: 'Grilled Chicken', desc: 'Herb-marinated, roast veg' },
        { id: 'b2', emoji: '🍝', name: 'Beef Lasagna', desc: 'Layered pasta, rich ragu' },
        { id: 'b3', emoji: '🍛', name: 'Nasi Minyak Ayam', desc: 'Ghee rice, ayam masak merah' }
      ],
      dessert: [
        { id: 'c1', emoji: '🍮', name: 'Creme Brulee', desc: 'Vanilla custard, caramel' },
        { id: 'c2', emoji: '🍫', name: 'Chocolate Fondant', desc: 'Molten centre' },
        { id: 'c3', emoji: '🧁', name: 'Kuih Assortment', desc: 'Traditional Malay sweets' }
      ],
      drinks: [
        { id: 'd1', emoji: '🥤', name: 'Soft Drinks', desc: 'Assorted carbonated' },
        { id: 'd2', emoji: '🧃', name: 'Fruit Juice', desc: 'Orange / apple / mango' },
        { id: 'd3', emoji: '🍵', name: 'Teh Tarik', desc: 'Pulled milk tea' }
      ]
    },

    // --- upcoming events (Events page) ---
    // --- public events (Events page) — seats are reserved per pax; dates/times are Malaysia time ---
    events: seedEvents(),

    // --- AI menu recommendation themes (theme -> 3 dishes) ---
    themes: {
      malay:    { match: ['malay','melayu','tradition','local','kampung'], appetizer:['🥗','Kerabu Mangga','Spiced green mango salad'], main:['🍛','Nasi Minyak & Ayam Masak Merah','Fragrant ghee rice, spiced chicken'], dessert:['🧁','Kuih Melayu Assortment','Traditional Malay sweets'] },
      hawaiian: { match: ['hawaii','tropical','beach','island'], appetizer:['🍍','Grilled Pineapple Skewers','Charred pineapple, chili-lime'], main:['🍗','Huli Huli Chicken','Sweet-savoury glazed chicken'], dessert:['🥥','Coconut Haupia Pudding','Silky coconut dessert'] },
      western:  { match: ['west','european','fine','steak','formal dinner'], appetizer:['🥗','Caesar Salad','Romaine, parmesan, croutons'], main:['🥩','Beef Wellington','Tenderloin, mushroom duxelles'], dessert:['🍫','Chocolate Fondant','Molten centre, vanilla ice cream'] },
      corporate:{ match: ['corporate','business','office','formal','meeting'], appetizer:['🍲','Mushroom Soup','Creamy, elegant starter'], main:['🐟','Grilled Salmon','Lemon butter, seasonal greens'], dessert:['🍮','Creme Brulee','Refined caramel custard'] },
      garden:   { match: ['garden','outdoor','nature','brunch'], appetizer:['🥗','Garden Greens','Fresh leaves, citrus vinaigrette'], main:['🍝','Mushroom Risotto','Creamy, herb-forward'], dessert:['🍓','Berry Cheesecake','Light, fruit-topped'] }
    },

    // --- FAQ / chatbot knowledge base (admin-editable) ---
    faq: [
      { id: 'f1', keywords: 'available free book date availability kosong tersedia tarikh', answer_en: 'I checked our Google Calendar — the hall has open slots on most weekdays this month, with weekends filling fast. Use the "See Availability" button on the Reservation page for the live calendar.', answer_bm: 'Saya semak Google Calendar — dewan ada slot kosong pada kebanyakan hari minggu. Tekan butang "Lihat Ketersediaan" di halaman Tempahan.' },
      { id: 'f2', keywords: 'package pakej catering katering price harga cost', answer_en: 'Our catering packages: Silver RM70/pax, Gold RM90/pax, Platinum RM120/pax. Each includes a 3-course meal; higher tiers add premium decor, AV and free-flow drinks.', answer_bm: 'Pakej katering: Silver RM70/pax, Gold RM90/pax, Platinum RM120/pax.' },
      { id: 'f3', keywords: 'pay payment bayar qr bank journal jurnal', answer_en: 'We accept QR payment, bank transfer, and journal billing for internal UPM departments. You choose at the final step of booking.', answer_bm: 'Kami terima bayaran QR, pindahan bank dan bil jurnal untuk jabatan UPM.' },
      { id: 'f4', keywords: 'reserve book tempah how do i book', answer_en: 'To book: go to Reservation, pick an event type, fill in the details, choose a package, select your 3-course meal, enter your info, then pay.', answer_bm: 'Untuk tempah: ke Tempahan, pilih jenis acara, isi maklumat, pilih pakej, pilih hidangan, kemudian bayar.' }
    ],

    // --- bookings (created by customers, managed by admin) ---
    bookings: [],

    // --- chatbot inquiry log (monitored by admin) ---
    inquiries: [],

    // --- admin users ---
    admins: [{ id: 'adm1', email: 'admin@lapprenti.upm.edu.my', password: 'admin123', name: 'Marketing Team' }],

    // --- mock hall availability overrides (date -> status). Empty = auto-generated ---
    availabilityOverrides: {}
  };
}

/* menu is one "Course: dish" per line; contact is free text */
function seedEvents() {
  return [
    {
      id: 'e1', title: 'Lumière Garden Luncheon', organiser: 'Lapprenti UPM',
      date: '2026-11-18', start: '12:30', end: '14:00', venue: 'Lapprenti Restaurant, Food 6, UPM',
      price: 35, seats: 40, deadline: '2026-11-17T20:00', poster: '/images/events/lumiere-garden.jpg',
      description: 'You are warmly invited to indulge in an elegant fine dining lunch experience, surrounded by the beauty of a blooming garden-inspired ambience. Harvested by nature, perfected on the plate. Limited seating!',
      menu: 'Mocktail: Spring Mocktail\nAppetizer: Blooming Garden Nicoise Salad\nSoup: Golden Harvest Pumpkin Veloute\nMain Course: Aromatic Chicken Roulade with Garden Florals & Delicate Sauce\nDessert: Midnight Bloom Chocolate Tart with Vanilla Cloud Cream\nBeverages: Coffee and Tea',
      contact: 'Farah · 019-892 2459'
    },
    {
      id: 'e2', title: 'Corporate Vendor Luncheon', organiser: 'Faculty of Economics and Management',
      date: '2026-11-27', start: '11:00', end: '15:00', venue: 'Main Hall',
      price: 55, seats: 80, deadline: '2026-11-25T17:00', poster: '/images/catering-plated.jpg',
      description: 'A networking luncheon for industry vendors and faculty partners, with a plated three-course menu prepared by our apprentice chefs.',
      menu: 'Appetizer: Smoked Salmon Tartare\nMain Course: Grilled Chicken Chop with Rosemary Jus\nDessert: Classic Crème Brûlée\nBeverages: Iced Lemon Tea',
      contact: 'Event office · 03-1234 5678'
    },
    {
      id: 'e3', title: 'Buffet Fusion Style', organiser: 'Lapprenti UPM',
      date: '2026-12-04', start: '18:00', end: '22:00', venue: 'Garden Terrace',
      price: 68, seats: 60, deadline: '2026-12-02T20:00', poster: '/images/catering-buffet.jpg',
      description: 'An evening buffet bringing together Malaysian favourites and western classics under the stars.',
      menu: 'Buffet: Over 20 fusion dishes, live carving station\nDessert: Dessert bar and fresh fruits\nBeverages: Mocktails, coffee and tea',
      contact: 'Atiqah · 019-438 6395'
    },
    {
      id: 'e4', title: 'Vietnamese Tribute Lunch', organiser: 'Faculty of Food Science and Technology',
      date: '2026-12-12', start: '12:00', end: '15:00', venue: 'Main Hall',
      price: 40, seats: 50, deadline: '2026-12-10T20:00', poster: '/images/restaurant.jpg',
      description: 'A tribute to Vietnamese cuisine, from fresh spring rolls to a fragrant pho, prepared by final-year students.',
      menu: 'Appetizer: Fresh Spring Rolls\nMain Course: Beef Pho\nDessert: Che Ba Mau\nBeverages: Vietnamese Iced Coffee',
      contact: 'Kaiyisah · 010-565 0210'
    }
  ];
}

module.exports = { seedData, seedEvents };
