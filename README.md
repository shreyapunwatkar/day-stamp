# Day Plan

A mobile-first web app (390 px wide) that plans city days for a traveller: welcome or home → setup → generating → postcard plan with ticket cards → check-in → nearby, plus a "Change the plan" sheet and a profile. The welcome screen offers Google sign-in, then a name-only guest option. Every screen after Welcome has the same bottom bar (Home, Plan, Profile); nearby is reached from check-in. Welcome shows only on the first open or after sign-out.

## Run it on your computer (no keys needed)

1. Install **Node.js 22 LTS** (22.12 or newer) from https://nodejs.org. It includes `npm`.
2. Unzip the project and open a terminal in its folder (the one with `package.json`).
3. `npm install` (once, about a minute; it needs the internet).
4. `npm run dev`
5. Open **http://localhost:5173** in your browser. To see it at phone size, open the browser's developer tools and pick a phone view (390 × 844).

With no `.env`, the app uses free live map data (OpenStreetMap + Wikipedia, no key) for any place, and you sign in with a name as a guest. It needs the internet for that; offline, Goa and Jaipur fall back to their samples and other places get a general plan. "Continue with Google" stays off until the Firebase config is added. Stop it with Ctrl+C.

## One-file preview (no server, no keys)

`npm run build:single` writes `release/day-plan.html`: the whole app in one file, with the icon and fonts embedded. Double-click it, or publish it as a preview. It runs on the Goa and Jaipur samples (other places get a general plan) with the guest sign-in. The script refuses to write the file if a key, an `.env` value or a Firebase config would be inside. Where the browser blocks storage (some preview viewers), trips last only while the page is open.

## Run it

```bash
npm install
cp .env.example .env     # add keys (optional, see below)
npm run dev              # web on :5173, API on :8787
npm test                 # app and Maps-server tests
npm run test:rules       # firestore.rules in the Firestore emulator (needs Java)
npm run build && npm run check:build   # build, then fail if a key or a direct Google call is in the site
npm start                # production: one server on :8787
```

With no keys, the app runs on the stored **Goa** and **Jaipur** samples. Any other place gets a **general plan** built from its type (see below).

## Keys (environment variables only)

| Variable | Where | What |
| --- | --- | --- |
| `MAPS_PROVIDER` | server | `free` (default: OpenStreetMap + Wikipedia + Wikimedia Commons, no key), `google`, or `off`. |
| `FREE_MAPS_CONTACT` | server | Optional contact for the free services' usage policies (sent only to them). |
| `GOOGLE_MAPS_API_KEY` | server | Only with `MAPS_PROVIDER=google`. Places API (New), Routes API and Maps Static API. Read only by the server (Secret Manager on Cloud Run); never sent to the browser. |
| `CACHE_TTL_HOURS` | server | Cache lifetime for Google responses (default 24). Memory + `.cache/` on disk. |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | browser | Firebase web config (public by design). In Firebase, turn on the Google sign-in provider (v1 is Google-only). Deploy `firestore.rules` so each user can read and write only `users/{uid}/plans/*`. |

## How it is built

- `src/lib/` holds the **shared, UI-free plan logic** (types, rules-based planner, edits and the chat parser), so a later native app can reuse it.
- `src/lib/planner.ts`: deterministic planner. It scores places by mood, time of day and distance, puts lunch at 12:15–2:30 and dinner after 7, keeps each day within its hours, and never repeats a place across days. Every stop gets a reason, a start time, a duration, a rain fallback (nearest indoor alternative) and a short-time version.
- `src/lib/edits.ts`: "Shorter lunch", "Indoors instead", "Less walking", "Why here?", swap, skip, start later and add food. Free text is matched by keyword rules (no AI).
- `server/`: Express proxy for Google with caching. It returns `503 maps_unavailable` with a readable message when the key is missing, and the UI shows that message.
- Firebase Auth (Google sign-in; no email or password fields) and Firestore. With Google, trips are private to the user and open on any device.
- First visit opens on Welcome (Google on top, then a name-only guest option), then Setup. A returning user (signed in, or a guest name saved on this device) opens on Home, whose one job is "Plan a new trip". The last trip and past trips, with Open and Delete, are in Profile. Every screen past Welcome needs an account or a guest name.
- Every planned trip is kept automatically (no Save button): for a guest under their name on this device (up to 60 per name), for Google in the account (saved shortly after each change, up to 100 listed). Past trips lists all of them; with none it says "No trips yet".
- Home, Plan (with its check-in and nearby pages) and Profile share one bottom bar: Home, Plan, Profile. Plan opens the current trip, or Setup when there is none. Each screen has one primary button and at most one decorative stamp, kept clear of text and controls. Tap targets are at least 44 px and text meets WCAG AA contrast in all eight themes.
- Trips on a device belong to whoever saved them: `guest:<name>` (letter case and extra spaces ignored) or `google:<uid>`. Trips (`dp.guestTrips`) and the last open trip (`dp.lastTrips`, one per person) are shown only to that name or account; a different name on the same device sees none of them. A name is not a password: anyone who types the same name on this device sees that name's trips. Trips saved before owners existed are given to the guest name saved on the device at upgrade time; with no name saved they are kept as unclaimed and shown to nobody.
- Delete: for a guest, removes the trip from this device only. For a Google account, deletes `users/{uid}/plans/{id}` from Firestore, so it is gone on every device, and also clears it as this device's last trip.
- Profile: the name, account type, theme, Last trip and Past trips (open or delete each, with a confirm step), one line on what Delete removes, one line on guest trips, and Sign out. Sign out always clears the guest name; if this person has trips on this device it asks first whether to keep or delete them (only theirs). Trips in a Google account stay in the account.
- "← New trip" clears the current plan; it stays in Past trips.
- Guest mode (`src/lib/guest.ts`): a name only. The name and the guest's trips stay in this browser's `localStorage` and are never sent anywhere. Home greets with the first name ("Welcome back, Shreya"). Signing out in Profile forgets the name and asks before deleting any trips.

## Moods by feature

Each mood is shown only where the place has that feature (`src/lib/moods.ts`):

| Mood | Shown for |
| --- | --- |
| Slow and food | every place |
| Sights, Shopping | every place |
| Beach | coastal places only |
| Forts and heritage | fort and heritage cities |
| Hills and views | hill towns |
| Nightlife | the cities in `NIGHTLIFE` (Goa, Jaipur, Mumbai, Delhi, Gurugram, Bengaluru, Pune, Hyderabad, Kolkata, Chennai, Chandigarh, Kochi) |

- Goa: Slow and food, Sights, Shopping, Beach, Nightlife. Jaipur: Slow and food, Sights, Shopping, Forts and heritage, Nightlife (no Beach).
- A place with no data (no sample, Maps not connected) gets only Slow and food, Sights and Shopping.
- A mood the place doesn't offer is dropped when the plan is built, so a Beach choice left over from Goa doesn't reach a Jaipur plan.
- The older "Culture" mood is read as Forts and heritage.

## Photos

- **Postcard:** a photo shipped with the app for that place (`src/data/photos.ts`, files in `public/photos/`) comes first, then the Google Places photo, and the drawn illustration only when there is no photo.
- **Stamps:** each stop's stamp shows the stop's Google photo, or the stop's letter when there is none. The postcard gets a corner stamp only when the place has a stamp photo.
- **Free map data (default):** the server finds the place and food, markets, bars, beaches and viewpoints with OpenStreetMap Nominatim (at most one request a second, as its policy asks), and the well-known sights with Wikipedia's nearby search and "Tourist attractions in …" lists. Moods are offered from what is actually there (`/api/features`). Photos are freely licensed Wikimedia Commons images, fetched and cached by the server like Google's, each shown with its author and licence; plans built from this data show "Map data © OpenStreetMap contributors". There is no route service, so travel times stay estimates. Answers are cached for `CACHE_TTL_HOURS`; if a free service is busy, the plan is built from what came back and that answer isn't cached.
- **Google photos:** only with `MAPS_PROVIDER=google` and the Maps key. The server fetches the image with the key and serves the bytes from `/api/photo`, cached on disk and in the browser for `PHOTO_CACHE_HOURS` (default 24). The browser never calls Google or hotlinks a Google URL; without a key `/api/photo` answers 404. Every Google photo shows "Photo: Google" and the photographer, linked when Google gives a link.

## General plans

When a place has no sample and Google has no data for it (Maps not connected, or no results), the app builds a general day plan from the place's type instead of showing an error (`src/lib/general.ts`).

- Four types: **Coastal town** (beach, seafood, sunset), **Heritage or fort city** (forts, old quarters, a viewpoint), **Hill town** (viewpoints, walks, a café) and **City** (markets, a museum, food).
- The type is guessed from the name (a short list of well-known places, then words such as "beach", "fort", "-garh" or "hills"; City when there is no hint). It only picks the generic stops and the banner noun; there is no type box or dropdown to change it.
- Stops name only a kind of place ("A beach stop", "A fort", "A sunset spot"), never a real place. Every fact is unchecked, so every card shows **Verify**, plus a "General stop" tag.
- A banner reads "This is a general plan for a coastal town. Real places and hours aren't checked yet." (with the guessed type).
- With no real locations there are no distances: stops are about 20 min apart ("Travel · ~20 min allowance"), a hotel can't be placed (a notice says so), and Nearby says there's nothing to list yet.
- Time of day is a hard rule for general stops: sunset and evening stops from 4:30 pm, morning stops before noon, museums before 5 pm, dinner from 6 pm.
- Goa and Jaipur keep their sample plans exactly as before; the type is ignored for them.

## Publishing

- Hosting plan: [docs/HOSTING.md](docs/HOSTING.md) (Firebase Hosting in front of one Cloud Run service; `firebase.json`, `Dockerfile`).
- What is still missing: [docs/PUBLISHING-CHECKLIST.md](docs/PUBLISHING-CHECKLIST.md).
- Privacy policy and terms: one source, `src/legal/content.ts`, shown in the app (`#privacy`, `#terms`, linked from Welcome and Profile) and written into the build as `privacy.html` and `terms.html`. Placeholders in [square brackets] must be filled in before launch.
- Icon and manifest: `public/icon.svg` (plus PNG sizes and a maskable icon) and `public/manifest.webmanifest`.
- Errors: a screen that fails to render shows "Something went wrong" with Try again and Go to Home; an action that needs the internet while offline (Google sign-in) shows "No connection" with Try again. Stored trips, Goa, Jaipur and general plans work offline once the app has loaded.
- The API is rate-limited per visitor (`RATE_LIMIT_PER_MIN`, default 60) to protect the Maps bill, and `firestore.rules` checks fields and sizes on every write.

## Trust rules

- A fact's value (opening hours, price, rating, address) is shown **only** when it is `checked` **and** has a source and a date (`canShow` in `src/components/Trust.tsx`). Otherwise the card shows a **Verify** tag and no value.
- Live Google facts are tagged `Checked · Google Places · <date fetched>`.
- The stored samples carry **no** descriptions, hours or prices: only names, areas, approximate coordinates and planning hints. Reasons on sample cards are built from the plan itself (kind of stop, area, matched moods, estimated distance).
- "Indoor" is an unchecked hint, so every rain option and "Indoors instead" choice that relies on it shows a **Verify** tag.
- Every distance and time is labelled an estimate, including those from Google Routes.

## Themes

Lavender (default), Sand, Mint, Peach, Sky, Rose, Dark and Midnight. Pick one in Profile; the choice is remembered in `localStorage`. Dark themes use solid surfaces instead of glass. Motion stops under `prefers-reduced-motion`.
