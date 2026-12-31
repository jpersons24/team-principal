import { DRIVER_TYPES, NUMBER_ONE_DISCOUNT } from "@/data/economy";
import { formatMoney } from "@/game/money";
import type { DriverOffer, Offers } from "@/game/offers";
import {
  driverCost,
  shortfall,
  startingAero,
  type Opening,
  type Seat,
} from "@/game/opening";
import type {
  DriverRatings,
  SponsorContract,
  SponsorTarget,
} from "@/sim/types";
import styles from "../game.module.css";
import { Facts, OptionCard, Ratings } from "./option-card";

export interface StepProps {
  opening: Opening;
  offers: Offers;
  onChoose: (change: Partial<Opening>) => void;
}

const SEASON = 2026;

export const ratingList = (r: DriverRatings): [string, number][] => [
  ["Pace", r.pace],
  ["Consistency", r.consistency],
  ["Tires", r.tireManagement],
  ["Wet", r.wetWeather],
  ["Racecraft", r.racecraft],
  ["Feedback", r.feedback],
];

export function describeTarget({ position, times }: SponsorTarget): string {
  const count = times === 1 ? "One" : String(times);
  if (position >= 24) return `${times} finishes, any place`;
  if (position === 10) {
    return times === 1 ? "One points finish" : `${times} points finishes`;
  }
  return `${count} top-${position} finish${times === 1 ? "" : "es"}`;
}

export const describeBonus = ({ amount, target }: SponsorContract["bonus"]) =>
  `${formatMoney(amount)} for a ${
    target.position === 10 ? "points" : `top-${target.position}`
  } finish`;

/** What a sponsor asks for, and pays on top. */
export function SponsorTerms({ contract }: { contract: SponsorContract }) {
  const { renewalCondition, lengthInRaces, signingFee, bonus } = contract;
  return (
    <Facts
      items={[
        ["Target", describeTarget(renewalCondition)],
        [
          "Length",
          `${lengthInRaces} ${lengthInRaces === 1 ? "race" : "races"}`,
        ],
        ["Signing fee", formatMoney(signingFee)],
        ["Bonus", describeBonus(bonus)],
      ]}
    />
  );
}

export function SponsorStep({ opening, offers, onChoose }: StepProps) {
  return (
    <fieldset className={styles.options}>
      <legend>Primary sponsor</legend>
      {offers.sponsors.map(({ id, style, contract }) => (
        <OptionCard
          key={id}
          group="sponsor"
          title={id}
          tag={style}
          price={formatMoney(contract.payPerRace)}
          priceNote="per race"
          checked={opening.sponsor === id}
          shortBy={shortfall(opening, { sponsor: id }, offers)}
          onSelect={() => onChoose({ sponsor: id })}
        >
          <SponsorTerms contract={contract} />
        </OptionCard>
      ))}
    </fieldset>
  );
}

export function EngineStep({ opening, offers, onChoose }: StepProps) {
  return (
    <fieldset className={styles.options}>
      <legend>Engine supplier</legend>
      {offers.engines.map((offer) => (
        <OptionCard
          key={offer.supplier}
          group="engine"
          title={offer.supplier}
          price={formatMoney(offer.cost)}
          priceNote="for the season"
          checked={opening.engine === offer.supplier}
          shortBy={shortfall(opening, { engine: offer.supplier }, offers)}
          onSelect={() => onChoose({ engine: offer.supplier })}
        >
          <span className={styles.note}>{offer.note}</span>
          <Ratings
            items={[
              ["Power", offer.engine],
              ["Reliability", offer.reliability],
            ]}
          />
        </OptionCard>
      ))}
    </fieldset>
  );
}

export function DirectorStep({ opening, offers, onChoose }: StepProps) {
  return (
    <fieldset className={styles.options}>
      <legend>Technical director</legend>
      {offers.directors.map((person) => (
        <OptionCard
          key={person.name}
          group="director"
          title={person.name}
          price={formatMoney(person.salary)}
          priceNote="for the season"
          checked={opening.director === person.name}
          shortBy={shortfall(opening, { director: person.name }, offers)}
          onSelect={() => onChoose({ director: person.name })}
        >
          <span className={styles.note}>{person.temperament}</span>
          <Ratings
            items={[
              ["Skill", person.skill],
              ["First car’s aero", startingAero(person.skill)],
            ]}
          />
        </OptionCard>
      ))}
    </fieldset>
  );
}

function DriverOption({
  opening,
  offers,
  onChoose,
  offer,
  seat,
}: StepProps & { offer: DriverOffer; seat: Seat }) {
  const { driver } = offer;
  const type = DRIVER_TYPES[offer.type];
  const cost = driverCost(offer, opening.numberOne === seat);
  const drivers: Opening["drivers"] = [...opening.drivers];
  drivers[seat] = driver.id;
  return (
    <OptionCard
      group={`driver-${seat}`}
      title={driver.name}
      tag={type.label}
      price={formatMoney(Math.abs(cost))}
      priceNote={cost < 0 ? "paid to you" : "for the season"}
      checked={opening.drivers[seat] === driver.id}
      shortBy={shortfall(opening, { drivers }, offers)}
      onSelect={() => onChoose({ drivers })}
    >
      <span className={styles.note}>
        {type.strength}. {type.drawback}.
      </span>
      <Ratings items={ratingList(driver.ratings)} />
      <Facts
        items={[
          ["Potential", offer.potential.join("–")],
          ["Age", String(SEASON - driver.birthYear)],
          [
            "Contract",
            offer.seasons === 1 ? "1 season" : `${offer.seasons} seasons`,
          ],
          ["Points bonus", formatMoney(offer.pointsBonus)],
        ]}
      />
    </OptionCard>
  );
}

export function DriverStep(props: StepProps) {
  const { opening, offers, onChoose } = props;
  const name = (seat: Seat) =>
    offers.drivers[seat].find((o) => o.driver.id === opening.drivers[seat])
      ?.driver.name ?? `Driver ${seat + 1}`;
  const statuses: { value: Opening["numberOne"]; label: string }[] = [
    { value: null, label: "Equal" },
    { value: 0, label: name(0) },
    { value: 1, label: name(1) },
  ];
  return (
    <>
      {([0, 1] as const).map((seat) => (
        <fieldset key={seat} className={styles.options}>
          <legend>Driver {seat + 1}</legend>
          {offers.drivers[seat].map((offer) => (
            <DriverOption
              key={offer.driver.id}
              {...props}
              offer={offer}
              seat={seat}
            />
          ))}
        </fieldset>
      ))}
      <fieldset className={styles.status}>
        <legend>Number one driver</legend>
        <p>
          A promised number one signs for {NUMBER_ONE_DISCOUNT * 100}% less, but
          their teammate starts the season less happy.
        </p>
        <div>
          {statuses.map(({ value, label }) => (
            <label key={String(value)}>
              <input
                type="radio"
                name="number-one"
                checked={opening.numberOne === value}
                disabled={
                  opening.numberOne !== value &&
                  shortfall(opening, { numberOne: value }, offers) > 0
                }
                onChange={() => onChoose({ numberOne: value })}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
