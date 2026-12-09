// Privacy policy and terms: one source for the in-app pages (#privacy, #terms) and the
// static privacy.html and terms.html written into the build (see vite.config.ts).
// Words in [square brackets] are placeholders the owner must fill in before publishing.
// This is a plain-language draft, not legal advice: have it reviewed for your country.

export type Block = string | { list: string[] };
export interface LegalDoc {
  id: "privacy" | "terms";
  title: string;
  updated: string;
  intro: string;
  sections: { h: string; body: Block[] }[];
}

export const OWNER = "[Owner name or business]";
export const CONTACT = "[contact email]";
export const HOST = "[hosting provider]";
export const LAW = "[country or state]";
/** Every placeholder, so the publishing checklist and a test can find them. */
export const PLACEHOLDERS = [OWNER, CONTACT, HOST, LAW];

const UPDATED = "7 December 2026";
const GOOGLE_PRIVACY = "https://policies.google.com/privacy";
const MAPS_TERMS = "https://maps.google.com/help/terms_maps/";

export const PRIVACY: LegalDoc = {
  id: "privacy",
  title: "Privacy policy",
  updated: UPDATED,
  intro: `This policy explains what day.stamp keeps, where, and why. day.stamp is run by ${OWNER}. Contact: ${CONTACT}.`,
  sections: [
    {
      h: "The short version",
      body: [{
        list: [
          "No ads, no analytics, no tracking. We don't sell or share your data for advertising.",
          "As a guest, your name and trips stay in this browser on this device. They are never sent to us.",
          "With Google sign-in, your trips are kept in your account so they open on any device. Only you can read them.",
          "We never ask for your location. Place searches use only what you type.",
        ],
      }],
    },
    {
      h: "What we keep and why",
      body: [{
        list: [
          "Guest name: kept in your browser's storage on this device, to greet you and keep your trips apart from other people's on the same device. It is not sent to us.",
          "Trips and settings (place, days, hours, moods, an optional hotel or area, the plan itself, stamps and your theme): kept in your browser's storage. If you sign in with Google, your trips are also stored in Google Cloud Firestore under your account, so you can open them on your other devices.",
          "Google account: when you sign in, Google shares your name, email address and profile picture with Firebase Authentication, the Google service we use for sign-in. The app shows your name. We don't use your email address for anything else and we don't send you email.",
          "Place searches: when live map data is on, the place, the hotel or area and the moods you choose are sent to our server, which asks the map services for places, routes and photos: by default the free OpenStreetMap (Nominatim), Wikipedia and Wikimedia Commons services, or Google Maps Platform if the app is set up to use it. Your name and account are not part of that request. Our server keeps the answers for up to 24 hours so repeat searches are faster; the cache is organised by search, not by person.",
          `Technical logs: our hosting provider (${HOST}) and our server keep standard request logs, such as IP address, time and the address requested, to keep the service secure and fix faults. Our server logs only errors.`,
        ],
      }],
    },
    {
      h: "Who else is involved",
      body: [
        `Google provides sign-in (Firebase Authentication), account storage (Cloud Firestore) and, if the app is set up to use it, map data (Google Maps Platform). Free map data comes from the OpenStreetMap Foundation (Nominatim) and the Wikimedia Foundation (Wikipedia and Wikimedia Commons). ${HOST} hosts the app. They process data for us under their own terms. Google's privacy policy: ${GOOGLE_PRIVACY}`,
        "We don't sell personal data and don't share it with anyone else, unless the law requires us to.",
      ],
    },
    {
      h: "Cookies and browser storage",
      body: [
        "We use no advertising or analytics cookies. The app uses your browser's storage for your name, trips and theme, and Firebase Authentication uses it to keep you signed in.",
      ],
    },
    {
      h: "How long we keep it",
      body: [{
        list: [
          "On this device: until you delete a trip, sign out and choose to delete your trips, or clear this site's data in your browser.",
          "In your Google account: until you delete the trip in Profile. To remove your account and all its trips, contact us; we delete them within 30 days.",
          "Map search cache: up to 24 hours.",
        ],
      }],
    },
    {
      h: "Your choices and rights",
      body: [
        `You can open or delete any trip in Profile, and sign out at any time. You can ask us for a copy of your data, or to correct or delete it, at ${CONTACT}. Depending on where you live (for example under the GDPR in the EU and UK, or India's Digital Personal Data Protection Act), you may have further rights, including the right to complain to your data protection authority.`,
      ],
    },
    {
      h: "Children",
      body: ["day.stamp is not meant for children under 13, or the minimum age where you live. Please don't sign in with Google if you are under that age."],
    },
    {
      h: "Security",
      body: [
        "The app is served over HTTPS. Database rules let each account read and write only its own trips. The Google Maps key stays on our server and is never sent to your browser. No system is perfectly secure, so please keep your Google account safe.",
      ],
    },
    {
      h: "Changes",
      body: ["If this policy changes, we'll update the date above, and for important changes we'll show a notice in the app."],
    },
    { h: "Contact", body: [`${OWNER}, ${CONTACT}`] },
  ],
};

export const TERMS: LegalDoc = {
  id: "terms",
  title: "Terms of use",
  updated: UPDATED,
  intro: `These terms apply when you use day.stamp, run by ${OWNER}. By using the app you agree to them.`,
  sections: [
    {
      h: "Plans are suggestions",
      body: [{
        list: [
          "Times, distances and travel times are estimates.",
          "Places, opening hours and prices can be wrong or out of date. Anything marked Verify hasn't been checked.",
          "A general plan names kinds of places, not real ones. Pick real places yourself.",
          "Check before you go, and use your own judgement about safety: weather, sea and swimming conditions, roads, opening hours and local advice.",
        ],
      }],
    },
    {
      h: "Your account and your trips",
      body: [
        "Guest trips live only in this browser. If you clear its data, or lose the device, they are gone. With Google sign-in, keep your Google account secure; you're responsible for what happens under it.",
      ],
    },
    {
      h: "Fair use",
      body: [
        "Don't misuse the service: no breaking the law, overloading or attacking it, scraping it, or using its server to get map data for other purposes. We may limit or suspend access that does.",
      ],
    },
    {
      h: "Map content",
      body: [
          "Free map data is © OpenStreetMap contributors, available under the Open Database Licence (https://www.openstreetmap.org/copyright). Sight descriptions come from Wikipedia. Photos from Wikimedia Commons belong to the people credited with them and are used under the licence shown next to each photo.",
        `Some places, photos and routes come from Google Maps. When you use them, you also agree to the Google Maps/Google Earth Additional Terms of Service (${MAPS_TERMS}) and the Google Privacy Policy (${GOOGLE_PRIVACY}). Photos belong to the people credited with them.`,
      ],
    },
    {
      h: "No warranty",
      body: [
        "day.stamp is free and provided as it is. As far as the law allows, we give no guarantee that it is accurate, available or fit for a purpose, and we aren't liable for losses that come from relying on a plan. Nothing here limits rights you have under consumer law that can't be excluded.",
      ],
    },
    {
      h: "Changes and ending",
      body: [
        "We may change or stop the service, and we may update these terms; the date above shows the latest version. You can stop using the app at any time and delete your trips in Profile.",
      ],
    },
    { h: "Law", body: [`These terms are governed by the laws of ${LAW}.`] },
    { h: "Contact", body: [`${OWNER}, ${CONTACT}`] },
  ],
};

export const LEGAL = { privacy: PRIVACY, terms: TERMS };

// ---------- static HTML (for the build) ----------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const linkify = (s: string) => esc(s).replace(/https:\/\/[^\s)]+/g, (u) => `<a href="${u}" rel="noopener">${u}</a>`);

export function legalHtml(doc: LegalDoc): string {
  const other = doc.id === "privacy" ? TERMS : PRIVACY;
  const body = doc.sections
    .map((s) => `<h2>${esc(s.h)}</h2>\n${s.body.map((b) => (typeof b === "string" ? `<p>${linkify(b)}</p>` : `<ul>${b.list.map((li) => `<li>${linkify(li)}</li>`).join("")}</ul>`)).join("\n")}`)
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.title)} · day.stamp</title>
<link rel="icon" href="icon.svg" type="image/svg+xml">
<style>
:root{color-scheme:light dark}
body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#f6f6fb;color:#1b1c2a}
main{max-width:680px;margin:0 auto;padding:32px 20px 64px}
h1{font-size:32px;line-height:1.15;margin:16px 0 4px}h2{font-size:19px;margin:28px 0 6px}
.meta{color:#55586c;font-size:14px;margin:0 0 20px}a{color:#3a3fa8}nav a{margin-right:16px}
@media (prefers-color-scheme:dark){body{background:#14151f;color:#ececf4}.meta{color:#a9abbd}a{color:#aab0ff}}
</style>
</head>
<body><main>
<nav><a href="./">day.stamp</a><a href="${other.id}.html">${esc(other.title)}</a></nav>
<h1>${esc(doc.title)}</h1>
<p class="meta">Last updated ${esc(doc.updated)}</p>
<p>${linkify(doc.intro)}</p>
${body}
</main></body>
</html>
`;
}
