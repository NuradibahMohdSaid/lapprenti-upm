/**
 * meals.js — the 3-course choices for hall bookings, taken from the real menu.
 *
 * The Meal step of the reservation form, the AI menu recommendation and the chatbot
 * all use this, so they always show the same dishes as the Menu page. Staff change
 * them in the admin dashboard (Menus and prices); there is no second list to keep in step.
 *
 *   menu category  ->  meal course
 *   starters       ->  appetizer
 *   mains          ->  main
 *   desserts       ->  dessert
 *   beverages      ->  drinks
 */
const db = require('./db');

const COURSE_OF = { starters: 'appetizer', mains: 'main', desserts: 'dessert', beverages: 'drinks' };
const DEFAULT_EMOJI = { appetizer: '🥗', main: '🍽️', dessert: '🍰', drinks: '🥤' };

/* a picture for the dish card, guessed from its name (the menu table has no emoji column) */
/* first match wins, so the more specific words come first */
const EMOJI_RULES = [
  [/\bsatay\b/, '🍢'], [/\bburger\b/, '🍔'], [/\bwings?\b/, '🍗'], [/sorbet|fruit platter/, '🍧'],
  [/chocolate|\blava\b|fondant/, '🍫'], [/pavlova|cheesecake|tiramisu|\bcake\b|kuih/, '🍰'],
  [/\bsago\b|pudding|br[uû]l[eé]e|custard|panna cotta/, '🍮'],[/mille|pastry|\btart\b/, '🥐'], [/ice cream|gelato/, '🍨'],
  [/soup|velout|bisque|tom yum/, '🍲'], [/salad|burrata/, '🥗'], [/scallop|prawn|shrimp|calamari|squid/, '🦐'],
  [/salmon|\bfish\b|seabass|\bcod\b|tuna/, '🐟'], [/duck|chicken|ayam/, '🍗'], [/beef|steak|lamb|wellington|wagyu|daging/, '🥩'],
  [/\bnasi\b|\brice\b/, '🍚'], [/pasta|spaghetti|lasagna|risotto|aglio/, '🍝'], [/mushroom/, '🍄'], [/bread|bruschetta/, '🥖'],
  [/matcha|\btea\b|\bteh\b/, '🍵'], [/coffee|espresso|\blatte\b/, '☕'],
  [/mojito|mocktail|colada|lychee|passion|sparkler|asam boi/, '🍹'], [/grape|sparkling/, '🥂'], [/juice|orange/, '🧃'],
];
const emojiFor = (name, course) => {
  const s = (name || '').toLowerCase();
  const hit = EMOJI_RULES.find(([re]) => re.test(s));
  return hit ? hit[1] : DEFAULT_EMOJI[course];
};

/* { appetizer: [...], main: [...], dessert: [...], drinks: [...] } — same shape the website already uses */
async function mealOptions(menu) {
  const items = menu || await db.all('menu');
  const out = { appetizer: [], main: [], dessert: [], drinks: [] };
  for (const m of items) {
    const course = COURSE_OF[m.category];
    if (course) out[course].push({ id: m.id, emoji: emojiFor(m.name, course), name: m.name, desc: m.desc });
  }
  return out;
}

module.exports = { mealOptions };
