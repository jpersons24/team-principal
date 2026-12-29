import type { ReactNode } from "react";
import { formatMoney } from "@/game/money";
import styles from "../game.module.css";

export function OptionCard({
  group,
  title,
  tag,
  price,
  priceNote,
  checked,
  shortBy,
  onSelect,
  children,
}: {
  /** Shared by every option in the same choice. */
  group: string;
  title: string;
  tag?: string;
  price: string;
  priceNote: string;
  checked: boolean;
  /** Money missing to afford this, or 0. */
  shortBy: number;
  onSelect: () => void;
  children: ReactNode;
}) {
  const blocked = shortBy > 0 && !checked;
  return (
    <label className={styles.option} data-blocked={blocked || undefined}>
      <input
        type="radio"
        name={group}
        checked={checked}
        disabled={blocked}
        onChange={onSelect}
      />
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
      {blocked && (
        <span className={styles.short}>
          {formatMoney(shortBy)} over your budget
        </span>
      )}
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
