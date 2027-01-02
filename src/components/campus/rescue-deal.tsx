import { useMemo } from "react";
import { RESCUE } from "@/data/rescue";
import { overall as exact } from "@/game/driver-form";
import { formatMoney } from "@/game/money";
import { rescueMoney, rescueOffers } from "@/game/rescue";
import { racesToGo } from "@/game/settle";
import type { DriverRatings, Rescue, RescueTerms, SaveGame } from "@/sim/types";
import { describeTarget } from "../opening/steps";
import { Portrait } from "../ui/art";
import { Card, ProfileCard } from "../ui/pieces";
import { races } from "./facility-panel";
import styles from "./team.module.css";

const overall = (ratings: DriverRatings) => Math.round(exact(ratings));

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** What an investor wants besides their money back. */
function strings(save: SaveGame, terms: RescueTerms): string {
  const driver = (id: string) => save.drivers.find((d) => d.id === id)!;
  switch (terms.kind) {
    case "share":
      return `They keep ${percent(terms.share)} of your prize money until they are paid back.`;
    case "target":
      return `They want results: ${describeTarget(terms.target).toLowerCase()} before the season ends. If you miss that and still owe them money, you owe ${percent(RESCUE.penalty)} more.`;
    case "driver": {
      const { name, ratings } = driver(terms.driverId);
      const old = driver(terms.instead);
      return `Their friend ${name} (overall ${overall(ratings)}) gets the seat of ${old.name} (overall ${overall(old.ratings)}) for the rest of the season.`;
    }
  }
}

const TITLES: Record<RescueTerms["kind"], string> = {
  share: "A share of the prize money",
  target: "Results, and soon",
  driver: "A seat for a friend",
};

/** The ground behind each investor, so that the deals look apart. */
const TONES: Record<RescueTerms["kind"], string> = {
  share: "#2f5d50",
  target: "#6b3a2a",
  driver: "#3f3f72",
};

/** Three ways on for a team without money. One has to be taken to race. */
export function RescueDeal({
  save,
  onAccept,
}: {
  save: SaveGame;
  onAccept: (kind: RescueTerms["kind"]) => void;
}) {
  const offers = useMemo(() => rescueOffers(save), [save]);
  return (
    <section className={styles.stack} aria-label="Rescue deal">
      <Card title="Your team is out of money" tone="alert">
        <p>
          You are {formatMoney(-save.balance)} in debt with{" "}
          {races(racesToGo(save))} to go, and nobody will let you race like
          this. Three investors would step in. Take one deal to carry on.
        </p>
        <p className={styles.note}>
          Each one pays {formatMoney(rescueMoney(save))} now, and later the
          bills you cannot pay. They get it back with {percent(RESCUE.interest)}{" "}
          on top: after each race, everything you have above{" "}
          {formatMoney(RESCUE.float)} goes to them, and the rest comes out of
          your championship payout.
        </p>
      </Card>
      {offers.map(({ investor, terms }) => (
        <ProfileCard
          key={terms.kind}
          art={<Portrait name={investor} />}
          tone={TONES[terms.kind]}
          title={investor}
          role={TITLES[terms.kind]}
        >
          <p>{strings(save, terms)}</p>
          <button
            type="button"
            className={styles.deal}
            aria-label={`Take the deal from ${investor}`}
            onClick={() => onAccept(terms.kind)}
          >
            Take this deal
          </button>
        </ProfileCard>
      ))}
    </section>
  );
}

/** What is still owed, and how the strings attached are going. */
export function RescueStatus({
  save,
  rescue,
}: {
  save: SaveGame;
  rescue: Rescue;
}) {
  const { investor, terms, owed, hits, missed } = rescue;
  const isOver = racesToGo(save) === 0;
  return (
    <div className={styles.stack}>
      <Card
        title={`Racing on money from ${investor}`}
        aside={`${formatMoney(owed)} owed`}
        tone="warning"
      >
        {!isOver && (
          <p className={styles.note}>
            Everything above {formatMoney(RESCUE.float)} goes to them after each
            race. {terms.kind !== "driver" && strings(save, terms)}
          </p>
        )}
        {isOver && (
          <p className={styles.note}>
            It comes out of your championship payout.
          </p>
        )}
        {terms.kind === "target" && (
          <p>
            {missed
              ? `You missed the target, so you owe ${percent(RESCUE.penalty)} more.`
              : `${hits} of ${terms.target.times} so far.`}
          </p>
        )}
      </Card>
    </div>
  );
}
