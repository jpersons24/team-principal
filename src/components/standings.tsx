import { TEAM_COLORS } from "@/data/teams";
import type { Championship } from "@/game/settle";
import type { SaveGame } from "@/sim/types";
import { Helmet } from "./ui/art";
import styles from "./game.module.css";

/** Both championship tables, with the player's own rows marked. */
export function Standings({
  save,
  table,
}: {
  save: SaveGame;
  table: Championship;
}) {
  const teams = new Map(save.teams.map((t) => [t.id, t.name]));
  const drivers = new Map(save.drivers.map((d) => [d.id, d.name]));
  const teamOf = new Map(
    save.teams.flatMap((t) => t.driverIds.map((id) => [id, t.id] as const)),
  );
  const sections = [
    {
      title: "Drivers",
      rows: table.drivers.map((row) => ({
        ...row,
        name: drivers.get(row.id),
        teamId: teamOf.get(row.id)!,
      })),
    },
    {
      title: "Teams",
      rows: table.teams.map((row) => ({
        ...row,
        name: teams.get(row.id),
        teamId: row.id,
      })),
    },
  ];
  return (
    <div className={styles.standings}>
      {sections.map(({ title, rows }) => (
        <section key={title}>
          <h3>{title}</h3>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Place</th>
                <th scope="col">Name</th>
                <th scope="col">Wins</th>
                <th scope="col">Points</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ id, name, teamId, wins, points }, i) => (
                <tr
                  key={id}
                  data-own={teamId === save.playerTeamId || undefined}
                >
                  <td>{i + 1}</td>
                  <th scope="row">
                    <span
                      className={styles.teamColor}
                      style={{
                        background: TEAM_COLORS[teamId] ?? "var(--accent)",
                      }}
                    />
                    {teamId !== id && (
                      <span className={styles.tableArt}>
                        <Helmet id={id} />
                      </span>
                    )}
                    {name}
                  </th>
                  <td>{wins || ""}</td>
                  <td>{points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
