import { STAFF_ROLES } from "@/data/staff";
import { canAnswer, openMessage } from "@/game/events";
import type { EventEffects, InboxMessage, SaveGame } from "@/sim/types";
import { signed as signedMoney } from "../money-lines";
import { signed } from "../rating-changes";
import { Portrait } from "../ui/art";
import { ArtTile, ProfileCard } from "../ui/pieces";
import { races } from "./facility-panel";
import styles from "./team.module.css";

const MOODS = {
  pitCrew: "pit crew mood",
  raceTeam: "race team mood",
  development: "workshop mood",
  office: "office mood",
};

/** What an answer does, each with whether that is good news. */
function effectList(
  save: SaveGame,
  effects: EventEffects,
): [text: string, good: boolean][] {
  const list: [string, boolean][] = [];
  const add = (by: number | undefined, name: string) => {
    if (by) list.push([`${signed(by)} ${name}`, by > 0]);
  };
  const { money, staff, delay } = effects;
  if (money) list.push([signedMoney(money), money > 0]);
  add(effects.reputation, "reputation");
  add(effects.research, "research points");
  for (const [group, by] of Object.entries(effects.mood ?? {})) {
    add(by, MOODS[group as keyof typeof MOODS]);
  }
  for (const [id, by] of Object.entries(effects.drivers ?? {})) {
    const { name } = save.drivers.find((d) => d.id === id)!;
    add(by, `mood of ${name}`);
  }
  if (staff) {
    const job = STAFF_ROLES[staff.role].name.toLowerCase();
    if (staff.leaves) list.push([`Your ${job} leaves`, false]);
    add(staff.skill, `${job} skill`);
    if (staff.wage && staff.wage !== 1) {
      const more = Math.round((staff.wage - 1) * 100);
      list.push([`${signed(more)}% ${job} wage`, more < 0]);
    }
  }
  if (delay) list.push([`Parts under way take ${races(delay)} longer`, false]);
  return list;
}

function Effects({ save, effects }: { save: SaveGame; effects: EventEffects }) {
  const list = effectList(save, effects);
  return (
    <ul className={styles.effects}>
      {list.length === 0 && <li>Nothing changes</li>}
      {list.map(([text, good]) => (
        <li key={text} data-good={good}>
          {text}
        </li>
      ))}
    </ul>
  );
}

/** A message that waits for an answer, with every choice. */
function Open({
  save,
  message,
  onAnswer,
}: {
  save: SaveGame;
  message: InboxMessage;
  onAnswer: (choice: number) => void;
}) {
  return (
    <ProfileCard
      art={<Portrait name={message.from} />}
      tone="#8a3a1c"
      title={message.title}
      role={message.from}
    >
      <p>{message.text}</p>
      <ul className={styles.list} aria-label="Your answers">
        {message.choices.map(({ label, effects, risk }, i) => {
          const possible = canAnswer(save, i);
          return (
            <li key={label}>
              <div>
                <strong>{label}</strong>
                <Effects save={save} effects={effects} />
                {risk && (
                  <p className={styles.note}>
                    {Math.round(risk.chance * 100)}% chance that it goes wrong.
                  </p>
                )}
                {!possible && (
                  <p className={styles.note}>You do not have the money.</p>
                )}
              </div>
              <button
                type="button"
                className={styles.action}
                aria-label={`Choose: ${label}`}
                disabled={!possible}
                onClick={() => onAnswer(i)}
              >
                Choose
              </button>
            </li>
          );
        })}
      </ul>
      <p className={styles.note}>
        Without an answer before the next race, it will be “
        {message.choices.at(-1)!.label}”.
      </p>
    </ProfileCard>
  );
}

function Answered({
  save,
  message,
}: {
  save: SaveGame;
  message: InboxMessage;
}) {
  const { choice, effects, result } = message.answer!;
  const { label } = message.choices[choice];
  return (
    <ProfileCard
      art={<Portrait name={message.from} />}
      title={message.title}
      role={message.from}
    >
      <p className={styles.note}>
        <strong>{label}.</strong>{" "}
        {message.ignored && "You did not answer in time. "}
        {result}
      </p>
      <Effects save={save} effects={effects} />
    </ProfileCard>
  );
}

/** What happened between the races, newest first. */
export function Inbox({
  save,
  onAnswer,
}: {
  save: SaveGame;
  onAnswer: (choice: number) => void;
}) {
  if (save.inbox.length === 0) {
    return (
      <p className={styles.note}>
        Nothing yet. After a race, people may have something to tell you.
      </p>
    );
  }
  return (
    <div className={styles.stack} aria-live="polite">
      {save.inbox.map((message) =>
        message.answer ? (
          <Answered
            key={`${message.season}-${message.round}`}
            save={save}
            message={message}
          />
        ) : (
          <Open
            key={`${message.season}-${message.round}`}
            save={save}
            message={message}
            onAnswer={onAnswer}
          />
        ),
      )}
    </div>
  );
}

/** On the campus: a message that waits for an answer. */
export function InboxNews({
  save,
  onOpen,
}: {
  save: SaveGame;
  onOpen: () => void;
}) {
  const message = openMessage(save);
  if (!message) return null;
  return (
    <section className={styles.news}>
      <ArtTile tone="#8a3a1c">
        <Portrait name={message.from} />
      </ArtTile>
      <div>
        <h3>Message From {message.from}</h3>
        <p>{message.title}</p>
        <a href="#hq" className={styles.link} onClick={onOpen}>
          Read it and answer
        </a>
      </div>
    </section>
  );
}
