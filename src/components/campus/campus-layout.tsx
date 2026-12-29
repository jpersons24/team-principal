"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CALENDAR_2026 } from "@/data/tracks";
import { formatMoney } from "@/game/money";
import styles from "../game.module.css";
import { BUILDINGS, buildingById, type BuildingId } from "./buildings";
import { CampusMap } from "./campus-map";
import { useBuilding } from "./use-building";

export interface SideItem {
  building: BuildingId;
  title: string;
  detail: string;
  /** Leave out when there is nothing to tick off. */
  done?: boolean;
}

/** The frame around the whole game: money on top, places to go, and the map. */
export function CampusLayout({
  teamName,
  balance,
  racesFunded,
  listLabel,
  items,
  aside,
  mapTitle,
  mapText,
  mapAction,
  renderBuilding,
}: {
  teamName: string;
  balance: number;
  racesFunded: number;
  listLabel: string;
  items: SideItem[];
  aside: ReactNode;
  mapTitle: string;
  mapText: string;
  mapAction?: ReactNode;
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
    <div className={styles.shell}>
      <header className={styles.bar}>
        <h1>{teamName}</h1>
        <dl aria-live="polite">
          <div>
            <dt>Balance</dt>
            <dd>{formatMoney(balance)}</dd>
          </div>
          <div data-low={racesFunded < 10 || undefined}>
            <dt>Money lasts</dt>
            <dd>
              {racesFunded} of {CALENDAR_2026.length} races
            </dd>
          </div>
        </dl>
      </header>

      <div className={styles.columns} data-map={!current || undefined}>
        <aside className={styles.side}>
          <nav aria-label={listLabel}>
            <ul>
              <li className={styles.campusLink}>
                <a href="#campus" aria-current={current ? undefined : "page"}>
                  <strong>Campus map</strong>
                </a>
              </li>
              {items.map(({ building, title, detail, done }) => (
                <li key={building}>
                  <a
                    href={`#${building}`}
                    aria-current={building === current ? "page" : undefined}
                  >
                    {done !== undefined && (
                      <span
                        className={styles.check}
                        data-done={done || undefined}
                        aria-hidden
                      >
                        {done && "✓"}
                      </span>
                    )}
                    <span>
                      <strong>{title}</strong>
                      <span className={styles.itemDetail}>{detail}</span>
                    </span>
                    {done && <span className={styles.hidden}>Done</span>}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          {aside}
        </aside>

        <main className={styles.panel}>
          {current && place ? (
            <>
              <p className={styles.building}>{buildingById(current).name}</p>
              <h2 ref={heading} tabIndex={-1}>
                {place.title}
              </h2>
              <p className={styles.help}>{place.text}</p>
              {place.body}
            </>
          ) : (
            <>
              <h2 ref={heading} tabIndex={-1}>
                {mapTitle}
              </h2>
              <p className={styles.help}>{mapText}</p>
              {mapAction}
              <CampusMap status={status} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/** Every building with what it is for, once the checklist is out of the way. */
export const DEPARTMENTS: SideItem[] = BUILDINGS.map(
  ({ id, name, purpose }) => ({ building: id, title: name, detail: purpose }),
);
