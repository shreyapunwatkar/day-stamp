import { useId, useState, type ReactNode } from "react";
import { photoUrl } from "../lib/api";
import { SCENE_LABEL, type Scene } from "../lib/scene";
import type { PlacePhotoRef } from "../lib/types";
import { localPhotos } from "../data/photos";
import { Stamp } from "./Stamps";

// Board palette: pale sky, yellow sun, tan and olive land, two blues for water.
const C = {
  skyTop: "#bfe4f2", skyBottom: "#f4ead2", sun: "#ffd36a", tan: "#c7b38a", sand: "#e6d5a8",
  olive: "#9c9a74", deep: "#7f8a62", sea: "#3f8fb6", seaDeep: "#2f6f97", white: "#fbf8ef", pink: "#e59a86", pinkLight: "#f5c6b6",
};

function Frame({ label, children }: { label: string; children: ReactNode }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 360 196" preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.skyTop} />
          <stop offset="1" stopColor={C.skyBottom} />
        </linearGradient>
      </defs>
      <rect width="360" height="196" fill={`url(#sky${id})`} />
      {children}
    </svg>
  );
}

const Palm = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0 C2 -18 4 -34 10 -50" stroke="#6b5a3a" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    <g fill={C.deep}>
      <path d="M10 -50 C-4 -56 -16 -50 -22 -40 C-10 -46 0 -46 10 -50Z" />
      <path d="M10 -50 C22 -58 34 -54 40 -44 C28 -49 18 -49 10 -50Z" />
      <path d="M10 -50 C4 -64 -6 -68 -14 -66 C-4 -62 4 -58 10 -50Z" />
      <path d="M10 -50 C18 -64 30 -66 36 -62 C26 -60 18 -56 10 -50Z" />
    </g>
  </g>
);

/** Generic coast: sea, sand, a sail. No landmarks. */
const Coast = () => (
  <Frame label={SCENE_LABEL.coast}>
    <circle cx="258" cy="66" r="24" fill={C.sun} />
    <rect y="112" width="360" height="84" fill={C.sea} />
    <path d="M0 132 C80 126 160 136 240 130 S330 128 360 132 V196 H0Z" fill={C.seaDeep} />
    <path d="M150 112 l14 -30 v30Z" fill={C.white} />
    <path d="M146 113 h24 l-4 5 h-16Z" fill="#6b5a3a" />
    <path d="M0 160 C70 140 150 146 220 166 S320 186 360 180 V196 H0Z" fill={C.sand} />
    <path d="M0 178 C90 164 170 172 260 188 L260 196 H0Z" fill={C.tan} />
    <Palm x={48} y={168} />
  </Frame>
);

/** Generic city: a skyline of plain blocks. No landmarks. */
const City = () => {
  const blocks = [
    [0, 120, 34], [30, 96, 28], [56, 132, 40], [92, 84, 30], [120, 110, 36], [154, 70, 26], [178, 104, 42],
    [218, 92, 30], [246, 124, 38], [282, 80, 28], [308, 108, 52],
  ] as const;
  return (
    <Frame label={SCENE_LABEL.city}>
      <circle cx="262" cy="52" r="22" fill={C.sun} />
      <path d="M0 132 C60 118 120 120 180 128 S300 120 360 126 V196 H0Z" fill={C.tan} opacity="0.55" />
      {blocks.map(([x, top, w], i) => (
        <g key={i}>
          <rect x={x} y={top} width={w} height={196 - top} fill={i % 3 === 0 ? C.olive : i % 3 === 1 ? C.tan : "#b3a27c"} />
          {Array.from({ length: Math.floor((160 - top) / 16) }, (_, r) =>
            Array.from({ length: Math.max(1, Math.floor(w / 12)) }, (_, c) => (
              <rect key={`${r}-${c}`} x={x + 5 + c * 11} y={top + 8 + r * 16} width="5" height="7" fill={C.white} opacity="0.55" />
            )),
          )}
        </g>
      ))}
      <rect y="168" width="360" height="28" fill={C.deep} />
      <rect y="166" width="360" height="3" fill={C.sand} opacity="0.7" />
    </Frame>
  );
};

/** Generic hills: layered ridges and a lake. No landmarks. */
const Hills = () => (
  <Frame label={SCENE_LABEL.hills}>
    <circle cx="96" cy="58" r="22" fill={C.sun} />
    <path d="M0 116 L60 78 L110 104 L170 62 L240 108 L300 74 L360 100 V196 H0Z" fill={C.tan} />
    <path d="M0 140 C50 112 100 110 150 130 S260 104 360 126 V196 H0Z" fill={C.olive} />
    <path d="M0 162 C80 146 160 150 230 160 S320 156 360 160 V196 H0Z" fill={C.deep} />
    {[[40, 150], [58, 146], [262, 150], [282, 148], [300, 152]].map(([x, y], i) => (
      <path key={i} d={`M${x} ${y} l7 -18 l7 18Z`} fill="#5f6b47" />
    ))}
    <path d="M150 196 C170 178 230 174 260 186 C280 194 290 196 290 196Z" fill={C.sea} />
  </Frame>
);

/** Goa only: a white church with zig-zag stairs, palms and the sea. */
const Goa = () => (
  <Frame label={SCENE_LABEL.goa}>
    <circle cx="300" cy="50" r="20" fill={C.sun} />
    <rect x="230" y="120" width="130" height="76" fill={C.sea} />
    <path d="M230 140 C270 134 320 142 360 136 V196 H230Z" fill={C.seaDeep} />
    <path d="M0 150 C60 140 140 140 240 152 L260 196 H0Z" fill={C.sand} />
    <g fill={C.white} stroke="#d8cfb8" strokeWidth="1">
      <rect x="92" y="66" width="76" height="66" />
      <rect x="84" y="44" width="20" height="88" />
      <rect x="156" y="44" width="20" height="88" />
      <path d="M118 66 L130 40 L142 66Z" />
      <path d="M84 44 L94 32 L104 44Z" />
      <path d="M156 44 L166 32 L176 44Z" />
    </g>
    <path d="M130 30 v10 M126 34 h8" stroke="#8a7a5a" strokeWidth="2" />
    <rect x="122" y="104" width="16" height="28" rx="8" fill="#8fb3c9" />
    <g fill={C.white} stroke="#d8cfb8" strokeWidth="1">
      <path d="M70 132 H190 V140 H70Z" />
      <path d="M96 140 L164 140 L150 150 L110 150Z" />
      <path d="M80 150 H180 V158 H80Z" />
      <path d="M100 158 L160 158 L148 168 L112 168Z" />
    </g>
    <Palm x={36} y={160} s={1.1} />
    <Palm x={214} y={158} s={0.9} />
  </Frame>
);

/** Jaipur only: a tiered pink façade with small windows, below the hills. */
const Jaipur = () => {
  const tiers = [
    { y: 128, x: 60, w: 240 },
    { y: 104, x: 84, w: 192 },
    { y: 82, x: 108, w: 144 },
    { y: 62, x: 132, w: 96 },
    { y: 44, x: 152, w: 56 },
  ];
  return (
    <Frame label={SCENE_LABEL.jaipur}>
      <circle cx="290" cy="40" r="18" fill={C.sun} />
      <path d="M0 116 L40 92 L90 108 L150 84 L220 104 L290 80 L360 98 V196 H0Z" fill={C.tan} />
      {tiers.map((t, i) => (
        <g key={i}>
          <rect x={t.x} y={t.y} width={t.w} height={(tiers[i - 1]?.y ?? 168) - t.y} fill={i % 2 ? C.pink : "#dc8d79"} />
          {Array.from({ length: Math.floor(t.w / 16) }, (_, k) => (
            <path key={k} d={`M${t.x + 6 + k * 16} ${t.y + 18} v-8 a4 4 0 0 1 8 0 v8Z`} fill={C.pinkLight} />
          ))}
        </g>
      ))}
      {[160, 176, 192].map((x) => <path key={x} d={`M${x} 44 a6 6 0 0 1 12 0Z`} fill={C.pink} />)}
      <rect y="168" width="360" height="28" fill={C.olive} />
      <path d="M166 168 v-12 a14 14 0 0 1 28 0 v12Z" fill="#b8705f" />
    </Frame>
  );
};

const SCENES: Record<Scene, () => ReactNode> = { goa: Goa, jaipur: Jaipur, coast: Coast, city: City, hills: Hills };

export function DrawnScene({ scene }: { scene: Scene }) {
  const S = SCENES[scene];
  return <S />;
}

/**
 * The photo's credit. Google asks for "Google" plus the author, linked when there is a link.
 * A Wikimedia Commons photo shows its author and licence, linked to its Commons page.
 */
export function GoogleCredit({ photo, className = "credit" }: { photo: PlacePhotoRef; className?: string }) {
  if (photo.source === "commons") {
    const who = photo.credit || "Wikimedia Commons";
    return (
      <span className={className}>
        Photo:{" "}
        {photo.creditUri ? <a href={photo.creditUri} target="_blank" rel="noopener noreferrer">{who}</a> : who}
        {photo.license && `, ${photo.license}`}
        {photo.credit && " · Wikimedia Commons"}
      </span>
    );
  }
  return (
    <span className={className}>
      Photo: Google
      {photo.credit && (
        <>
          {" · "}
          {photo.creditUri ? (
            <a href={photo.creditUri} target="_blank" rel="noopener noreferrer">{photo.credit}</a>
          ) : (
            photo.credit
          )}
        </>
      )}
    </span>
  );
}

/**
 * The postcard image, in this order: a photo shipped with the app for this place,
 * then the Google Places photo with its attribution, and the drawn scene only when there is no photo.
 * If a photo fails to load, the next one takes its place.
 */
export function PostcardImage({ photo, scene, place }: { photo?: PlacePhotoRef; scene: Scene; place: string }) {
  const local = localPhotos(place).postcard;
  const [failed, setFailed] = useState<{ local?: boolean; google?: boolean }>({});
  if (local && !failed.local) {
    return (
      <>
        <img src={local.src} alt={local.alt} onError={() => setFailed((f) => ({ ...f, local: true }))} />
        {local.credit && <span className="credit">{local.credit}</span>}
      </>
    );
  }
  if (photo?.name && !failed.google) {
    return (
      <>
        <img src={photoUrl(photo.name, 900)} alt={`Photo of ${place}`} onError={() => setFailed((f) => ({ ...f, google: true }))} />
        {/* Google asks for its credit on the photo. A Commons photo is credited at the bottom of the plan. */}
        {photo.source !== "commons" && <GoogleCredit photo={photo} />}
      </>
    );
  }
  return (
    <>
      <DrawnScene scene={scene} />
      <span className="credit drawn">Illustration</span>
    </>
  );
}

/**
 * The stamp in the postcard's corner, only when the place has a stamp photo.
 * (The drawn decorative stamp was taken off the Plan screen in an earlier cleanup, so none is added back.)
 */
export function PostcardStamp({ place }: { place: string }) {
  const local = localPhotos(place).stamp;
  const [failed, setFailed] = useState(false);
  if (!local || failed) return null;
  return <Stamp kind="sun" size="s4" className="postcard-stamp" photo={{ src: local.src, onError: () => setFailed(true) }} />;
}

/** A small drawn icon for a stop with no photo: a landmark, a cup, a hill or a path. */
export function TypeIcon({ type }: { type: "sight" | "food" | "view" | "walk" }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden {...common}>
      {type === "sight" && <><path d="M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M3 10l9-6 9 6Z" /></>}
      {type === "food" && <><path d="M5 9h12v4a6 6 0 0 1-12 0Z" /><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M11 3v3M14 3v3" /></>}
      {type === "view" && <><path d="M2 20l7-11 4 6 3-4 6 9Z" /><circle cx="17" cy="6" r="2" /></>}
      {type === "walk" && <><circle cx="13" cy="4" r="2" /><path d="M10 21l2-6-3-3 2-5 4 3 3 1M12 15l3 6M9 12l-3 2" /></>}
    </svg>
  );
}

/** A stop's photo, across the top of its card. Nothing when there is no photo (the card shows an icon instead). */
export function StopPhoto({ photo, name }: { photo?: PlacePhotoRef; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!photo?.name || failed) return null;
  return (
    <div className="stop-photo">
      <img src={photoUrl(photo.name, 640)} alt={`Photo of ${name}`} loading="lazy" onError={() => setFailed(true)} />
    </div>
  );
}

/** A trip's small picture in the trips list: the place's own photo, then its live photo. */
export function TripThumb({ place, photo }: { place: string; photo?: PlacePhotoRef }) {
  const local = localPhotos(place);
  const src = local.stamp?.src ?? local.postcard?.src ?? (photo?.name ? photoUrl(photo.name, 160) : undefined);
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="trip-thumb empty" aria-hidden><TypeIcon type="view" /></span>;
  return <span className="trip-thumb" aria-hidden><img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /></span>;
}

/** A stop's stamp: its Google photo in a stamp frame, or the stop's letter when there is no photo. */
export function StopStamp({ photo, letter }: { photo?: PlacePhotoRef; letter: string }) {
  const [failed, setFailed] = useState(false);
  if (photo?.name && !failed) {
    return (
      <div className="badge photo-stamp" aria-hidden>
        <img src={photoUrl(photo.name, 160)} alt="" loading="lazy" onError={() => setFailed(true)} />
      </div>
    );
  }
  return <div className="badge" aria-hidden>{letter}</div>;
}
