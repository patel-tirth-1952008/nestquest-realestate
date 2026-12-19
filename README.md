# NestQuest: Real Estate Platform (Full Stack)

**NestQuest** is an India-focused property marketplace: browse apartments, villas, independent houses, plots and offices for sale, filter by price, type, location and area, and book a site visit as a guest or as a member. Owners list properties with up to 4 photos on the ImageKit CDN and manage visit requests from a dashboard.

SapphireIQ Full Stack Development internship, **capstone project 2 of 4** ("Real State Platform").

| | |
|---|---|
| **Live site** | `https://<your-app>.vercel.app` *(fill in after deploying)* |
| **Live API** | `https://<your-api>.onrender.com/api/health` |
| **Demo logins** | `priya@nestquest.demo`, `arjun@nestquest.demo`, `rahul@nestquest.demo`, all with password `Demo@1234` (shared accounts: see *Demo safety* below) |

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend (`frontend/`) | React 19 + **TypeScript**, Vite, **Tailwind CSS v4**, React Router (lazy-loaded pages via `React.lazy`), `AuthContext`, **Axios**, TanStack Query (caching), Motion (animations), Sonner (toasts) |
| Backend (`backend/`) | Node.js + **Express 5**, **Mongoose** / MongoDB Atlas, JWT + bcrypt, Multer, Zod validation, Helmet, CORS allow-list, express-rate-limit, Nodemailer + Brevo HTTP API |
| Images | **ImageKit** CDN (REST upload API, on-the-fly resizing via `?tr=w-800`) |
| Hosting | Frontend on **Vercel** (SPA rewrites), API on **Render**, database on **MongoDB Atlas** |
| Tests | Backend: `node:test` + Supertest against a real embedded MongoDB (51 tests). Frontend: Vitest + Testing Library (15 tests) |
| Optional AI (Module 5) | Firecrawl v2 search + scrape, Claude (Anthropic SDK, structured JSON output) for ranking, behind feature flags |

```
realestate-sapphireiq/
├─ backend/                Express API
│  ├─ src/
│  │  ├─ models/           User, Property, Appointment
│  │  ├─ routes/           auth, users, properties, appointments, ai, seo
│  │  ├─ middleware/       auth (JWT), validate (Zod), upload (Multer + magic bytes), rate limits, errors
│  │  ├─ lib/              ImageKit storage, mailer (SMTP → Brevo API fallback), cache, retry/backoff
│  │  ├─ ai/               Module 5: Firecrawl client, dedupe/rental filter, ranker
│  │  └─ seed/             demo users, 16 Indian properties, sample visits
│  ├─ scripts/dev.js       zero-setup dev server (embedded MongoDB)
│  └─ tests/               integration tests
├─ frontend/               React + TypeScript SPA
│  ├─ src/pages/           Home, Properties, PropertyDetail, PropertyForm, Dashboard, auth pages, AiHub…
│  ├─ src/components/      Navbar, PropertyCard, Gallery, BookingForm, ImageUploader, Seo…
│  ├─ src/context/         AuthContext
│  ├─ api/                 Vercel functions: /sitemap.xml and /robots.txt
│  └─ vercel.json          SPA rewrites + security headers
└─ render.yaml             Render blueprint for the API
```

---

## Run it locally (Windows / PowerShell)

Requirements: **Node.js 20.19+** (tested on Node 24). Nothing else: no MongoDB install and no cloud keys are needed for local development.

```powershell
cd C:\Users\tirth\OneDrive\Desktop\realestate-sapphireiq
npm run install:all
npm run dev
```

- Website: **http://localhost:5180** (API on http://localhost:5050, proxied by Vite)
- The first run downloads an embedded MongoDB 7.0.24 (~100 MB, once), stores data in `backend/.mongo-data`, and seeds demo data.
- Without email keys, emails (reset links, booking confirmations) are **printed in the API terminal**.
- Without ImageKit keys, uploaded photos are saved to `backend/uploads`.
- Wipe and re-seed the local database: `$env:RESEED='true'; npm --prefix backend run dev`

Run the tests:

```powershell
npm test
```

Use real services locally (optional): copy `backend/.env.example` to `backend/.env` and fill in `MONGODB_URI`, `BREVO_API_KEY`, `IMAGEKIT_*` and so on.

---

## Module checklist (from the SapphireIQ brief)

### Module 1: Setup, models and authentication ✅
- [x] Two apps: `frontend/` (React + TS + Vite + Tailwind) and `backend/` (Express + Mongoose)
- [x] Models: `Property`, `User`, `Appointment` (`backend/src/models`)
- [x] JWT auth with bcrypt (cost 12): register, login, `GET /api/users/me`
- [x] Password reset by email: single-use, SHA-256-hashed token, 30-minute expiry, logs out all other sessions
- [x] Email via Nodemailer SMTP, with automatic fallback to **Brevo's HTTP API** (Render's free plan blocks SMTP ports)
- **Checkpoint:** register → log in → "Forgot password?" → open the emailed link → `GET /api/users/me` with the token

### Module 2: Properties, filters and images ✅
- [x] Logged-in users create / edit / delete **only their own** listings (enforced server-side: `403` for anyone else)
- [x] Up to **4 images** per property: Multer (memory) → byte-level image check → **ImageKit** CDN; remove/replace photos on edit
- [x] Listing page with filters as **URL query params**: price range, type (multi), location (city/locality/state/PIN), area, bedrooms, furnishing, text search (best match first), sort, pagination
- [x] Location search built for Indian users: old and new city names both work (Bangalore/Bengaluru, Gurgaon/Gurugram, Bombay/Mumbai…), and "Whitefield, Bengaluru" or "flat in andheri 400099" match word by word
- [x] Buyer extras: save/shortlist homes (heart on every card, *Dashboard → Saved*), home-loan **EMI calculator**, *View on Google Maps*, share (WhatsApp-friendly link), "similar homes" ranked by city, budget, type and BHK
- [x] Photo gallery with lightbox (keyboard arrows / Esc)
- [x] India-focused: ₹ with lakh/crore formatting, Indian cities & states, sq ft, PIN codes, +91 mobiles
- **Checkpoint:** add a property with 4 images → filter by price and type → log in as another user and try to edit it (blocked)

### Module 3: Appointments and dashboard ✅
- [x] Book a viewing as a **guest** (`POST /api/appointments/guest`) or a **logged-in user** (`POST /api/appointments`): one `Appointment` model
- [x] Status `pending` / `confirmed` / `cancelled`; owners confirm or decline, requesters cancel; guests cancel with the secret link from their email
- [x] Slot rules: from 1 hour ahead to 60 days ahead, 9 AM to 7 PM IST, half-hour steps; no double-booking the same slot. The form only offers slots that are still bookable (late in the evening it starts from tomorrow)
- [x] Protected dashboard: **my visits**, **saved homes**, **my listings**, **visit requests on my listings**, account settings (buyers land on their visits, sellers on their listings)
- [x] Email notifications to the visitor and the owner
- **Checkpoint:** book as a guest → log in → add a listing → see it and its appointments on the dashboard

### Module 4: Security, SEO and deployment ✅
- [x] Helmet (strict CSP on the API), **CORS allow-list** (only `FRONTEND_URL`), express-rate-limit (global + stricter on login, reset emails, bookings, uploads, AI)
- [x] Input validation with Zod on every route (unknown keys stripped, so no NoSQL operator injection), 100 KB JSON limit
- [x] SEO: per-page `<title>`, description, canonical, Open Graph / Twitter tags, JSON-LD (`RealEstateListing`), `sitemap.xml` (every property) and `robots.txt`
- [x] Env separation: `backend/.env.example` and `frontend/.env.example`; production refuses to boot without its required secrets
- [x] Vercel SPA rewrites (`frontend/vercel.json`), so deep links like `/dashboard` work; Render blueprint (`render.yaml`)
- **Checkpoint:** open `https://<your-app>.vercel.app/dashboard` directly (or refresh on it): the dashboard loads

### Module 5 (optional bonus): AI Property Hub ✅ (built, **off** by default)
- [x] Behind two flags: `VITE_ENABLE_AI_HUB=true` (frontend) **and** `AI_HUB_ENABLED=true` (API). With them off, the route returns 404 and the link is hidden; the rest of the app is unaffected
- [x] Firecrawl **search**, then **scrape** the top listing pages (India, for sale)
- [x] Dedupe by canonical URL and **drop rentals in code** (URL + text patterns) before any AI call
- [x] Rank with Claude using structured JSON output (`claude-opus-5-5` at low effort, server-side refusal fallback enabled); without an Anthropic key it falls back to a transparent keyword + budget heuristic
- [x] **Bring your own key**: the user's Firecrawl key is sent in the `X-Firecrawl-Key` header on each request, kept only in the browser tab (sessionStorage), and never stored, logged or echoed by the server
- [x] Retries with exponential backoff and jitter on 429 / 5xx (honours `Retry-After`)

---

## Reviewer guide (5 minutes)

1. Open the live site. The home page shows the 16 demo properties across Mumbai, Bengaluru, Pune, Hyderabad, Gurugram and more.
2. **Filters:** go to *Buy*, pick *Apartment*, set *Max ₹2 Cr*. The URL updates (`/properties?type=apartment&maxPrice=20000000`), so the search can be shared or bookmarked.
3. **Guest booking:** open any property and request a visit with your own email, without logging in. You get a confirmation email with a cancel link.
4. **Owner dashboard:** log in as the owner of that property (the detail page says "Listed by Arjun Mehta" or "Priya Sharma"; password `Demo@1234`). Open *Dashboard → Visit requests* and confirm the visit; the guest gets a "Viewing confirmed" email. (On these shared demo accounts visitors' emails and phones are shown masked.)
5. **Create a listing:** *List property*, add 4 photos, publish. The photos are served from `ik.imagekit.io`. Edit it, change the price, save.
6. **Ownership:** log out, log in as `rahul@nestquest.demo`, open that new listing: there is no edit button, and `PATCH /api/properties/:id` returns `403`.
7. **Buyer extras:** search "bangalore" or "Whitefield, Bengaluru"; tap the heart on a few homes and open *Dashboard → Saved*; try the EMI calculator on a property page.
8. **Password reset:** *Log in → Forgot password?* with an account whose inbox you can read.
9. **Deep link:** paste `https://<your-app>.vercel.app/dashboard` into a new tab.
10. **SEO:** `https://<your-app>.vercel.app/sitemap.xml` and `/robots.txt`.

---

## API reference

Base URL: `/api`. Authenticated routes need `Authorization: Bearer <token>`.

| Method | Route | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | – | `{ name, email, password, phone? }` → `{ token, user }` |
| POST | `/auth/login` | – | `{ email, password }` → `{ token, user }` |
| POST | `/auth/forgot-password` | – | `{ email }`, same reply whether or not the account exists |
| POST | `/auth/reset-password` | – | `{ token, password }` → `{ token, user }` |
| GET / PATCH | `/users/me` | ✔ | read / update name and/or phone (partial) |
| GET | `/users/me/saved` | ✔ | saved homes, most recent first |
| PUT / DELETE | `/users/me/saved/:propertyId` | ✔ | save / unsave (idempotent) |
| POST | `/users/me/password` | ✔ | `{ currentPassword, newPassword }` |
| GET | `/properties` | – | `q, location, city, type (comma list), minPrice, maxPrice, minArea, maxArea, bedrooms, furnishing, sort (relevance/newest/price-asc/price-desc/area-desc), page, limit` |
| GET | `/properties/meta` | – | cities with counts, types, amenities, price range |
| GET | `/properties/mine` | ✔ | my listings with request counts |
| GET | `/properties/:idOrSlug` (`/similar`) | – | details / similar listings |
| POST | `/properties` | ✔ | multipart: fields + `images` (1 to 4). Send `Idempotency-Key` to make retries safe |
| PATCH | `/properties/:id` | owner | multipart: changed fields, new `images`, `removeImageIds`, `version` (stale version → 409) |
| DELETE | `/properties/:id` | owner | also cancels open visits and deletes the CDN images |
| POST | `/appointments/guest` | – | `{ propertyId, name, email, phone?, message?, scheduledAt }` → also returns `cancelToken` |
| POST | `/appointments` | ✔ | `{ propertyId, scheduledAt, phone?, message? }` |
| GET | `/appointments/mine` · `/appointments/received` | ✔ | visits I booked · visits on my listings |
| PATCH | `/appointments/:id/status` | owner / requester | `{ status: confirmed \| cancelled, reason? }` |
| POST | `/appointments/:id/guest-lookup` · `/guest-cancel` | token | `{ token }` from the guest's email |
| POST | `/ai/search` | ✔ + flag | header `X-Firecrawl-Key`; body `{ query, city?, budgetMax?, propertyType? }` |
| GET | `/health`, `/sitemap.xml`, `/robots.txt` | – | |

---

## Security and performance

- **Ownership** is checked on the server before any upload is even parsed; the UI hiding buttons is only a convenience.
- **No double submits:** listing creation and bookings take an `Idempotency-Key` (a fresh UUID per form attempt) backed by unique indexes, so a double click or a retried request returns the same record (a replayed guest booking gets a fresh cancel link). Status changes are single conditional updates (`pending → confirmed`), so races are harmless.
- **No lost edits:** every listing carries a `version`; the edit form sends back the version it loaded, and a save from a stale tab gets `409` instead of silently overwriting newer changes.
- **Inbox-flood guard:** guest emails are unverified, so each address can make at most 5 viewing requests a day, and outgoing mail has a daily budget (`MAIL_DAILY_LIMIT`, default 250, under Brevo's free 300/day) with headroom reserved for password resets.
- **Uploads:** max 4 files, 5 MB each, JPG/PNG/WebP/AVIF, verified by the file's **magic bytes**, not its name or MIME type. A failed save rolls back already-uploaded CDN files.
- **Auth:** bcrypt (cost 12); a login with an unknown email takes as long as a wrong password (no account enumeration by timing); identical error messages; JWTs carry a token version that is bumped on password change or reset, which signs out every other device and invalidates any outstanding reset link. Session errors carry a code (`SESSION_EXPIRED`), so the app only logs you out when the session is really gone, not on a mistyped current password or a slow cold start. Registration does say "email already registered" (a deliberate UX trade-off; it's rate-limited, and forgot-password never reveals it).
- **Demo safety:** the demo accounts are public, so they can't change their password or profile, the 16 demo listings are read-only (you can create, edit and delete your own), visitors' contact details are masked for them, and sample visits are refreshed into the future on every boot.
- **Rate limits** key on the real visitor IP: Render sits behind Cloudflare, so `CLIENT_IP_HEADER=cf-connecting-ip` is set; IPv6 is grouped by subnet.
- **Tokens** live in `localStorage` and are sent as a Bearer header (works across the Vercel and Render domains without third-party cookies, and CSRF does not apply). The XSS risk this carries is reduced by a strict CSP on Vercel (`script-src 'self'`) and by React's escaping (no raw HTML from users is ever rendered).
- **Caching:** hot public reads (search, details, meta, similar, sitemap) are cached in memory on the API (60 s, capped at ~32 MB) and cleared on every write, with a generation check so a slow read can never re-store stale data after a write. Browsers revalidate (`no-cache` + strong ETag → cheap 304s), so an owner sees their edit immediately. The client caches with TanStack Query; static assets are immutable for a year; images are resized by the CDN with `srcset`/`sizes`, and the main photo loads with high priority.
- **Indexes** match the real queries (status + city + type + price; owner/user + date for dashboards; email + date for booking limits). Boot only *creates* missing indexes; `npm --prefix backend run db:sync-indexes` drops obsolete ones when you choose to.
- **Accessibility:** dialogs, the photo lightbox and the mobile filter drawer trap focus, close on Esc and return focus; visible keyboard focus everywhere; errors are linked to their fields; animations respect "reduce motion".
- **Privacy:** owner emails are never exposed on listings; a requester's contact details are visible only to the owner of that listing.

---

## Deployment

You create the accounts and paste every secret into the dashboards yourself. Nothing secret goes into git.

### 1. MongoDB Atlas
Use your existing cluster **Cluster0-for-claude**. In *Database Access* make sure there is a user for the app, and in *Network Access* allow `0.0.0.0/0` (Render's free plan has no fixed IP). Copy the connection string (*Connect → Drivers*). The app uses the database name from `MONGODB_DB` (`nestquest`), so SunStay's data is not touched.

### 2. ImageKit (free)
Sign up at imagekit.io. In *Developer options* copy the **public key**, **private key** and **URL endpoint**.

### 3. Brevo (existing)
In Brevo: *SMTP & API → API Keys → Generate*. `MAIL_FROM` must use a sender address you have verified in Brevo (*Senders, domains & dedicated IPs*), e.g. `NestQuest <you@example.com>`.

### 4. API on Render
1. Push this repo to GitHub (see below).
2. Render → **New → Blueprint** → pick the repo. It reads `render.yaml` and creates `nestquest-api`, generating `JWT_SECRET` for you.
3. Fill the empty variables: `MONGODB_URI`, `MAIL_FROM`, `BREVO_API_KEY`, `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`. For `FRONTEND_URL`, put a placeholder for now (e.g. `https://example.com`) and fix it in step 6.
4. Deploy, then open `https://<your-api>.onrender.com/api/health`. It should show `"db":"up"` and `"storage":"imagekit"`. `DEMO_MODE=true` seeds the demo data on first boot (only when the database has no properties).

### 5. Frontend on Vercel
1. Vercel → **Add New → Project** → import the repo → set **Root Directory** to `frontend` (framework: Vite is detected).
2. Environment variables: `VITE_API_URL` = `https://<your-api>.onrender.com`, `VITE_SITE_URL` = `https://<your-app>.vercel.app`, `VITE_ENABLE_AI_HUB` = `false`.
3. Deploy.

### 6. Connect the two
On Render, set `FRONTEND_URL` to your exact Vercel URL (no trailing slash; add more origins separated by commas) and save; Render redeploys. Then check the **Module 4 checkpoint**: open `https://<your-app>.vercel.app/dashboard` directly.

> Render's free plan sleeps after ~15 minutes idle; the first request afterwards takes ~50 s. If you use a custom API domain instead of `*.onrender.com`, add it to `connect-src` and `img-src` in `frontend/vercel.json`.

### Turning on the AI Property Hub (optional)
Render: `AI_HUB_ENABLED=true` (optional: `ANTHROPIC_API_KEY` for Claude ranking; without it, ranking uses the keyword + budget heuristic). Vercel: `VITE_ENABLE_AI_HUB=true`, then redeploy. Users paste their own Firecrawl key (from firecrawl.dev) on the *AI Hub* page.

---

## Push to GitHub

Create an **empty** repository on GitHub (no README / .gitignore / licence), then:

```powershell
cd C:\Users\tirth\OneDrive\Desktop\realestate-sapphireiq
git remote add origin https://github.com/patel-tirth-1952008/<repo-name>.git
git push -u origin main
```

---

## Known limitations / next steps

- **Link previews:** WhatsApp/Facebook previews of a property link show the site's default card, because the page title and image are set in the browser. Per-property previews need a small Vercel function that serves Open Graph tags for `/properties/:slug`.
- **Linting:** ESLint isn't set up yet because `typescript-eslint` doesn't support TypeScript 7 (used here) at the time of writing. `npm run build` type-checks everything with `tsc`.
- **Single instance:** the response cache and rate-limit counters live in memory, which is right for one Render instance. With several instances, move both to Redis.
