# Day Plan

A mobile-first web app (390 px wide) that plans city days for a traveller: setup → generating → postcard plan with ticket cards → check-in → nearby, plus a "Change the plan" sheet, Google sign-in and a guest option.

## Run it

```bash
npm install
cp .env.example .env     # add keys (optional, see below)
npm run dev              # web on :5173, API on :8787
npm test                 # planner, trust rules, edits and the guest path
npm run build && npm start   # production: one server on :8787
```

With no keys, the app runs on the stored **Goa** and **Jaipur** samples. Other places show a clear "data unavailable" message.

## Keys (environment variables only)

| Variable | Where | What |
| --- | --- | --- |
| `GOOGLE_MAPS_API_KEY` | server | Places API (New), Routes API, Geocoding API and Maps Static API enabled. Never sent to the browser. |
| `CACHE_TTL_HOURS` | server | Cache lifetime for Google responses (default 24). Memory + `.cache/` on disk. |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | browser | Firebase web config (public by design). In Firebase, turn on the Google sign-in provider (v1 is Google-only). Deploy `firestore.rules` so each user can read and write only `users/{uid}/plans/*`. |

## How it is built

- `src/lib/` holds the **shared, UI-free plan logic** (types, rules-based planner, edits and the chat parser), so a later native app can reuse it.
- `src/lib/planner.ts`: deterministic planner. It scores places by mood, time of day and distance, puts lunch at 12:15–2:30 and dinner after 7, keeps each day within its hours, and never repeats a place across days. Every stop gets a reason, a start time, a duration, a rain fallback (nearest indoor alternative) and a short-time version.
- `src/lib/edits.ts`: "Shorter lunch", "Indoors instead", "Less walking", "Why here?", swap, skip, start later and add food. Free text is matched by keyword rules (no AI).
- `server/`: Express proxy for Google with caching. It returns `503 maps_unavailable` with a readable message when the key is missing, and the UI shows that message.
- Firebase Auth (Google sign-in; no email or password fields) and Firestore. With Google, saved plans are private to the user and open on any device.
- Guest mode (`src/lib/guest.ts`): a name only. The name and any plans saved as a guest stay in this browser's `localStorage` and are never sent anywhere. The greeting uses the first name ("Hi Shreya"). "Not <name>?" forgets the name and keeps the device's plans.

## Trust rules

- A fact's value (opening hours, price, rating, address) is shown **only** when it is `checked` **and** has a source and a date (`canShow` in `src/components/Trust.tsx`). Otherwise the card shows a **Verify** tag and no value.
- Live Google facts are tagged `Checked · Google Places · <date fetched>`.
- The stored samples carry **no** descriptions, hours or prices: only names, areas, approximate coordinates and planning hints. Reasons on sample cards are built from the plan itself (kind of stop, area, matched moods, estimated distance).
- "Indoor" is an unchecked hint, so every rain option and "Indoors instead" choice that relies on it shows a **Verify** tag.
- Every distance and time is labelled an estimate, including those from Google Routes.

## Themes

Lavender (default), Sand, Mint, Peach, Sky, Rose, Dark and Midnight. The header button cycles through them and the choice is remembered in `localStorage`. Dark themes use solid surfaces instead of glass. Motion stops under `prefers-reduced-motion`.
