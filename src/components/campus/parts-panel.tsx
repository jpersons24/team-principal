import { CAR_PARTS, WORKSHOP } from "@/data/car-parts";
import {
  canRush,
  mostParts,
  partBlock,
  planPart,
  type PartBlock,
  type PartPlan,
} from "@/game/car-parts";
import { formatMoney } from "@/game/money";
import type { CarPart, CarRatings, PartResult, SaveGame } from "@/sim/types";
import styles from "../game.module.css";
import { ChanceRing } from "./car-blueprint";
import { races } from "./facility-panel";

const RATING: Record<keyof CarRatings, string> = {
  aero: "aero",
  engine: "engine power",
  reliability: "reliability",
};

const PART_NAMES = new Map(CAR_PARTS.map((p) => [p.id, p]));
export const partName = (id: CarPart) => PART_NAMES.get(id)!.name;

const points = (gain: number) => `+${gain.toFixed(1)}`;

/** How a finished part turned out, in a sentence. */
export const partNews = ({ part, gain }: PartResult): string =>
  gain > 0
    ? `${partName(part)}: it works, ${points(gain)} ${RATING[PART_NAMES.get(part)!.raises]}.`
    : `${partName(part)}: it did not work. The next try is cheaper and safer.`;

function reason(
  block: PartBlock,
  save: SaveGame,
  plan: PartPlan,
): string | null {
  const research = `${plan.research - save.research} more research points`;
  const money = formatMoney(plan.cost - save.balance);
  switch (block) {
    case "best":
      return "There is nothing left to gain.";
    case "season-over":
      return "It would not be ready for a race this season.";
    case "research":
      return `You need ${research}.`;
    case "money":
      return `You are ${money} short.`;
    case "research-and-money":
      return `You need ${research} and ${money} more.`;
    case "building":
    case "quick":
    case "busy":
      return null;
  }
}

/** The parts the team can develop, and the ones under way. */
export function PartsPanel({
  save,
  onDevelop,
}: {
  save: SaveGame;
  onDevelop: (part: CarPart, rushed: boolean) => void;
}) {
  const most = mostParts(save);
  const isBusy = save.partBuilds.length >= most;
  const { skill, name } = save.technicalDirector;
  return (
    <section className={styles.facility} aria-label="Car parts">
      <p className={styles.help}>
        {most === 1
          ? `The workshop develops one part at a time, or ${WORKSHOP.projects.most} from level ${WORKSHOP.projects.level}.`
          : `The workshop develops ${most} parts at a time.`}{" "}
        A part can fail, and then the money is gone. {name}, with a skill of{" "}
        {skill}, decides how big the gains and the risks are, and learns from
        every part. Rushing a part has it ready sooner, but it costs more, fails
        more often and tires the workshop.
      </p>
      <ol>
        {CAR_PARTS.map(({ id, name: part, text, raises }) => {
          const build = save.partBuilds.find((b) => b.part === id);
          const plan = planPart(save, id);
          const block = partBlock(save, id);
          const why = block && reason(block, save, plan);
          const rush =
            !build && canRush(save, id) ? planPart(save, id, true) : null;
          const rushBlock = rush && partBlock(save, id, true);
          const { made, failures } = save.parts[id];
          const { gain, risk } = build ?? plan;
          const history = [
            made > 0 && `Improved ${made === 1 ? "once" : `${made} times`}`,
            failures > 0 && "The last try failed",
          ].filter(Boolean);
          return (
            <li
              key={id}
              data-state={build ? "building" : isBusy ? "later" : undefined}
            >
              <div className={styles.levelHead}>
                <strong>{part}</strong>
                <span>
                  {build
                    ? `Ready in ${races(build.racesLeft)}`
                    : `${plan.research} research, ${formatMoney(plan.cost)}`}
                </span>
              </div>
              <div className={styles.program}>
                <ChanceRing chance={1 - risk} />
                <div>
                  <p className={styles.partPlan}>
                    {points(gain)} {RATING[raises]},{" "}
                    {Math.round((1 - risk) * 100)}% chance to work
                    {!build && `, takes ${races(plan.races)}`}
                    {build?.rushed && ", rushed"}
                  </p>
                  <p>
                    {text}
                    {history.length > 0 && ` ${history.join(". ")}.`}
                    {why && <strong> {why}</strong>}
                  </p>
                </div>
                {!build && !isBusy && (
                  <button
                    type="button"
                    aria-label={`Develop ${part.toLowerCase()}`}
                    disabled={block !== null}
                    onClick={() => onDevelop(id, false)}
                  >
                    Develop
                  </button>
                )}
              </div>
              {rush && !isBusy && (
                <div className={styles.program}>
                  <p>
                    Rushed: {races(rush.races)}, {formatMoney(rush.cost)},{" "}
                    {Math.round((1 - rush.risk) * 100)}% chance to work
                  </p>
                  <button
                    type="button"
                    aria-label={`Rush ${part.toLowerCase()}`}
                    disabled={rushBlock !== null}
                    onClick={() => onDevelop(id, true)}
                  >
                    Rush
                  </button>
                </div>
              )}
              {build && (
                <span className={styles.progress} aria-hidden>
                  {Array.from({ length: build.races }, (_, n) => (
                    <span
                      key={n}
                      data-on={n < build.races - build.racesLeft || undefined}
                    />
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
