# Publishing checklist

**Legend**
- ✅ Done in the code.
- ⬜ Still to do: needs your accounts, your decisions or a real device.
- 🔧 A code change I'd suggest before launch. Not done yet.

Nothing gets published until you confirm.

## 1. Google sign-in
- ✅ Sign-in uses Google only. There are no email, password or phone fields.
- ✅ The app reads its Firebase config from `VITE_FIREBASE_*` at build time, and it's not in the current build.
- ⬜ **Firebase setup.** Create the project, turn on the Google provider, and add your domain under Authentication → Settings → Authorized domains.
- ⬜ **OAuth consent screen.** Fill in:
  - App name: Day Plan.
  - Logo: `public/icon-512.png`.
  - Support email.
  - Links: `https://<domain>/`, `/privacy` and `/terms`.
  - Authorized domain.

  Then set the publishing status to In production.
- ⬜ **Sign-in domain.** Set `VITE_FIREBASE_AUTH_DOMAIN` to your own domain, served by Firebase Hosting, so sign-in isn't blocked by Safari.
- ✅ **Redirect fallback.** Where popups are blocked (an app saved to the home screen on iPhone, some in-app browsers), sign-in goes to Google and comes back.
- 🔧 **In-app account deletion.** Add "Delete my account" to Profile. Today the privacy policy says "contact us", which works but is weaker than a button.

## 2. Firebase rules
- ✅ `firestore.rules`: each user can read, write and delete only `users/{uid}/plans/*`. Writes must have the five fields the app saves, with size limits.
- ✅ **Rules tested** in the Firestore emulator (`npm run test:rules`, 7 tests): your own trips can be read, listed, written and deleted; another account's trips can't be read, listed, written or deleted; nothing works without sign-in; extra fields and oversized trips are refused.
- ⬜ **Deploy the rules** once the project exists: `firebase deploy --only firestore:rules` (`docs/HOSTING.md`, step 2).

## 3. Maps key
- ✅ The key is read only by the server, from `GOOGLE_MAPS_API_KEY`, and is never in the browser build. This is checked on every build.
- ✅ The server caches Google's answers for 24 hours, and the API is rate-limited per visitor (60 a minute by default).
- ⬜ **Enable the APIs:** Places API (New), Routes API and Maps Static API (the Geocoding API is no longer used: places are found with Places Text Search).
- ⬜ **Restrict the key** to those three APIs and put it straight into Secret Manager (commands in `docs/HOSTING.md`, step 4).
- ⬜ **Set daily quotas** on each API, plus a **budget alert** on the billing account.
- ✅ Place photos (postcard and each stop's stamp) come through the server, which fetches them with the key and caches the image bytes for `PHOTO_CACHE_HOURS` (default 24). The browser only ever loads `/api/photo` from your own domain, and without a key it gets nothing.
- ⬜ **Check Google's attribution rules** for Places content against the screens. "Photo: Google" plus the photographer's name (linked when Google gives a link) is shown on the postcard and on each stop with a photo, and "Map: Google" on maps. Confirm nothing else is required.
- ⬜ **Check Google's caching rules for photos.** The Maps Platform terms limit how long Places content may be stored. Set `PHOTO_CACHE_HOURS` to what the terms allow (0 keeps photos in memory only).
- ⬜ **App photos.** Put the postcard and stamp photos in `public/photos/` and list them in `src/data/photos.ts`, with the photographer's credit and permission to use them.

## 4. Domain and hosting
- ✅ The hosting plan and files are ready: `docs/HOSTING.md`, `firebase.json`, `Dockerfile`.
- ✅ Security headers and caching are set, and `/privacy` and `/terms` are served as pages.
- ⬜ **Buy a domain** and connect it in Firebase Hosting with the DNS records, then wait for the certificate.
- ⬜ **Deploy to a preview channel first**, test it, then go live.
- 🔧 **Optional extras:**
  - a 404 page;
  - a service worker, so the app also opens with no connection at all (today the "No connection" screen works once the app has loaded);
  - a Content Security Policy, which needs testing with Google sign-in.

## 5. Privacy policy and terms
- ✅ The pages are written. They're in the app (Welcome and Profile) and in the build as `privacy.html` and `terms.html`, from one source: `src/legal/content.ts`.
- ⬜ **Fill in the placeholders:** `[Owner name or business]`, `[contact email]`, `[hosting provider]` and `[country or state]`.
- ⬜ **Have both pages reviewed for your country** (for example India's DPDP Act, or the GDPR if you have EU users). They're a plain-language draft, not legal advice.
- ⬜ **Set up a mailbox** for privacy requests, and commit to the "delete within 30 days" promise.

## 6. App
- ✅ Icon (SVG, PNG and maskable), title, description and web app manifest.
- ✅ Welcome shows only on the first open or after sign-out. The bottom bar is on every screen after Welcome.
- ✅ There are "No connection" and "Something went wrong" screens, so a failure never shows a blank page.
- ✅ Text contrast and 44 px tap targets are checked on every screen in all 8 themes.
- ⬜ **Remove the "Sample data" wording** once Maps is live, if you no longer want the Goa and Jaipur samples as a fallback.

## 7. Testing on a real phone
- ⬜ **iPhone (Safari) and Android (Chrome).** Test:
  - a first visit, guest flow, Setup, plan, check-in and nearby;
  - Google sign-in, then sign-out with "keep" and with "delete";
  - Profile's Open and Delete.
- ⬜ **Add to home screen.** Check the icon, the name and that it opens on Home.
- ⬜ **Airplane mode.** Your trips should open, the "No connection" screen should appear for sign-in, and Try again should work.
- ⬜ **Slow network.** Use a weak signal or browser throttling. Check the planning screen, and live map data once the key is set.
- ⬜ **Large text and screen readers.** Turn on the system's large text setting, and do a quick VoiceOver and TalkBack pass.
- ⬜ **Small screens and landscape.** Check a small phone (about 360 px wide) and landscape.

## 8. Running it
- ⬜ **Error alerts.** Today errors go only to the browser console and the server log. Decide whether you want an error-reporting service; if so, update the privacy policy.
- ⬜ **Firestore backups.** Decide whether you want point-in-time recovery.
- ⬜ **Ownership.** Decide who owns the Google Cloud project and billing, and add a second owner.
