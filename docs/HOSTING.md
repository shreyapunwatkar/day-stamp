# Hosting plan

The claude.ai link is a private preview only. For the public app, use your own domain on Google's platform, which the app already depends on for sign-in, trips and maps.

Nothing here has been run. No account, project, key, domain or deploy has been created. The commands are below.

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
| `.gcloudignore` | What Cloud Build never receives (`.env`, keys, tests, docs) |
| `scripts/check-build.mjs` | `npm run check:build`: fails if a key or a direct Google Maps call is in the site |

## Exact commands (not run yet)

Nothing below has been run: there is no project, key or domain yet. Run it from the project folder, in order.
Replace the four values first. Each step says what it does; a ⏸ step happens in a web console.

```bash
PROJECT_ID=day-plan-xxxx              # your Firebase / Google Cloud project ID (lowercase, unique)
REGION=asia-south1                    # Mumbai; firebase.json sends /api to Cloud Run in this region
BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX  # gcloud billing accounts list
DOMAIN=dayplan.example.com            # your domain
```

**0. Tools and login**
```bash
gcloud auth login
npx --yes firebase-tools@15.38.1 login      # or install firebase-tools globally and use `firebase`
alias firebase="npx --yes firebase-tools@15.38.1"
```

**1. Project and billing** (Cloud Run needs billing)
```bash
firebase projects:create "$PROJECT_ID" --display-name "Day Plan"
gcloud billing projects link "$PROJECT_ID" --billing-account="$BILLING_ACCOUNT"
cp .firebaserc.example .firebaserc && sed -i "s/your-firebase-project-id/$PROJECT_ID/" .firebaserc   # git ignores .firebaserc
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  secretmanager.googleapis.com firestore.googleapis.com apikeys.googleapis.com \
  places.googleapis.com routes.googleapis.com static-maps-backend.googleapis.com --project "$PROJECT_ID"
```

**2. Firestore and its rules**
```bash
gcloud firestore databases create --location="$REGION" --project "$PROJECT_ID"
npm run test:rules                                    # the rules tests, in the emulator: must pass first
firebase deploy --only firestore:rules --project "$PROJECT_ID"
```

**3. Google sign-in**
- ⏸ Firebase console → Authentication → Get started → Sign-in method → Google → Enable, pick the support email, Save.
- ⏸ Authentication → Settings → Authorized domains → Add `DOMAIN` (`PROJECT_ID.web.app` and `localhost` are there already).
```bash
firebase apps:create WEB "Day Plan" --project "$PROJECT_ID"       # prints the web app ID
firebase apps:sdkconfig WEB <web-app-id> --project "$PROJECT_ID"  # prints apiKey, authDomain, projectId, appId
```
Put those four values into `.env.production` as `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN` (use `PROJECT_ID.firebaseapp.com` until the domain is connected), `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID`. Git ignores `.env.production`.

**Map data: free by default.** With `MAPS_PROVIDER=free` (the default) the server uses OpenStreetMap, Wikipedia and Wikimedia Commons: no key, no Maps bill, and steps 4 and 5 can be skipped (drop `--set-secrets` in step 6 and add `MAPS_PROVIDER=free,FREE_MAPS_CONTACT=<your site or email>` to `--set-env-vars`). Follow steps 4 and 5 only to use Google instead (`MAPS_PROVIDER=google`), which needs billing on the project.

**4. Maps key, straight into Secret Manager** (Google only; the key is never printed or saved to a file)
```bash
gcloud services api-keys create --display-name="Day Plan server (Maps)" --project "$PROJECT_ID" \
  --api-target=service=places.googleapis.com \
  --api-target=service=routes.googleapis.com \
  --api-target=service=static-maps-backend.googleapis.com
gcloud services api-keys list --project "$PROJECT_ID" --format="value(name,displayName)"   # copy the key's ID (last part of name)
KEY_ID=<key-id>
gcloud services api-keys get-key-string "$KEY_ID" --project "$PROJECT_ID" --format="value(keyString)" \
  | gcloud secrets create GOOGLE_MAPS_API_KEY --data-file=- --replication-policy=automatic --project "$PROJECT_ID"
```
The key is limited to those three APIs. It can't also be limited to the server's address, because Cloud Run has no fixed outgoing IP; the API limits, the per-visitor rate limit, the cache and the quotas in step 9 cover that.

**5. A service account for the Maps server, allowed to read only that secret**
```bash
gcloud iam service-accounts create day-plan-api --display-name="Day Plan Maps server" --project "$PROJECT_ID"
gcloud secrets add-iam-policy-binding GOOGLE_MAPS_API_KEY --project "$PROJECT_ID" \
  --member="serviceAccount:day-plan-api@$PROJECT_ID.iam.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
```

**6. Cloud Run: the Maps server** (`--set-secrets` puts the secret into `GOOGLE_MAPS_API_KEY` inside the container only)
```bash
gcloud run deploy day-plan --source . --region "$REGION" --project "$PROJECT_ID" \
  --service-account "day-plan-api@$PROJECT_ID.iam.gserviceaccount.com" \
  --allow-unauthenticated --max-instances 3 --memory 512Mi \
  --set-secrets GOOGLE_MAPS_API_KEY=GOOGLE_MAPS_API_KEY:latest \
  --set-env-vars MAPS_PROVIDER=google,RATE_LIMIT_PER_MIN=60,TRUST_PROXY_HOPS=1,CACHE_TTL_HOURS=24,PHOTO_CACHE_HOURS=24,CACHE_DIR=/tmp/day-plan-cache
curl -s "$(gcloud run services describe day-plan --region "$REGION" --project "$PROJECT_ID" --format='value(status.url)')/api/health"
# expect {"maps":true,"source":"google"} (or "free" with the free provider)
```
`CACHE_DIR=/tmp/...` because the container runs as a non-root user and its app folder is read-only. On Cloud Run `/tmp` uses the instance's memory and is lost when the instance stops, which is fine for a cache.

**7. The site: build, check, preview**
```bash
npm ci && npm test && npm run build
npm run check:build              # fails if any key other than the public Firebase web key is in the site
firebase hosting:channel:deploy preview --expires 7d --project "$PROJECT_ID"   # prints a temporary URL to test on a phone
```

**8. Your domain, then go live**
- ⏸ Firebase console → Hosting → Add custom domain → `DOMAIN`. Add the DNS records it shows at your registrar and wait for "Connected" (certificate included).
- ⏸ Google Cloud console → APIs & Services → Credentials → the "Web client (auto created by Google Service)" OAuth client → Authorized redirect URIs → add `https://DOMAIN/__/auth/handler`.
- ⏸ Google Cloud console → OAuth consent screen: app name Day Plan, logo `public/icon-512.png`, support email, home `https://DOMAIN/`, privacy `https://DOMAIN/privacy`, terms `https://DOMAIN/terms`, authorized domain `DOMAIN`. Publish it.
```bash
sed -i "s|^VITE_FIREBASE_AUTH_DOMAIN=.*|VITE_FIREBASE_AUTH_DOMAIN=$DOMAIN|" .env.production   # sign-in on your own domain
npm run build && npm run check:build
firebase deploy --only hosting --project "$PROJECT_ID"
curl -s "https://$DOMAIN/api/health"   # expect {"maps":true,"source":"google"} (or "free" with the free provider): Hosting → Cloud Run works
```

**9. Limits on spending**
```bash
gcloud billing budgets create --billing-account="$BILLING_ACCOUNT" --display-name="Day Plan" \
  --budget-amount=50USD --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0 \
  --filter-projects="projects/$PROJECT_ID"
```
- ⏸ Google Cloud console → APIs & Services → each of Places API (New), Routes API and Maps Static API → Quotas → set a requests-per-day cap.

**After going live, check once:** in Cloud Run → Logs, the rate limit should see visitors' own IP addresses. If every request shows the same address, change `TRUST_PROXY_HOPS` (step 6) and redeploy.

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
