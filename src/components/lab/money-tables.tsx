import type { Flows, SeasonStats } from "@/game/autoplay";
import { formatMoney } from "@/game/money";
import styles from "./lab.module.css";

const FLOWS: { key: keyof Flows; label: string }[] = [
  { key: "sponsors", label: "Sponsors" },
  { key: "prizes", label: "Prize money" },
  { key: "payout", label: "Championship payout, in the winter after" },
  { key: "lineUp", label: "Engine, director and drivers" },
  { key: "parts", label: "Car parts" },
  { key: "facilities", label: "Facilities" },
  { key: "training", label: "Training" },
  { key: "staff", label: "Signing staff and crew practice" },
  { key: "events", label: "Events between races" },
  { key: "rescue", label: "Investor, paid back from the payout" },
  {
    key: "races",
    label: "Running costs, wages, upkeep, repairs and bonuses",
  },
];

const signed = (value: number) =>
  `${value > 0 ? "+" : ""}${value.toFixed(1).replace("-", "−")}`;

/** How the teams of a run were doing, season by season. */
export function MoneyTables({ stats }: { stats: SeasonStats[] }) {
  return (
    <>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <caption>Season by season</caption>
          <thead>
            <tr>
              <th scope="col">Season</th>
              <th scope="col">Teams racing</th>
              <th scope="col">Average place</th>
              <th scope="col">Points</th>
              <th scope="col">Median money</th>
              <th scope="col">Lowest</th>
              <th scope="col">Highest</th>
              <th scope="col">In debt</th>
              <th scope="col">Reputation</th>
              <th scope="col">Car against rivals</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.season}>
                <th scope="row">{s.season}</th>
                <td>{s.games}</td>
                <td>{s.place.toFixed(1)}</td>
                <td>{s.points.toFixed(0)}</td>
                <td>
                  <b>{formatMoney(s.balance.median)}</b>
                </td>
                <td>{formatMoney(s.balance.low)}</td>
                <td>{formatMoney(s.balance.high)}</td>
                <td>{(s.inDebt * 100).toFixed(0)}%</td>
                <td>{s.reputation.toFixed(0)}</td>
                <td>
                  {signed(s.carAtStart)} to {signed(s.carAtEnd)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <caption>Money in and out, average per team</caption>
          <thead>
            <tr>
              <th scope="col">Season</th>
              {stats.map((s) => (
                <th key={s.season} scope="col">
                  {s.season}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FLOWS.map(({ key, label }) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {stats.map((s) => (
                  <td key={s.season}>{formatMoney(s.flows[key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
