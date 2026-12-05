# SAFAR

> **Your AI Travel Companion for Every Solo Adventure.**
> Making solo travel feel easy, personal, and less lonely.

SAFAR is a full-stack, AI-powered solo travel companion. It brings destination discovery, trip creation, AI itineraries (Google Gemini), budgeting, packing, a conversational companion (**Shivi**), a travel journal and a moderated community into one calm, personal experience. It runs locally (Windows, macOS or Linux) with your own PostgreSQL database and Gemini API key.

## Objectives
- Cut trip planning down from many apps to one.
- Personalize recommendations to each traveller's personality, budget, mood and pace.
- Make solo travellers feel supported (Shivi) and connected (moderated community, temporary travel circles).
- Keep itineraries, budgets and packing in one place.

## Features
Landing page · Authentication (JWT + HTTP-only refresh cookie) · Onboarding · Dashboard · Discover destinations · Create trip · AI itinerary (Gemini) · Budget planner · Packing checklist · Shivi AI companion · Saved trips · Profile · Travel journal · Community · Travel circles · Feedback

**Admin panel** with its own login page (`/admin/login`, admin username + password) and a separate layout: users, destinations, categories, recommendations, trips, feedback, moderation, analytics and activity log.

**Highlights**
- AI itineraries are validated on the server (right number of days, morning/afternoon/evening slots, pace limits, food stops, budget, no repeated places) and retried once with the problems fed back to Gemini; invalid plans are never saved.
- Security: bcrypt password hashes, short-lived JWT access tokens with rotating HTTP-only refresh cookies, Zod validation on every request, rate limits, Helmet, role checks against the database, and parameterised SQL.
- 477 automated API and security tests, client unit tests and Playwright end-to-end tests.

**Not included in the MVP (by design):** deployment, Google Maps, live prices/weather/opening hours, email sending, photo uploads (journal stores https links; profiles use built-in avatars), direct messages, in-circle chat.

## Technology Stack
| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, Lucide React, Axios |
| Backend | Node.js 24, Express 5, TypeScript, `pg`, Zod 4, bcrypt, jsonwebtoken, Helmet, cors, cookie-parser, express-rate-limit, dotenv |
| Database | PostgreSQL (`safar_db`), plain SQL migrations |
| AI | Google Gemini via `@google/genai` (backend only) |
| Testing | Vitest, Supertest, Playwright (system Chrome) |

## Architecture
```
Browser (React SPA, :5173)
   │  Axios, withCredentials (refresh cookie)
   ▼
Express API (:5000/api)  ── Helmet · CORS(CLIENT_URL) · Zod · JWT · rate limits
   │                    └── Gemini service (@google/genai, key server-side only)
   ▼
PostgreSQL (safar_db)
```
Server layering: `routes → controllers → services → database`. See `docs/SYSTEM_ARCHITECTURE.md`.

## Folder Structure
```
SAFAR/
├── client/                 React + Vite frontend
│   ├── src/ components constants context hooks layouts pages routes services types utils
│   ├── public/brand/       official logo files
│   └── e2e/                Playwright end-to-end tests (playwright.config.ts beside it)
├── server/                 Express API
│   ├── src/ config controllers middleware routes services validators database types utils
│   ├── migrations/         numbered SQL migrations
│   ├── seeds/              seed scripts (destinations, dev admin)
│   └── tests/              Vitest + Supertest (+ tests/e2e/server.ts, the E2E API)
├── docs/                   API, database, architecture docs
├── start-safar.bat · start-safar-admin.bat   one-click launchers (Windows)
└── README.md
```

## Installation
Prerequisites: **Node.js 20+** (developed on 24.21), **npm**, **PostgreSQL 15+**.

```bash
cd server
npm install
```
```bash
cd client
npm install
```

## Environment Configuration
Copy the examples and fill values locally (never put real secrets in source code):

| File | Variable | Required | Purpose |
|---|---|---|---|
| `server/.env` | `PORT` | no (5000) | API port |
| | `NODE_ENV` | no | development / test / production |
| | `DATABASE_URL` | **yes** | `postgresql://USER:PASSWORD@localhost:5432/safar_db` |
| | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | **yes** | ≥32 random chars each (different values) |
| | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | only for `seed:admin` | first admin; delete the password line afterwards |
| | `TEST_DATABASE_URL` | no | override the test DB (name must end in `_test`) |
| | `GEMINI_API_KEY` | **yes** for AI features | from Google AI Studio |
| | `GEMINI_MODEL` | no | default `gemini-3.5-flash` |
| | `GEMINI_FALLBACK_MODEL` | no | default `gemini-3.5-flash-lite` (used when the main model is busy) |
| | `CLIENT_URL` | no | CORS origin, default `http://localhost:5173` |
| `client/.env` | `VITE_API_URL` | no | default `http://localhost:5000/api` |

Generate a JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
The Gemini key must **only** go in `server/.env`, never in a `VITE_` variable.

## PostgreSQL Setup (Windows)
1. Download the Windows installer from https://www.postgresql.org/download/windows/ (EDB installer, latest stable version).
2. Run it and keep the defaults: port **5432**, components *PostgreSQL Server* + *Command Line Tools* (pgAdmin optional, Stack Builder not needed).
3. Choose a password for the `postgres` superuser and remember it.
4. In `server/.env` set (URL-encode special characters in the password, e.g. `@` → `%40`):
   ```
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/safar_db
   ```

## Database Migrations & Seeds
Run from `server/`:
```bash
npm run db:create
```
```bash
npm run db:migrate
```
```bash
npm run db:seed
```
```bash
npm run seed:admin
```
- `db:create` creates `safar_db` if it doesn't exist.
- `db:migrate` applies pending SQL migrations (`db:status` lists them). Migrations are additive and never drop user data.
- `db:seed` adds categories and starter destinations; existing ones are not overwritten.
- `seed:admin` creates the first admin from `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` in `server/.env` (remove the password afterwards). There is no public admin sign-up.
- To sign in on the admin login page (`/admin/login`), give the admin a username and password (values come from environment variables, never source code):
  ```bash
  ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_USERNAME=your_admin ADMIN_PASSWORD=choose-a-password npx tsx seeds/setAdminLogin.ts
  ```

Schema details: `docs/DATABASE_SCHEMA.md`.

## Quick Start (Windows)
Double-click **`start-safar.bat`** in the project folder. It opens two windows (API and web app) and then the browser at http://localhost:5173. Keep both windows open while you use SAFAR; close them to stop it. PostgreSQL must be running. **`start-safar-admin.bat`** does the same and opens the admin login page.

## Development Commands
| Where | Command | What it does |
|---|---|---|
| server | `npm run dev` | API with auto-reload (tsx watch) |
| server | `npm run build` / `npm start` | compile to `dist/` and run |
| server | `npm run typecheck` | TypeScript check |
| client | `npm run dev` | Vite dev server |
| client | `npm run build` | typecheck + production bundle |
| client | `npm test` | client unit tests (Vitest) |
| client | `npm run test:e2e` | Playwright end-to-end tests (test DB only) |
| server | `npm test` | API + security tests (test DB only) |

## Testing
```bash
cd server
npm test
```
- Tests run against a **separate database** `safar_db_test` (your `DATABASE_URL` name + `_test`), which is created and migrated automatically. Override with `TEST_DATABASE_URL`. Tests refuse to run against any database whose name doesn't end in `_test`, so your real data is never touched.
- `tests/security.test.ts` is the security sweep: every route without a token, as the wrong traveller, as a non-admin and with malformed ids; headers, CORS, cookie flags, body limits, and no hashes/secrets in responses.

**Client unit tests**
```bash
cd client
npm test
```

**End-to-end tests (Playwright)**
```bash
cd client
npm run test:e2e
```
- Uses the **Google Chrome already installed** on your PC (`channel: 'chrome'`) — no Playwright browser download is needed.
- Starts its own API on port **5100** and client on port **5174**, so your normal dev servers (5000/5173) can keep running. Both ports must be free.
- The E2E API **wipes and re-seeds `safar_db_test`** on every run and creates a throwaway test admin there (`client/e2e/fixtures.ts`). Your real `safar_db` is never used.
- Gemini is switched **off** for E2E runs, so no real AI calls are made; the trip test checks that the app says AI isn't available instead of showing a fake itinerary.
- Don't run the server suite and the E2E suite at the same time (they share `safar_db_test`).
- Failure screenshots and traces go to `client/e2e/.results/` (`npx playwright show-trace <trace.zip>`).

## Password reset in development
Email sending is not configured (no external services in the MVP). When you use "Forgot password" locally, the reset link is printed in the API terminal (`npm run dev` in `server/`).

## Local URLs
- Frontend: http://localhost:5173
- Admin login: http://localhost:5173/admin/login
- API: http://localhost:5000/api
- Health check: http://localhost:5000/api/health (reports database + Gemini configuration)

## Troubleshooting
- **"running scripts is disabled on this system"** when typing `npm` in PowerShell → use `npm.cmd` instead (for example `npm.cmd run dev`), or use `start-safar.bat`.
- **"Cannot reach the SAFAR server"** in the UI → start the API (`cd server && npm run dev`).
- **"Our AI planner is busy"** → Gemini is overloaded or the model is unavailable for your key. Try again, or set `GEMINI_MODEL` to another model your key can use (the list is in Google AI Studio).
- **"AI features are not configured"** → add `GEMINI_API_KEY` to `server/.env` and restart the API.
- **Health shows `database: not_configured`** → set `DATABASE_URL` in `server/.env`.
- **`database: unavailable`** → PostgreSQL isn't running or credentials are wrong.
- **Port 5173 in use** → the client uses `strictPort`; stop the other process.
- **npm warns about `install-scripts`** for bcrypt/esbuild/protobufjs → npm 11's allowScripts policy. Verified working without them (bcrypt uses bundled prebuilds). Approve with `npm install-scripts approve <pkg>` only if something fails.
- **Slow installs** → the project lives in OneDrive; syncing `node_modules` can slow things down. Consider pausing OneDrive sync or excluding the folder.
