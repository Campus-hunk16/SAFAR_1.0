# SAFAR — API Documentation

Base URL: `http://localhost:5000/api`

## Response format
Success:
```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 0 } }
```
Error:
```json
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Invalid request data", "details": { "email": ["Enter a valid email address"] } } }
```

| Code | HTTP | Meaning |
|---|---|---|
| `BAD_REQUEST` / `BAD_JSON` / `VALIDATION_ERROR` | 400 | Bad input (details per field for validation) |
| `PAYLOAD_TOO_LARGE` | 413 | JSON body over 1 MB |
| `INVALID_RESET_TOKEN` | 400 | Reset link invalid, used or expired |
| `UNAUTHORIZED` | 401 | No access token sent |
| `INVALID_TOKEN` | 401 | Access token invalid / forged / user gone |
| `TOKEN_EXPIRED` | 401 | Access token expired → call `/auth/refresh` |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password (same message for both) |
| `INVALID_REFRESH_TOKEN` | 401 | Session ended → log in again |
| `FORBIDDEN` | 403 | Logged in but not allowed (e.g. not admin) |
| `ACCOUNT_SUSPENDED` | 403 | Account suspended |
| `NOT_FOUND` | 404 | Resource or route not found |
| `CONFLICT` | 409 | e.g. email already registered |
| `RATE_LIMITED` | 429 | Too many requests |
| `SERVICE_UNAVAILABLE` | 503 | DB / JWT / Gemini not configured |
| `INTERNAL_ERROR` | 500 | Unexpected error (no internals leaked) |

## Authentication model
- **Access token** — JWT (HS256, 15 min). Send as `Authorization: Bearer <token>`. Client keeps it in memory only.
- **Refresh token** — random 48-byte token in cookie `safar_rt` (`HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` in production, 7 days). DB stores only an HMAC-SHA256 hash. Rotated on every refresh; reusing an old token (> 10 s after rotation) revokes all of the user's sessions.
- Client requests must use `withCredentials: true` so the cookie is sent.
- The user's role and status are re-read from the database on every authenticated request; the role inside the JWT is never trusted.

## Rate limits (per IP, 15-minute window)
- Whole API: 1000 requests.
- `register`, `login`, `forgot-password`, `reset-password`, `PUT /auth/password`: 20 requests combined.
- Per signed-in user: AI itinerary/packing generation 15 / hour, Shivi messages 40 / 15 min, feedback 10 / hour, community posts + comments + circles + reports 30 / hour.

## Implemented endpoints

### `GET /health` — public
```json
{ "success": true, "data": { "status": "ok", "service": "safar-api", "timestamp": "…",
  "database": "connected | unavailable | not_configured", "gemini": "configured | not_configured" } }
```

### `POST /auth/register` — public, rate-limited
Body: `{ "fullName": "Asha", "email": "asha@example.com", "password": "Wander2026" }`
Password: 8–72 chars, at least one uppercase, one lowercase, one number. Extra fields (e.g. `role`) are ignored — new accounts are always `user`.
`201` → `{ user, accessToken }` + sets `safar_rt` cookie. `409 CONFLICT` if the email exists.

`user` shape (used everywhere):
```json
{ "id": "uuid", "email": "asha@example.com", "fullName": "Asha", "role": "user",
  "status": "active", "onboardingCompleted": false, "avatar": "mountain | null", "createdAt": "ISO-8601" }
```
`avatar` is one of the built-in keys `compass, mountain, waves, leaf, sun, camera, coffee, tent, plane, map` (or `null` = initials). There are no image uploads; any other stored value is never exposed.

### `POST /auth/login` — public, rate-limited
Body: `{ "email", "password" }` → `200 { user, accessToken }` + cookie. `401 INVALID_CREDENTIALS`, `403 ACCOUNT_SUSPENDED`.

### `POST /auth/refresh` — cookie
No body. Uses `safar_rt` cookie → `200 { user, accessToken }` + new cookie. `401 INVALID_REFRESH_TOKEN` (cookie cleared).

### `POST /auth/logout` — cookie
Revokes the current refresh token and clears the cookie. Always `200 { message }`.

### `POST /auth/forgot-password` — public, rate-limited
Body: `{ "email" }` → always `200 { message }` (no account discovery). Creates a single-use token valid 30 min; earlier unused tokens are invalidated.
**Email delivery is not configured** (no external services in the MVP). In `NODE_ENV=development` the reset link is printed in the API console.

### `POST /auth/reset-password` — public, rate-limited
Body: `{ "token", "password" }` → `200 { message }`. Signs out all sessions. `400 INVALID_RESET_TOKEN`.

### `PUT /auth/password` — Bearer token, rate-limited with the credential limiter
Body: `{ "currentPassword", "newPassword" }` (new password follows the password policy and must differ from the current one). Wrong current password → `400 VALIDATION_ERROR` with `details.currentPassword`. On success: password updated, **every other session signed out** (the session whose `safar_rt` cookie made the request stays signed in), outstanding reset links invalidated. → `200 { message }`.

### `GET /auth/me` — Bearer token
```json
{ "user": { … },
  "profile": { "avatar": null, "homeCity": null, "bio": null, "travelPersonality": null, "dreamDestination": null },
  "preferences": { "interests": [], "preferredBudget": null, "travelMood": null, "travelPace": null } }
```

### Profile — all routes require a Bearer token and act only on the signed-in user (no `:id`)

Allowed values:
- `travelPersonality`: `peaceful_explorer`, `social_traveler`, `adventure_seeker`, `luxury_flyer`
- `interests`: `photography`, `cafes`, `food`, `street food`, `history`, `culture`, `architecture`, `nature`, `trekking`, `adventure`, `beaches`, `spirituality`, `yoga`, `wildlife`, `shopping`, `nightlife`, `art`, `cycling` (duplicates removed)
- `preferredBudget`: `budget`, `moderate`, `premium`, `luxury`
- `travelMood`: `calm`, `adventurous`, `curious`, `social`, `reflective`, `indulgent`
- `travelPace`: `slow`, `balanced`, `fast`

#### `GET /profile`
Same shape as `GET /auth/me` (`{ user, profile, preferences }`).

#### `PUT /profile`
Partial update. Body (any subset, at least one): `fullName`, `homeCity`, `bio` (≤500), `travelPersonality`, `dreamDestination`, `avatar` (built-in key or `null`). Send `""` or `null` to clear a text field. Fields like `role`, `email`, `status` are ignored. → `200 { user, profile, preferences }`.

#### `PUT /profile/preferences`
Partial update: `interests`, `preferredBudget`, `travelMood`, `travelPace` (nullable). → `200 { user, profile, preferences }`.

#### `POST /profile/onboarding`
Saves all onboarding answers in one transaction and sets `onboardingCompleted = true`.
```json
{ "travelPersonality": "peaceful_explorer", "interests": ["cafes", "photography"],
  "preferredBudget": "moderate", "travelMood": "calm", "travelPace": "slow",
  "dreamDestination": "Ladakh", "homeCity": "Ahmedabad" }
```
Only `travelPersonality` is required; everything else may be omitted or `null`. → `200 { user, profile, preferences }`.

### Destinations & categories — public, read-only

Browsing is public. If an `Authorization` header is sent it must be valid (an expired token → `401` so the client refreshes); signed-in callers get `isFavorite` on every card.

#### `GET /destinations`
Query parameters (all optional; lists are comma-separated, "any of" semantics):

| Param | Example | Notes |
|---|---|---|
| `q` | `raja` | ≤100 chars; matches name, city, state or country (case-insensitive, `%`/`_` treated literally) |
| `city`, `state`, `country` | `country=India` | exact, case-insensitive |
| `category` | `mountains,cafes` | category slugs |
| `budget` | `budget,moderate` | `budget`/`moderate`/`premium`/`luxury` |
| `personality` | `adventure_seeker` | one value |
| `interests` | `trekking,cafes` | allowed interest values |
| `style` | `adventure` | travel styles (see `/destinations/facets`) |
| `sort` | `popular` (default), `name`, `budget_low`, `budget_high` | |
| `page`, `limit` | `page=2&limit=12` | `limit` 1–50 |

Published destinations only. Unknown values → `400 VALIDATION_ERROR`.
```json
{ "success": true,
  "data": [{ "id": "uuid", "name": "Udaipur", "slug": "udaipur", "city": "Udaipur", "state": "Rajasthan", "country": "India",
             "shortDescription": "…", "budgetLevel": "moderate",
             "estDailyBudgetMin": "1800.00", "estDailyBudgetMax": "4500.00",
             "bestTimeToVisit": "October to March …",
             "categories": [{ "name": "Historical", "slug": "historical" }],
             "image": { "url": "https://upload.wikimedia.org/…", "alt": "…", "credit": "Author · CC BY-SA 4.0 · Wikimedia Commons" },
             "favoriteCount": 0 }],
  "meta": { "page": 1, "limit": 12, "total": 12, "totalPages": 1 } }
```
Money values are strings (exact `NUMERIC`), always estimates. Signed-in callers also get `"isFavorite": true|false`.

#### `GET /destinations/:idOrSlug`
By UUID or slug; unpublished → `404`. Returns the card fields plus `description`, `attractions[]`, `activities[]`, `foodRecommendations[]`, `travelTips[]`, `personalities[]`, `interests[]`, `travelStyles[]`, `images[]` (primary first, each with credit) and `related[]` (up to 3 cards sharing the most categories, then same country, then popularity).

#### `GET /destinations/facets`
`{ countries: [], states: [], travelStyles: [] }` — distinct values from published destinations, for filter dropdowns.

#### Favourites — Bearer token; only the caller's own rows
- `GET /destinations/favorites` → favourite cards (newest first, `isFavorite: true`).
- `POST /destinations/favorites/:id` → `201 { destinationId, isFavorite: true }` (idempotent). Unknown/unpublished → `404`; non-UUID → `400`.
- `DELETE /destinations/favorites/:id` → `200 { destinationId, isFavorite: false }` (idempotent).

#### `GET /categories`
`[{ id, name, slug, description, icon, destinationCount }]` — `icon` is a Lucide icon name; count includes published destinations only.

### Dashboard

#### `GET /dashboard` — Bearer token, signed-in user only
```json
{
  "stats": { "totalTrips": 4, "upcomingTrips": 2, "completedTrips": 2, "citiesExplored": 2,
             "countriesExplored": 1, "favoriteDestinations": 2, "savedTrips": 1 },
  "upcomingTrips":  [TripSummary],   // upcoming + ongoing, soonest first (max 4)
  "recentTrips":    [TripSummary],   // completed, most recent end date first (max 4)
  "savedTrips":     [TripSummary],   // bookmarked, newest first (max 4)
  "favoriteDestinations": [DestinationCard],  // max 4
  "recommendations": [DestinationCard + { "reasons": ["Suits your Peaceful Explorer style", "..."], "score": 9 }]
}
```
`TripSummary`: `{ id, title, destinationName, destinationId, startingCity, startDate, endDate, durationDays, totalBudget, travellers, travelStyle, status, country, image, createdAt }` — dates are `YYYY-MM-DD` strings, `totalBudget` an exact decimal string.

**Trip status** (derived at query time, never stored): no start date → `upcoming`; effective end (`end_date`, or `start_date + duration − 1`) before today → `completed`; started and not ended → `ongoing`; otherwise `upcoming`. "Today" = PostgreSQL `CURRENT_DATE`.

**Cities / countries explored** count distinct cities (linked destination's city, else the typed destination name) and distinct countries (linked destinations only) across **completed** trips.

**Recommendation score** (rule-based, no AI): +3 personality match, +2 per shared interest, +2 same budget level (+1 if adjacent), +5 active admin recommendation targeting the user. Ties → most favourited → name. Unpublished destinations are never recommended.

### Trips — Bearer token; every route is scoped to the caller (another user's trip → 404)

Option values: `travelStyle` peaceful/adventure/cultural/social/luxury/backpacking/spiritual/nature/city/slow · `accommodationPreference` hostel/homestay/guesthouse/budget_hotel/boutique_hotel/luxury_hotel · `transportationPreference` train/bus/flight/car/bike/mixed · `mood` and `interests` as in Profile.

#### `POST /trips`
```json
{ "destinationName": "Udaipur", "destinationId": "uuid (optional catalogue link)", "startingCity": "Ahmedabad",
  "totalBudget": 8000, "durationDays": 3, "startDate": "2026-12-11", "endDate": "2026-12-13",
  "travellers": 1, "travelStyle": "peaceful", "interests": ["cafes", "photography"], "mood": "calm",
  "accommodationPreference": "homestay", "transportationPreference": "bus", "title": "optional", "notes": "optional" }
```
Rules: budget 0–1,00,00,000 with ≤ 2 decimals; duration 1–60; travellers 1–20 (default 1). Dates are optional: start + end must match the duration exactly; start only → end is calculated; end without start → 400. → `201 TripDetail`.

`TripDetail` = `TripSummary` (see Dashboard) + `destinationSlug, interests, mood, accommodationPreference, transportationPreference, notes, hasItinerary, updatedAt`.

#### `GET /trips?status=upcoming|ongoing|completed&saved=true|false&q=&sort=start_date|newest|budget&page=&limit=`
→ `TripSummary[]` + pagination meta. Every `TripSummary`/`TripDetail` includes `isSaved`.

### Saved trips (bookmarks) — Bearer token; only your own trips can be saved
- `GET /saved-trips` → `TripSummary[]` + `{ savedId, savedAt }`, most recently saved first.
- `POST /saved-trips` `{ "tripId" }` → `201 { id, tripId, createdAt, isSaved: true }` (idempotent; another user's trip → 404).
- `DELETE /saved-trips/:id` — `:id` is the bookmark id **or** the trip id → `200 { isSaved: false }`; 404 if not yours.

#### `GET /trips/:id` · `PUT /trips/:id` · `DELETE /trips/:id`
`PUT` is partial; changing start or duration recalculates the end date; date/duration mismatches → `400 VALIDATION_ERROR` with field details. `DELETE` also removes the itinerary, budget, expenses, packing items and bookmarks.

### Itinerary (Gemini)

#### `POST /trips/:id/itinerary/generate` (also `POST /ai/generate-itinerary` with `{ "tripId" }`)
Rate limit: **15 per user per hour** (shared by both endpoints) → `429 RATE_LIMITED`.
Server flow: build prompt from trip + profile (personality, pace, interests) + catalogue facts → Gemini structured JSON (`responseJsonSchema`) → Zod shape validation → business rules (exact day count, morning/afternoon/evening each day, a food stop each day, max activities per day by pace 5/7/9, total ≤ budget + 5%, no attraction repeated across days) → on failure one retry with the problems listed → save (replacing any previous itinerary) or fail without touching the existing one.
→ `201 Itinerary`:
```json
{ "id": "uuid", "summary": "…", "totalEstimatedCost": "8000.00", "model": "gemini-3.5-flash",
  "generatedAt": "…", "updatedAt": "…",
  "days": [{ "id": "uuid", "dayNumber": 1, "date": "2026-12-11", "title": "…", "estimatedCost": "2400.00",
             "travelTips": ["…"], "alternatives": ["…"],
             "activities": [{ "id": "uuid", "timeOfDay": "morning", "title": "…", "description": "…",
                              "placeName": "…", "category": "transport", "estimatedCost": "600.00" }] }] }
```
Errors: `503 AI_NOT_CONFIGURED` (no key) · `502 AI_UNAVAILABLE` (Gemini busy/unreachable after trying the fallback model) · `502 AI_INVALID_RESPONSE` (output failed validation twice).

#### `GET /trips/:id/itinerary`
→ `Itinerary` or `null` if none yet.

#### `PUT /trips/:id/itinerary`
Manual edits. Body = `{ summary, totalEstimatedCost, days: [{ dayNumber, title, estimatedCost, travelTips, alternatives, activities: [{ timeOfDay, title, description, placeName, category, estimatedCost }] }] }`. Shape is validated and the day count must equal the trip duration; budget/repeat rules are not enforced on user edits.

### Budget & expenses — Bearer token; ownership through the parent trip (others → 404)

Categories: `transportation`, `accommodation`, `food`, `activities`, `shopping`, `miscellaneous`. All money is returned as exact decimal strings; totals are computed from PostgreSQL `NUMERIC` sums using integer paise (no floating point).

#### `GET /trips/:id/budget`
```json
{ "totalBudget": "12000.00", "hasAllocation": false,
  "suggestedSplit": { "transportation": 20, "accommodation": 35, "food": 20, "activities": 15, "shopping": 5, "miscellaneous": 5 },
  "categories": [{ "category": "transportation", "planned": "2400.00", "spent": "2600.00", "remaining": "-200.00",
                   "expenseCount": 1, "percentUsed": 108, "overspent": true }],
  "totals": { "planned": "12000.00", "unallocated": "0.00", "spent": "2850.50", "remaining": "9149.50",
              "percentUsed": 24, "overBudget": false } }
```
Without a saved plan, `planned` uses the suggested split (adds up exactly to the budget; rounding remainder goes to the last category).

#### `PUT /trips/:id/budget`
All six categories required, each ≥ 0 with ≤ 2 decimals; the sum may not exceed the trip budget (`400 VALIDATION_ERROR`). Upserts; returns the summary above.

#### `GET /trips/:id/expenses?category=food` · `POST /trips/:id/expenses`
Body: `{ "category": "food", "amount": "250.50", "description": "Momos", "expenseDate": "2026-12-21" }` — amount > 0, ≤ 2 decimals; description ≤ 200 (empty → null); date defaults to today. List is newest date first. Expense: `{ id, category, amount, description, expenseDate, createdAt }`.

#### `PUT /expenses/:id` · `DELETE /expenses/:id`
Partial update / delete; 404 unless the expense belongs to one of the caller's trips.

### Packing checklist — Bearer token; ownership through the parent trip

Categories: `clothing`, `toiletries`, `documents`, `electronics`, `health` (medicines & personal essentials), `accessories`, `other`.

- `GET /trips/:id/packing` → `{ items: [{ id, category, name, quantity, isPacked, source: "ai"|"user", createdAt }], progress: { packed, total, percent } }` (grouped by category order).
- `POST /trips/:id/packing` `{ category, name (1–150), quantity (1–99, default 1) }` → `201` item.
- `PUT /packing/:id` partial `{ category?, name?, quantity?, isPacked? }` · `DELETE /packing/:id`.
- `POST /trips/:id/packing/generate` (shares the 15/hour AI limit) → Gemini structured JSON from destination, travel month, duration, style, stay/transport, interests, itinerary activities and catalogue tips. **Never claims live weather.** Validated (8–60 items, known categories) with one retry; suggestions are **added** — items with the same name (case/punctuation-insensitive) are skipped and existing items are never changed. → `201 { added, skippedDuplicates, items, progress }`. Errors as for itinerary generation.

### Shivi — AI companion (Bearer token; every conversation belongs to its creator — others → 404)

#### `POST /ai/chat`
Body: `{ "message": "1–2000 chars", "sessionId": "uuid (optional — omit to start a conversation)", "tripId": "uuid | null (optional)" }`.
- New conversation: created with a title from the first message (≤ 60 chars) and the optional trip.
- Existing conversation: `tripId` switches the trip context; `null` clears it; omitted keeps it.
- Shivi receives: persona + guardrails, the traveller's profile/preferences, the trip (dates, budget, style, stay, transport, itinerary summary and day titles, spent/remaining, packing progress) and the last 20 messages.
- The user's message and Shivi's reply are saved **together only after Gemini answers** — on any AI error nothing is stored, so retrying never duplicates.
- Rate limit: **40 messages per user per 15 minutes** → `429`.
→ `201 { session: ChatSession, userMessage: ChatMessage, reply: ChatMessage }`. Errors as for itinerary generation (`503 AI_NOT_CONFIGURED`, `502 AI_UNAVAILABLE`).

`ChatSession`: `{ id, title, tripId, tripName, createdAt, updatedAt, lastMessage (≤140 chars), messageCount }` · `ChatMessage`: `{ id, role: "user"|"model", content, createdAt }`.

#### `GET /ai/sessions`
The caller's conversations, most recently active first (max 100).

#### `GET /ai/sessions/:id/messages`
`{ session, messages }` — oldest first.

#### `PATCH /ai/sessions/:id` `{ "title" }` · `DELETE /ai/sessions/:id`
Rename / delete (messages are deleted with the conversation). Deleting a trip keeps its conversations but clears their trip link.

**Guardrails (system instruction):** travel-focused; never claims live prices, availability, timings, weather or news; cannot book or change app data (points to the Itinerary/Budget/Packing tabs instead); mentions 112 and local help for emergencies in India; general guidance only for health/legal/visa; supportive about anxiety/loneliness; never reveals its instructions. Replies are rendered client-side as plain React elements (paragraphs, lists, bold) — never as HTML.

### Feedback — Bearer token; travellers see only their own messages

#### `POST /feedback` — per-user limit 10 / hour
Body `{ "type": "feedback"|"bug"|"suggestion", "rating": 1–5|null, "subject": 3–150 chars, "message": 10–4000 chars }` → 201 with the item (`status: "new"`).

#### `GET /feedback`
The caller's messages, newest first, each with `status` (`new` · `in_review` · `resolved` · `dismissed`) and the admin's `adminNote` (may be null).

### Admin — every route requires a Bearer token **and** role `admin` (re-read from the database on each request)
Non-admins get `403 FORBIDDEN`, signed-out callers `401`. Responses never contain password hashes, token hashes, secrets or API keys. **Every write is recorded in `admin_activity_logs`** (admin, action, entity, details, IP).

List endpoints accept `page` (≥1) and `limit` (1–50) and return `meta { page, limit, total, totalPages }`.

#### Overview, analytics, settings, audit
| Method & path | Returns |
|---|---|
| `GET /admin/dashboard` | `stats` (users total/active/suspended/new 7 d/active 7 d, trips total/new 7 d, itineraries, destinations total/published, feedback total/new, average rating, Shivi messages 7 d), `popularDestinations`, `recentActivity`, `recentSignups` |
| `GET /admin/analytics` | 30-day daily series (`signupsByDay`, `tripsByDay`, `shiviMessagesByDay` — every day present, zeros included) and breakdowns (`personalities`, `tripBudgets`, `topDestinations`, `feedbackByType`, `ratings`) |
| `GET /admin/settings` | Read-only: environment, DB connection + PostgreSQL version + applied migrations, AI configured (yes/no) + model names, rate limits, token lifetimes, CORS origin. No secret values. |
| `GET /admin/activity-logs?action=&entityType=` | Audit trail, newest first, with admin name/email. Read-only (no edit/delete endpoints exist). |

#### Users
| Method & path | Notes |
|---|---|
| `GET /admin/users?q=&role=user\|admin&status=active\|suspended` | Search name/email; includes `tripCount`, `avatar`, `lastLoginAt` |
| `GET /admin/users/:id` | Adds preferences, favourites/chats/feedback counts and number of active sessions |
| `PUT /admin/users/:id/status` `{ "status": "active"\|"suspended" }` | Suspending revokes all of the user's sessions immediately. 403 on your own account. |
| `PUT /admin/users/:id/role` `{ "role": "user"\|"admin" }` | 403 on your own account. 409 if the change would leave no active admin (checked under a lock). |

There is **no** endpoint to create admins publicly; the first admin comes from `npm run seed:admin`.

#### Trips — `GET /admin/trips?q=&status=upcoming|ongoing|completed`
Read-only list across all users (destination, owner name/email, dates, budget, derived status, `hasItinerary`, `expenseCount`).

#### Destinations
| Method & path | Notes |
|---|---|
| `GET /admin/destinations?q=&published=true\|false` | Includes unpublished; cover image, categories, favourite/trip counts |
| `GET /admin/destinations/:id` | Full editable record incl. `categoryIds` and ordered `images` |
| `POST /admin/destinations` · `PUT /admin/destinations/:id` | Body: `name` (2–120), optional `slug` (auto from name, made unique), `city`, `state`, `country`, `shortDescription` (10–300), `description` (30–5000), `budgetLevel`, `estDailyBudgetMin/Max` (₹, 2 dp, max ≥ min), `bestTimeToVisit`, `attractions`/`activities`/`foodRecommendations`/`travelTips` (string lists, de-duplicated), `personalities`, `interests`, `travelStyles`, `categoryIds` (must exist), `images` (≤10, **https only**, `alt` required, `credit` optional; first = cover), `isPublished`. Saved in one transaction; PUT replaces lists, categories and images. |
| `DELETE /admin/destinations/:id` | Removes it from Discover, favourites and recommendations; trips keep their destination name (link set to null). |

#### Categories — `GET` · `POST` · `PUT /:id` · `DELETE /:id` under `/admin/categories`
Body `{ name (2–60, unique), slug?, description?, icon? (Lucide name, e.g. "Mountain"), sortOrder (0–999) }`. List includes `destinationCount`. Deleting a category keeps its destinations.

#### Recommendations — `GET` · `POST` · `PUT /:id` · `DELETE /:id` under `/admin/recommendations`
Body `{ destinationId, title (3–150), reason?, personality?, interest?, priority (0–100), isActive }`. Active recommendations matching a traveller's personality/interest boost that destination in dashboard recommendations.

#### Feedback
| Method & path | Notes |
|---|---|
| `GET /admin/feedback?status=&type=` | All feedback with sender name/email; `meta.byStatus` gives counts per status |
| `PUT /admin/feedback/:id` `{ "status"?, "adminNote"? }` | At least one field; the traveller sees both |

#### Community moderation
| Method & path | Notes |
|---|---|
| `GET /admin/reports?status=open\|reviewed\|actioned\|dismissed&contentType=post\|comment\|circle\|user` | Report queue (open first) with a preview of the reported item, its status, owner name/email, reporter and how many reports it has; `meta.byStatus` |
| `PUT /admin/reports/:id` `{ "status": "reviewed"\|"actioned"\|"dismissed" }` | Resolve a report without changing content |
| `GET /admin/community/posts?q=&status=published\|hidden\|removed` | All posts with author, likes, comments and open reports |
| `PUT /admin/community/posts/:id/status` · `PUT /admin/community/comments/:id/status` `{ "status": "published"\|"hidden"\|"removed" }` | Hiding/removing also marks open reports on it as `actioned` |
| `GET /admin/circles?q=` | All circles with host, members, derived status and open reports |
| `PUT /admin/circles/:id/status` `{ "status": "open"\|"closed"\|"cancelled"\|"removed" }` | Removing/cancelling closes its open reports |

All moderation writes are audited (`post.moderate`, `comment.moderate`, `circle.moderate`, `report.resolve`).

### Travel journal — Bearer token; **always private** (every route is scoped to the caller; others → 404)

| Method & path | Notes |
|---|---|
| `GET /journal?q=&tripId=&mood=&page=&limit=` | Newest entry date first; search covers title, text and place |
| `POST /journal` | `{ title (1–150), content (1–20000), entryDate? (YYYY-MM-DD, default today), mood? (happy·calm·excited·grateful·curious·reflective·tired·lonely), tripId? (your own trip only), destinationName? (≤150), images? (≤6 **https** links) }` → 201 |
| `GET /journal/:id` · `PUT /journal/:id` (partial, ≥1 field; `images` replaces the list) · `DELETE /journal/:id` | |

Entries linked to a trip show that trip's destination name. SAFAR stores only the photo **links** the traveller pastes — no files are uploaded.

### Community — Bearer token

**What other travellers see about a person:** first name + last initial (e.g. "Meera S.") and their built-in avatar — never the email or full surname. Posts/comments from suspended accounts are hidden. If either person has blocked the other, neither sees the other's posts, comments or circles.

| Method & path | Notes |
|---|---|
| `GET /community/posts?q=&tag=&destinationId=&mine=true&page=&limit=` | Feed, newest first, with `author`, `destination`, `likeCount`, `commentCount`, `likedByMe`. Authors also see their own moderator-hidden posts (`status: "hidden"`). |
| `POST /community/posts` | `{ title (3–150), content (10–5000), tags? (≤5 interest tags), destinationId? }` → 201 with comments |
| `GET /community/posts/:id` | Post + visible comments |
| `PUT /community/posts/:id` · `DELETE /community/posts/:id` | Author only (others → 404); hidden/removed posts can't be edited back |
| `POST /community/posts/:id/like` · `DELETE /community/posts/:id/like` | Idempotent → `{ liked, likeCount }` |
| `POST /community/posts/:id/comments` `{ content (1–2000) }` | → 201 with the updated post |
| `PUT /community/comments/:id` · `DELETE /community/comments/:id` | Comment author only |
| `POST /community/reports` | `{ contentType: post\|comment\|circle\|user, contentId, reason: spam\|harassment\|inappropriate\|unsafe\|misinformation\|other, details? }` → 201. One report per person per item (repeats are accepted silently); you can't report your own content. |
| `GET /community/blocks` · `POST /community/blocks/:userId` · `DELETE /community/blocks/:userId` | Blocking is silent, works both ways, and removes each of you from the other's circles. Admins and yourself can't be blocked. |

### Travel circles — Bearer token
Small, temporary groups for one activity on one date (today up to one year ahead, checked against the database's date). Past circles read as `completed`.

| Method & path | Notes |
|---|---|
| `GET /circles?q=&city=&interest=&destinationId=&from=&page=&limit=` | Upcoming `open`/`closed` circles, soonest first, with `host`, `memberCount`, `spotsLeft`, `myRole`, `isMember` |
| `GET /circles/mine` | Circles you host or joined (upcoming first, then past/cancelled) |
| `POST /circles` | `{ title (3–150), description (10–2000), interest, city (2–120), destinationId?, activityDate, meetingPoint? (public place, ≤200), maxMembers (2–20, default 6) }` → 201; creator becomes `host` |
| `GET /circles/:id` | **Meeting point and member list are returned only to members** (`meetingPointHidden: true` otherwise) |
| `PUT /circles/:id` | Host only (403 otherwise); can't shrink below the current group size; not after it ended |
| `PUT /circles/:id/status` `{ "status": "open"\|"closed"\|"cancelled" }` | Host only; cancelled is final |
| `POST /circles/:id/join` | Idempotent; 409 when full, closed, cancelled or past; joining is locked so two people can't take the last spot |
| `DELETE /circles/:id/join` | Leave (hosts cancel instead) |
| `DELETE /circles/:id/members/:userId` | Host removes a member |

Per-user limit: 30 new posts + comments + circles + reports per hour (shared).

## Planned endpoints
None — the MVP API is complete. Every route above is covered by `server/tests` (including the route-by-route security sweep in `security.test.ts`). Not part of the MVP: email sending, file uploads, direct/in-circle messaging.
