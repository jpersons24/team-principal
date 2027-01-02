import { useState } from "react";
import { CURRENT_SPONSOR, FORM, SECONDARY_UNLOCKS } from "@/data/sponsors";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import { moodFor } from "@/game/mood";
import {
  appeal,
  secondarySlots,
  targetMet,
  type SponsorTalks,
} from "@/game/sponsors";
import type { SaveGame, SponsorContract } from "@/sim/types";
import { SponsorMark } from "../ui/art";
import { Card, Meter, ProfileCard } from "../ui/pieces";
import styles from "../game.module.css";
import { OptionCard } from "../opening/option-card";
import { describeBonus, describeTarget, SponsorTerms } from "../opening/steps";
import { races } from "./facility-panel";

const percent = (share: number) => {
  const value = Math.round(share * 100);
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)}%`;
};

/** Why sponsors offer what they do. */
function Appeal({ save }: { save: SaveGame }) {
  const {
    places,
    races: count,
    form,
    reputation,
    harder,
    fasterCar,
    office,
    pay,
  } = appeal(save);
  const by = Math.abs(places).toFixed(1);
  const rows: [string, string][] = [
    [
      count < FORM.races ? "Results so far" : `Last ${FORM.races} races`,
      Math.abs(places) < 0.05
        ? "As good as your car, no change"
        : `${by} places ${places > 0 ? "better" : "worse"} than your car, ${percent(form)}`,
    ],
    [
      "Reputation",
      `${save.reputation} of 100, ${reputation === 0 ? "no change" : percent(reputation)}`,
    ],
  ];
  if (harder > 0) {
    rows.push(["Faster car", `Higher targets, ${percent(fasterCar)}`]);
  }
  if (office !== 0) {
    rows.push([
      "Office mood",
      `${moodFor(save.morale.office).word}, ${percent(office)}`,
    ]);
  }
  rows.push(["Pay from new sponsors", percent(pay - 1)]);
  return (
    <div className={styles.rows}>
      <Card title="What sponsors think of you">
        <dl className={styles.summary}>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}

function Contract({ contract }: { contract: SponsorContract }) {
  const { renewalCondition, targetHits, racesLeft, next, slot } = contract;
  const rows: [string, string][] = [
    ["Pays", `${formatMoney(contract.payPerRace)} a race`],
    ["Bonus", describeBonus(contract.bonus)],
    ["Races left", `${racesLeft} of ${contract.lengthInRaces}`],
    [
      "Target",
      `${describeTarget(renewalCondition)} (${
        targetMet(contract)
          ? "met"
          : `${targetHits} of ${renewalCondition.times} so far`
      })`,
    ],
  ];
  if (next) {
    rows.push([
      "Signed next",
      `${next.sponsor}, ${formatMoney(next.payPerRace)} a race for ${races(next.lengthInRaces)}`,
    ]);
  }
  return (
    <div className={styles.rows}>
      <ProfileCard
        art={<SponsorMark name={contract.sponsor} />}
        title={contract.sponsor}
        role={slot === "primary" ? "Primary sponsor" : "Secondary sponsor"}
      >
        <Meter share={1 - racesLeft / contract.lengthInRaces} />
        <dl className={styles.summary}>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </ProfileCard>
    </div>
  );
}

/** What happens if the player signs nobody. */
function waiting({ current }: SponsorTalks): string {
  if (!current) {
    return "The place stays empty until you sign someone. New offers come after every race.";
  }
  const { sponsor, racesLeft } = current;
  const better = Math.round((CURRENT_SPONSOR.met - 1) * 100);
  return targetMet(current)
    ? `${sponsor} has ${races(racesLeft)} left. You met their target, so they offer ${better}% more. If you sign nobody, they renew at today’s pay, without a signing fee.`
    : `${sponsor} has ${races(racesLeft)} left. You have not met their target yet, so they offer less. If you still miss it and sign nobody, they leave.`;
}

function Talks({
  talks,
  onSign,
}: {
  talks: SponsorTalks;
  onSign: (talksId: string, offerId: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const { id, slot, current, offers } = talks;
  const offer = offers.find((o) => o.id === picked);
  return (
    <section aria-label={`Offers for a ${slot} sponsor`}>
      <fieldset className={styles.options}>
        <legend>
          {current ? `After ${current.sponsor}` : `New ${slot} sponsor`}
        </legend>
        <p className={styles.help}>{waiting(talks)}</p>
        {offers.map(({ id: name, style, contract }) => (
          <OptionCard
            key={name}
            group={`talks-${id}`}
            art={<SponsorMark name={name} />}
            title={name}
            tag={style}
            price={formatMoney(contract.payPerRace)}
            priceNote="per race"
            checked={picked === name}
            shortBy={0}
            onSelect={() => setPicked(name)}
          >
            <SponsorTerms contract={contract} />
          </OptionCard>
        ))}
      </fieldset>
      <div className={styles.signing}>
        <button
          type="button"
          className={styles.primary}
          disabled={!offer}
          onClick={() => offer && onSign(id, offer.id)}
        >
          {offer ? `Sign ${offer.id}` : "Pick an offer"}
        </button>
        {offer && (
          <p className={styles.help} role="status">
            You get {formatMoney(offer.contract.signingFee)} now, and the
            contract starts{" "}
            {current
              ? `in ${races(current.racesLeft)}, after ${current.sponsor}’s`
              : "at the next race"}
            . You cannot change this later.
          </p>
        )}
      </div>
    </section>
  );
}

/** Contracts, offers, and what decides how good the offers are. */
export function SponsorPanel({
  save,
  talks,
  onSign,
}: {
  save: SaveGame;
  talks: SponsorTalks[];
  onSign: (talksId: string, offerId: string) => void;
}) {
  const opensAfter = SECONDARY_UNLOCKS[secondarySlots(save.racesCompleted)];
  const isOver = save.racesCompleted >= CALENDAR_2026.length;
  return (
    <>
      {save.sponsors.map((contract) => (
        <Contract key={contract.sponsor} contract={contract} />
      ))}
      {save.sponsors.length === 0 && (
        <p className={styles.help}>
          {isOver
            ? "Every contract ended with the season."
            : "Nobody sponsors you right now, so prize money is your only income."}
        </p>
      )}
      {talks.map((t) => (
        // A new set of offers starts with nothing picked.
        <Talks
          key={`${t.id}-${save.racesCompleted}-${save.sponsors.length}`}
          talks={t}
          onSign={onSign}
        />
      ))}
      {opensAfter && !isOver && (
        <p className={styles.help}>
          {save.racesCompleted >= SECONDARY_UNLOCKS[0]
            ? "Room for another secondary sponsor"
            : "Room for a secondary sponsor"}{" "}
          opens after race {opensAfter}. They pay less, for shorter contracts.
        </p>
      )}
      {!isOver && <Appeal save={save} />}
    </>
  );
}

/** On the campus: offers that are waiting, and the way to them. */
export function SponsorNews({
  talks,
  onOpen,
}: {
  talks: SponsorTalks[];
  onOpen: () => void;
}) {
  if (talks.length === 0) return null;
  return (
    <section>
      <h3>Sponsor Offers Waiting</h3>
      {talks.map(({ id, slot, current }) => (
        <p key={id}>
          {current
            ? `${current.sponsor}: ${races(current.racesLeft)} left`
            : `Room for a ${slot} sponsor`}
        </p>
      ))}
      <a href="#hq" className={styles.textLink} onClick={onOpen}>
        See the offers
      </a>
    </section>
  );
}
