# Put day.stamp live on Vercel (free)

The project is ready for Vercel: `vercel.json` builds the pages (`npm run build` → `dist/`)
and `api/index.mjs` runs the same small server for everything under `/api/`.

## Go live
1. Put the project on GitHub.
2. On vercel.com, sign up with GitHub → **Add New… → Project** → pick **day-stamp** → **Import**.
3. Open **Environment Variables** and add:
   - `FREE_MAPS_CONTACT` = `https://github.com/YOUR-NAME/day-stamp`
   - Optional, only with your own domain: `SITE_URL` = `https://your-domain`
     (without it, link previews and the sitemap use the address Vercel gives the project).
4. Click **Deploy**. After a minute or two you get a link like `day-stamp.vercel.app`.

Every push to GitHub updates the live site by itself.
No keys are needed. Never put a key in the code: keys go only in Vercel's Environment Variables.

## After it's live (free, 5 minutes each)
- **Google:** search.google.com/search-console → add your link → **Sitemaps** → enter `sitemap.xml` → Submit.
  Google can take a few days to a few weeks to list a new site.
- **Uptime:** uptimerobot.com → **New monitor** → HTTP(s) → your link + `/api/health` → every 5 minutes.
  You get an email if the site is ever down.
- **Visitors:** in Vercel, open the project → **Analytics** → Enable (free on Hobby).
- **Check a link preview:** paste your link in WhatsApp to yourself; it should show the day.stamp card.
