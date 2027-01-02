import { useId } from "react";
import styles from "./ui.module.css";

// Small drawings that stand for people and companies. Each is made from the
// name, so the same one always looks the same. Nobody gets a face: drivers are
// known by their helmets, and everyone else is a figure in one color.

export function seedOf(text: string): number {
  let hash = 2166136261;
  for (const letter of text) {
    hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619);
  }
  return (hash ^ (hash >>> 15)) >>> 0;
}

const pick = <T,>(list: readonly T[], seed: number, turn: number): T =>
  list[(seed >>> turn) % list.length];

const HELMETS = [
  ["#f2f5f8", "#e5283f", "#1c2a4a"],
  ["#ffc53d", "#1b1f27", "#ff5a1f"],
  ["#2f6fe0", "#f2f5f8", "#ffc53d"],
  ["#1aa37a", "#f2f5f8", "#0e2b2a"],
  ["#1d222b", "#ff5a1f", "#d8ecff"],
  ["#d8326f", "#f2f5f8", "#1d222b"],
  ["#36b6dc", "#12283d", "#f2f5f8"],
  ["#f2f5f8", "#2450b8", "#ff8152"],
  ["#8a5bd6", "#ffd873", "#1a1530"],
  ["#c6d0da", "#14181f", "#36b6dc"],
] as const;

/** A driver's helmet, in colors of their own. */
export function Helmet({ id, className }: { id: string; className?: string }) {
  const clip = useId();
  const seed = seedOf(`${id}-helmet`);
  const [shell, band, detail] = pick(HELMETS, seed, 3);
  const pattern = (seed >>> 9) % 4;
  return (
    <svg
      viewBox="0 0 120 112"
      className={`${styles.art} ${className ?? ""}`}
      aria-hidden
    >
      <defs>
        <clipPath id={clip}>
          <path d="M14 62C12 28 36 7 66 8c28 1 44 20 46 46l-3 30c-1 9-7 14-16 15l-40 4c-9 1-16-2-20-9z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="120" height="112" fill={shell} />
        {pattern === 0 && (
          <>
            <path d="M0 50C30 18 70 4 120 22V6H0z" fill={band} />
            <path
              d="M8 58C34 26 74 14 120 30V24C74 8 32 20 4 54z"
              fill={detail}
            />
          </>
        )}
        {pattern === 1 && (
          <>
            <path d="M50 0H76L64 50L40 112H8L42 50z" fill={band} />
            <path d="M82 0H90L74 50L54 112H46L68 50z" fill={detail} />
          </>
        )}
        {pattern === 2 && (
          <>
            <path d="M0 66L70 70L120 88V112H0z" fill={band} />
            <circle cx="42" cy="38" r="15" fill={detail} />
            <circle cx="42" cy="38" r="8" fill={shell} />
          </>
        )}
        {pattern === 3 && (
          <>
            <path d="M0 0H52C34 20 26 44 30 112H0z" fill={band} />
            <path
              d="M58 0C40 20 34 44 38 112H46C42 44 48 20 68 0z"
              fill={detail}
            />
          </>
        )}
        {/* Shade below and a highlight on top give it a round shape. */}
        <path
          d="M0 76C34 96 80 98 120 80V112H0z"
          fill="#05080c"
          opacity=".34"
        />
        <path
          d="M30 26C42 13 60 10 78 13C60 15 44 22 34 36z"
          fill="#fff"
          opacity=".5"
        />
        <path
          d="M54 46C74 40 98 40 120 46V72C100 74 78 74 60 70C52 66 50 52 54 46z"
          fill="#0a0d12"
        />
        <path
          d="M59 50C78 45 98 45 116 50V58C96 53 78 54 60 60z"
          fill="#4f7d9c"
        />
        <path
          d="M63 52C72 50 80 49 88 49L80 55C74 55 68 56 62 58z"
          fill="#d8ecff"
          opacity=".8"
        />
        <path
          d="M84 82H104V86H83zM82 89H102V93H81z"
          fill="#05080c"
          opacity=".55"
        />
      </g>
    </svg>
  );
}

const TINTS = [
  "#6f9dbd",
  "#ff8152",
  "#e0b252",
  "#62b29b",
  "#9a8fd0",
  "#c9798f",
];
const HAIR = [
  "M37 42C34 20 48 12 61 12C76 12 86 22 83 42C80 32 72 27 60 27C48 27 41 32 37 42z",
  "M35 62C28 24 44 10 61 10C79 10 92 24 85 62L80 64C82 46 80 34 70 27C58 34 46 34 41 32C39 42 39 54 41 64z",
  "M37 40C36 24 44 14 58 14C70 10 84 20 83 40L79 32C66 32 54 30 46 24C42 28 39 34 37 40z",
  "M46 12A14 11 0 1 1 74 12C82 18 85 30 83 42C80 30 72 26 60 26C48 26 40 30 37 42C35 30 38 18 46 12z",
  "M38 38C40 22 48 17 60 17C72 17 80 22 82 38C76 30 70 28 60 28C50 28 44 30 38 38z",
] as const;

/** Anyone who works for the team but does not drive. */
export function Portrait({
  name,
  headset = false,
  className,
}: {
  name: string;
  /** For those on the pit wall. */
  headset?: boolean;
  className?: string;
}) {
  const seed = seedOf(name);
  const tint = pick(TINTS, seed, 2);
  const dark = `color-mix(in srgb, ${tint} 34%, #0b0e13)`;
  const middle = `color-mix(in srgb, ${tint} 66%, #0b0e13)`;
  return (
    <svg
      viewBox="0 0 120 112"
      className={`${styles.art} ${className ?? ""}`}
      aria-hidden
    >
      <path
        d="M8 112C10 88 26 78 46 74H74C94 78 110 88 112 112z"
        fill={middle}
      />
      <path d="M74 74C94 78 110 88 112 112H78z" fill={dark} />
      <path d="M46 74L60 92L74 74L68 70H52z" fill="#0b0e13" />
      <path d="M50 56H70V76L60 86L50 76z" fill={middle} />
      <path
        d="M38 42C38 26 46 20 60 20S82 26 82 42C82 58 72 68 60 68S38 58 38 42z"
        fill={tint}
      />
      <path
        d="M60 20C74 20 82 26 82 42C82 58 72 68 60 68C68 58 70 36 60 20z"
        fill={middle}
      />
      <path d={pick(HAIR, seed, 7)} fill={dark} />
      {headset && (
        <>
          <path
            d="M34 44C32 16 46 7 60 7S88 16 86 44"
            fill="none"
            stroke="#e4f2ff"
            strokeWidth="4"
          />
          <rect x="29" y="38" width="11" height="18" rx="5" fill="#e4f2ff" />
          <rect x="80" y="38" width="11" height="18" rx="5" fill="#9bb3c6" />
          <path
            d="M34 54C36 66 44 68 52 65"
            fill="none"
            stroke="#e4f2ff"
            strokeWidth="2.5"
          />
        </>
      )}
    </svg>
  );
}

const BRANDS = [
  ["#e5283f", "#fff1ea"],
  ["#1f5fd0", "#e6f0ff"],
  ["#0e8a6b", "#e4fff6"],
  ["#f2b33d", "#20180a"],
  ["#6b46c1", "#f3ecff"],
  ["#e8ecf0", "#171c23"],
  ["#12a3c4", "#06242c"],
  ["#d4457f", "#fff0f6"],
] as const;

const MARKS = [
  <path key="a" d="M30 84L60 24L90 84H70L60 62L50 84z" />,
  <path key="b" d="M60 22A36 36 0 1 0 96 58H76A16 16 0 1 1 60 42z" />,
  <path key="c" d="M26 34H94L82 50H38zM38 58H82L60 92z" />,
  <path key="d" d="M28 30H52L92 86H68zM64 30H92V54z" />,
  <path
    key="e"
    d="M60 20L92 38V76L60 94L28 76V38zM60 42L46 50V66L60 74L74 66V50z"
    fillRule="evenodd"
  />,
  <path
    key="f"
    d="M24 46C42 24 60 68 96 40V58C60 86 42 42 24 64zM24 74C42 52 60 96 96 68V80C60 106 42 64 24 86z"
  />,
  <path key="g" d="M32 28H50V88H32zM58 44H74V88H58zM82 28H92V88H82z" />,
] as const;

const brandOf = (name: string) => pick(BRANDS, seedOf(name), 4);

/** A sponsor's color, for whatever carries their name. */
export const brandColor = (name: string): string => brandOf(name)[0];

/** A sponsor's logo on its own color, as it would sit on the car. */
export function SponsorMark({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const seed = seedOf(name);
  const [ground, ink] = brandOf(name);
  return (
    <svg
      viewBox="0 0 120 112"
      className={`${styles.art} ${styles.fill} ${className ?? ""}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <rect x="-120" y="-120" width="360" height="360" fill={ground} />
      <path d="M-120 240L240 -120V240z" fill="#000" opacity=".14" />
      <g fill={ink}>{pick(MARKS, seed, 11)}</g>
    </svg>
  );
}

const ENGINES: Record<string, string> = {
  Mercedes: "#1fd6bd",
  "Red Bull Ford": "#4a7fe0",
  Ferrari: "#e5283f",
  Audi: "#b59f92",
  Honda: "#f2f5f8",
};

/** A V6 on its stand, with covers in the supplier's color. */
export function EngineArt({
  supplier,
  className,
}: {
  supplier: string;
  className?: string;
}) {
  const color = ENGINES[supplier] ?? "#ff5a1f";
  const dark = `color-mix(in srgb, ${color} 58%, #05080c)`;
  return (
    <svg
      viewBox="0 0 120 112"
      className={`${styles.art} ${className ?? ""}`}
      aria-hidden
    >
      <path
        d="M22 98H98V103H22zM32 84H38V99H32zM82 84H88V99H82z"
        fill="#4a586a"
      />
      <path d="M36 60H84L78 88H42z" fill="#2a313b" />
      <path d="M60 60H84L78 88H60z" fill="#1a2028" />
      <path d="M18 34L46 22L56 52L34 64z" fill={color} />
      <path d="M102 34L74 22L64 52L86 64z" fill={dark} />
      <path
        d="M24 37L45 28L47 33L26 42zM27 46L48 37L50 42L29 51z"
        fill="#fff"
        opacity=".38"
      />
      <path
        d="M96 37L75 28L73 33L94 42zM93 46L72 37L70 42L91 51z"
        fill="#000"
        opacity=".3"
      />
      <path d="M48 20C48 10 72 10 72 20V34H48z" fill="#8fa5b8" />
      <path d="M60 12.500C66 12.500 72 15 72 20V34H60z" fill="#5d7082" />
      <circle cx="60" cy="74" r="10" fill="#8fa5b8" />
      <circle cx="60" cy="74" r="5" fill="#12171e" />
      <path
        d="M30 62C20 70 20 80 30 84M90 62C100 70 100 80 90 84"
        fill="none"
        stroke="#c98a5a"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
