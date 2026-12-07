# Hosting plan

The claude.ai link is a private preview only. For the public app, use your own domain on Google's platform, which the app already depends on for sign-in, trips and maps.

Nothing here has been run. No account, project, domain or deploy has been created.

## Recommendation: Firebase Hosting in front of one Cloud Run service

```
phone ──HTTPS──> your domain (Firebase Hosting: static app, CDN, free TLS)
                    ├── /            index.html, assets, icons, privacy, terms
                    └── /api/**  ──> Cloud Run "day-plan" (Node, server/index.mjs)
                                         └──> Google Maps Platform (key from Secret Manager)
browser ──> Firebase Auth (Google sign-in) and Cloud Firestore (users/{uid}/plans, firestore.rules)
```

Why this setup:
- **One Google project for everything.** Sign-in, Firestore, Maps and hosting share one place for billing, keys and logs.
- **The Maps key never reaches the browser.** It lives in Secret Manager and only the Cloud Run service reads it.
- **The domain and certificates are handled for you.** Firebase Hosting serves your domain with free certificates. It also serves `/__/auth/*` on that domain, so Google sign-in can use your own domain. That avoids third-party cookie problems in Safari.
- **Cloud Run scales to zero.** You pay almost nothing while there is no traffic.
- **Clean legal URLs.** `cleanUrls` serves `privacy.html` and `terms.html` as `/privacy` and `/terms`. Those are the URLs Google's OAuth consent screen asks for.

The files are ready in the repo:

| File | What it does |
| --- | --- |
| `firebase.json` | Hosting from `dist`, `/api/**` sent to Cloud Run, security headers, caching, Firestore rules |
| `.firebaserc.example` | Copy it to `.firebaserc` and put your project ID in it |
| `Dockerfile` | Builds the app and runs the server on port 8080 |
| `firestore.rules` | Each user reads and writes only their own plans, with field and size checks |
| `.env.example` | Every setting the server and the build read |

## Steps, once you confirm

1. **Create a Firebase project.** Use the Blaze plan, because Cloud Run needs billing. Pick a region near your users; `asia-south1` (Mumbai) is set in `firebase.json`.
2. **Set up Auth.** Turn on the Google provider. Add your domain to Authorized domains.
3. **Set up Firestore.** Create the database in production mode, then run `firebase deploy --only firestore:rules`.
4. **Set up Maps.**
   - In the same Google Cloud project, enable Places API (New), Routes API, Geocoding API and Maps Static API.
   - Create a key restricted to those four APIs.
   - Store the key in Secret Manager as `GOOGLE_MAPS_API_KEY`.
5. **Deploy Cloud Run.**
   - Run `gcloud run deploy day-plan --source . --region asia-south1 --allow-unauthenticated --set-secrets GOOGLE_MAPS_API_KEY=GOOGLE_MAPS_API_KEY:latest`.
   - Build the app with the `VITE_FIREBASE_*` values. The Firebase web config is public by design; your data is protected by the rules.
6. **Build and deploy the site.** Set `VITE_FIREBASE_AUTH_DOMAIN` to your own domain, then run `npm run build` and `firebase deploy --only hosting`.
   - Try it first on a preview channel: `firebase hosting:channel:deploy preview`. It gives a temporary URL.
7. **Connect the domain.** In Firebase Hosting, use Add custom domain, add the DNS records it shows at your registrar, and wait for the certificate.
8. **Set up the OAuth consent screen.** Fill in:
   - App name: Day Plan.
   - Logo: `public/icon-512.png`.
   - Support email.
   - Home page: `https://<domain>/`.
   - Privacy policy: `https://<domain>/privacy`.
   - Terms: `https://<domain>/terms`.
   - Authorized domain: `<domain>`.

   Then publish it.
9. **Set budget alerts** on the billing account, and daily quotas on each Maps API (see the checklist).

**Rollback:** in the Firebase console, open Hosting, then Release history, then Rollback. On Cloud Run, send traffic back to the previous revision.

## Costs

The exact prices change, so check the current pages before launch:
- Firebase pricing: https://firebase.google.com/pricing
- Cloud Run pricing: https://cloud.google.com/run/pricing
- Google Maps Platform pricing: https://mapsplatform.google.com/pricing/

**Maps is the cost to watch.** The server caches Google's answers for 24 hours and rate-limits each visitor (`RATE_LIMIT_PER_MIN`, default 60 a minute). Daily quotas and a budget alert are still needed.

## Simpler alternative

You can run the same container on any host that runs Docker, such as Render, Railway or Fly.io. One service serves both the app and `/api`. You'd then:
- point your domain at it,
- set `TRUST_PROXY_HOPS` to match that host,
- add the domain to Firebase Auth's authorized domains.

Sign-in popups then go through `<project>.firebaseapp.com`, which works but is more likely to be blocked by Safari's tracking protection.

## Not recommended

- **The claude.ai artifact link.** It's private, and it can't reach the API: the viewer blocks requests to other hosts. Google sign-in doesn't work there either.
- **A static-only host with the Maps key in the browser.** The key would be public and could be used by anyone, on your bill.
