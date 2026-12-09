import { useEffect, useId, useState, type ReactNode } from "react";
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
        <img src={photoUrl(photo.name, photo.source === "commons" ? 960 : 900)} alt={`Photo of ${place}`} onError={() => setFailed((f) => ({ ...f, google: true }))} />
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

/** A drawn picture for a stop with no photo, sized like a photo so every card looks the same. */
export function StopArt({ type, beach = false }: { type: "sight" | "food" | "view" | "walk"; beach?: boolean }) {
  return (
    <div className="stop-photo art">
      <Frame label={`Illustration: ${type === "food" ? "a meal" : beach ? "a beach" : type === "view" ? "a view" : type === "walk" ? "a street walk" : "a landmark"}`}>
        {type === "food" && (
          <>
            <rect width="360" height="196" fill="#f3e2c4" />
            {Array.from({ length: 9 }, (_, i) => (
              <path key={i} d={`M${i * 40} 0 h40 v26 a20 12 0 0 1 -40 0Z`} fill={i % 2 ? C.white : "#d65a4a"} />
            ))}
            <rect y="120" width="360" height="76" fill="#b9835a" />
            <ellipse cx="150" cy="130" rx="86" ry="34" fill={C.white} stroke="#d9cdb2" strokeWidth="3" />
            <circle cx="112" cy="124" r="15" fill="#e9a23b" />
            <circle cx="150" cy="116" r="15" fill="#7a9a3c" />
            <circle cx="188" cy="124" r="15" fill="#c8553d" />
            <ellipse cx="150" cy="142" rx="30" ry="9" fill="#f6ecd2" />
            <rect x="262" y="98" width="40" height="44" rx="6" fill={C.white} stroke="#d9cdb2" strokeWidth="3" />
            <path d="M302 108 h8 a8 8 0 0 1 0 16 h-8" fill="none" stroke="#d9cdb2" strokeWidth="4" />
            <rect x="266" y="104" width="32" height="10" fill="#9b6b43" />
            <path d="M272 90 c-6 -8 6 -12 0 -22 M286 90 c-6 -8 6 -12 0 -22" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          </>
        )}
        {type === "sight" && (
          <>
            <circle cx="300" cy="44" r="18" fill={C.sun} />
            <path d="M0 140 L60 120 L130 132 L220 116 L300 128 L360 118 V196 H0Z" fill={C.tan} />
            <g fill={C.white} stroke="#d8cfb8" strokeWidth="1.5">
              <rect x="110" y="84" width="140" height="74" />
              <path d="M150 84 a30 30 0 0 1 60 0Z" />
              <rect x="96" y="60" width="18" height="98" />
              <rect x="246" y="60" width="18" height="98" />
              <path d="M96 60 l9 -14 l9 14Z M246 60 l9 -14 l9 14Z" />
            </g>
            <path d="M180 48 v6" stroke="#8a7a5a" strokeWidth="2" />
            {[128, 164, 200].map((x) => <path key={x} d={`M${x} 158 v-30 a16 16 0 0 1 32 0 v30Z`} fill="#c9b994" />)}
            <rect y="158" width="360" height="38" fill={C.olive} />
          </>
        )}
        {beach && (
          <>
            <circle cx="290" cy="48" r="20" fill={C.sun} />
            <rect y="92" width="360" height="56" fill={C.sea} />
            <path d="M0 104 q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" fill="none" stroke="#9fd0e6" strokeWidth="3" />
            <path d="M0 140 C80 126 200 150 360 132 V196 H0Z" fill={C.sand} />
            <path d="M0 140 C80 126 200 150 360 132" fill="none" stroke={C.white} strokeWidth="4" />
            <path d="M70 168 l40 -40 l40 40Z" fill="#d65a4a" />
            <path d="M110 128 v46" stroke="#8a7a5a" strokeWidth="3" />
            <Palm x={286} y={170} s={1} />
          </>
        )}
        {type === "view" && !beach && (
          <>
            <circle cx="96" cy="60" r="20" fill={C.sun} />
            <path d="M0 120 L70 70 L130 104 L200 52 L280 100 L360 66 V196 H0Z" fill="#9fb48a" />
            <path d="M0 140 L90 104 L170 134 L250 96 L360 130 V196 H0Z" fill={C.deep} />
            <rect y="150" width="360" height="46" fill={C.sea} />
            <path d="M0 160 q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" fill="none" stroke="#9fd0e6" strokeWidth="3" />
          </>
        )}
        {type === "walk" && (
          <>
            <path d="M0 196 L150 110 H210 L360 196Z" fill="#d8c9a6" />
            {[[20, 90, "#d65a4a"], [250, 90, "#2c4aa8"], [80, 104, "#e9a23b"], [200, 104, "#7a9a3c"]].map(([x, y, c], i) => (
              <g key={i}>
                <rect x={Number(x)} y={Number(y) + 18} width="90" height="60" fill={C.white} stroke="#d8cfb8" />
                <path d={`M${x} ${Number(y) + 18} l10 -18 h70 l10 18Z`} fill={String(c)} />
                <circle cx={Number(x) + 25} cy={Number(y) + 52} r="8" fill="#e9a23b" />
                <circle cx={Number(x) + 45} cy={Number(y) + 52} r="8" fill="#c8553d" />
                <circle cx={Number(x) + 65} cy={Number(y) + 52} r="8" fill="#7a9a3c" />
              </g>
            ))}
            <path d="M0 30 q90 30 180 0 t180 0" fill="none" stroke="#8a7a5a" strokeWidth="1.5" />
            {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${12 + i * 30} ${34 + Math.round(10 * Math.sin((i / 11) * Math.PI))} l8 14 l8 -14Z`} fill={i % 2 ? "#d65a4a" : "#2c4aa8"} />)}
          </>
        )}
      </Frame>
      <span className="art-label">Illustration</span>
    </div>
  );
}

/** A stop's photo, across the top of its card. Nothing when there is no photo (the card shows an icon instead). */
export function StopPhoto({ photo, name, type }: { photo?: PlacePhotoRef; name: string; type: "sight" | "food" | "view" | "walk" }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const beach = /beach|chowpatty|\bsea\b/i.test(name);
  if (!photo?.name || failed) return <StopArt type={type} beach={beach} />;
  // The drawing shows while the photo loads, so the card never has an empty box.
  return (
    <div className="stop-photo">
      {!loaded && <StopArt type={type} beach={beach} />}
      <img
        className={loaded ? "on" : "loading"}
        src={photoUrl(photo.name, 500)}
        alt={`Photo of ${name}`}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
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

/**
 * Three stamps in the corner of Welcome, Home and Setup. Always the same three photos, which ship
 * with the app: they don't change as a place is typed, and never show an empty frame.
 */
// Real places for the scattered postcards (wide photos) and stamps (tall ones). Full paths, so the one-file build can embed them.
const CARD_PHOTOS = [
  "photos/sample/city-goa.jpg", "photos/sample/jp-amber.jpg", "photos/sample/jp-jalmahal.jpg", "photos/sample/ga-dona.jpg",
  "photos/sample/ga-calangute.jpg", "photos/sample/ga-palolem.jpg", "photos/sample/jp-albert.jpg",
];
const STAMP_PHOTOS = [
  "photos/sample/city-jaipur.jpg", "photos/sample/ga-bomjesus.jpg", "photos/sample/jp-patrika.jpg",
  "photos/sample/jp-galta.jpg", "photos/sample/ga-panjimchurch.jpg", "photos/sample/jp-oldtown.jpg",
];

/** Where each page has empty space. "top" sits beside the logo or Back button; "low" fills the empty space under
 * the last line of text and is hidden on short screens, so a photo never covers words. */
const SPOTS: Record<"welcome" | "home" | "setup", ("top" | "low")[]> = { welcome: ["top", "low"], home: ["top", "low"], setup: ["top"] };

let lastShown: string[] = [];
const shuffle = <T,>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const between = (a: number, b: number) => a + Math.random() * (b - a);

/** Postcards and stamps of real places, scattered in a page's empty spaces. Different photos on each page. */
export function StampSet({ page = "welcome" }: { page?: "welcome" | "home" | "setup" }) {
  const [look] = useState(() => {
    const fresh = <T extends string>(list: T[]) => [...shuffle(list.filter((x) => !lastShown.includes(x))), ...shuffle(list.filter((x) => lastShown.includes(x)))];
    const cards = fresh(CARD_PHOTOS), stamps = fresh(STAMP_PHOTOS);
    const out = SPOTS[page].map((spot, i) => ({
      spot, card: cards[i], stamp: stamps[i],
      cardTurn: spot === "top" ? between(-9, -4) : between(4, 9),
      stampTurn: spot === "top" ? between(6, 12) : between(-12, -6),
      nudge: between(-6, 6),
      side: Math.random() < 0.5 ? "left" : "right",
    }));
    lastShown = out.flatMap((o) => [o.card, o.stamp]);
    return out;
  });
  return (
    <>
      {look.map((o) => (
        <div key={o.spot} className={`deco stamp-set ${o.spot}${o.spot === "low" ? ` ${o.side}` : ""}`} aria-hidden style={{ translate: `${o.nudge}px 0` }}>
          <div className="pile-card" style={{ rotate: `${o.cardTurn}deg` }}><img src={o.card} alt="" /></div>
          <div className="pile-stamp" style={{ rotate: `${o.stampTurn}deg` }}><img src={o.stamp} alt="" /></div>
        </div>
      ))}
    </>
  );
}

/** A stop's small picture in a list: its photo, or a drawn icon for its type. */
export function StopThumb({ photo, type }: { photo?: PlacePhotoRef; type: "sight" | "food" | "view" | "walk" }) {
  const [failed, setFailed] = useState(false);
  if (!photo?.name || failed) return <span className="trip-thumb empty" aria-hidden><TypeIcon type={type} /></span>;
  return <span className="trip-thumb" aria-hidden><img src={photoUrl(photo.name, 160)} alt="" loading="lazy" onError={() => setFailed(true)} /></span>;
}
