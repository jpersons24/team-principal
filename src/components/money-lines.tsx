import { formatMoney } from "@/game/money";
import { total } from "@/game/settle";
import type { MoneyLine } from "@/sim/types";
import styles from "./game.module.css";

/** Plus signs make it clear which way the money goes. */
export const signed = (amount: number) =>
  `${amount > 0 ? "+" : ""}${formatMoney(amount)}`;

/** The balance before a race, what came in and went out, and the new balance. */
export function MoneyLines({
  money,
  balance,
  now = balance,
}: {
  money: MoneyLine[];
  /** Once all of it was paid. */
  balance: number;
  /** The balance today, if some was spent since. */
  now?: number;
}) {
  const result = total(money);
  return (
    <dl className={styles.moneyLines}>
      <div data-total>
        <dt>Balance before the race</dt>
        <dd>{formatMoney(balance - result)}</dd>
      </div>
      {money.map(({ label, amount }) => (
        <div key={label} data-part>
          <dt>{label}</dt>
          <dd>{signed(amount)}</dd>
        </div>
      ))}
      <div data-result={result < 0 ? "loss" : "profit"}>
        <dt>{result < 0 ? "Lost on this race" : "Made on this race"}</dt>
        <dd>{signed(result)}</dd>
      </div>
      <div data-total>
        <dt>New balance</dt>
        <dd>{formatMoney(balance)}</dd>
      </div>
      {now !== balance && (
        <>
          <div data-part>
            <dt>{now < balance ? "Spent since" : "Added since"}</dt>
            <dd>{signed(now - balance)}</dd>
          </div>
          <div data-total>
            <dt>Balance now</dt>
            <dd>{formatMoney(now)}</dd>
          </div>
        </>
      )}
    </dl>
  );
}
