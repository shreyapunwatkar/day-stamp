# Put day.stamp live on Vercel (free)

The project is ready for Vercel: `vercel.json` builds the pages (`npm run build` → `dist/`)
and `api/index.mjs` runs the same small server for everything under `/api/`.

1. Put the project on GitHub.
2. On vercel.com, sign up with GitHub → **Add New… → Project** → pick **day-stamp** → **Import**.
3. Open **Environment Variables** and add:
   - `FREE_MAPS_CONTACT` = `https://github.com/YOUR-NAME/day-stamp`
4. Click **Deploy**. After a minute or two you get a link like `day-stamp.vercel.app`.

Every push to GitHub updates the live site by itself.
No keys are needed. Never put a key in the code: keys go only in Vercel's Environment Variables.
