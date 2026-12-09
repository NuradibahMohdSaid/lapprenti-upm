# L'apprenti UPM — Event Hall Reservation System
A bilingual Progressive Web App (PWA) for **L'apprenti Restaurant, Universiti Putra Malaysia**. Customers check which dates are free, book the event hall with a package and a 3-course meal, reserve seats at restaurant events, and ask **Léa**, an AI chatbot, about menus, prices and availability. The marketing team manages everything from an admin dashboard.

**Live demo:** https://lapprenti-upm.vercel.app

### Features 💡
* Hall booking in 5 steps: event info → package → meal → customer info → payment
* Live availability calendar (available / pending / booked)
* Event seat reservations that close automatically at the deadline or when seats run out
* **Léa**, a RAG chatbot (Google Gemini) that answers only from the restaurant's own data
* AI menu recommendations by theme, using only dishes on the real menu
* English and Bahasa Melayu
* Email code sign-in, **My Bookings** with a countdown, and reminder emails the day before
* "Add to Google Calendar" for customers; bookings and events sync to the staff Google Calendar
* Installable on phones (PWA) and responsive on any screen
* Admin dashboard: bookings, menus & prices, events, packages, chatbot knowledge, inquiries and messages

### Screenshots
Home and Léa, the chatbot |
:--------------------------:|
![home and chatbot](docs/screenshots/home-chat.png) |

Hall booking: date and time | Hall booking: meal
:---------------------------:|:------------------:
![event info step](docs/screenshots/event-info.png) | ![meal step](docs/screenshots/meal.png)

Events |
:------:|
![events](docs/screenshots/events.png) |

Admin dashboard |
:---------------:|
![admin dashboard](docs/screenshots/admin-dashboard.png) |
![admin bookings](docs/screenshots/admin-bookings.png) |

On a phone |
:----------:|
<img src="docs/screenshots/mobile.png" alt="mobile view" width="300"> |

### Used Languages
* JavaScript
* HTML
* CSS
* SQL

### Used Technologies & Frameworks
* React 19 + Vite (front end, PWA)
* Node.js + Express.js (REST API)
* Prisma ORM
* Supabase (Auth, Storage, Row Level Security)
* Google Gemini 2.5 Flash (chatbot and menu recommendations)
* Google Calendar API, Nodemailer (Gmail)

### Used Database
* PostgreSQL (hosted on Supabase)

### Hosting
* Vercel (website, serverless API and a daily reminder job)

### Installation 🔌
1. Clone the project:

       git clone <this repository's URL>
2. Install the packages:

       npm install
3. Copy `server/.env.example` to `server/.env` and fill in your own Supabase, Gemini and Gmail settings. Never commit `server/.env`.
4. Create the tables and starting data:

       npm run db:setup
5. Run it:

       npm run server     # API on http://localhost:3000
       npm run dev        # website on http://localhost:5173

Step-by-step setup (Supabase, Gmail, Vercel): [SETUP-GUIDE.md](SETUP-GUIDE.md)
How it works (architecture, security, database, AI): [docs/TECHNICAL-GUIDE.md](docs/TECHNICAL-GUIDE.md)

### About
Final Year Project, Bachelor of Computer Science (Multimedia Computing), Universiti Putra Malaysia, by Nuradibah binti Mohd Said.
