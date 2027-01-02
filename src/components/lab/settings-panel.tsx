import { useId, type ReactNode } from "react";
import { POLICY_NAMES, type PolicyName } from "@/game/autoplay";
import { GAME_PRICES } from "@/game/prices";
import {
  change,
  changeIn,
  CIRCUIT_CONTROLS,
  DRIVER_CONTROLS,
  DRIVERS,
  GAME_CIRCUITS,
  gameSettings,
  PLAYER_ID,
  PRICE_CONTROLS,
  SIGNABLE,
  TEAM_CONTROLS,
  teamRatings,
  TEAMS,
  TUNING_GROUPS,
  type Control,
  type LabPace,
  type LabSettings,
  type Mode,
} from "@/lab/settings";
import { GAME_TUNING } from "@/sim/tuning";
import type { PlanStyle } from "@/sim/types";
import styles from "./lab.module.css";
import { NumberField } from "./number-field";

interface SettingsPanelProps {
  /** Settings that do nothing in this kind of run are left out. */
  mode: Mode;
  settings: LabSettings;
  onChange: (settings: LabSettings) => void;
}

function Section({
  title,
  changes,
  open,
  children,
}: {
  title: string;
  changes: number;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className={styles.section} open={open}>
      <summary>
        {title}
        {changes > 0 && <span className={styles.count}>{changes} changed</span>}
      </summary>
      <div className={styles.sectionBody}>{children}</div>
    </details>
  );
}

function Slider<Key extends string>({
  control,
  value,
  game,
  onChange,
}: {
  control: Control<Key>;
  value: number;
  game: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const { label, help, min, max, step, unit } = control;
  const changed = value !== game;
  return (
    <div className={styles.slider} data-changed={changed || undefined}>
      <label htmlFor={id}>{label}</label>
      <span className={styles.value}>
        <NumberField
          id={id}
          describedBy={`${id}-note`}
          {...{ value, min, max, step, onChange }}
        />
        <span className={styles.unit}>{unit}</span>
      </span>
      <input
        type="range"
        aria-label={`${label}, slider`}
        {...{ min, max, step, value }}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <p id={`${id}-note`} className={styles.note}>
        {changed ? (
          <button
            type="button"
            className={styles.link}
            onClick={() => onChange(game)}
          >
            Back to {game}
          </button>
        ) : (
          help
        )}
      </p>
    </div>
  );
}

function RatingTable<T extends object>({
  caption,
  rows,
  columns,
  changes,
  onChange,
}: {
  caption: string;
  rows: { id: string; name: string; game: T }[];
  columns: { key: keyof T & string; label: string }[];
  changes: Record<string, Partial<T>>;
  onChange: (changes: Record<string, Partial<T>>) => void;
}) {
  return (
    <div
      className={styles.scroll}
      tabIndex={0}
      role="group"
      aria-label={caption}
    >
      <table className={styles.ratings}>
        <caption className={styles.hidden}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            {columns.map(({ key, label }) => (
              <th key={key} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, name, game }) => (
            <tr key={id}>
              <th scope="row">{name}</th>
              {columns.map(({ key, label }) => {
                const own = changes[id]?.[key];
                return (
                  <td
                    key={key}
                    data-changed={own !== undefined || undefined}
                    title={
                      own === undefined
                        ? undefined
                        : `${String(game[key])} in the game`
                    }
                  >
                    <NumberField
                      label={`${name}, ${label.toLowerCase()}`}
                      value={Number(own ?? game[key])}
                      min={0}
                      max={100}
                      step={1}
                      onChange={(value) =>
                        onChange(
                          changeIn(
                            changes,
                            id,
                            game,
                            key,
                            value as T[keyof T & string],
                          ),
                        )
                      }
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const size = (changes: object) => Object.keys(changes).length;
const sizeAll = (all: Record<string, object>) =>
  Object.values(all).reduce((sum, changes) => sum + size(changes), 0);

const PLANS: { id: PlanStyle; label: string }[] = [
  { id: "safe", label: "Safe" },
  { id: "balanced", label: "Balanced" },
  { id: "aggressive", label: "Aggressive" },
];
const PACES: { id: LabPace; label: string }[] = [
  { id: "save", label: "Save the tires" },
  { id: "hold", label: "Hold" },
  { id: "push", label: "Push" },
];

const POLICY_LABELS: Record<PolicyName, string> = {
  careful: "Careful",
  balanced: "Balanced",
  spender: "Spends freely",
};

export function SettingsPanel({
  mode,
  settings,
  onChange,
}: SettingsPanelProps) {
  const id = useId();
  const { tuning, circuits, teams, drivers, player, prices, policy } = settings;
  const fullGame = mode === "games";
  const set = (part: Partial<LabSettings>) =>
    onChange({ ...settings, ...part });
  const setPlayer = (part: Partial<LabSettings["player"]>) =>
    set({ player: { ...player, ...part } });
  const ownChanges = teams[PLAYER_ID] ?? {};
  const ownGame = teamRatings(TEAMS.find((t) => t.id === PLAYER_ID)!);
  const usual = gameSettings().player;
  const choices = [
    fullGame
      ? policy !== gameSettings().policy
      : player.drivers.join() !== usual.drivers.join(),
    player.plan !== usual.plan,
    player.pace !== usual.pace,
  ].filter(Boolean).length;
  const rivals = TEAMS.filter((t) => t.id !== PLAYER_ID);

  const pickDriver = (seat: 0 | 1, driverId: string) => {
    const pair: [string, string] = [...player.drivers];
    // Picking the teammate swaps the seats.
    if (pair[1 - seat] === driverId) pair[1 - seat] = pair[seat];
    pair[seat] = driverId;
    setPlayer({ drivers: pair });
  };
  const seated = new Set([
    ...rivals.flatMap((t) => t.driverIds),
    ...player.drivers,
  ]);

  return (
    <>
      <Section
        title="Your team"
        changes={choices + (fullGame ? 0 : size(ownChanges))}
        open
      >
        {fullGame && (
          <>
            <p className={styles.note}>
              The lab signs everyone, buys parts and facilities and runs every
              race by itself, in the same way each time. The team starts like
              any new team in the game.
            </p>
            <div className={styles.field}>
              <label htmlFor={`${id}-policy`}>How it spends money</label>
              <select
                id={`${id}-policy`}
                value={policy}
                onChange={(event) =>
                  set({ policy: event.target.value as PolicyName })
                }
              >
                {POLICY_NAMES.map((name) => (
                  <option key={name} value={name}>
                    {POLICY_LABELS[name]}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        {!fullGame &&
          ([0, 1] as const).map((seat) => (
            <div key={seat} className={styles.field}>
              <label htmlFor={`${id}-seat-${seat}`}>Driver {seat + 1}</label>
              <select
                id={`${id}-seat-${seat}`}
                value={player.drivers[seat]}
                onChange={(event) => pickDriver(seat, event.target.value)}
              >
                {SIGNABLE.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        <div className={styles.field}>
          <label htmlFor={`${id}-plan`}>Race plan</label>
          <select
            id={`${id}-plan`}
            value={player.plan}
            onChange={(event) =>
              setPlayer({ plan: event.target.value as PlanStyle })
            }
          >
            {PLANS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor={`${id}-pace`}>Pace on every lap</label>
          <select
            id={`${id}-pace`}
            value={player.pace}
            onChange={(event) =>
              setPlayer({ pace: event.target.value as LabPace })
            }
          >
            {PACES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        {!fullGame &&
          TEAM_CONTROLS.map(({ key, label }) => (
            <Slider
              key={key}
              control={{ key, label, min: 0, max: 100, step: 1 }}
              value={ownChanges[key] ?? ownGame[key]}
              game={ownGame[key]}
              onChange={(value) =>
                set({ teams: changeIn(teams, PLAYER_ID, ownGame, key, value) })
              }
            />
          ))}
      </Section>

      {fullGame && (
        <Section title="Money and prices" changes={size(prices)} open>
          {PRICE_CONTROLS.map((control) => (
            <Slider
              key={control.key}
              control={control}
              value={prices[control.key] ?? GAME_PRICES[control.key]}
              game={GAME_PRICES[control.key]}
              onChange={(value) =>
                set({ prices: change(prices, GAME_PRICES, control.key, value) })
              }
            />
          ))}
        </Section>
      )}

      <Section title="Circuits and weather" changes={size(circuits)}>
        {CIRCUIT_CONTROLS.map((control) => (
          <Slider
            key={control.key}
            control={control}
            value={circuits[control.key] ?? GAME_CIRCUITS[control.key]}
            game={GAME_CIRCUITS[control.key]}
            onChange={(value) =>
              set({
                circuits: change(circuits, GAME_CIRCUITS, control.key, value),
              })
            }
          />
        ))}
      </Section>

      {TUNING_GROUPS.map(({ title, controls }) => (
        <Section
          key={title}
          title={title}
          changes={controls.filter((c) => c.key in tuning).length}
        >
          {controls.map((control) => (
            <Slider
              key={control.key}
              control={control}
              value={tuning[control.key] ?? GAME_TUNING[control.key]}
              game={GAME_TUNING[control.key]}
              onChange={(value) =>
                set({
                  tuning: change(tuning, GAME_TUNING, control.key, value),
                })
              }
            />
          ))}
        </Section>
      ))}

      {!fullGame && (
        <>
          <Section
            title="Rival teams"
            changes={sizeAll(teams) - size(ownChanges)}
          >
            <RatingTable
              caption="Ratings of the rival teams"
              rows={rivals.map((t) => ({
                id: t.id,
                name: t.name,
                game: teamRatings(t),
              }))}
              columns={TEAM_CONTROLS}
              changes={teams}
              onChange={(next) => set({ teams: next })}
            />
          </Section>

          <Section title="Drivers" changes={sizeAll(drivers)}>
            <RatingTable
              caption="Ratings of the drivers on the grid"
              rows={DRIVERS.filter((d) => seated.has(d.id)).map((d) => ({
                id: d.id,
                name: d.name,
                game: d.ratings,
              }))}
              columns={DRIVER_CONTROLS}
              changes={drivers}
              onChange={(next) => set({ drivers: next })}
            />
          </Section>
        </>
      )}
    </>
  );
}
