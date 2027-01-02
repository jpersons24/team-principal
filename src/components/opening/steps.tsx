import { DRIVER_TYPES, NUMBER_ONE_DISCOUNT } from "@/data/economy";
import { formatMoney } from "@/game/money";
import { overall } from "@/game/driver-form";
import { releaseFee } from "@/game/winter";
import type { DriverOffer, Offers } from "@/game/offers";
import {
  driverCost,
  dropDriver,
  signDriver,
  startingAero,
  type Seat,
} from "@/game/opening";
import type {
  DriverRatings,
  Choices,
  SponsorContract,
  SponsorTarget,
  EngineSupplier,
} from "@/sim/types";
import { EngineArt, Helmet, Portrait, SponsorMark } from "../ui/art";
import styles from "../game.module.css";
import { Facts, OptionCard, Ratings } from "./option-card";

export interface StepProps {
  choices: Choices;
  offers: Offers;
  /** The season to come. */
  season: number;
  /** How far over budget a change would go, or 0. */
  shortBy: (change: Partial<Choices>) => number;
  onChoose: (change: Partial<Choices>) => void;
  /** What the team has now. Left out before the first season. */
  now?: {
    engine: EngineSupplier;
    director: string;
    /** Next season's aero, with a director of this skill. */
    aero: (skill: number) => number;
  };
}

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

export function SponsorStep({ choices, offers, shortBy, onChoose }: StepProps) {
  return (
    <fieldset className={styles.options}>
      <legend>Primary sponsor</legend>
      {offers.sponsors.map(({ id, style, contract }) => (
        <OptionCard
          key={id}
          group="sponsor"
          art={<SponsorMark name={id} />}
          title={id}
          tag={style}
          price={formatMoney(contract.payPerRace)}
          priceNote="per race"
          checked={choices.sponsor === id}
          shortBy={shortBy({ sponsor: id })}
          onSelect={() => onChoose({ sponsor: id })}
        >
          <SponsorTerms contract={contract} />
        </OptionCard>
      ))}
    </fieldset>
  );
}

export function EngineStep({
  choices,
  offers,
  shortBy,
  onChoose,
  now,
}: StepProps) {
  return (
    <fieldset className={styles.options}>
      <legend>Engine supplier</legend>
      {offers.engines.map((offer) => (
        <OptionCard
          key={offer.supplier}
          group="engine"
          art={<EngineArt supplier={offer.supplier} />}
          title={offer.supplier}
          tag={now?.engine === offer.supplier ? "Your supplier" : undefined}
          price={formatMoney(offer.cost)}
          priceNote="for the season"
          checked={choices.engine === offer.supplier}
          shortBy={shortBy({ engine: offer.supplier })}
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

export function DirectorStep({
  choices,
  offers,
  shortBy,
  onChoose,
  now,
}: StepProps) {
  return (
    <fieldset className={styles.options}>
      <legend>Technical director</legend>
      {offers.directors.map((person) => (
        <OptionCard
          key={person.name}
          group="director"
          art={<Portrait name={person.name} />}
          title={person.name}
          tag={now?.director === person.name ? "Your director" : undefined}
          price={formatMoney(person.salary)}
          priceNote="for the season"
          checked={choices.director === person.name}
          shortBy={shortBy({ director: person.name })}
          onSelect={() => onChoose({ director: person.name })}
        >
          <span className={styles.note}>{person.temperament}</span>
          <Ratings
            items={[
              ["Skill", person.skill],
              [
                now ? "Next car’s aero" : "First car’s aero",
                now ? now.aero(person.skill) : startingAero(person.skill),
              ],
            ]}
          />
        </OptionCard>
      ))}
    </fieldset>
  );
}

function DriverOption({
  choices,
  season,
  shortBy,
  onChoose,
  offer,
}: StepProps & { offer: DriverOffer }) {
  const { driver } = offer;
  const type = DRIVER_TYPES[offer.type];
  const seat = choices.drivers.indexOf(driver.id);
  const signed = seat >= 0;
  const cost = driverCost(offer, signed && choices.numberOne === seat);
  const change = signed
    ? dropDriver(choices, driver.id)
    : signDriver(choices, driver.id);
  return (
    <OptionCard
      group="driver"
      art={<Helmet id={driver.id} />}
      many
      title={driver.name}
      tag={offer.current ? "Your driver" : type.label}
      price={formatMoney(Math.abs(cost))}
      priceNote={cost < 0 ? "paid to you" : "for the season"}
      checked={signed}
      full={change === null}
      shortBy={change ? shortBy(change) : 0}
      onSelect={() => change && onChoose(change)}
    >
      <span className={styles.note}>
        {offer.current === "under-contract"
          ? `Under contract. Letting them go costs ${formatMoney(releaseFee(offer))}.`
          : offer.current
            ? "Their contract has ended. This is what they ask to stay."
            : `${type.strength}. ${type.drawback}.`}
      </span>
      <Ratings items={ratingList(driver.ratings)} />
      <Facts
        items={[
          ["Overall", String(Math.round(overall(driver.ratings)))],
          ["Potential", offer.potential.join("–")],
          ["Age", String(season - driver.birthYear)],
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
  const { choices, offers, shortBy, onChoose } = props;
  const name = (seat: Seat) =>
    offers.drivers.find((o) => o.driver.id === choices.drivers[seat])?.driver
      .name;
  const signed = choices.drivers.filter((id) => id !== null).length;
  const statuses: { value: Choices["numberOne"]; label?: string }[] = [
    { value: null, label: "Equal" },
    { value: 0, label: name(0) },
    { value: 1, label: name(1) },
  ];
  return (
    <>
      <fieldset className={styles.options}>
        <legend>Drivers</legend>
        <p className={styles.seats} role="status">
          {signed === 2
            ? "Both seats are taken. Untick a driver to sign someone else."
            : `${signed} of 2 signed. Pick any two.`}
        </p>
        {offers.drivers.map((offer) => (
          <DriverOption key={offer.driver.id} {...props} offer={offer} />
        ))}
      </fieldset>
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
                checked={choices.numberOne === value}
                disabled={
                  label === undefined ||
                  (choices.numberOne !== value &&
                    shortBy({ numberOne: value }) > 0)
                }
                onChange={() => onChoose({ numberOne: value })}
              />
              <span>{label ?? `Driver ${value! + 1}`}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
