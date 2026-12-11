// General day plans for places with no sample and no Google data.
// Stops name only a kind of place ("A beach stop"), never a real place, and every
// fact is "verify". There are no coordinates, so travel is a flat time allowance.
import type { Candidate, Fact, Meal, Mood, Slot, StopType } from "./types";

export type PlaceKind = "coastal" | "heritage" | "hill" | "city";

export const PLACE_KINDS: { id: PlaceKind; label: string; noun: string; hint: string }[] = [
  { id: "coastal", label: "Coastal town", noun: "a coastal town", hint: "Beach, seafood, sunset" },
  { id: "heritage", label: "Heritage or fort city", noun: "a heritage or fort city", hint: "Forts, old quarters, a viewpoint" },
  { id: "hill", label: "Hill town", noun: "a hill town", hint: "Viewpoints, walks, a café" },
  { id: "city", label: "City", noun: "a city", hint: "Markets, a museum, food" },
];

export const kindInfo = (k: PlaceKind) => PLACE_KINDS.find((x) => x.id === k)!;

/** Minutes left between stops when nothing is known about distances. */
export const TRAVEL_ALLOWANCE = 20;

// A short list of well-known places, used to guess the type of a general plan and which moods a place offers.
export const KNOWN: Record<PlaceKind, string[]> = {
  coastal: [
    "pondicherry", "puducherry", "gokarna", "varkala", "kovalam", "alibaug", "alibag", "mangalore", "mangaluru", "udupi",
    "puri", "digha", "diu", "daman", "havelock", "andaman", "port blair", "mahabalipuram", "mamallapuram", "kanyakumari",
    "visakhapatnam", "vizag", "tarkarli", "malvan", "murudeshwar", "kozhikode", "calicut", "kannur", "dwarka", "lakshadweep",
    "alleppey", "alappuzha", "kumarakom", "marari", "bekal", "rameswaram", "dahanu", "ganpatipule", "dapoli", "karwar",
    "mandarmani", "chandipur", "gopalpur", "neil island", "agonda", "palolem", "calangute", "baga",
    // abroad
    "bali", "phuket", "krabi", "koh samui", "pattaya", "maldives", "male", "santorini", "mykonos", "ibiza", "mallorca",
    "majorca", "nice", "cannes", "amalfi", "positano", "dubrovnik", "split", "zanzibar", "mauritius", "seychelles",
    "boracay", "langkawi", "penang", "cancun", "tulum", "honolulu", "hawaii", "maui", "fiji", "bora bora", "gold coast",
  ],
  heritage: [
    "udaipur", "jodhpur", "jaisalmer", "bikaner", "chittorgarh", "chittor", "agra", "hampi", "mysore", "mysuru", "gwalior",
    "orchha", "khajuraho", "bundi", "kumbhalgarh", "fatehpur sikri", "badami", "bidar", "golconda", "mandu", "pushkar",
    "varanasi", "amritsar", "madurai", "thanjavur", "chittorgarh fort", "mandawa", "nathdwara", "ajmer", "alwar",
    "ranthambore", "sawai madhopur", "konark", "bhubaneswar", "aurangabad", "ellora", "ajanta", "bijapur", "vijayapura",
    "halebidu", "belur", "srirangapatna", "kanchipuram", "chettinad", "karaikudi", "mahabalipuram", "fatehpur", "lucknow",
    "murshidabad", "sanchi", "ujjain", "maheshwar", "omkareshwar", "bodh gaya", "nalanda", "rajgir", "hampi", "warangal",
    "dholavira", "bhuj", "patan", "champaner", "deeg", "bharatpur", "neemrana", "shekhawati",
    // abroad
    "rome", "athens", "cairo", "luxor", "kyoto", "nara", "istanbul", "prague", "vienna", "florence", "venice", "edinburgh",
    "jerusalem", "petra", "marrakech", "fez", "cusco", "machu picchu", "siem reap", "angkor", "bagan", "luang prabang",
    "xi'an", "krakow", "seville", "granada", "toledo", "bruges", "salzburg", "kandy", "sigiriya", "anuradhapura", "bhaktapur", "patan durbar",
  ],
  hill: [
    "shimla", "manali", "darjeeling", "ooty", "udhagamandalam", "munnar", "mussoorie", "nainital", "kodaikanal", "coorg",
    "kodagu", "madikeri", "gangtok", "shillong", "dharamshala", "mcleod ganj", "mcleodganj", "lonavala", "mahabaleshwar",
    "mount abu", "kasauli", "auli", "leh", "chikmagalur", "chikkamagaluru", "wayanad", "matheran", "almora", "ranikhet",
    "dalhousie", "kasol", "tawang", "yercaud", "panchgani", "rishikesh", "kedarnath", "badrinath", "chopta", "auli",
    "spiti", "kaza", "lahaul", "sissu", "kufri", "chail", "narkanda", "bir", "billing", "palampur", "khajjiar", "gulmarg",
    "pahalgam", "sonmarg", "srinagar", "kargil", "nubra", "pangong", "lansdowne", "dhanaulti", "chakrata", "mukteshwar",
    "binsar", "kausani", "munsiyari", "pelling", "lachung", "lachen", "kalimpong", "mirik", "cherrapunji", "sohra",
    "mawlynnong", "dawki", "ziro", "kohima", "aizawl", "haflong", "araku", "horsley hills", "nandi hills", "kudremukh",
    "sakleshpur", "agumbe", "vagamon", "thekkady", "idukki", "ponmudi", "valparai", "coonoor", "kotagiri", "kemmangundi",
    "igatpuri", "bhandardara", "malshej", "amboli", "saputara", "pachmarhi",
    // abroad
    "kathmandu", "pokhara", "thimphu", "paro", "interlaken", "zermatt", "lucerne", "swiss alps", "innsbruck", "chamonix",
    "banff", "queenstown", "ella", "nuwara eliya", "sapa", "da lat", "chiang mai", "cameron highlands", "dolomites",
    "lake district", "scottish highlands", "patagonia", "cappadocia",
  ],
  city: [
    "bengaluru", "bangalore", "delhi", "new delhi", "hyderabad", "pune", "ahmedabad", "kolkata", "lucknow", "indore",
    "bhopal", "nagpur", "surat", "chandigarh", "noida", "gurgaon", "gurugram", "patna", "kanpur", "coimbatore", "vadodara",
  ],
};

export const WORDS: [PlaceKind, RegExp][] = [
  ["coastal", /\b(beach|bay|coast|sea|seaside|port|harbou?r|island|shore|lagoon|cove)\b/i],
  ["heritage", /\b(fort|garh|qila|palace|old city|heritage)\b|garh\b/i],
  ["hill", /\b(hills?|mount|mt|ghat|valley|peak|highlands?)\b|giri\b/i],
];

/** Guess the closest type from the place name. "guessed: false" when the name gave no hint (City by default). */
export function guessKind(place: string): { kind: PlaceKind; matched: boolean } {
  const p = place.trim().toLowerCase().split(",")[0].trim();
  for (const [kind, names] of Object.entries(KNOWN) as [PlaceKind, string[]][]) {
    if (names.includes(p)) return { kind, matched: true };
  }
  for (const [kind, re] of WORDS) if (re.test(p)) return { kind, matched: true };
  return { kind: "city", matched: false };
}

interface Tpl {
  key: string;
  name: string;
  type: StopType;
  moods: Mood[];
  min: number;
  short: number;
  slot?: Slot;
  meal?: Meal;
  indoor?: boolean;
  free?: boolean;
  why: string;
}

const TEMPLATES: Record<PlaceKind, Tpl[]> = {
  coastal: [
    { key: "beach", name: "A beach stop", type: "view", moods: ["beach", "slow-food"], min: 90, short: 40, slot: "morning", free: true, why: "Pick a beach nearby and check that it's open and safe to swim." },
    { key: "shore", name: "A walk along the shore", type: "walk", moods: ["beach", "sights"], min: 60, short: 30, slot: "afternoon", free: true, why: "Choose a stretch of shore or a promenade close to your stay." },
    { key: "seafood-lunch", name: "A seafood lunch", type: "food", moods: ["slow-food", "beach"], min: 75, short: 40, meal: "lunch", indoor: true, why: "Ask locally for a seafood place and check its hours." },
    { key: "market", name: "A local market", type: "walk", moods: ["shopping", "heritage"], min: 45, short: 20, free: true, why: "Most towns have a market; check which days it runs." },
    { key: "heritage", name: "A heritage stop", type: "sight", moods: ["sights", "heritage"], min: 60, short: 30, indoor: true, why: "An old church, temple or small museum, if the town has one." },
    { key: "cafe", name: "A café break", type: "food", moods: ["slow-food"], min: 40, short: 20, meal: "snack", indoor: true, why: "A break between stops. Pick any café near you." },
    { key: "sunset", name: "A sunset spot", type: "view", moods: ["beach", "sights", "nightlife"], min: 60, short: 30, slot: "evening", free: true, why: "Find a west-facing beach or a high point; check the sunset time." },
    { key: "seafood-dinner", name: "A seafood dinner", type: "food", moods: ["slow-food", "nightlife", "beach"], min: 75, short: 40, slot: "evening", meal: "dinner", why: "Book or ask locally; check the hours." },
  ],
  heritage: [
    { key: "fort", name: "A fort", type: "sight", moods: ["sights", "heritage"], min: 120, short: 60, slot: "morning", why: "Go early, before the heat. Check the hours and entry fee." },
    { key: "old-quarter", name: "An old-quarter walk", type: "walk", moods: ["heritage", "shopping", "slow-food", "sights"], min: 60, short: 30, slot: "afternoon", free: true, why: "Walk the old part of town; ask locally where it starts." },
    { key: "lunch", name: "A local-food lunch", type: "food", moods: ["slow-food"], min: 75, short: 40, meal: "lunch", indoor: true, why: "Ask locally for a place known for the regional food." },
    { key: "museum", name: "A palace or museum", type: "sight", moods: ["heritage", "sights"], min: 75, short: 40, indoor: true, why: "A covered stop if the town has one. Check the hours." },
    { key: "bazaar", name: "A bazaar stop", type: "walk", moods: ["shopping", "heritage"], min: 60, short: 30, slot: "afternoon", free: true, why: "Most old towns have a bazaar; check which days it's busy." },
    { key: "tea", name: "A tea break", type: "food", moods: ["slow-food"], min: 30, short: 15, meal: "snack", indoor: true, why: "A short break between stops." },
    { key: "viewpoint", name: "A viewpoint at sunset", type: "view", moods: ["sights", "nightlife"], min: 60, short: 30, slot: "evening", free: true, why: "A rampart, rooftop or hill above town; check how to get there." },
    { key: "dinner", name: "A dinner stop", type: "food", moods: ["slow-food", "nightlife", "heritage"], min: 75, short: 40, slot: "evening", meal: "dinner", indoor: true, why: "Book or ask locally; check the hours." },
  ],
  hill: [
    { key: "viewpoint", name: "A morning viewpoint", type: "view", moods: ["hills", "sights"], min: 45, short: 20, slot: "morning", free: true, why: "Views are often clearest early. Check the weather first." },
    { key: "nature-walk", name: "A nature walk", type: "walk", moods: ["hills", "sights", "slow-food"], min: 90, short: 45, slot: "morning", free: true, why: "Pick an easy marked trail and check that it's open." },
    { key: "lunch", name: "A lunch stop", type: "food", moods: ["slow-food"], min: 60, short: 35, meal: "lunch", indoor: true, why: "Ask locally for a place for lunch; check the hours." },
    { key: "cafe", name: "A café stop", type: "food", moods: ["slow-food", "heritage"], min: 45, short: 20, meal: "snack", indoor: true, why: "A warm break between walks. Pick any café near you." },
    { key: "town-walk", name: "A walk through the town centre", type: "walk", moods: ["shopping", "heritage"], min: 60, short: 30, slot: "afternoon", free: true, why: "Shops and local food along the main street." },
    { key: "heritage", name: "A heritage stop", type: "sight", moods: ["heritage", "sights"], min: 45, short: 20, indoor: true, why: "A temple, church or small museum, if the town has one." },
    { key: "sunset", name: "A sunset point", type: "view", moods: ["hills", "sights", "nightlife"], min: 45, short: 20, slot: "evening", free: true, why: "Check the sunset time and how to get back after dark." },
    { key: "dinner", name: "A dinner stop", type: "food", moods: ["slow-food", "nightlife"], min: 75, short: 40, slot: "evening", meal: "dinner", indoor: true, why: "Book or ask locally; hill towns often close early." },
  ],
  city: [
    { key: "market", name: "A market walk", type: "walk", moods: ["shopping", "slow-food", "heritage"], min: 60, short: 30, slot: "morning", free: true, why: "Markets are busiest in the morning. Check which days it runs." },
    { key: "museum", name: "A museum", type: "sight", moods: ["heritage", "sights"], min: 90, short: 45, indoor: true, why: "A covered stop. Check the hours and the closed day." },
    { key: "lunch", name: "A local-food lunch", type: "food", moods: ["slow-food"], min: 75, short: 40, meal: "lunch", indoor: true, why: "Ask locally for a place known for the city's food." },
    { key: "park", name: "A park or garden", type: "view", moods: ["sights", "slow-food"], min: 45, short: 20, slot: "afternoon", free: true, why: "A quiet break; check the opening hours." },
    { key: "heritage", name: "A heritage stop", type: "sight", moods: ["sights", "heritage"], min: 60, short: 30, why: "An old building or monument, if the city has one near you." },
    { key: "street-food", name: "A street-food stop", type: "food", moods: ["slow-food"], min: 40, short: 20, meal: "snack", why: "Pick a busy stall; that usually means fresh food." },
    { key: "shopping", name: "A shopping street", type: "walk", moods: ["shopping"], min: 60, short: 30, slot: "afternoon", free: true, why: "Ask locally which street is best for what you want." },
    { key: "dinner", name: "A dinner stop", type: "food", moods: ["slow-food", "nightlife"], min: 75, short: 40, slot: "evening", meal: "dinner", indoor: true, why: "Book or ask locally; check the hours." },
    { key: "evening", name: "An evening out", type: "walk", moods: ["nightlife"], min: 90, short: 45, slot: "evening", free: true, why: "Live music, a show or a lively street. Check what's on." },
  ],
};

const SHORT_TIP: Record<StopType, string> = { sight: "A shorter visit", food: "A quicker meal", view: "A quick stop", walk: "A shorter loop" };
const verify = (kind: Fact["kind"], label: string): Fact => ({ kind, label, status: "verify" });

export const GENERAL_PREFIX = "gen-";
export const isGeneralId = (id: string) => id.startsWith(GENERAL_PREFIX);
/** General candidates are copied once per day so each day gets its own set. */
export const generalDayOf = (id: string) => Number(id.match(/-d(\d+)$/)?.[1] ?? -1);

/** One copy of the type's stops per day. All sit at one point: there are no real locations. */
export function generalPool(kind: PlaceKind, days: number): Candidate[] {
  const out: Candidate[] = [];
  for (let d = 0; d < days; d++) {
    for (const t of TEMPLATES[kind]) {
      const facts: Fact[] = [verify("hours", "Opening hours")];
      if (t.type === "food") facts.push(verify("price", "Price for two"));
      else if (!t.free) facts.push(verify("price", "Entry fee"));
      facts.push(verify("address", "Which place to go to"));
      out.push({
        id: `${GENERAL_PREFIX}${kind}-${t.key}-d${d}`,
        name: t.name,
        type: t.type,
        moods: t.moods,
        area: "",
        lat: 0,
        lng: 0,
        minutes: t.min,
        shortMinutes: t.short,
        shortTip: SHORT_TIP[t.type],
        indoor: !!t.indoor,
        slot: t.slot ?? "any",
        meal: t.meal,
        why: t.why,
        facts,
        origin: "general",
      });
    }
  }
  return out;
}


export const generalBanner = (kind: PlaceKind) =>
  `General plan for ${kindInfo(kind).noun}: the free map has few places here, so stops are ideas, not real places.`;
