// Stored sample dataset for Goa and Jaipur (build step 3).
// Only names, areas, approximate coordinates and planning hints are stored.
// No descriptions, hours, prices or claims about a place (history, popularity,
// whether it is indoors): every fact is "verify" until live Google data replaces it.
// "indoor" is a planning hint only; the app always shows it with a Verify tag.
import type { Candidate, Fact, Meal, Mood, Slot, StopType } from "../lib/types";
import { SAMPLE_PHOTOS } from "./samplePhotos";

const verify = (kind: Fact["kind"], label: string): Fact => ({ kind, label, status: "verify" });

interface Row {
  id: string;
  name: string;
  type: StopType;
  moods: Mood[];
  area: string;
  at: [number, number];
  min: number;
  short: number;
  indoor?: boolean;
  slot?: Slot;
  meal?: Meal;
  free?: boolean; // no ticket, so no price fact
}

/** Neutral short-visit suggestions: no claims about what a place has. */
const SHORT_TIP: Record<StopType, string> = {
  sight: "A shorter visit",
  food: "A quicker meal",
  view: "A quick stop",
  walk: "A shorter loop",
};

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
      shortMinutes: r.short,
      shortTip: SHORT_TIP[r.type],
      indoor: !!r.indoor,
      slot: r.slot ?? "any",
      meal: r.meal,
      why: "", // the planner writes a reason from the plan itself, not from claims
      facts,
      photo: SAMPLE_PHOTOS[r.id],
      origin: "sample",
    };
  });
}

export const JAIPUR = build([
  { id: "jp-amber", name: "Amber Fort", type: "sight", moods: ["sights", "heritage"], area: "Amer", at: [26.9855, 75.8513], min: 120, short: 60, slot: "morning" },
  { id: "jp-panna", name: "Panna Meena ka Kund", type: "view", moods: ["sights", "heritage"], area: "Amer", at: [26.987, 75.856], min: 30, short: 15, free: true },
  { id: "jp-anokhi", name: "Anokhi Museum of Hand Printing", type: "sight", moods: ["heritage", "shopping"], area: "Amer", at: [26.989, 75.854], min: 60, short: 30, indoor: true },
  { id: "jp-jalmahal", name: "Jal Mahal viewpoint", type: "view", moods: ["sights"], area: "Amer Road", at: [26.9535, 75.8462], min: 25, short: 10, free: true },
  { id: "jp-hawa", name: "Hawa Mahal", type: "sight", moods: ["sights", "heritage"], area: "Old city", at: [26.9239, 75.8267], min: 45, short: 15 },
  { id: "jp-citypalace", name: "City Palace", type: "sight", moods: ["sights", "heritage"], area: "Old city", at: [26.9258, 75.8237], min: 90, short: 45, indoor: true },
  { id: "jp-jantar", name: "Jantar Mantar", type: "sight", moods: ["sights", "heritage"], area: "Old city", at: [26.9248, 75.8246], min: 45, short: 25 },
  { id: "jp-oldtown", name: "Old city bazaar walk", type: "walk", moods: ["shopping", "heritage", "slow-food"], area: "Old city", at: [26.9205, 75.8255], min: 60, short: 30, free: true, slot: "afternoon" },
  { id: "jp-lmb", name: "Laxmi Mishthan Bhandar (LMB)", type: "food", moods: ["slow-food"], area: "Old city", at: [26.9213, 75.8267], min: 75, short: 40, indoor: true, meal: "lunch" },
  { id: "jp-rawat", name: "Rawat Mishthan Bhandar", type: "food", moods: ["slow-food"], area: "Sindhi Camp", at: [26.9205, 75.7955], min: 30, short: 15, indoor: true, meal: "snack" },
  { id: "jp-albert", name: "Albert Hall Museum", type: "sight", moods: ["heritage", "sights"], area: "Ram Niwas Garden", at: [26.9116, 75.8195], min: 60, short: 30, indoor: true },
  { id: "jp-nahargarh", name: "Nahargarh Fort sunset", type: "view", moods: ["sights", "nightlife"], area: "Nahargarh", at: [26.9373, 75.8155], min: 75, short: 30, slot: "evening" },
  { id: "jp-patrika", name: "Patrika Gate", type: "walk", moods: ["sights", "heritage"], area: "Jawahar Circle", at: [26.8418, 75.804], min: 30, short: 15, free: true, slot: "afternoon" },
  { id: "jp-galta", name: "Galtaji Temple", type: "sight", moods: ["heritage"], area: "Galta", at: [26.918, 75.858], min: 60, short: 30, free: true },
  { id: "jp-bar", name: "Bar Palladio", type: "food", moods: ["nightlife", "slow-food"], area: "Narain Niwas", at: [26.901, 75.811], min: 90, short: 45, indoor: true, slot: "evening", meal: "dinner" },
  { id: "jp-chokhi", name: "Chokhi Dhani", type: "food", moods: ["heritage", "slow-food"], area: "Tonk Road", at: [26.767, 75.834], min: 150, short: 90, slot: "evening", meal: "dinner" },
  { id: "jp-tapri", name: "Tapri Central", type: "food", moods: ["slow-food"], area: "C-Scheme", at: [26.9065, 75.8065], min: 45, short: 20, indoor: true, meal: "snack" },
  { id: "jp-peacock", name: "Peacock Rooftop Restaurant", type: "food", moods: ["slow-food", "sights"], area: "Old city", at: [26.9262, 75.8226], min: 75, short: 40, indoor: true, meal: "lunch" },
  { id: "jp-natraj", name: "Natraj Restaurant", type: "food", moods: ["slow-food"], area: "MI Road", at: [26.9168, 75.8095], min: 60, short: 35, indoor: true, meal: "lunch" },
  { id: "jp-mi", name: "MI Road shopping", type: "walk", moods: ["shopping"], area: "MI Road", at: [26.917, 75.811], min: 60, short: 30, free: true, slot: "afternoon" },
]);

export const GOA = build([
  { id: "ga-fontainhas", name: "Fontainhas Latin Quarter walk", type: "walk", moods: ["heritage", "sights", "slow-food"], area: "Panjim", at: [15.497, 73.831], min: 60, short: 30, free: true, slot: "morning" },
  { id: "ga-panjimchurch", name: "Our Lady of Immaculate Conception Church", type: "sight", moods: ["sights", "heritage"], area: "Panjim", at: [15.4986, 73.8283], min: 25, short: 10, free: true },
  { id: "ga-ritz", name: "Ritz Classic", type: "food", moods: ["slow-food"], area: "Panjim", at: [15.4985, 73.827], min: 75, short: 40, indoor: true, meal: "lunch" },
  { id: "ga-panjimmarket", name: "Panjim Market", type: "walk", moods: ["shopping", "slow-food"], area: "Panjim", at: [15.4965, 73.8275], min: 45, short: 20, free: true, indoor: true },
  { id: "ga-miramar", name: "Miramar Beach", type: "view", moods: ["beach"], area: "Panjim", at: [15.48, 73.808], min: 60, short: 25, free: true, slot: "evening" },
  { id: "ga-dona", name: "Dona Paula viewpoint", type: "view", moods: ["sights"], area: "Dona Paula", at: [15.456, 73.804], min: 30, short: 15, free: true, slot: "afternoon" },
  { id: "ga-bomjesus", name: "Basilica of Bom Jesus", type: "sight", moods: ["sights", "heritage"], area: "Old Goa", at: [15.5009, 73.9116], min: 45, short: 20, indoor: true, free: true, slot: "morning" },
  { id: "ga-se", name: "Se Cathedral", type: "sight", moods: ["sights", "heritage"], area: "Old Goa", at: [15.5039, 73.9123], min: 30, short: 15, indoor: true, free: true },
  { id: "ga-museumgoa", name: "Museum of Goa", type: "sight", moods: ["heritage"], area: "Pilerne", at: [15.531, 73.803], min: 75, short: 40, indoor: true },
  { id: "ga-reismagos", name: "Reis Magos Fort", type: "sight", moods: ["sights", "heritage"], area: "Verem", at: [15.497, 73.809], min: 45, short: 20 },
  { id: "ga-aguada", name: "Fort Aguada", type: "sight", moods: ["sights", "beach"], area: "Sinquerim", at: [15.492, 73.7735], min: 60, short: 25, free: true, slot: "afternoon" },
  { id: "ga-sinquerim", name: "Sinquerim Beach", type: "view", moods: ["beach"], area: "Sinquerim", at: [15.499, 73.767], min: 75, short: 30, free: true, slot: "afternoon" },
  { id: "ga-calangute", name: "Calangute Beach", type: "view", moods: ["beach"], area: "Calangute", at: [15.544, 73.755], min: 75, short: 30, free: true, slot: "afternoon" },
  { id: "ga-baga", name: "Baga Beach", type: "view", moods: ["beach", "nightlife"], area: "Baga", at: [15.556, 73.7517], min: 75, short: 30, free: true, slot: "evening" },
  { id: "ga-titos", name: "Tito's Lane", type: "walk", moods: ["nightlife"], area: "Baga", at: [15.557, 73.754], min: 90, short: 45, free: true, slot: "evening" },
  { id: "ga-anjuna", name: "Anjuna Flea Market", type: "walk", moods: ["shopping"], area: "Anjuna", at: [15.5735, 73.741], min: 75, short: 35, free: true, slot: "afternoon" },
  { id: "ga-chapora", name: "Chapora Fort", type: "view", moods: ["sights", "beach"], area: "Vagator", at: [15.606, 73.736], min: 45, short: 20, free: true, slot: "evening" },
  { id: "ga-vagator", name: "Vagator Beach", type: "view", moods: ["beach"], area: "Vagator", at: [15.6, 73.738], min: 60, short: 25, free: true, slot: "afternoon" },
  { id: "ga-gunpowder", name: "Gunpowder", type: "food", moods: ["slow-food"], area: "Assagao", at: [15.596, 73.767], min: 90, short: 50, indoor: true, meal: "lunch" },
  { id: "ga-mapusa", name: "Mapusa Market", type: "walk", moods: ["shopping", "slow-food"], area: "Mapusa", at: [15.592, 73.809], min: 60, short: 25, free: true, slot: "morning" },
  { id: "ga-snm", name: "Arpora Saturday Night Market", type: "walk", moods: ["shopping", "nightlife"], area: "Arpora", at: [15.564, 73.763], min: 90, short: 45, free: true, slot: "evening" },
  { id: "ga-shack", name: "Beach shack dinner, Calangute", type: "food", moods: ["slow-food", "beach"], area: "Calangute", at: [15.545, 73.756], min: 75, short: 40, meal: "dinner", slot: "evening" },
  { id: "ga-cafe", name: "Cafe Bodega", type: "food", moods: ["slow-food", "heritage"], area: "Altinho, Panjim", at: [15.4935, 73.8255], min: 45, short: 20, indoor: true, meal: "snack" },
  { id: "ga-vinayak", name: "Vinayak Family Restaurant", type: "food", moods: ["slow-food"], area: "Assagao", at: [15.5975, 73.7695], min: 60, short: 35, indoor: true, meal: "lunch" },
  { id: "ga-brittos", name: "Britto's", type: "food", moods: ["slow-food", "beach"], area: "Baga", at: [15.5585, 73.752], min: 75, short: 40, meal: "lunch" },
  { id: "ga-viva", name: "Viva Panjim", type: "food", moods: ["slow-food", "heritage"], area: "Panjim", at: [15.4975, 73.8305], min: 60, short: 35, indoor: true, meal: "lunch" },
  { id: "ga-infantaria", name: "Infantaria", type: "food", moods: ["slow-food"], area: "Calangute", at: [15.5425, 73.7635], min: 45, short: 20, indoor: true, meal: "snack" },
  { id: "ga-souzalobo", name: "Souza Lobo", type: "food", moods: ["slow-food", "beach"], area: "Calangute", at: [15.5455, 73.7548], min: 75, short: 40, meal: "lunch" },
  { id: "ga-palolem", name: "Palolem Beach", type: "view", moods: ["beach"], area: "Canacona", at: [15.01, 74.023], min: 120, short: 45, free: true, slot: "afternoon" },
  { id: "ga-cabo", name: "Cabo de Rama Fort", type: "view", moods: ["sights"], area: "Canacona", at: [15.088, 73.92], min: 45, short: 20, free: true },
]);

export interface SampleCity {
  key: string;
  label: string;
  center: [number, number];
  pool: Candidate[];
  /** Areas a traveller may type as their hotel or area. */
  areas: Record<string, [number, number]>;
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
      "civil lines": [26.903, 75.79], "tonk road": [26.87, 75.8], "jawahar nagar": [26.887, 75.833], "sindhi camp": [26.923, 75.8],
      "station road": [26.918, 75.79], "hawa mahal": [26.924, 75.827], "johari bazaar": [26.92, 75.826], "jaipur airport": [26.824, 75.812],
    },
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
      benaulim: [15.257, 73.929], colva: [15.279, 73.922], margao: [15.274, 73.958], madgaon: [15.274, 73.958],
      majorda: [15.311, 73.91], cavelossim: [15.172, 73.942], agonda: [15.044, 73.987], morjim: [15.631, 73.732],
      arambol: [15.687, 73.704], mandrem: [15.655, 73.713], siolim: [15.62, 73.765], porvorim: [15.53, 73.825],
      mapusa: [15.592, 73.809], "dona paula": [15.455, 73.805], miramar: [15.479, 73.809], vasco: [15.396, 73.815],
      "north goa": [15.556, 73.756], "south goa": [15.257, 73.929],
    },
  },
];

export function findSampleCity(place: string): SampleCity | undefined {
  const p = place.trim().toLowerCase();
  if (!p) return undefined;
  return SAMPLE_CITIES.find((c) => p === c.key || p.startsWith(c.key + ",") || p.split(/[\s,]+/).includes(c.key));
}
