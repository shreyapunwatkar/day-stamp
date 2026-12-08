import type { CSSProperties, ReactElement } from "react";

type Kind = "sun" | "hills" | "star" | "ring" | "wave";
const ART: Record<Kind, { bg: string; el: ReactElement }> = {
  sun: { bg: "#ffd36a", el: <span style={{ width: "34%", aspectRatio: "1", borderRadius: "50%", background: "#ff8a1f" }} /> },
  hills: {
    bg: "#d6efdf",
    el: (
      <svg viewBox="0 0 60 40" width="80%" aria-hidden>
        <path d="M2 30 C12 12 20 14 30 22 S48 30 58 10 V34 H2Z" fill="#2c6e47" />
      </svg>
    ),
  },
  star: {
    bg: "#14152a",
    el: (
      <svg viewBox="0 0 24 24" width="50%" aria-hidden>
        <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z" fill="#ffd36a" />
      </svg>
    ),
  },
  ring: { bg: "#f8e3d3", el: <span style={{ width: "58%", aspectRatio: "1", borderRadius: "50%", border: "2px solid #14152a" }} /> },
  wave: {
    bg: "#cfe3f5",
    el: (
      <svg viewBox="0 0 60 40" width="80%" aria-hidden>
        <path d="M0 22 Q10 14 20 22 T40 22 T60 22 V40 H0Z" fill="#2f5fa8" />
        <circle cx="44" cy="10" r="5" fill="#ffb648" />
      </svg>
    ),
  },
};

/** A drawn stamp, or a photo in the same stamp frame when one is given. */
export function Stamp({ kind, size = "s2", style, className = "", photo }: {
  kind: Kind; size?: "s1" | "s2" | "s3" | "s4"; style?: CSSProperties; className?: string;
  photo?: { src: string; onError?: () => void };
}) {
  const a = ART[kind];
  return (
    <div className={`stamp ${size} ${className}`} style={style} aria-hidden>
      <div className="art" style={{ background: a.bg }}>
        {/* The drawing stays underneath, so a slow or missing photo never leaves an empty stamp. */}
        {a.el}
        {photo && <img src={photo.src} alt="" onError={photo.onError} />}
      </div>
    </div>
  );
}
