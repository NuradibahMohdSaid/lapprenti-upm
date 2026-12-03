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

/* { appetizer: [...], main: [...], dessert: [...], drinks: [...] } — same shape the website already uses */
async function mealOptions(menu) {
  const items = menu || await db.all('menu');
  const out = { appetizer: [], main: [], dessert: [], drinks: [] };
  for (const m of items) {
    const course = COURSE_OF[m.category];
    if (course) out[course].push({ id: m.id, name: m.name, desc: m.desc });
  }
  return out;
}

module.exports = { mealOptions };
