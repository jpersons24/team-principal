import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import type { SaveGame } from "@/sim/types";
import styles from "./panels.module.css";

/** The balance after each race so far, as a row of bars. */
export function BalanceChart({ save }: { save: SaveGame }) {
  const balances = save.races.map(({ balance }) => balance);
  if (balances.length < 2) return null;
  const top = Math.max(...balances, 0);
  const bottom = Math.min(...balances, 0);
  const range = top - bottom || 1;
  const zero = (top / range) * 100;
  return (
    <figure className={styles.balance}>
      <div
        role="img"
        aria-label={`Balance after each race, from ${formatMoney(balances[0])} after the first to ${formatMoney(balances.at(-1)!)} after the last.`}
      >
        {balances.map((balance, i) => (
          <span key={i} data-last={i === balances.length - 1 || undefined}>
            <span
              data-debt={balance < 0 || undefined}
              style={{
                top: `${balance < 0 ? zero : zero - (balance / range) * 100}%`,
                height: `${(Math.abs(balance) / range) * 100}%`,
              }}
            />
          </span>
        ))}
        {/* Room for the races still to come. */}
        {Array.from(
          { length: CALENDAR_2026.length - balances.length },
          (_, i) => (
            <span key={`later-${i}`} />
          ),
        )}
      </div>
      <figcaption>Balance after each race this season</figcaption>
    </figure>
  );
}
