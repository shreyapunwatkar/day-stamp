// Photos that ship with the app, for the postcard and its stamp.
// Order everywhere: a photo here, then a Google Places photo (when Maps is connected),
// and the drawn illustration only when the place has no photo at all.
//
// To add one: put the file in public/photos/ (for example public/photos/goa-postcard.jpg,
// about 1200 px wide, 4:3) and add an entry below with who took it.

import { CITY_PHOTOS } from "./samplePhotos";

export interface LocalPhoto {
  src: string; // path under public/, e.g. "photos/goa-postcard.jpg"
  alt: string;
  credit?: string; // shown on the photo, e.g. "Photo: <name>"
}

export const PLACE_PHOTOS: Record<string, { postcard?: LocalPhoto; stamp?: LocalPhoto }> = Object.fromEntries(
  Object.entries(CITY_PHOTOS).map(([city, p]) => {
    const label = city[0].toUpperCase() + city.slice(1);
    const credit = `Photo: ${p.credit}${p.license ? `, ${p.license}` : ""}`;
    return [city, { postcard: { src: p.file, alt: `Photo of ${label}`, credit } }];
  }),
);

export const localPhotos = (place: string) => PLACE_PHOTOS[place.trim().toLowerCase().split(",")[0].trim()] ?? {};
