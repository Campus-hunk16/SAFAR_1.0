# SAFAR — System Architecture

## Overview
SAFAR is a three-tier web app that runs **locally only**:

1. **Client** — React 19 SPA (Vite, port 5173). UI, routing and every API call through one shared Axios instance (`client/src/services/api.ts`).
2. **API** — Express 5 + TypeScript (port 5000, base path `/api`). Validates input, enforces auth/ownership/roles, talks to PostgreSQL and Gemini.
3. **Database** — PostgreSQL `safar_db` (32 tables), schema managed by numbered SQL migrations (`server/migrations/`).

The Gemini API key lives only in `server/.env`; the browser never talks to Gemini directly.

```
Browser (React SPA :5173)
   │  Axios · Bearer access token (memory) · refresh cookie (HttpOnly, /api/auth only)
   ▼
Express API (:5000/api)
   helmet → cors(CLIENT_URL) → json(1 MB) → cookieParser → IP rate limit
   → router → [credential / per-user limiter] → requireAuth → [requireRole('admin')]
   → Zod validation → service (business rules, ownership, parameterized SQL)
   │                         └── services/ai/gemini.client.ts → Google Gemini
   ▼
PostgreSQL (safar_db)
```

## Request flow
```
React page → services/*.ts (Axios) → /api/<module>
  → validateBody(zodSchema) / schema.parse(params, query)
  → service function(userId, …)   — every query is scoped to the signed-in user
  ← sendSuccess(res, data, status, meta)   → { success: true, data, meta? }
  ← errorHandler                           → { success: false, error: { code, message, details? } }
```
- Most feature routers (`routes/*.routes.ts`) parse with Zod and call their service directly; auth and profile use thin controllers (`controllers/`).
- Unknown ids, other people's resources and hidden content all return `404` (no existence leaks). Malformed ids return `400`.
- The error handler never sends stack traces or SQL. Oversized bodies return `413`.

## Server (`server/src`)
| Folder | Responsibility |
|---|---|
| `config/env.ts` | Env parsing/validation (Zod); placeholder Gemini key = "not configured" |
| `routes/` | One router per module, mounted in `routes/index.ts` with its rate limiters |
| `controllers/` | Auth (cookie handling) and profile HTTP handlers |
| `middleware/` | `requireAuth` (re-reads role/status from DB), `requireRole`, IP and per-user rate limits, Zod body validation, central errors |
| `validators/` | Zod schemas; shared option lists in `common.ts` |
| `services/` | Business logic + SQL. `admin/` (users, catalog, insights, moderation, audit log), `ai/` (Gemini client, prompts, itinerary schema), social (`journal`, `community`, `circles`, `social.shared.ts`) |
| `database/` | pg pool (DATE kept as `YYYY-MM-DD`), migration runner, `db:create` |
| `utils/` | `AppError`, tokens, passwords, money (integer paise), dates, responses |

Seeds: `server/seeds/seedDestinations.ts` (categories, 12 destinations, credited Wikimedia images) and `createAdmin.ts` (the only way to create the first admin).

## Client (`client/src`)
| Folder | Responsibility |
|---|---|
| `routes/AppRoutes.tsx` | Public, protected (`ProtectedRoute` + `OnboardingGate`) and admin (`AdminRoute`) routes; admin, journal and community pages are lazy-loaded |
| `context/`, `hooks/` | Auth state (user + in-memory access token), toasts, list hooks |
| `services/` | `api.ts` (Axios, single-flight refresh on 401) + one service per module |
| `layouts/` | Public, app (navbar/mobile menu), auth and admin shells; `navigation.ts` |
| `pages/` | Landing, auth, onboarding, dashboard, discover, trips, Shivi, profile, feedback, journal, community, admin |
| `components/` | `ui/` primitives (Input, Button, Modal on `<dialog>`, …), feature components (trips, social), `Logo` |
| `constants/`, `types/`, `utils/` | Option lists mirrored from the server, API types, formatting (INR, dates) |

## Authentication
- **Access token:** HS256 JWT, 15 min, issuer/audience checked, sent as `Authorization: Bearer`, kept in memory only.
- **Refresh token:** 48 random bytes in the `safar_rt` cookie (`HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` in production), 7 days; only an HMAC of it is stored in `refresh_tokens`; rotated on every refresh with reuse detection; revoked on logout, password change and reset.
- `requireAuth` reloads the user on every request, so suspensions and role changes apply immediately.
- Roles: `user`, `admin`. Admins come only from `seed:admin` or an existing admin (never self-registration). Admins can't change their own role/status; the last admin can't be removed.
- Login burns a dummy bcrypt compare for unknown emails (no timing-based email discovery). Password reset links are logged to the API console in development (no email service).

## AI (Gemini)
- `services/ai/gemini.client.ts` wraps `@google/genai`: server-side key, 60–90 s timeout, automatic fallback from `GEMINI_MODEL` to `GEMINI_FALLBACK_MODEL` on 429/5xx/404/timeout.
- **Itineraries / packing:** JSON output validated with Zod and business rules (days, budget) before anything is saved; invalid output is rejected, never patched with made-up data.
- **Shivi:** persona system prompt + traveller profile + optional trip context + recent history; stored in `chat_sessions` / `chat_messages`.
- Prompts forbid inventing live prices, opening hours, availability or weather.
- Missing key → `503 AI_NOT_CONFIGURED`; per-user limits: 15 generations/hour, 40 chat messages/15 min.

## Community safety model
- People appear to each other only as first name + last initial + built-in avatar; no contact fields, no direct messages.
- Blocks apply both ways to posts, comments and circles; blocking also removes shared circle membership.
- Circle meeting points and member lists are visible to members only; circles are single-day and public-place.
- Reports go to the admin Moderation queue; hide/remove/restore actions are written to `admin_activity_logs`.
- The journal is always private.

## Testing
| Suite | Where | What |
|---|---|---|
| API + security | `server/tests` (Vitest + Supertest) | 477 tests on `safar_db_test`; Gemini mocked; `security.test.ts` probes every route |
| Client unit | `client/src/**/*.test.ts(x)` (Vitest) | API refresh logic, destination service, validation, Shivi message rendering (16 tests) |
| End-to-end | `client/e2e` (Playwright, system Chrome) | Own API (:5100, `safar_db_test`, Gemini off) + client (:5174) |
