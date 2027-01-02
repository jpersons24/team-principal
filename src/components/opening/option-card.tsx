import type { ReactNode } from "react";
import { formatMoney } from "@/game/money";
import { ArtTile } from "../ui/pieces";
import styles from "../game.module.css";

export function OptionCard({
  group,
  many = false,
  art,
  tone,
  title,
  tag,
  price,
  priceNote,
  checked,
  shortBy,
  full = false,
  onSelect,
  children,
}: {
  /** Shared by every option in the same choice. */
  group: string;
  /** More than one can be picked, and a second click takes it back. */
  many?: boolean;
  /** A picture of who or what is on offer. */
  art?: ReactNode;
  /** A color for the ground behind it. */
  tone?: string;
  title: string;
  tag?: string;
  price: string;
  priceNote: string;
  checked: boolean;
  /** Money missing to afford this, or 0. */
  shortBy: number;
  /** Another one has to go before this can be picked. */
  full?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  const blocked = (full || shortBy > 0) && !checked;
  return (
    <label
      className={styles.option}
      data-blocked={blocked || undefined}
      data-art={art !== undefined || undefined}
    >
      {art && <ArtTile tone={tone}>{art}</ArtTile>}
      <input
        type={many ? "checkbox" : "radio"}
        name={group}
        checked={checked}
        disabled={blocked}
        onChange={onSelect}
      />
      <span className={styles.optionBody}>
        <span className={styles.optionHead}>
          <span>
            <strong>{title}</strong>
            {tag && <span className={styles.tag}>{tag}</span>}
          </span>
          <span className={styles.price}>
            <strong>{price}</strong>
            <span>{priceNote}</span>
          </span>
        </span>
        {children}
        {blocked && !full && (
          <span className={styles.short}>
            {formatMoney(shortBy)} over your budget
          </span>
        )}
      </span>
    </label>
  );
}

/** Ratings out of 100, with bars so offers can be compared at a glance. */
export function Ratings({
  items,
}: {
  items: [label: string, value: number][];
}) {
  return (
    <span className={styles.ratings}>
      {items.map(([label, value]) => (
        <span key={label}>
          <span className={styles.factLabel}>{label} </span>
          <span className={styles.ratingValue}>{value}</span>
          <span className={styles.track} aria-hidden>
            <span style={{ width: `${value}%` }} />
          </span>
        </span>
      ))}
    </span>
  );
}

export function Facts({ items }: { items: [label: string, value: string][] }) {
  return (
    <span className={styles.facts}>
      {items.map(([label, value]) => (
        <span key={label}>
          <span className={styles.factLabel}>{label} </span>
          <span className={styles.factValue}>{value}</span>
        </span>
      ))}
    </span>
  );
}
