import { WORKSHOP } from "@/data/car-parts";
import {
  AERO_PER_RACE,
  FACILITIES,
  HIGHEST_LEVEL,
  MOST_BUILDS,
  PRACTICE,
  PRACTICE_BONUS,
  SIMULATOR,
  SIMULATOR_BONUS,
} from "@/data/facilities";
import {
  costPerRace,
  nextUpgrade,
  upgradeBlock,
  type UpgradeBlock,
} from "@/game/facilities";
import { formatMoney } from "@/game/money";
import { racesFunded } from "@/game/opening";
import { racesToGo } from "@/game/settle";
import type { FacilityId, SaveGame } from "@/sim/types";
import { LevelDots } from "../ui/pieces";
import styles from "../game.module.css";

export const races = (count: number) =>
  `${count} ${count === 1 ? "race" : "races"}`;

/** What each level of the workshop does for car parts. */
const WORKSHOP_PERKS = [
  `Big parts are ready ${races(WORKSHOP.faster.races)} sooner.`,
  `Develop ${WORKSHOP.projects.most} parts at once.`,
  `Parts bring ${Math.round((WORKSHOP.better.gain - 1) * 100)}% more.`,
  "Parts fail half as often.",
];

/** And the simulator. Like the workshop's, each stays once it is built. */
const SIMULATOR_PERKS = [
  "Drivers learn a little faster from good races.",
  `Another +${SIMULATOR.motion.consistency} consistency.`,
  `Another +${SIMULATOR.setups.raceEngineer} race engineer skill.`,
  `New parts fail ${Math.round((1 - SIMULATOR.parts.risk) * 100)}% less often.`,
];

/** And the practice center. */
const PRACTICE_PERKS = [
  `Every stop is ${PRACTICE.quicker.seconds} s quicker.`,
  `${Math.round((1 - PRACTICE.cleaner.errors) * 100)}% fewer botched stops.`,
  "The crew learns twice as fast from every race.",
  "A bad mood no longer shows in the stops.",
];

/** What a facility does at a level, all levels before it included. */
export function effect(id: FacilityId, level: number): string {
  if (level === 0) return "No bonus yet";
  switch (id) {
    case "development":
      return `Up to +${AERO_PER_RACE[level]} aero after every race. ${WORKSHOP_PERKS[level - 1]}`;
    case "simulator":
      return `+${level * SIMULATOR_BONUS.consistency} driver consistency, +${level * SIMULATOR_BONUS.raceEngineer} race engineer skill. ${SIMULATOR_PERKS[level - 1]}`;
    case "practice":
      return `+${level * PRACTICE_BONUS} pit crew skill. ${PRACTICE_PERKS[level - 1]}`;
  }
}

function reason(
  block: UpgradeBlock,
  save: SaveGame,
  { research, cost }: { research: number; cost: number },
): string | null {
  const points = `${research - save.research} more research points`;
  const money = formatMoney(cost - save.balance);
  switch (block) {
    case "busy":
      return `You can have ${MOST_BUILDS} upgrades under way at once.`;
    case "research":
      return `You need ${points}.`;
    case "money":
      return `You are ${money} short.`;
    case "research-and-money":
      return `You need ${points} and ${money} more.`;
    case "season-over":
      return "Building starts again next season.";
    case "building":
    case "highest":
      return null;
  }
}

/** One facility: its level, the way up, and the button for the next step. */
export function FacilityPanel({
  id,
  save,
  onUpgrade,
}: {
  id: FacilityId;
  save: SaveGame;
  onUpgrade: (id: FacilityId) => void;
}) {
  const { name, levels, cost, upkeep } = FACILITIES[id];
  const level = save.facilities[id];
  const build = save.builds.find((b) => b.facility === id);
  const next = nextUpgrade(save, id);
  const block = upgradeBlock(save, id);
  const toGo = racesToGo(save);
  // Counts the running costs from the start, so it never promises too much.
  const lasts =
    next &&
    racesFunded(
      save.balance - next.cost,
      save.sponsors,
      toGo,
      costPerRace(save) + upkeep,
    );

  return (
    <section className={styles.facility} aria-label={name}>
      <header>
        <h3>{name}</h3>
        <span>
          Level {level} of {HIGHEST_LEVEL}{" "}
          <LevelDots level={level} of={HIGHEST_LEVEL} />
        </span>
      </header>
      <ol>
        {levels.map((step, i) => {
          const isNext = next?.level === i;
          const state =
            i < level
              ? "past"
              : i === level
                ? "now"
                : isNext && build
                  ? "building"
                  : isNext
                    ? "next"
                    : "later";
          return (
            <li key={step.name} data-state={state}>
              <div className={styles.levelHead}>
                <strong>{step.name}</strong>
                <span>
                  {state === "past" && "Built"}
                  {state === "now" && "In use"}
                  {state === "building" &&
                    `Ready in ${races(build!.racesLeft)}`}
                  {state === "later" && formatMoney(cost[i - 1])}
                </span>
              </div>
              {state !== "past" && <p>{effect(id, i)}</p>}
              {state === "building" && (
                <span className={styles.progress} aria-hidden>
                  {Array.from({ length: next!.races }, (_, n) => (
                    <span
                      key={n}
                      data-on={n < next!.races - build!.racesLeft || undefined}
                    />
                  ))}
                </span>
              )}
              {state === "next" && next && (
                <>
                  <p className={styles.levelText}>{step.text}</p>
                  <dl className={styles.upgradeCost}>
                    <div
                      data-short={save.research < next.research || undefined}
                    >
                      <dt>Research</dt>
                      <dd>
                        {next.research} <small>of your {save.research}</small>
                      </dd>
                    </div>
                    <div data-short={save.balance < next.cost || undefined}>
                      <dt>Cost</dt>
                      <dd>{formatMoney(next.cost)}</dd>
                    </div>
                    <div>
                      <dt>Takes</dt>
                      <dd>{races(next.races)}</dd>
                    </div>
                    <div>
                      <dt>Running costs</dt>
                      <dd>+{formatMoney(upkeep)} a race</dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={block !== null}
                    onClick={() => onUpgrade(id)}
                  >
                    Start building
                  </button>
                  <p className={styles.levelText} role="status">
                    {block
                      ? reason(block, save, next)
                      : `Your money would then last ${lasts} of the ${races(toGo)} left.`}
                  </p>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** For the dock: where a facility stands, and whether it can be upgraded. */
export function facilityStatus(save: SaveGame, id: FacilityId): string {
  const build = save.builds.find((b) => b.facility === id);
  const level = `Level ${save.facilities[id]}`;
  if (build) return `${level}, next in ${races(build.racesLeft)}`;
  return upgradeBlock(save, id) ? level : `${level}, upgrade available`;
}
