# Setup Guide — Supabase + Vercel

A step-by-step guide to putting **Lapprenti UPM** online. Follow the parts in order; tick each box as you go.
It takes about **45–60 minutes** the first time.

| Part | What you do | Where |
|---|---|---|
| [A](#part-a--create-the-supabase-project) | Create the Supabase project, copy its keys | supabase.com |
| [B](#part-b--connect-the-code-to-supabase) | Put the keys in the code, build the database | GitHub Codespace (or your laptop) |
| [C](#part-c--sign-in-emails-in-supabase) | Make Supabase email the sign-in codes | supabase.com + Gmail |
| [D](#part-d--test-before-going-online) | Test everything on port 3000 | Codespace |
| [E](#part-e--push-to-github) | Push the code | Codespace |
| [F](#part-f--deploy-on-vercel) | Deploy the website | vercel.com |
| [G](#part-g--check-the-live-site) | Check the live site | your browser |

> **Commands:** in a Codespace (Linux) type `npm …`. On Windows PowerShell type `npm.cmd …` instead.
>
> **Secrets:** never paste keys or passwords into chats, screenshots, the README or GitHub. They only go in
> `server/.env` (which Git ignores), GitHub Codespaces secrets, and Vercel's settings.

---

## Before you start — you need

- [ ] A **GitHub** account with the repo **`lapprenti-upm`** and its Codespace. The app's files sit at the
      **top level** of the repo, not in a subfolder.
- [ ] A **Gmail** account with **2-Step Verification** on — <https://myaccount.google.com/security>
- [ ] A **Gmail App Password** (16 letters) — <https://myaccount.google.com/apppasswords> → name it "Lapprenti" → copy it (remove the spaces)
- [ ] *(optional)* A **Gemini API key** for the AI chatbot — <https://aistudio.google.com/apikey>

Keep a private note (e.g. in your phone's notes, not in the project) to collect the values below as you go:

```
DATABASE_URL=
DIRECT_URL=
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GMAIL_USER=
GMAIL_APP_PASSWORD=
GEMINI_API_KEY=
CRON_SECRET=
```

---

## Part A — Create the Supabase project

### A1. Create the project
1. Go to <https://supabase.com> → **Start your project** → sign in with **GitHub**.
2. Click **New project**.
3. Fill in:
   - **Name:** `lapprenti-upm`
   - **Database Password:** click **Generate a password**, then copy it into your note.
     *Tip: if you type your own, use only letters and numbers — symbols like `@ # / ?` break the connection link.*
   - **Region:** **Southeast Asia (Singapore)** — closest to UPM.
   - **Plan:** Free
   - **Data access:** leave as it is: **Enable Data API** ticked, the other two **unticked**.
     (`npm run db:setup` turns on Row Level Security itself, and the website reads the database
     through its own server, so no table needs to be opened to the public API.)
4. Click **Create new project** and wait 1–2 minutes until it says the project is ready.

### A2. Copy the database connection links
1. Click the **Connect** button at the top of the project page.
2. Open the **ORMs** tab → choose **Prisma**.
3. You will see two lines, `DATABASE_URL="…6543…"` and `DIRECT_URL="…5432…"`. Copy both into your note.
4. In both, replace **`[YOUR-PASSWORD]`** with the database password from A1 (remove the square brackets too).

- [ ] `DATABASE_URL` (port **6543**, ends with `?pgbouncer=true`)
- [ ] `DIRECT_URL` (port **5432**)

### A3. Copy the API keys
1. Left sidebar → **Project Settings** (gear icon) → **API Keys**.
2. Copy:
   - [ ] **Project URL** (like `https://abcdefgh.supabase.co`) → `SUPABASE_URL`
     *(if it is not on this page, it is under Project Settings → **Data API**)*
   - [ ] **Publishable key** (`sb_publishable_…`) → `SUPABASE_ANON_KEY`
   - [ ] **Secret key** (`sb_secret_…`, click **Reveal**) → `SUPABASE_SERVICE_ROLE_KEY`

   *If your project only shows "Legacy API keys", use **anon** for `SUPABASE_ANON_KEY` and **service_role** for
   `SUPABASE_SERVICE_ROLE_KEY` — both work.*

> The **secret key** can do anything in your project. Treat it like a password.

---

## Part B — Connect the code to Supabase

### B1. Open the code and install
1. On GitHub, open the **`lapprenti-upm`** repo → **Code** → **Codespaces** → open your Codespace.
2. **Upload the project** (first time, or after you change files on your laptop). On the laptop, open the
   project folder, select the items below and drag them into the Codespace **Explorer** panel, at the top level
   (next to `README.md`). Say **Replace** if it asks.

   | Upload | Do **not** upload |
   |---|---|
   | folders `api`, `prisma`, `public`, `server`, `src`, `supabase` | `node_modules`, `dist` (rebuilt by npm) |
   | `.gitignore` (**important**: it keeps your secrets off GitHub) | `.claude`, `.firebase`, `.firebaserc`, `firebase.json` |
   | `admin.html`, `index.html`, `package.json`, `package-lock.json` | `SETUP-GUIDE.pdf` (optional) |
   | `vercel.json`, `vite.config.js`, `.oxlintrc.json` | |
   | `README.md`, `SETUP-GUIDE.md` | |

   > The `server` folder may bring `server/.env` (your keys) and `server/data/` (your old menu and event edits)
   > with it. That's fine: `.gitignore` keeps both off GitHub, and `npm run db:setup` copies the old edits into
   > Supabase. Just upload `.gitignore` in the **same** drag, before any commit.

   - [ ] The Explorer now shows `package.json` and `vercel.json` at the top level, not inside another folder.
3. In the Codespace terminal (**Terminal** → **New Terminal**), from the top folder of the repo:
   ```bash
   npm install
   ```
   - [ ] It ends without errors (you'll see `Generated Prisma Client` near the end).

### B2. Put the keys in `server/.env`
Pick **one** option.

**Option 1 — a `.env` file (quickest):**
If `server/.env` already came with your upload, open it and update the values. If not, create it:
```bash
cp server/.env.example server/.env
```
Open `server/.env` in the editor and fill in, from your note:
`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
`GMAIL_USER`, `GMAIL_APP_PASSWORD`, `GEMINI_API_KEY`.
Leave `ADMIN_PASSWORD` empty for now (the admin password will be `admin123`) and save.

**Option 2 — Codespaces secrets (kept even if you delete the Codespace):**
GitHub repo → **Settings** → **Secrets and variables** → **Codespaces** → **New repository secret** → add each
name and value above → then **restart the Codespace**.

- [ ] Check the file is ignored by Git — this must print `server/.env`:
  ```bash
  git check-ignore server/.env
  ```

### B3. Build the database
```bash
npm run db:setup
```
You should see four steps finish:

```
1/4  Creating tables in the database…           Your database is now in sync…
2/4  Turning on Row Level Security…              done (prisma/security.sql)
3/4  Filling empty tables…                       menu  added 20 … events added 4 …
4/4  Staff sign-in accounts (Supabase Auth)…     admin@lapprenti-upm.my  created
Done.
```

> **Which data goes in?** If `server/data/database.json` is in the Codespace (it came with the `server`
> folder in B1; it is never pushed to GitHub), your old menu/event edits are copied in. If not, the default
> data is used. Only empty tables are filled, so running it again never duplicates anything.

### B4. Check it in Supabase
- [ ] **Table Editor** → 11 tables (`bookings`, `events`, `menu_items`, …), each marked **RLS enabled**.
- [ ] **Database** → **Functions** → `reserve_event_seats` and `admin_dashboard_stats`.
- [ ] **Authentication** → **Users** → `admin@lapprenti-upm.my`.
- [ ] *(optional)* **Advisors** → **Security Advisor** → no "RLS disabled" warnings.

---

## Part C — Sign-in emails in Supabase

Supabase sends the 6-digit sign-in codes. By default it only emails **your own team's** addresses, a few
times an hour — so connect your Gmail.

### C1. Use Gmail to send the emails (SMTP)
1. Supabase → **Authentication** → **Emails** → **SMTP Settings** → turn on **Enable Custom SMTP**.
2. Fill in:

   | Field | Value |
   |---|---|
   | Sender email | your Gmail address |
   | Sender name | `Lapprenti UPM` |
   | Host | `smtp.gmail.com` |
   | Port number | `465` |
   | Username | your Gmail address |
   | Password | your **Gmail App Password** (16 letters, no spaces) |

3. Click **Save**.

### C2. Put the code in the email (templates)
1. Same page → **Templates** tab.
2. Open **Confirm signup** (used for a customer's first sign-in):
   - **Subject:** `Your Lapprenti UPM sign-in code`
   - **Body:** delete what is there, then paste everything from the project file
     [`supabase/email-code-template.html`](supabase/email-code-template.html)
   - **Save**.
3. Do exactly the same for **Magic Link** (used for every sign-in after that).

- [ ] Both templates contain `{{ .Token }}` — that is where the code appears. Without it, the email has a link
  instead of a code and sign-in won't work.

### C3. Check the email settings
1. **Authentication** → **Sign In / Providers** → **Email**:
   - [ ] **Enable Email provider** is on.
   - [ ] **Email OTP Length** is **6** (the website has 6 boxes).
   - Email OTP Expiration: leave **3600** (1 hour).
2. *(optional)* **Authentication** → **Rate Limits** → **Rate limit for sending emails**: set to about **30 per hour**.

---

## Part D — Test before going online

In the Codespace:
```bash
npm run build && npm start
```
The terminal shows `Database -> Supabase`, `Sign-in -> Supabase Auth`, `Posters -> Supabase Storage`.
Open the **Ports** tab → port **3000** → 🌐 (open in browser).

- [ ] **Home / Menu / Events** show data.
- [ ] **Customer sign-in:** Login → your own email → **Send OTP** → a 6-digit code arrives (check Spam) →
      type it → you are signed in ("Hi, …").
- [ ] **Join an event** → reserve 1 seat → **My Bookings** shows it with a countdown.
- [ ] **Staff sign-in:** Log out → Login → `admin@lapprenti-upm.my` → password step → `admin123` →
      the admin dashboard opens.
- [ ] **Poster upload:** Admin → Events → Upload poster (under 3 MB) → it appears; Supabase →
      **Storage** now has a `posters` bucket with the file.

Stop the server with **Ctrl + C**.

---

## Part E — Push to GitHub

```bash
git status
```
- [ ] `server/.env` is **not** in the list. (If it is, stop — do not commit; check `.gitignore`.)

```bash
git add -A
```
```bash
git commit -m "Supabase Auth, RLS and Vercel setup"
```
```bash
git push
```

---

## Part F — Deploy on Vercel

### F1. Import the project
1. Go to <https://vercel.com> → **Sign Up / Log In** with **GitHub** (Hobby plan, free).
2. **Add New…** → **Project** → find **`lapprenti-upm`** → **Import**.
   *(If it isn't listed: **Adjust GitHub App Permissions** → allow the repo.)*

### F2. Configure
1. **Root Directory:** leave it as **`./`** (the app is at the top level of the repo).
2. **Framework Preset:** leave what Vercel picks (Vite) — `vercel.json` sets the build for you.
3. Open **Environment Variables** and add each of these (Name → Value → **Add**):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | from A2 |
   | `DIRECT_URL` | from A2 |
   | `SUPABASE_URL` | from A3 |
   | `SUPABASE_ANON_KEY` | from A3 (publishable) |
   | `SUPABASE_SERVICE_ROLE_KEY` | from A3 (secret) |
   | `GMAIL_USER` | your Gmail |
   | `GMAIL_APP_PASSWORD` | your App Password |
   | `GEMINI_API_KEY` | your Gemini key (optional) |
   | `CRON_SECRET` | random text — make one with the command below |

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

### F3. Deploy
1. Click **Deploy** and wait for **Congratulations** (about 1–2 minutes).
2. Your link looks like `https://lapprenti-upm-xxxx.vercel.app`.
   *(You can change it: Project → **Settings** → **Domains** → edit to e.g. `lapprenti-upm.vercel.app`.)*

### F4. Put the server next to the database (faster)
1. Project → **Settings** → **Functions** → **Function Region** → **Singapore (sin1)** → **Save**.
2. **Deployments** → the latest one → **⋯** → **Redeploy**.

### F5. Check the reminder job
- [ ] Project → **Settings** → **Cron Jobs** → `/api/cron/reminders`, daily at `0 1 * * *` (9:00 am Malaysia time).
  The **Run** button sends any due reminders now.

---

## Part G — Check the live site

Open your Vercel link and repeat the Part D checks:

- [ ] Menu and events load
- [ ] Customer sign-in code arrives and works
- [ ] Event reservation + My Bookings
- [ ] `https://<your-link>/admin` → staff sign-in → dashboard
- [ ] Poster upload works
- [ ] Ask the chatbot "What events are coming up?" — it answers with real events

---

## After setup

- **Change the admin password** before sharing the link: put a new `ADMIN_PASSWORD=` in `server/.env`,
  delete `admin@lapprenti-upm.my` in Supabase → **Authentication** → **Users**, then run `npm run db:setup`
  again (it recreates the account with the new password).
- **Add another staff member:** add a row in Supabase → **Table Editor** → `admins` (id, email, name), then run
  `npm run db:setup` (or **Authentication** → **Users** → **Add user** → tick **Auto Confirm User**).
- **Every `git push`** redeploys Vercel automatically.
- **Changed an environment variable on Vercel?** It only applies after a **Redeploy**.
- **Supabase free projects pause** after about a week without visits. Open the Supabase dashboard and click
  **Restore project** before a demo or presentation.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `db:setup`: *Can't reach database server* / *password authentication failed* | Check the password inside both URLs (no `[ ]`), and that the project isn't paused. Passwords with symbols must be avoided or URL-encoded — easiest: reset the database password (Project Settings → Database) to letters and numbers only. |
| `db:setup`: *prepared statement "s0" already exists* | `DATABASE_URL` is missing `?pgbouncer=true` at the end — copy it again from Connect → ORMs → Prisma. |
| Step 4/4 says **skipped** | `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is missing in `server/.env`. Add it and run `npm run db:setup` again. |
| *Sign-in is not set up yet* | `SUPABASE_ANON_KEY` (or `SUPABASE_URL`) is missing — in `server/.env` locally, or in Vercel (then Redeploy). |
| No code email arrives | Check Spam. Check Part C1 (SMTP) is saved with the **App Password**. Supabase → **Authentication** → **Logs** shows the error. |
| The email has a link, not a code | The template is missing `{{ .Token }}` — redo Part C2 for **both** templates. |
| *Please wait a minute before asking for another code* | Supabase allows one code per email per minute. Wait and try again. |
| *Invalid or expired code* | Use the newest email's code; codes work once and expire after 1 hour. |
| Admin: *Wrong password* | Check Authentication → Users has the admin. If not, run `npm run db:setup` (step 4/4 must say *created*). |
| Live site: pages load but data doesn't / *Server error* | Vercel → Project → **Logs** shows the reason — usually a missing environment variable. Add it, then **Redeploy**. |
| Poster upload fails | Must be PNG/JPG/WEBP/GIF under **3 MB**; check `SUPABASE_SERVICE_ROLE_KEY` is set on Vercel. |
| Reminder emails never arrive | `GMAIL_USER` / `GMAIL_APP_PASSWORD` on Vercel, and `CRON_SECRET` set. Test with Settings → Cron Jobs → **Run**. |
