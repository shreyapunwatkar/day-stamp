import { useState } from "react";
import { photoUrl } from "../lib/api";

/** Real place photo from Google Places when available; an illustrated landscape otherwise. */
export function PlacePhoto({ name, credit, place }: { name?: string; credit?: string; place: string }) {
  const [failed, setFailed] = useState(false);
  if (name && !failed) {
    return (
      <>
        <img src={photoUrl(name, 900)} alt={`Photo of ${place}`} onError={() => setFailed(true)} />
        <span className="credit">Photo: {credit ? `${credit} · ` : ""}Google</span>
      </>
    );
  }
  return (
    <svg viewBox="0 0 360 196" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Illustration of ${place} (no photo available)`}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#bfe4f2" />
          <stop offset="1" stopColor="#f4ead2" />
        </linearGradient>
      </defs>
      <rect width="360" height="196" fill="url(#sky)" />
      <circle cx="262" cy="70" r="24" fill="#ffd36a" />
      <path d="M0 140 C60 100 110 96 160 120 S250 110 300 128 L300 196 L0 196Z" fill="#c7b38a" />
      <path d="M0 160 C70 132 130 140 190 150 L190 196 L0 196Z" fill="#9c9a74" />
      <path d="M210 150 C250 140 300 144 360 136 L360 196 L210 196Z" fill="#3f8fb6" />
      <path d="M210 168 C260 160 310 164 360 158 L360 196 L210 196Z" fill="#2f6f97" />
    </svg>
  );
}
