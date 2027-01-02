import type { CSSProperties, ReactNode } from "react";
import type { Rating } from "@/sim/types";
import styles from "./ui.module.css";

/** How good a score is, for its color. The bands match the moods. */
export const gradeOf = (score: number) =>
  score >= 70 ? "high" : score < 40 ? "low" : "middle";

/**
 * A card with a picture on its left: a person, a driver, a sponsor. The
 * picture is decoration, so the title must say who it is.
 */
export function ProfileCard({
  art,
  title,
  role,
  score,
  scoreLabel,
  tone,
  children,
}: {
  art: ReactNode;
  title: string;
  /** What they do, under the name. */
  role?: ReactNode;
  /** One number that sums them up, out of 100. */
  score?: number;
  scoreLabel?: string;
  /** A color for the ground behind the picture. */
  tone?: string;
  children?: ReactNode;
}) {
  return (
    <section className={styles.profile}>
      <ArtTile tone={tone}>{art}</ArtTile>
      <div className={styles.profileBody}>
        <header className={styles.profileHead}>
          <div>
            <h3>{title}</h3>
            {role && <p>{role}</p>}
          </div>
          {score !== undefined && (
            <ScoreBadge score={score} label={scoreLabel ?? "Overall"} />
          )}
        </header>
        {children}
      </div>
    </section>
  );
}

export function ArtTile({
  tone,
  children,
}: {
  tone?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={styles.tile}
      style={tone ? ({ "--tone": tone } as CSSProperties) : undefined}
      aria-hidden
    >
      {children}
    </span>
  );
}

/** A large number with its name under it. */
export function ScoreBadge({ score, label }: { score: number; label: string }) {
  return (
    <span className={styles.badge} data-grade={gradeOf(score)}>
      <strong>{score}</strong> <span>{label}</span>
    </span>
  );
}

/** A plain raised box for anything that belongs together. */
export function Card({
  title,
  aside,
  tone,
  children,
}: {
  title?: ReactNode;
  /** To the right of the title. */
  aside?: ReactNode;
  /** "alert" for what needs the player, "good" for good news. */
  tone?: "alert" | "warning" | "good";
  children: ReactNode;
}) {
  return (
    <section className={styles.card} data-tone={tone}>
      {(title || aside) && (
        <header className={styles.cardHead}>
          {title && <h3>{title}</h3>}
          {aside && <span>{aside}</span>}
        </header>
      )}
      {children}
    </section>
  );
}

const MOUTHS = {
  high: "M9 19C12 24 20 24 23 19",
  middle: "M10 21H22",
  low: "M9 23C12 18 20 18 23 23",
};

/** A face that shows a mood. The words next to it must say the same. */
export function MoodFace({ score }: { score: Rating }) {
  const grade = gradeOf(score);
  return (
    <svg
      viewBox="0 0 32 32"
      className={styles.face}
      data-grade={grade}
      aria-hidden
    >
      <circle cx="16" cy="16" r="15" />
      <path d="M11 11V14M21 11V14" />
      <path d={MOUTHS[grade]} />
    </svg>
  );
}

/** A bar for a share, 0 to 1. Decoration: write the number next to it. */
export function Meter({
  share,
  grade = "middle",
}: {
  share: number;
  grade?: "high" | "middle" | "low";
}) {
  return (
    <span className={styles.meter} data-grade={grade} aria-hidden>
      <span
        style={{ transform: `scaleX(${Math.min(1, Math.max(0, share))})` }}
      />
    </span>
  );
}

/** Key numbers in a row, each with its name. */
export function Figures({
  items,
}: {
  items: { label: string; value: ReactNode; low?: boolean }[];
}) {
  return (
    <dl className={styles.figures}>
      {items.map(({ label, value, low }) => (
        <div key={label} data-low={low || undefined}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Dots for a level that goes up in steps. Decoration only. */
export function LevelDots({ level, of }: { level: number; of: number }) {
  return (
    <span className={styles.dots} aria-hidden>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} data-on={i < level || undefined} />
      ))}
    </span>
  );
}
