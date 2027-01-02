"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import type { Rating } from "@/sim/types";
import styles from "../game.module.css";
import { DriverRoom } from "../simulator/driver-room";
import { BUILDINGS, buildingById, type BuildingId } from "./buildings";
import { CampusView } from "../campus-3d/campus-view";
import { Backdrop, type Sky } from "./backdrop";
import { DockIcon } from "./dock-icon";
import { RoomView } from "./rooms";
import { useBuilding } from "./use-building";

export interface DockItem {
  building: BuildingId;
  title: string;
  detail: string;
  /** Leave out when there is nothing to tick off. */
  done?: boolean;
}

/** One tick for each race still to come, lit while there is money for it. */
function SeasonMeter({ funded, races }: { funded: number; races: number }) {
  return (
    <span className={styles.meter} aria-hidden>
      {Array.from({ length: races }, (_, i) => (
        <span key={i} data-on={i < funded || undefined} />
      ))}
    </span>
  );
}

/** The frame around the whole game: money, then the dock, then the campus. */
export function CampusLayout({
  teamName,
  balance,
  racesFunded,
  racesToGo = CALENDAR_2026.length,
  research,
  building,
  dockLabel,
  items,
  mapTitle,
  mapText,
  mapArt,
  mapExtra,
  sky,
  levels,
  moods,
  trackId = CALENDAR_2026[0].id,
  corner,
  renderBuilding,
}: {
  teamName: string;
  balance: number;
  racesFunded: number;
  racesToGo?: number;
  /** Points to spend. Left out before the season. */
  research?: number;
  /** Where an upgrade is under way. */
  building?: BuildingId[];
  dockLabel: string;
  items: DockItem[];
  mapTitle: string;
  mapText?: string;
  /** A picture over the title. */
  mapArt?: ReactNode;
  mapExtra?: ReactNode;
  sky: Sky;
  /** How far each building has been built up. */
  levels?: Partial<Record<BuildingId, number>>;
  /** How the people in each building feel. */
  moods?: Partial<Record<BuildingId, Rating[]>>;
  /** The next circuit, which the drivers practice in the simulator. */
  trackId?: string;
  /** Something rarely needed, kept out of the way at the bottom left. */
  corner?: ReactNode;
  renderBuilding: (id: BuildingId) => {
    title: string;
    text: string;
    body: ReactNode;
  };
}) {
  const current = useBuilding();
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(current);

  // Moving to another place is like loading a page: start at its heading.
  useEffect(() => {
    if (previous.current === current) return;
    previous.current = current;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [current]);

  const status = Object.fromEntries(
    items.flatMap(({ building, done }) =>
      done === undefined ? [] : [[building, done ? "done" : "todo"]],
    ),
  );
  const place = current && renderBuilding(current);

  return (
    <div className={styles.shell} data-inside={current !== null || undefined}>
      <Backdrop sky={sky} />
      <header className={styles.bar}>
        <h1>{teamName}</h1>
        <dl aria-live="polite">
          <div>
            <dt>Balance</dt>
            <dd key={balance}>{formatMoney(balance)}</dd>
          </div>
          {research !== undefined && (
            <div>
              <dt>Research</dt>
              <dd key={research}>{research}</dd>
            </div>
          )}
          {racesToGo > 0 && (
            <div data-low={racesFunded < Math.min(10, racesToGo) || undefined}>
              <dt>Money lasts</dt>
              <dd>
                {racesFunded} of {racesToGo} races
                <SeasonMeter funded={racesFunded} races={racesToGo} />
              </dd>
            </div>
          )}
        </dl>
      </header>

      <nav className={styles.dock} aria-label={dockLabel}>
        <ul>
          {items.map(({ building, title, detail, done }) => (
            <li key={building}>
              <a
                href={`#${building}`}
                aria-current={building === current ? "page" : undefined}
                data-done={done}
              >
                <span className={styles.dockIcon}>
                  <DockIcon id={building} />
                </span>
                <span className={styles.dockShort}>
                  {buildingById(building).short}
                </span>
                <span className={styles.dockTitle}>{title}</span>
                <span className={styles.dockDetail}>{detail}</span>
                {done && <span className={styles.hidden}>Done</span>}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* Zoomed in, the map gives way to the room; the dock does the moving. */}
      <div className={styles.stage} inert={current !== null}>
        <CampusView
          sky={sky}
          status={status}
          building={building}
          focus={current}
          levels={levels}
          teamName={teamName}
        />
      </div>
      {current && (
        <div key={`${current}-room`} className={styles.inside}>
          {current === "drivers" ? (
            <DriverRoom trackId={trackId} moods={moods?.drivers} />
          ) : (
            <RoomView id={current} moods={moods?.[current]} />
          )}
        </div>
      )}

      {current && place ? (
        <main key={current} className={styles.panel}>
          <div className={styles.panelTop}>
            <a
              href="#campus"
              className={styles.back}
              aria-label="Back to campus"
            >
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M11 4L3 12L11 20M4 12H21" />
              </svg>
            </a>
            <p className={styles.place}>{buildingById(current).name}</p>
          </div>
          <h2 ref={heading} tabIndex={-1}>
            {place.title}
          </h2>
          <p className={styles.help}>{place.text}</p>
          {place.body}
        </main>
      ) : (
        <main className={styles.intro}>
          {mapArt}
          <h2 ref={heading} tabIndex={-1}>
            {mapTitle}
          </h2>
          {mapText && <p className={styles.help}>{mapText}</p>}
          {mapExtra}
        </main>
      )}
      {!current && corner && <div className={styles.corner}>{corner}</div>}
    </div>
  );
}

/** Every building with what it is for, once the checklist is out of the way. */
export const DEPARTMENTS: DockItem[] = BUILDINGS.map(
  ({ id, name, purpose }) => ({ building: id, title: name, detail: purpose }),
);
