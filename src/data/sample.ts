// Stored sample dataset for Goa and Jaipur (build step 3).
// Coordinates are approximate. No hours or prices are stored: every fact here
// is "verify" until live Google Places data replaces it.
import type { Candidate, Fact, Meal, Mood, Slot, StopType } from "../lib/types";

const verify = (kind: Fact["kind"], label: string): Fact => ({ kind, label, status: "verify" });

interface Row {
  id: string;
  name: string;
  type: StopType;
  moods: Mood[];
  area: string;
  at: [number, number];
  min: number;
  short: [number, string];
  indoor?: boolean;
  slot?: Slot;
  meal?: Meal;
  why: string;
  free?: boolean; // no ticket, so no price fact
}

function build(rows: Row[]): Candidate[] {
  return rows.map((r) => {
    const facts: Fact[] = [verify("hours", "Opening hours")];
    if (r.type === "food") facts.push(verify("price", "Price for two"));
    else if (!r.free) facts.push(verify("price", "Entry fee"));
    return {
      id: r.id,
      name: r.name,
      type: r.type,
      moods: r.moods,
      area: r.area,
      lat: r.at[0],
      lng: r.at[1],
      minutes: r.min,
      shortMinutes: r.short[0],
      shortTip: r.short[1],
      indoor: !!r.indoor,
      slot: r.slot ?? "any",
      meal: r.meal,
      why: r.why,
      facts,
      origin: "sample",
    };
  });
}

export const JAIPUR = build([
  { id: "jp-amber", name: "Amber Fort", type: "sight", moods: ["sights", "culture"], area: "Amer", at: [26.9855, 75.8513], min: 120, short: [60, "Walk the main courtyards and Sheesh Mahal only"], slot: "morning", why: "Go early, before the crowds and the heat build up." },
  { id: "jp-panna", name: "Panna Meena ka Kund", type: "view", moods: ["sights", "culture"], area: "Amer", at: [26.987, 75.856], min: 30, short: [15, "A quick look at the stepwell from the top"], free: true, why: "A geometric stepwell five minutes from the fort, quiet in the morning." },
  { id: "jp-anokhi", name: "Anokhi Museum of Hand Printing", type: "sight", moods: ["culture", "shopping"], area: "Amer", at: [26.989, 75.854], min: 60, short: [30, "Watch the block-printing demo only"], indoor: true, why: "See how Jaipur block printing is done, in a restored haveli." },
  { id: "jp-jalmahal", name: "Jal Mahal viewpoint", type: "view", moods: ["sights"], area: "Amer Road", at: [26.9535, 75.8462], min: 25, short: [10, "Photo stop from the promenade"], free: true, why: "The water palace sits right on the way back from Amer." },
  { id: "jp-hawa", name: "Hawa Mahal", type: "sight", moods: ["sights", "culture"], area: "Old city", at: [26.9239, 75.8267], min: 45, short: [15, "See the façade from the café terraces opposite"], why: "The pink-city icon; the façade is best in soft morning light." },
  { id: "jp-citypalace", name: "City Palace", type: "sight", moods: ["sights", "culture"], area: "Old city", at: [26.9258, 75.8237], min: 90, short: [45, "Courtyards and the Pritam Niwas Chowk gates"], indoor: true, why: "Royal courtyards and galleries, mostly covered, so it suits heat or rain." },
  { id: "jp-jantar", name: "Jantar Mantar", type: "sight", moods: ["sights", "culture"], area: "Old city", at: [26.9248, 75.8246], min: 45, short: [25, "Just the giant sundial"], why: "Giant stone instruments next to City Palace, so no extra travel." },
  { id: "jp-oldtown", name: "Old city bazaar walk", type: "walk", moods: ["shopping", "culture", "slow-food"], area: "Old city", at: [26.9205, 75.8255], min: 60, short: [30, "Walk one bazaar lane only"], free: true, slot: "afternoon", why: "Johari and Bapu Bazaar lanes: textiles, silver and street snacks." },
  { id: "jp-lmb", name: "Laxmi Mishthan Bhandar (LMB)", type: "food", moods: ["slow-food"], area: "Old city", at: [26.9213, 75.8267], min: 75, short: [40, "Thali only, skip dessert"], indoor: true, meal: "lunch", why: "Classic Rajasthani thali inside the bazaar, so lunch needs no detour." },
  { id: "jp-rawat", name: "Rawat Mishthan Bhandar", type: "food", moods: ["slow-food"], area: "Sindhi Camp", at: [26.9205, 75.7955], min: 30, short: [15, "Takeaway pyaaz kachori"], indoor: true, meal: "snack", why: "Famous pyaaz kachori; a short, local stop." },
  { id: "jp-albert", name: "Albert Hall Museum", type: "sight", moods: ["culture", "sights"], area: "Ram Niwas Garden", at: [26.9116, 75.8195], min: 60, short: [30, "Ground-floor galleries only"], indoor: true, why: "Indo-Saracenic museum, indoors, and lit up after dark." },
  { id: "jp-nahargarh", name: "Nahargarh Fort sunset", type: "view", moods: ["sights", "nightlife"], area: "Nahargarh", at: [26.9373, 75.8155], min: 75, short: [30, "Viewpoint only, skip the palace rooms"], slot: "evening", why: "The best sunset over the city; arrive before golden hour." },
  { id: "jp-patrika", name: "Patrika Gate", type: "walk", moods: ["sights", "culture"], area: "Jawahar Circle", at: [26.8418, 75.804], min: 30, short: [15, "Photo walk through the gate"], free: true, why: "Painted arches in every colour; good light late afternoon.", slot: "afternoon" },
  { id: "jp-galta", name: "Galtaji Temple", type: "sight", moods: ["culture"], area: "Galta", at: [26.918, 75.858], min: 60, short: [30, "Lower tanks only"], free: true, why: "Temple tanks in a ravine, known for its monkeys." },
  { id: "jp-bar", name: "Bar Palladio", type: "food", moods: ["nightlife", "slow-food"], area: "Narain Niwas", at: [26.901, 75.811], min: 90, short: [45, "One drink in the garden"], indoor: true, slot: "evening", meal: "dinner", why: "A blue-and-white Italian bar in a palace garden for the evening." },
  { id: "jp-chokhi", name: "Chokhi Dhani", type: "food", moods: ["culture", "slow-food"], area: "Tonk Road", at: [26.767, 75.834], min: 150, short: [90, "Dinner and one show"], slot: "evening", meal: "dinner", why: "A village-style dinner with folk performances." },
  { id: "jp-tapri", name: "Tapri Central", type: "food", moods: ["slow-food"], area: "C-Scheme", at: [26.9065, 75.8065], min: 45, short: [20, "Masala chai only"], indoor: true, meal: "snack", why: "Rooftop chai and small plates; a slow afternoon break." },
  { id: "jp-peacock", name: "Peacock Rooftop Restaurant", type: "food", moods: ["slow-food", "sights"], area: "Old city", at: [26.9262, 75.8226], min: 75, short: [40, "One main course"], indoor: true, meal: "lunch", why: "Rooftop lunch in the old city with views over the pink walls." },
  { id: "jp-natraj", name: "Natraj Restaurant", type: "food", moods: ["slow-food"], area: "MI Road", at: [26.9168, 75.8095], min: 60, short: [35, "Thali only"], indoor: true, meal: "lunch", why: "A long-running vegetarian place on MI Road for a dependable lunch." },
  { id: "jp-mi", name: "MI Road shopping", type: "walk", moods: ["shopping"], area: "MI Road", at: [26.917, 75.811], min: 60, short: [30, "One block of shops"], free: true, slot: "afternoon", why: "Blue pottery and jewellery shops along one road." },
]);

export const GOA = build([
  { id: "ga-fontainhas", name: "Fontainhas Latin Quarter walk", type: "walk", moods: ["culture", "sights", "slow-food"], area: "Panjim", at: [15.497, 73.831], min: 60, short: [30, "Walk one lane and the chapel square"], free: true, slot: "morning", why: "Colourful Portuguese-era houses; best before the midday heat." },
  { id: "ga-panjimchurch", name: "Our Lady of Immaculate Conception Church", type: "sight", moods: ["sights", "culture"], area: "Panjim", at: [15.4986, 73.8283], min: 25, short: [10, "See the zig-zag stairs from the square"], free: true, why: "The white church with zig-zag stairs, a short walk from Fontainhas." },
  { id: "ga-ritz", name: "Ritz Classic", type: "food", moods: ["slow-food"], area: "Panjim", at: [15.4985, 73.827], min: 75, short: [40, "Fish thali only"], indoor: true, meal: "lunch", why: "Goan fish thali in central Panjim, so lunch needs no detour." },
  { id: "ga-panjimmarket", name: "Panjim Market", type: "walk", moods: ["shopping", "slow-food"], area: "Panjim", at: [15.4965, 73.8275], min: 45, short: [20, "Spice and cashew stalls only"], free: true, indoor: true, why: "Covered market for spices, cashews and local sweets." },
  { id: "ga-miramar", name: "Miramar Beach", type: "view", moods: ["beach"], area: "Panjim", at: [15.48, 73.808], min: 60, short: [25, "Sunset from the promenade"], free: true, slot: "evening", why: "The city beach closest to Panjim, for an easy sunset." },
  { id: "ga-dona", name: "Dona Paula viewpoint", type: "view", moods: ["sights"], area: "Dona Paula", at: [15.456, 73.804], min: 30, short: [15, "Jetty photo stop"], free: true, slot: "afternoon", why: "A jetty viewpoint where the river meets the sea." },
  { id: "ga-bomjesus", name: "Basilica of Bom Jesus", type: "sight", moods: ["sights", "culture"], area: "Old Goa", at: [15.5009, 73.9116], min: 45, short: [20, "Main nave only"], indoor: true, free: true, slot: "morning", why: "A UNESCO-listed baroque basilica, mostly indoors." },
  { id: "ga-se", name: "Se Cathedral", type: "sight", moods: ["sights", "culture"], area: "Old Goa", at: [15.5039, 73.9123], min: 30, short: [15, "Façade and main hall"], indoor: true, free: true, why: "Across the lawn from Bom Jesus, so no extra travel." },
  { id: "ga-museumgoa", name: "Museum of Goa", type: "sight", moods: ["culture"], area: "Pilerne", at: [15.531, 73.803], min: 75, short: [40, "Main gallery only"], indoor: true, why: "Contemporary Goan art; a good rainy-day stop." },
  { id: "ga-reismagos", name: "Reis Magos Fort", type: "sight", moods: ["sights", "culture"], area: "Verem", at: [15.497, 73.809], min: 45, short: [20, "Ramparts view only"], why: "A small restored fort facing Panjim across the river." },
  { id: "ga-aguada", name: "Fort Aguada", type: "sight", moods: ["sights", "beach"], area: "Sinquerim", at: [15.492, 73.7735], min: 60, short: [25, "Lighthouse and ramparts only"], free: true, slot: "afternoon", why: "A 17th-century fort and lighthouse above the sea." },
  { id: "ga-sinquerim", name: "Sinquerim Beach", type: "view", moods: ["beach"], area: "Sinquerim", at: [15.499, 73.767], min: 75, short: [30, "Short walk along the sand"], free: true, slot: "afternoon", why: "A calmer beach just below Fort Aguada." },
  { id: "ga-calangute", name: "Calangute Beach", type: "view", moods: ["beach"], area: "Calangute", at: [15.544, 73.755], min: 75, short: [30, "Walk to the water and back"], free: true, slot: "afternoon", why: "The big, lively beach with shacks for a slow afternoon." },
  { id: "ga-baga", name: "Baga Beach", type: "view", moods: ["beach", "nightlife"], area: "Baga", at: [15.556, 73.7517], min: 75, short: [30, "Sunset from a shack"], free: true, slot: "evening", why: "Sunset, then the beach shacks get busy at night." },
  { id: "ga-titos", name: "Tito's Lane", type: "walk", moods: ["nightlife"], area: "Baga", at: [15.557, 73.754], min: 90, short: [45, "One club, then back"], free: true, slot: "evening", why: "Goa's busiest nightlife lane, walkable from Baga Beach." },
  { id: "ga-anjuna", name: "Anjuna Flea Market", type: "walk", moods: ["shopping"], area: "Anjuna", at: [15.5735, 73.741], min: 75, short: [35, "One loop of the stalls"], free: true, slot: "afternoon", why: "A long-running market for clothes, jewellery and souvenirs." },
  { id: "ga-chapora", name: "Chapora Fort", type: "view", moods: ["sights", "beach"], area: "Vagator", at: [15.606, 73.736], min: 45, short: [20, "Climb to the wall for the view"], free: true, slot: "evening", why: "Ruined fort walls with a wide sunset view over Vagator." },
  { id: "ga-vagator", name: "Vagator Beach", type: "view", moods: ["beach"], area: "Vagator", at: [15.6, 73.738], min: 60, short: [25, "Short walk on Little Vagator"], free: true, slot: "afternoon", why: "Red cliffs and a smaller, quieter beach." },
  { id: "ga-gunpowder", name: "Gunpowder", type: "food", moods: ["slow-food"], area: "Assagao", at: [15.596, 73.767], min: 90, short: [50, "One main and a drink"], indoor: true, meal: "lunch", why: "Peninsular Indian food in a garden house; a slow lunch." },
  { id: "ga-mapusa", name: "Mapusa Market", type: "walk", moods: ["shopping", "slow-food"], area: "Mapusa", at: [15.592, 73.809], min: 60, short: [25, "Spice and sausage stalls only"], free: true, slot: "morning", why: "A busy local market; best on a weekday morning." },
  { id: "ga-snm", name: "Arpora Saturday Night Market", type: "walk", moods: ["shopping", "nightlife"], area: "Arpora", at: [15.564, 73.763], min: 90, short: [45, "Food stalls only"], free: true, slot: "evening", why: "Stalls, live music and food; check that it runs on your dates." },
  { id: "ga-shack", name: "Beach shack dinner, Calangute", type: "food", moods: ["slow-food", "beach"], area: "Calangute", at: [15.545, 73.756], min: 75, short: [40, "Starters only"], meal: "dinner", slot: "evening", why: "Seafood with your feet in the sand after sunset." },
  { id: "ga-cafe", name: "Cafe Bodega", type: "food", moods: ["slow-food", "culture"], area: "Altinho, Panjim", at: [15.4935, 73.8255], min: 45, short: [20, "Coffee to go"], indoor: true, meal: "snack", why: "A café in a gallery courtyard; a slow coffee break." },
  { id: "ga-vinayak", name: "Vinayak Family Restaurant", type: "food", moods: ["slow-food"], area: "Assagao", at: [15.5975, 73.7695], min: 60, short: [35, "Fish curry rice"], indoor: true, meal: "lunch", why: "A local favourite for fish curry rice in North Goa." },
  { id: "ga-brittos", name: "Britto's", type: "food", moods: ["slow-food", "beach"], area: "Baga", at: [15.5585, 73.752], min: 75, short: [40, "One seafood plate"], meal: "lunch", why: "A beachfront Goan seafood lunch at the Baga end of the bay." },
  { id: "ga-viva", name: "Viva Panjim", type: "food", moods: ["slow-food", "culture"], area: "Panjim", at: [15.4975, 73.8305], min: 60, short: [35, "Xacuti and rice"], indoor: true, meal: "lunch", why: "Home-style Goan food in a Fontainhas house, in the old quarter." },
  { id: "ga-infantaria", name: "Infantaria", type: "food", moods: ["slow-food"], area: "Calangute", at: [15.5425, 73.7635], min: 45, short: [20, "Pastry and coffee"], indoor: true, meal: "snack", why: "A Goan bakery-café for a slow coffee and pastries." },
  { id: "ga-souzalobo", name: "Souza Lobo", type: "food", moods: ["slow-food", "beach"], area: "Calangute", at: [15.5455, 73.7548], min: 75, short: [40, "One fish dish"], meal: "lunch", why: "A classic Calangute beach restaurant, so lunch is on the sand." },
  { id: "ga-palolem", name: "Palolem Beach", type: "view", moods: ["beach"], area: "Canacona", at: [15.01, 74.023], min: 120, short: [45, "Walk the crescent and back"], free: true, slot: "afternoon", why: "A crescent bay in South Goa; worth a full afternoon." },
  { id: "ga-cabo", name: "Cabo de Rama Fort", type: "view", moods: ["sights"], area: "Canacona", at: [15.088, 73.92], min: 45, short: [20, "Ramparts only"], free: true, why: "Clifftop fort ruins with sea views, on the way to Palolem." },
]);

export interface SampleCity {
  key: string;
  label: string;
  center: [number, number];
  pool: Candidate[];
  /** Areas a traveller may type as their hotel or area. */
  areas: Record<string, [number, number]>;
  /** Small extra places for the Nearby screen, by area. */
  extras: { name: string; area: string; at: [number, number] }[];
}

export const SAMPLE_CITIES: SampleCity[] = [
  {
    key: "jaipur",
    label: "Jaipur",
    center: [26.9124, 75.7873],
    pool: JAIPUR,
    areas: {
      "old city": [26.9235, 75.825], "c-scheme": [26.9065, 75.8065], "c scheme": [26.9065, 75.8065],
      "mi road": [26.917, 75.811], "bani park": [26.93, 75.795], amer: [26.9855, 75.8513],
      "malviya nagar": [26.853, 75.805], "raja park": [26.9, 75.83], "vaishali nagar": [26.911, 75.743],
    },
    extras: [
      { name: "Chai stall by Hawa Mahal", area: "Old city", at: [26.9235, 75.8272] },
      { name: "Kishanpole Bazaar textiles", area: "Old city", at: [26.9228, 75.819] },
      { name: "Lassiwala, MI Road", area: "MI Road", at: [26.9176, 75.8125] },
      { name: "Bookshop, C-Scheme", area: "C-Scheme", at: [26.9072, 75.8078] },
      { name: "Amer town step lanes", area: "Amer", at: [26.9862, 75.8545] },
    ],
  },
  {
    key: "goa",
    label: "Goa",
    center: [15.4989, 73.8278],
    pool: GOA,
    areas: {
      panjim: [15.4989, 73.8278], panaji: [15.4989, 73.8278], calangute: [15.544, 73.762],
      baga: [15.556, 73.756], candolim: [15.518, 73.762], anjuna: [15.5735, 73.742],
      vagator: [15.6, 73.74], assagao: [15.596, 73.767], "old goa": [15.502, 73.912],
      palolem: [15.01, 74.023], arpora: [15.564, 73.763], sinquerim: [15.499, 73.767],
    },
    extras: [
      { name: "Bakery, Fontainhas", area: "Panjim", at: [15.4972, 73.8315] },
      { name: "Riverside promenade", area: "Panjim", at: [15.5005, 73.825] },
      { name: "Cashew shop, Panjim Market", area: "Panjim", at: [15.4962, 73.8279] },
      { name: "Beach shack, Calangute", area: "Calangute", at: [15.5445, 73.7558] },
      { name: "Cliff café, Vagator", area: "Vagator", at: [15.6015, 73.737] },
      { name: "Bookshop, Assagao", area: "Assagao", at: [15.5958, 73.768] },
    ],
  },
];

export function findSampleCity(place: string): SampleCity | undefined {
  const p = place.trim().toLowerCase();
  if (!p) return undefined;
  return SAMPLE_CITIES.find((c) => p === c.key || p.startsWith(c.key + ",") || p.split(/[\s,]+/).includes(c.key));
}

/** Rough coordinates for common start cities, used only for the start-leg estimate when live data is off. */
export const KNOWN_CITIES: Record<string, [number, number]> = {
  bengaluru: [12.9716, 77.5946], bangalore: [12.9716, 77.5946], mumbai: [19.076, 72.8777],
  delhi: [28.6139, 77.209], "new delhi": [28.6139, 77.209], pune: [18.5204, 73.8567],
  hyderabad: [17.385, 78.4867], chennai: [13.0827, 80.2707], kochi: [9.9312, 76.2673],
  kolkata: [22.5726, 88.3639], ahmedabad: [23.0225, 72.5714], jaipur: [26.9124, 75.7873],
  goa: [15.4989, 73.8278], udaipur: [24.5854, 73.7125], mysuru: [12.2958, 76.6394],
};
