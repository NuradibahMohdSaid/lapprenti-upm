# Lapprenti UPM — Restaurant & Event Reservation System

A Final Year Project (FYP) for **Lapprenti UPM**, the training restaurant of Universiti Putra Malaysia (UPM Serdang).
It is a full-stack **Progressive Web App (PWA)** where customers can browse the menu, book the event hall,
join public events, and chat with a **Gemini AI assistant**, while the marketing team manages everything
from an **admin dashboard**.

**Tech stack:** React 19 · Vite · Node.js · Express.js · Prisma · PostgreSQL · Supabase (Database, Auth, Storage, Row Level Security) · Google Gemini · Nodemailer · Vercel

---

## Features

### Customer site
- **Bilingual** — English and Bahasa Melayu, switchable at any time.
- **Installable PWA** — web app manifest and service worker, so it can be added to a phone's home screen.
- **Menu** — à-la-carte menu by category, with prices managed by the admin.
- **Hall reservation wizard** (5 steps) — event info → package → 3-course meal → customer info → payment.
  - Month calendar showing **available / pending / fully booked** days, and simple time-slot buttons.
  - **See Availability** pop-up calendar.
  - **AI Menu Recommendation** — type a theme (e.g. "Traditional Malay") and get a matching 3-course menu.
- **Events** — public events held by Lapprenti or other faculties, each with a poster, organiser, date/time,
  venue, price per pax, menu and seat limit. Customers click an event and reserve seats directly.
  Reservations close automatically when the deadline passes, the event starts, or seats run out.
- **Email code sign-in (Supabase Auth)** — customers sign in with a 6-digit code emailed by Supabase (no password).
- **My Bookings** profile — upcoming bookings with a live countdown, and past bookings.
- **Reminder emails** — customers are emailed the day before their event.
- **Léa, the AI chatbot** — answers questions about availability, menus, packages, events, payment and booking,
  grounded in the live database (see *AI* below).

### Admin dashboard (`/admin`)
For the marketing team. Staff sign in with email and password through Supabase Auth (from `/admin`, or by entering
a staff email in the customer sign-in pop-up).

| Section | What it does |
|---|---|
| Dashboard | Totals: bookings, revenue, inquiries, menu items |
| Bookings | All hall bookings and event reservations; confirm or cancel |
| Menus & Prices | Add, edit and delete menu items |
| Events | Publish events with a poster upload; see seats taken and who reserved |
| Packages | Edit catering packages and what they include |
| Chatbot Knowledge | Edit the FAQ answers the chatbot uses |
| Inquiries | Every question customers asked the chatbot |
| Messages | Messages sent from the Contact Us form; mark each one as replied |

---

## Architecture

```
                    ┌──────────────────────── Vercel ────────────────────────┐
 Browser (PWA)  ──► │  React site (static, from dist/)                       │
                    │  /api/*  ──►  Express app (serverless function)        │
                    │  Vercel Cron (daily 9:00 am MYT) ──► reminder emails   │
                    └───────────────┬───────────────────┬────────────────────┘
                                    │ Prisma            │ HTTPS
                                    ▼                   ▼
                          Supabase PostgreSQL     Supabase Auth (sign-in, sessions)
                          (RLS + functions)       Supabase Storage (event posters)

            Express also calls:  Google Gemini API (AI)  ·  Gmail via Nodemailer (OTP + reminders)
```

- **Frontend** — React + Vite, two pages: the customer site (`index.html`) and the admin dashboard (`admin.html`).
- **Backend** — one Express app (`server/server.js`). On Vercel it runs as a serverless function (`api/index.js`);
  on your own computer it runs as a normal server that also serves the built website.
- **Database** — PostgreSQL hosted on Supabase, accessed through the Prisma ORM.
- **File storage** — event posters are stored in a public Supabase Storage bucket.
- **Sign-in** — Supabase Auth. The website calls the server's `/api/auth/*` routes, and sends the Supabase
  access token with every private request.
- Nothing is kept in server memory between requests, so it works on serverless hosting.

### AI (Google Gemini)
- **Chatbot (RAG-style):** for every question, the server retrieves the current menu, packages, event types,
  upcoming events, meal options, FAQ and a 45-day hall availability snapshot from the database, and gives them to
  Gemini (`gemini-2.5-flash`) with rules to answer only from that data, in the user's language.
- **Menu recommendation:** Gemini picks a themed appetizer, main and dessert from the real menu and returns JSON.
- **Fallback:** without a Gemini key (or if the call fails), both features use built-in keyword logic,
  so the app still works.

---

## Authentication and security (Supabase)

### Supabase Auth
| Who | How they sign in | Where it's handled |
|---|---|---|
| Customers | Email → Supabase emails a 6-digit code → type it in | `server/auth.js` (`sendOtp`, `verifyOtp`) |
| Staff | Email + password; Supabase stores the password **hashed** | `server/auth.js` (`passwordLogin`) |

- Signing in returns a **Supabase session**: an access token (about 1 hour) and a refresh token. The website
  refreshes it automatically (`src/auth.js`), and signing out ends it in Supabase.
- The server never trusts an email sent by the browser. For private routes it asks Supabase who the token belongs
  to (`auth.getUser`):
  - **My Bookings** — only the signed-in customer's own bookings.
  - **Event reservations** — signed-in customers only; the booking is linked to their account automatically.
  - **Admin routes** — a valid session **and** the email must be in the `admins` table.
- Staff accounts are created in Supabase Auth by `npm run db:setup` (or by hand in
  Supabase → Authentication → Users).

### Row Level Security (RLS)
Defined in [`prisma/security.sql`](../prisma/security.sql). RLS is **on for every table**, so anyone using the
public Supabase key directly can only do what a policy allows:

| Table(s) | Public key (not signed in) | Signed-in customer |
|---|---|---|
| `menu_items`, `events`, `packages`, `meals`, `event_types`, `faq` | read only | read only |
| `bookings` | nothing | read **their own** only |
| `admins`, `inquiries`, `messages`, `themes`, `availability_overrides` | nothing | nothing |

No one can insert, change or delete rows through the public key. The Express server connects as the database
owner and does its own checks (above) before every change.

### Database functions
Also in `prisma/security.sql`; only the server may call them.

| Function | What it does |
|---|---|
| `reserve_event_seats(...)` | Locks the event row, re-counts the seats taken and inserts the reservation in one step, so two people booking the last seats at the same moment can never overbook |
| `admin_dashboard_stats()` | Returns all dashboard totals in a single query |

### Other protections
- Poster uploads go to a public-read Supabase Storage bucket; only the server (secret key) can upload.
- The secret key and database password stay on the server (`server/.env` / Vercel settings), never in the website.
- The reminder job is protected by `CRON_SECRET`; Supabase limits how often a sign-in code can be requested.

---

## Database

Defined in [`prisma/schema.prisma`](../prisma/schema.prisma) (PostgreSQL on Supabase).

| Table | Purpose |
|---|---|
| `admins` | Staff accounts for the dashboard |
| `menu_items` | À-la-carte menu |
| `event_types` | Hall booking types (birthday, engagement, corporate) |
| `packages` | Catering packages (price per pax, inclusions) |
| `meals` | Not used any more: the Meal step now takes its dishes from `menu_items` (see `server/meals.js`) |
| `events` | Public events with seats, price, deadline and poster |
| `bookings` | Hall bookings (`kind = hall`) and event reservations (`kind = event`) |
| `faq` | Chatbot knowledge base |
| `inquiries` | Chatbot question log |
| `messages` | Messages from the Contact Us form (admin dashboard > Messages) |
| `themes` | Keyword themes for the offline menu recommender |
| `availability_overrides` | Manual hall status for specific dates |

Sign-in codes, passwords and sessions are kept by **Supabase Auth** (its own `auth` schema), not in these tables.

**Relationships:** `bookings.eventId → events.id` and `bookings.packageId → packages.id`
(if an event or package is deleted, its bookings are kept and the link is cleared).

---

## Project structure

```
lapprenti-upm/
├── index.html, admin.html     # the two pages
├── src/                       # React frontend
│   ├── App.jsx                # customer site (pages, routing, data loading)
│   ├── Admin.jsx              # admin dashboard
│   ├── auth.js                # keeps the Supabase session, adds it to API calls
│   ├── i18n.js                # English / Bahasa Melayu text
│   └── components/            # Nav, Chatbot, Popup (login, calendar, AI), Formpage (wizard),
│                              # DateTimePicker, EventPage, Profile
├── public/                    # images, fonts, icons, manifest.json, sw.js (PWA)
├── server/                    # Express backend
│   ├── server.js              # all /api routes
│   ├── auth.js                # sign-in via Supabase Auth
│   ├── db.js                  # data layer (Prisma -> Supabase) + database function calls
│   ├── ai.js                  # Gemini chatbot + menu recommendation
│   ├── mailer.js              # Gmail reminder emails
│   ├── reminders.js           # day-before reminder logic
│   ├── storage.js             # poster uploads (Supabase Storage)
│   ├── seed-data.js           # starting data for a new database
│   ├── setup-db.js            # creates tables + starting data
│   ├── env.js                 # loads server/.env
│   └── .env.example           # list of settings (copy to server/.env)
├── prisma/schema.prisma       # database tables
├── prisma/security.sql        # Row Level Security + database functions
├── supabase/                  # email template for the sign-in code
├── api/index.js               # Vercel entry: runs the Express app
└── vercel.json                # Vercel build, routes, function and cron settings
```

---

## Running it on your computer (or GitHub Codespaces)

Needs **Node.js 22.12+** and a free **Supabase** project. (On Windows PowerShell use `npm.cmd` instead of `npm`.)

> **First time?** Follow the click-by-click guide in [SETUP-GUIDE.md](../SETUP-GUIDE.md). It covers Supabase,
> the sign-in emails, testing and Vercel. Below is the short version.

1. **Install**
   ```bash
   npm install
   ```
2. **Settings** — copy `server/.env.example` to `server/.env` and fill it in (see the table below).
   Never commit `server/.env`.
3. **Set up the Supabase project** (once per project) — tables, Row Level Security, functions, starting data and
   the staff sign-in accounts:
   ```bash
   npm run db:setup
   ```
4. **Supabase dashboard — sign-in emails** (once):
   - Authentication → Emails → **SMTP Settings** → enable Custom SMTP: host `smtp.gmail.com`, port `465`,
     username = your Gmail, password = your Gmail App Password, sender = your Gmail, name `Lapprenti UPM`.
     (Without this, Supabase only emails your own team's addresses, a few times an hour.)
   - Authentication → Emails → **Templates**: paste [`supabase/email-code-template.html`](../supabase/email-code-template.html)
     into both **Confirm signup** and **Magic Link** (it shows the code with `{{ .Token }}`).
   - Authentication → Sign In / Providers → **Email**: keep it enabled, with the email code length at **6**.
5. **Run**
   - Everything on one port: `npm run build` then `npm start` → <http://localhost:3000> (admin: `/admin`)
   - While developing: `npm run server` in one terminal and `npm run dev` in another → <http://localhost:5173>

### Settings (`server/.env` locally, Environment Variables on Vercel)

| Name | Required | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | Supabase pooled connection (port 6543) — Supabase → Connect → ORMs → Prisma |
| `DIRECT_URL` | Yes | Supabase session connection (port 5432) — same place |
| `SUPABASE_URL` | Yes | Supabase Project URL |
| `SUPABASE_ANON_KEY` | Yes | Supabase **publishable** key — used for sign-in |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase **secret** key — poster uploads and creating staff accounts; keep private |
| `ADMIN_PASSWORD` | Optional | Password for staff accounts created by `db:setup` (default `admin123`) |
| `GEMINI_API_KEY` | Optional | Google Gemini key (free at aistudio.google.com) — enables the real AI |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Optional | Gmail + App Password — sends the day-before reminders |
| `CRON_SECRET` | Recommended | Long random text that protects the reminder job |

Sign-in codes are sent by Supabase Auth (step 4). Without the Gmail settings, reminders are not sent.

### npm scripts

| Command | Does |
|---|---|
| `npm run dev` | Vite dev server for the frontend (port 5173, `/api` forwarded to 3000) |
| `npm run server` / `npm start` | Express backend (port 3000), also serves the built site |
| `npm run build` | Builds the website into `dist/` |
| `npm run db:setup` | Tables, Row Level Security, database functions, starting data, staff accounts (safe to run again) |
| `npm run db:reset` | **Deletes all data** and refills the starting data |
| `npm run lint` | Checks the code with oxlint |

---

## Deploying (Vercel + Supabase)

Click-by-click instructions: **[SETUP-GUIDE.md](../SETUP-GUIDE.md)** (Parts E–G).

1. Create the Supabase project, run `npm run db:setup` once and set up the sign-in emails (steps above).
2. On **vercel.com**, import this GitHub repository (`lapprenti-upm`) and leave **Root Directory** as `./`.
3. Add the settings from the table above as **Environment Variables**.
4. Deploy. Every `git push` redeploys automatically.
5. Recommended: Vercel → Settings → Functions → Region = **Singapore (sin1)**, close to Supabase.

`vercel.json` already sets up the build, the `/api` routes, the `/admin` page and the daily reminder job.

---

## Demo account

| Role | Email | Password |
|---|---|---|
| Admin / marketing team | `admin@lapprenti-upm.my` | `admin123` |

Change this password before sharing the live site: set `ADMIN_PASSWORD` in `server/.env`, delete the admin in
Supabase → Authentication → Users, then run `npm run db:setup` again (it recreates the account with the new password). To add staff, add a row to the
`admins` table and create the same email in Authentication → Users.
Customers don't need an account: they sign in with any email and the code sent to it.

---

## Notes and limitations
- This is a prototype: payments are not processed online.
- Hall availability mixes real bookings with a generated sample pattern so the calendar looks realistic.
- The free Vercel plan runs the reminder job once a day; Supabase's free plan pauses a project after about a
  week without activity (restore it from the Supabase dashboard).
