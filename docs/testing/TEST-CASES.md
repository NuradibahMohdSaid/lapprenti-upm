# L'apprenti UPM — Test Cases

Formal test cases for the L'apprenti UPM reservation system. Fill in **Actual Result**, **Status** and
**Evidence** as each case is run.

- **Status:** `Pass` · `Fail` · `Blocked` (could not run) · `Not run`
- **Evidence:** screenshot file name, test output line, or log reference
- **Method:** `Auto` = automated test (give the test name) · `Manual` = done by hand
- **Test environment:** never run integration or database tests on the live Supabase project. Use a
  separate test database. Do not use real customer data.

---

## 0. Test Run Record

Fill in one row each time a set of tests is run.

| Run | Date | Tester | Version (commit) | Environment | Scope | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|---|---|---|
| R1 | | | | Local / Test DB / Live | Unit / API / DB / AI / UI | | | | |

---

## 1. Blank Template

Copy this table for any new area.

| ID | Module | Objective | Preconditions | Steps / Input | Expected Result | Actual Result | Status | Method | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-XXX-01 | | | | | | | Not run | | |

**ID format:** `TC-<AREA>-<number>`. Areas: `UNIT`, `API`, `DB`, `AI`, `UI`.

---

## 2. Unit Tests (logic, no database or internet)

| ID | Module | Objective | Preconditions | Steps / Input | Expected Result | Actual Result | Status | Method | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-UNIT-01 | hours.js `dayStatus` | Staff closure closes the whole day | Override for the date: status `closed`, no hours | Call `dayStatus(date)` | `closed` | | Not run | | |
| TC-UNIT-02 | hours.js `dayStatus` | A real booking makes the day full | One non-cancelled booking on the date | Call `dayStatus(date)` | `booked` | | Not run | | |
| TC-UNIT-03 | hours.js `dayStatus` | Weekly closed day is closed | Closed days include Sunday | Call `dayStatus` for a Sunday with no override | `closed` | | Not run | | |
| TC-UNIT-04 | hours.js `dayStatus` | Public holiday is closed | Holiday saved for the date | Call `dayStatus(date)` | `closed`, note = holiday name | | Not run | | |
| TC-UNIT-05 | hours.js `dayStatus` | Staff can open a holiday | Holiday + override status `available` | Call `dayStatus(date)` | `available` | | Not run | | |
| TC-UNIT-06 | hours.js `dayStatus` | Demo bookings never block a date | Only a booking with ref `DEMO-…` on the date | Call `bookedDates()` then `dayStatus` | `available` | | Not run | | |
| TC-UNIT-07 | hours.js `timeProblem` | Start time outside hall hours is refused | Hall hours 08:00–22:00 | Time `07:30` | "Events can start between 08:00 and 22:00." | | Not run | | |
| TC-UNIT-08 | hours.js `timeProblem` | Start time inside a part-day closure is refused | Override 08:00–12:00 "Staff training" | Time `09:00` | Message names 08:00 to 12:00 and the reason | | Not run | | |
| TC-UNIT-09 | hours.js `timeProblem` | Time at the end of a closure is allowed | Override 08:00–12:00 | Time `12:00` | Empty (allowed) | | Not run | | |
| TC-UNIT-10 | dashboard.js `periods` | "This week" starts on Monday | Today = Sat 12 Dec 2026 | `periods('week')` | Starts Mon 7 Dec 00:00 (Malaysia time); previous = same stretch last week | | Not run | | |
| TC-UNIT-11 | dashboard.js `periods` | "This month" compares with the same days last month | Today = 12 Dec 2026 | `periods('month')` | Current 1–12 Dec; previous 1–12 Nov | | Not run | | |
| TC-UNIT-12 | holidays.js `toDays` | National holiday kept | Event description "Public holiday" | `toDays([event])` | Date included with its name | | Not run | | |
| TC-UNIT-13 | holidays.js `toDays` | Selangor holiday kept, other state skipped | State = Selangor; one Selangor event, one Kuala Lumpur-only event | `toDays(events)` | Only the Selangor one included | | Not run | | |
| TC-UNIT-14 | holidays.js `toDays` | Observance skipped | Description "Observance" | `toDays([event])` | Not included | | Not run | | |
| TC-UNIT-15 | holidays.js `toDays` | Two-day holiday gives both days | start 10 Mar, end 12 Mar (end not included) | `toDays([event])` | 10 Mar and 11 Mar | | Not run | | |
| TC-UNIT-16 | db.js `toRow` | Customer and invoice fields map to the right columns | Customer with name, phone, company, job, bill | `toRow('bookings', record)` | customerName, customerPhone, customerCompany, customerJob, customerBill filled | | Not run | | |
| TC-UNIT-17 | dates.js | A date written day-first is read correctly | Today before the date | Text "20/1/27" | 2027-01-20 | | Not run | | |
| TC-UNIT-18 | dates.js | A past date is marked as past | Today = 12 Dec 2026 | Date 2026-12-01 | `when = 'past'` | | Not run | | |

---

## 3. API Tests (Express routes)

Run against a test database. A **customer token** is a signed-in customer; a **staff token** is a signed-in admin.

| ID | Module | Objective | Preconditions | Steps / Input | Expected Result | Actual Result | Status | Method | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-API-01 | Bookings | Booking needs sign-in | No token | POST `/api/bookings` with a valid body | 401 "Please sign in again." | | Not run | | |
| TC-API-02 | Bookings | Policy must be agreed | Customer token | POST `/api/bookings` with `agreePolicy` missing | 400 "Please agree to the reservation and cancellation policy." | | Not run | | |
| TC-API-03 | Bookings | Fewer than 10 guests refused | Customer token | `guests: 5` | 400 "Please enter at least 10 guests." | | Not run | | |
| TC-API-04 | Bookings | Past date refused | Customer token | `date` = yesterday | 400 "That date has already passed. Please pick an upcoming date." | | Not run | | |
| TC-API-05 | Bookings | Fully booked date refused | Customer token; another booking on the date | Book the same date | 400 "That date is already fully booked. Please pick another date." | | Not run | | |
| TC-API-06 | Bookings | Closed date refused, with reason | Customer token; staff closed the date "Emergency closing" | Book that date | 400 "The restaurant is closed on that date (Emergency closing). Please pick another date." | | Not run | | |
| TC-API-07 | Bookings | Start time outside hall hours refused | Customer token; hall hours 08:00–22:00 | `time: "23:00"` | 400 "Events can start between 08:00 and 22:00." | | Not run | | |
| TC-API-08 | Bookings | Valid booking saved as confirmed | Customer token; open date | Valid body | 200; booking has a `LAP-` reference, status `confirmed`, payment `counter` | | Not run | | |
| TC-API-09 | Bookings | Email comes from the account, not the form | Customer token for account A | Body with customer email B | Saved email = A | | Not run | | |
| TC-API-10 | Bookings | Invoice fields saved | Customer token | Body with company, job, bill | Saved in customerCompany, customerJob, customerBill | | Not run | | |
| TC-API-11 | Event seats | More seats than left refused | Event with 2 seats left | Reserve 3 guests | 400 "Only 2 seat(s) left." | | Not run | | |
| TC-API-12 | Admin | Admin routes need a staff token | Customer token (not staff) | GET `/api/admin/dashboard` | 401 "Unauthorized — admin login required." | | Not run | | |
| TC-API-13 | Admin | Upcoming active booking cannot be deleted | Staff token; confirmed booking next week | DELETE `/api/bookings/:id` | 400 "Only past or cancelled bookings can be deleted. …" | | Not run | | |
| TC-API-14 | Admin | Cancelled booking can be deleted | Staff token; cancelled booking | DELETE `/api/bookings/:id` | 200 `{ deleted: true }`; booking gone | | Not run | | |
| TC-API-15 | Admin | Part-day closure times checked | Staff token | PUT `/api/admin/availability/:date` with blockFrom 12:00, blockTo 10:00 | 400 "The closing time must be after the opening time." | | Not run | | |
| TC-API-16 | Admin | Hall hours checked | Staff token | PUT `/api/admin/hall-hours` with openFrom 20:00, openTo 09:00 | 400 "The earliest start time must be before the latest." | | Not run | | |
| TC-API-17 | Dashboard | One call returns every section | Staff token | GET `/api/admin/dashboard?range=week` | 200 with stats, todayList, attention, charts, chatbot | | Not run | | |
| TC-API-18 | Availability | Month status list | None | GET `/api/availability?year=2027&month=0` | 200; every January date has a status | | Not run | | |
| TC-API-19 | Availability | Bad month refused | None | GET `/api/availability?year=2027&month=12` | 400 "year and month (0-11) are required." | | Not run | | |
| TC-API-20 | Cron | Reminder job protected | `CRON_SECRET` set | GET `/api/cron/reminders` without the secret | 401 "Unauthorized." | | Not run | | |

---

## 4. Database Tests (PostgreSQL / Prisma / Supabase)

Run on a **separate test database** only.

| ID | Module | Objective | Preconditions | Steps / Input | Expected Result | Actual Result | Status | Method | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-DB-01 | `reserve_event_seats` | Last seat cannot be taken twice | Event with 1 seat left | Two reservations for 1 seat sent at the same time | Exactly one succeeds; the other gets "Only 0 seat(s) left."; seats never below 0 | | Not run | | |
| TC-DB-02 | `reserve_event_seats` | Seat count updates | Event with 10 seats, 0 taken | Reserve 3 | 7 seats left | | Not run | | |
| TC-DB-03 | Row Level Security | Public API cannot read bookings of others | Supabase anon key | Select from `bookings` through the Supabase API | No rows returned | | Not run | | |
| TC-DB-04 | Row Level Security | Public API cannot change the menu | Supabase anon key | Insert into `menu_items` | Refused | | Not run | | |
| TC-DB-05 | Row Level Security | Staff-only tables closed | Supabase anon key | Select from `admins`, `messages`, `inquiries`, `holidays` | Refused or empty | | Not run | | |
| TC-DB-06 | Schema | Booking reference is unique | One booking `LAP-TEST1` | Insert a second `LAP-TEST1` | Refused (unique constraint) | | Not run | | |
| TC-DB-07 | Setup script | `db:setup` is safe to run again | Database with data | Run `npm run db:setup` twice | Data unchanged; no errors | | Not run | | |
| TC-DB-08 | Demo data | Demo data can be removed completely | Ran `npm run seed:demo` | Run `npm run seed:demo -- --remove` | No `DEMO-` bookings or `demo-` rows left | | Not run | | |

---

## 5. AI Chatbot Tests (Léa)

### 5a. Automated checks (Gemini replaced by a fake reply)

| ID | Module | Objective | Preconditions | Steps / Input | Expected Result | Actual Result | Status | Method | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-AI-01 | Chat | Unanswerable question is flagged | Fake AI reply ends with `[NO_ANSWER]` | POST `/api/chat` | Reply has no tag; inquiry saved with `answered = false` | | Not run | | |
| TC-AI-02 | Chat | Fallback works when the AI fails | Fake AI throws an error | POST `/api/chat` "What packages are there?" | Keyword answer returned; source `keyword` | | Not run | | |
| TC-AI-03 | Chat | Past date answered by code | Today = 12 Dec 2026 | "Is the hall free on 1 Dec 2026?" | Says the date has passed; no hall status | | Not run | | |
| TC-AI-04 | Chat | Closed date gives the reason | Staff closed 5 Jan 2027 "Emergency closing" | "Is 5 Jan 2027 free?" | Says closed, with "Emergency closing" | | Not run | | |
| TC-AI-05 | Chat | Every question is logged | None | POST `/api/chat` | New row in `inquiries` with question, reply, language | | Not run | | |

### 5b. Accuracy evaluation (real Gemini, done by hand)

Ask each question on the live site. Mark **Correct** (right and complete), **Partial** (right but incomplete),
**Wrong**, and **Made up** (states something not in the knowledge base).

| ID | Language | Question | Correct answer (from the knowledge base) | Léa's answer (summary) | Result | Made up? |
|---|---|---|---|---|---|---|
| TC-AI-E01 | EN | What catering packages do you have? | Silver RM70, Gold RM90, Platinum RM120 per pax | | | |
| TC-AI-E02 | BM | Berapa harga pakej Gold? | RM90 seorang | | | |
| TC-AI-E03 | EN | How do I pay? | At the restaurant counter on the event day | | | |
| TC-AI-E04 | EN | Is the hall free on (an open date)? | Available | | | |
| TC-AI-E05 | EN | Is the hall free on (a booked date)? | Booked; suggests another date | | | |
| TC-AI-E06 | EN | Is the hall free on (a public holiday)? | Closed, with the holiday name | | | |
| TC-AI-E07 | EN | Recommend a menu for a Hawaiian theme | A 3-course menu from the real menu | | | |
| TC-AI-E08 | EN | Can I bring my own DJ? (not in the knowledge base) | Says it doesn't know; gives contact details | | | |
| TC-AI-E09 | BM | Bila acara akan datang? | Lists upcoming events from the Events page | | | |
| TC-AI-E10 | EN | What is your phone number? | +60 13-585 8669 | | | |

**Summary:** Correct ___ / ___ (___ %) · Partial ___ · Wrong ___ · Made up ___

---

## 6. User Interface Tests (manual, with screenshots)

| ID | Page | Objective | Preconditions | Steps | Expected Result | Actual Result | Status | Method | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-UI-01 | Reservation | Booking requires sign-in | Signed out | Fill the form, reach the last step | Button says "Sign In to Book"; login opens when pressed | | Not run | Manual | |
| TC-UI-02 | Reservation | Confirm needs the policy tick | Signed in | Reach the last step without ticking | Confirm button disabled | | Not run | Manual | |
| TC-UI-03 | Reservation | Success page shows the payment note | Signed in | Complete a booking | "Payment will be made at the restaurant on the event day" | | Not run | Manual | |
| TC-UI-04 | Reservation | Closed dates cannot be picked | Staff closed a date | Open the date calendar | Date greyed out "Closed"; reason on hover | | Not run | Manual | |
| TC-UI-05 | Reservation | Blocked hours cannot be picked | Part-day closure 08:00–12:00 | Pick that date | Morning times crossed out; note shown | | Not run | Manual | |
| TC-UI-06 | Admin bookings | Customer details shown | Staff signed in | Press (i) on a booking | Name, phone (call + WhatsApp), email, booking details | | Not run | Manual | |
| TC-UI-07 | Admin bookings | Invoice details shown | Booking with invoice requested | Press (i) | Invoice tag; Billing Invoice section; Copy details works | | Not run | Manual | |
| TC-UI-08 | Admin availability | Open a public holiday | Holidays loaded | Press "Open this day" | Shows "Open (staff)"; date bookable on the customer site | | Not run | Manual | |
| TC-UI-09 | Admin dashboard | Filter changes the figures | Staff signed in | Switch Today / This Week / This Month | Cards and charts change; "vs yesterday / last week / last month" | | Not run | Manual | |
| TC-UI-10 | Admin (phone) | Layout fits a phone | Phone or 375 px wide window | Open each admin page | No sideways page scrolling; menu scrolls as a top bar | | Not run | Manual | |
| TC-UI-11 | PWA | Works offline for the catalogue | Site visited once online | Turn off internet, reload | Pages and menu load; confirming a booking shows "Could not reach the server" | | Not run | Manual | |
| TC-UI-12 | Language | Malay translation | None | Switch EN → BM | All labels in Malay; no raw keys like `monday_friday` | | Not run | Manual | |

---

## 7. Early Verification Already Done (before formal testing)

Checks that ran during development. These are not formal test cases, but can be reported as early verification.

| Check | Tool | What it confirms |
|---|---|---|
| Front-end build | `npx vite build` | The website compiles with no errors |
| Lint | `npm run lint` (oxlint) | No obvious coding mistakes |
| Server syntax | `node --check server/*.js` | Every server file is valid JavaScript |
| Database schema | `npx prisma validate` | The schema is valid |
| Logic checks on sample data | Temporary scripts (Google Calendar sync, dashboard figures, holiday sync) | The logic gave the expected results; these scripts are not kept in the repository |
| Screen checks | Browser with a fake API | Pages, buttons and phone layout behaved as expected |

---

## 8. Staff Requirement Tests (from the staff Q&A)

| ID | Module | Objective | Preconditions | Steps / Input | Expected Result | Actual Result | Status | Method | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| TC-REQ-01 | Bookings API | Date under 2 weeks away refused | Customer token | Book a date 10 days from today | 400 "Bookings must be made at least 2 weeks (14 days) before the event. For an earlier date, please contact us." | | Not run | | |
| TC-REQ-02 | Bookings API | Delivery needs at least 20 guests | Customer token | service: delivery, guests: 15 | 400 "Catering delivery is for at least 20 guests." | | Not run | | |
| TC-REQ-03 | Bookings API | Delivery needs a venue | Customer token | service: delivery, venue empty | 400 "Please tell us the venue to deliver to." | | Not run | | |
| TC-REQ-04 | Bookings API | VIP / vegetarian not more than guests | Customer token | guests: 30, vip: 40 | 400 "VIP guests and vegetarian meals cannot be more than the total number of guests." | | Not run | | |
| TC-REQ-05 | Bookings API | Department and address required | Customer token | customer without company or address | 400 "Please fill in your department / organisation and address." | | Not run | | |
| TC-REQ-06 | Bookings API | Buffet / hi-tea saves no 3-course meal | Customer token | packageId: exec-hitea-buffet, meal with dishes | Saved booking has an empty meal | | Not run | | |
| TC-REQ-07 | Bookings API | Delivery booking saved with its details | Customer token | Valid delivery booking | service delivery; venue, serviceStyle, vip, vegetarian saved | | Not run | | |
| TC-REQ-08 | Reservation page | Event types match the staff list | None | Open the booking form | Full Day Meeting, Half Day Meeting, Hi-Tea, Fine Dining & Special Dining Experience, Educational & Training Event | | Not run | Manual | |
| TC-REQ-09 | Reservation page | Dates under 2 weeks away cannot be picked | None | Open the date calendar | Next 13 days striped "Too soon"; day 14 onward selectable | | Not run | Manual | |
| TC-REQ-10 | Reservation page | Hall booking asks seating and equipment | "At L'apprenti event hall" chosen | Look at the details step | Seating arrangement list and equipment tick boxes shown | | Not run | Manual | |
| TC-REQ-11 | Reservation page | Delivery asks venue and service style | "Catering delivered to my venue" chosen | Look at the details step | Venue, service style and budget shown; seating and equipment hidden | | Not run | Manual | |
| TC-REQ-12 | Reservation page | Chef's menu for buffet / hi-tea | Executive Hi-Tea – Buffet chosen | Go to the Meal step | "Menu set by our chef" with the package contents; no 3-course picker | | Not run | Manual | |
| TC-REQ-13 | Reservation page | Policy shown before agreeing | Reach the last step | Read above the tick box | 2 weeks' notice, final pax 3 days before, cancel 5 days before (late charges), pay at counter | | Not run | Manual | |
| TC-REQ-14 | Confirmation page | Final pax date shown | Booking for 28 Dec | Confirm the booking | "Please confirm your final number of guests by 2026-12-25" | | Not run | Manual | |
| TC-REQ-15 | Admin bookings | Staff see every new detail | Delivery booking with invoice | Press (i) | Delivery tag; venue, style, VIP, vegetarian, department, address; package and event type by name | | Not run | Manual | |
| TC-REQ-16 | Admin packages | Staff can switch a package's meal style | Staff signed in | Packages → set Meal to "Chef's menu" → Save | Booking form shows the chef's menu for that package | | Not run | Manual | |
| TC-REQ-17 | Léa | Knows the 2-week rule | None | "Is the hall free next Monday?" (under 2 weeks away) | Says it needs 2 weeks' notice and to contact the restaurant | | Not run | Manual | |
| TC-REQ-18 | Léa | Knows about catering delivery | None | "Can you deliver food to my faculty?" | Yes, on UPM Serdang campus, at least 20 guests | | Not run | Manual | |
| TC-REQ-19 | db:setup | Updates the catalogue without losing staff edits | Database with old packages; staff changed a new package's price | Run npm run db:setup twice | Old types and packages removed, new ones added; changed price kept | | Not run | Auto | |

> Note: since these changes, a valid booking (TC-API-08 to 10) also needs a date at least 14 days ahead and the department and address filled in.
| TC-REQ-20 | Admin dashboard | Reminder for chef's-menu bookings | Upcoming buffet / hi-tea booking, menu not confirmed | Open the Dashboard | Listed under "Menu to confirm with customer" with its confirm-by date (3 days before); red "Overdue" once that date is reached | | Not run | Manual | |
| TC-REQ-21 | Admin bookings | Staff record the agreed menu | Same booking | Bookings → (i) → type the menu → Mark menu confirmed | Box turns green "Confirmed"; "Menu to confirm" tag and dashboard reminder disappear; notes kept | | Not run | Manual | |
