import { useState } from "react";
import { CREW_TRAINING, MOST_SKILL, STAFF_ROLES, TRAITS } from "@/data/staff";
import { costPerRace, practicedCrew, trainedEngineer } from "@/game/facilities";
import { formatMoney } from "@/game/money";
import { racesFunded } from "@/game/opening";
import {
  bondBonus,
  bondIn,
  candidates,
  crewTrainingBlock,
  crewTrainingCost,
  hireBlock,
  marketRaces,
  seatOf,
  skillOf,
  wageBill,
  type Candidate,
  type CrewTrainingBlock,
} from "@/game/staff";
import { racesToGo } from "@/game/settle";
import type { SaveGame, StaffRole } from "@/sim/types";
import { signed as signedMoney } from "../money-lines";
import { signed } from "../rating-changes";
import { Helmet, Portrait } from "../ui/art";
import { ArtTile, Card, Figures, Meter, ProfileCard } from "../ui/pieces";
import { races } from "./facility-panel";
import styles from "./team.module.css";

/** The skill someone has on race day, with the help they get. */
function raceDaySkill(save: SaveGame, role: StaffRole): number {
  const skill = skillOf(save, role);
  if (role === "pit-crew") {
    return practicedCrew(skill, save.facilities.practice);
  }
  const seat = seatOf(role);
  if (seat === null) return skill;
  const known = Math.min(99, skill + bondBonus(bondIn(save, seat)));
  return trainedEngineer(known, save.facilities.simulator);
}

/** How well an engineer knows the driver in their car. */
function BondLine({ save, seat }: { save: SaveGame; seat: 0 | 1 }) {
  const team = save.teams.find((t) => t.id === save.playerTeamId)!;
  const driver = save.drivers.find((d) => d.id === team.driverIds[seat])!;
  const bond = bondIn(save, seat);
  const bonus = bondBonus(bond);
  return (
    <div className={styles.bond}>
      <Helmet id={driver.id} />
      <p className={styles.note}>
        <strong>
          Works with {driver.name}, bond {Math.round(bond)} of 100.
        </strong>{" "}
        {bonus > 0
          ? `Knowing each other adds ${bonus} to their skill.`
          : "They are still getting to know each other."}
      </p>
      <Meter share={bond / 100} />
    </div>
  );
}

function CandidateRow({
  save,
  role,
  person,
  onHire,
}: {
  save: SaveGame;
  role: StaffRole;
  person: Candidate;
  onHire: () => void;
}) {
  const { name, skill, wage, trait, signingFee } = person;
  const toGo = racesToGo(save);
  const more = skill - skillOf(save, role);
  const block = hireBlock(save, signingFee);
  const lasts = racesFunded(
    save.balance - signingFee,
    save.sponsors,
    toGo,
    costPerRace(save) + wage - save.people[role].wage,
  );
  return (
    <li>
      <ArtTile>
        <Portrait name={name} headset />
      </ArtTile>
      <div>
        <strong>{name}</strong>
        <p>
          Skill {skill} ({more === 0 ? "the same" : signed(more)}),{" "}
          {formatMoney(wage)} a race (
          {signedMoney(wage - save.people[role].wage)})
        </p>
        <p className={styles.note}>
          <strong>{TRAITS[trait].label}.</strong> {TRAITS[trait].text}
        </p>
        <p className={styles.note}>
          Signing fee {formatMoney(signingFee)}
          {block === "money"
            ? `, ${formatMoney(signingFee - save.balance)} more than you have.`
            : `. Your money would then last ${lasts} of the ${races(toGo)} left.`}
        </p>
      </div>
      <button
        type="button"
        className={styles.action}
        aria-label={`Hire ${name}`}
        disabled={block !== null}
        onClick={onHire}
      >
        Hire
      </button>
    </li>
  );
}

/** Someone on the team, what they bring, and who could take their place. */
function Person({
  save,
  role,
  onHire,
}: {
  save: SaveGame;
  role: StaffRole;
  onHire: (role: StaffRole, name: string) => void;
}) {
  const [looking, setLooking] = useState(false);
  const { name, wage, trait, experience } = save.people[role];
  const skill = skillOf(save, role);
  const raceDay = raceDaySkill(save, role);
  const seat = seatOf(role);
  const isCrew = role === "pit-crew";
  return (
    <ProfileCard
      art={<Portrait name={name} headset />}
      title={name}
      role={STAFF_ROLES[role].name}
      score={skill}
      scoreLabel="Skill"
    >
      <p className={styles.note}>{STAFF_ROLES[role].brings}</p>
      <Figures
        items={[
          { label: "Wage a race", value: formatMoney(wage) },
          { label: "Skill on race day", value: raceDay },
          ...(skill < MOST_SKILL
            ? [
                {
                  label: `On the way to ${skill + 1}`,
                  value: `${Math.round(experience * 100)}%`,
                },
              ]
            : []),
        ]}
      />
      <p className={styles.note}>
        <strong>{TRAITS[trait].label}.</strong> {TRAITS[trait].text}
      </p>
      {seat !== null && <BondLine save={save} seat={seat} />}
      {racesToGo(save) > 0 && (
        <div>
          <button
            type="button"
            className={styles.action}
            aria-expanded={looking}
            aria-label={`${looking ? "Hide" : "See"} candidates for ${STAFF_ROLES[role].name.toLowerCase()}`}
            onClick={() => setLooking(!looking)}
          >
            {looking ? "Hide candidates" : "See who wants the job"}
          </button>
        </div>
      )}
      {looking && (
        <>
          <p className={styles.note}>
            {isCrew
              ? "A new crew takes over at once, with a fresh mood."
              : `${name} would leave at once, and the race team would be sad to see them go.`}{" "}
            Other people apply in {races(marketRaces(save))}.
          </p>
          <ul
            className={styles.list}
            aria-label={`Candidates for ${STAFF_ROLES[role].name.toLowerCase()}`}
          >
            {candidates(save, role)
              .toReversed()
              .map((person) => (
                <CandidateRow
                  key={person.name}
                  save={save}
                  role={role}
                  person={person}
                  onHire={() => {
                    onHire(role, person.name);
                    setLooking(false);
                  }}
                />
              ))}
          </ul>
        </>
      )}
    </ProfileCard>
  );
}

/** The people in some of the jobs. */
export function StaffPanel({
  save,
  roles,
  onHire,
}: {
  save: SaveGame;
  roles: StaffRole[];
  onHire: (role: StaffRole, name: string) => void;
}) {
  return (
    <div className={styles.stack}>
      {roles.length > 1 && (
        <p className={styles.note}>
          The race team and the pit crew earn{" "}
          <strong>{formatMoney(wageBill(save))}</strong> a race together. In the
          winter, people who got better ask for more.
        </p>
      )}
      {roles.map((role) => (
        <Person key={role} save={save} role={role} onHire={onHire} />
      ))}
    </div>
  );
}

function trainingReason(block: CrewTrainingBlock, save: SaveGame): string {
  switch (block) {
    case "training":
      return `Under way, done in ${races(save.crewTraining)}.`;
    case "best":
      return "They cannot get any better.";
    case "season-over":
      return "There is no time left for it this season.";
    case "money":
      return `You are ${formatMoney(crewTrainingCost() - save.balance)} short.`;
  }
}

/** Extra practice for the pit crew, paid with money and their mood. */
export function CrewTraining({
  save,
  onTrain,
}: {
  save: SaveGame;
  onTrain: () => void;
}) {
  const block = crewTrainingBlock(save);
  return (
    <div className={styles.stack}>
      <Card
        title="Extra pit stop practice"
        aside={formatMoney(crewTrainingCost())}
      >
        <p className={styles.note}>
          {signed(CREW_TRAINING.skill)} skill after {races(CREW_TRAINING.races)}
          . The long evenings cost {-CREW_TRAINING.mood} points of mood after
          each race.
        </p>
        <p role="status">{block && trainingReason(block, save)}</p>
        {block !== "training" && (
          <button
            type="button"
            className={styles.action}
            disabled={block !== null}
            onClick={onTrain}
          >
            Start extra practice
          </button>
        )}
      </Card>
    </div>
  );
}
