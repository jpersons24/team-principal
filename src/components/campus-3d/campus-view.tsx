"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { HIGHEST_LEVEL } from "@/data/facilities";
import type { Sky } from "../campus/backdrop";
import { BUILDINGS, type BuildingId } from "../campus/buildings";
import { buildingLabel, CampusMap } from "../campus/campus-map";
import { loadRooms } from "../campus/room";
import { giveUp3D, orDrawn, use3D } from "../three/support";
import styles from "./campus-view.module.css";
import { SITES } from "./layout";

// The 3D code is large, so only devices that will show it load it.
const Scene = dynamic(() => orDrawn(import("./campus-scene")), { ssr: false });

/** How long the flight to a building and the fade take, in milliseconds. */
const FLIGHT = 1300;
/** How long after the campus the rooms are loaded, in milliseconds. */
const SETTLED = 1000;

/** The campus in 3D: dark until it is ready, and drawn where it cannot be. */
export function CampusView({
  sky,
  stay = false,
  ...map
}: {
  sky: Sky;
  /** Keep showing a building from outside after the flight to it. */
  stay?: boolean;
} & Omit<ComponentProps<typeof CampusMap>, "winter">) {
  const {
    status = {},
    building = [],
    focus = null,
    labels = true,
    levels = {},
    teamName = "",
  } = map;
  const { show, moving, drawn } = use3D();
  const [ready, setReady] = useState(false);
  const [pointed, setPointed] = useState<BuildingId | null>(null);
  const [asleep, setAsleep] = useState(focus !== null);
  const area = useRef<HTMLDivElement>(null);
  const tags = useRef<Partial<Record<BuildingId, HTMLElement | null>>>({});
  const pick = useRef<((x: number, y: number) => BuildingId | null) | null>(
    null,
  );
  const onReady = useCallback(() => setReady(true), []);
  const inside = focus !== null;

  // Inside a building the campus is hidden, so it stops after the flight.
  useEffect(() => {
    const timer = setTimeout(() => setAsleep(inside), inside ? FLIGHT : 0);
    return () => clearTimeout(timer);
  }, [inside]);

  const shown = show && ready;

  // Once the campus is there, so that the rooms do not hold it up.
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(loadRooms, SETTLED);
    return () => clearTimeout(timer);
  }, [shown]);

  return (
    <div
      ref={area}
      className={styles.area}
      data-ready={shown || undefined}
      data-pointed={(shown && pointed !== null) || undefined}
      onPointerMove={(event) => {
        if (!shown || event.pointerType !== "mouse") return;
        // A label stands for its building, whatever is behind it.
        const label = (event.target as Element).closest<HTMLElement>("a");
        setPointed(
          (label?.dataset.building as BuildingId | undefined) ??
            pick.current?.(event.clientX, event.clientY) ??
            null,
        );
      }}
      onPointerLeave={() => setPointed(null)}
      onClick={(event) => {
        if (!shown || (event.target as Element).closest("a")) return;
        const id = pick.current?.(event.clientX, event.clientY);
        if (id) window.location.hash = id;
      }}
    >
      {drawn ? (
        <CampusMap {...map} winter={sky === "snow"} />
      ) : (
        <div className={styles.canvas}>
          {show && (
            <div className={styles.picture}>
              <Scene
                sky={sky}
                levels={levels}
                works={building}
                status={status}
                teamName={teamName}
                focus={focus}
                pointed={pointed}
                area={area}
                labels={tags}
                pick={pick}
                moving={moving}
                asleep={asleep && inside && !stay}
                onReady={onReady}
                onSlow={giveUp3D}
              />
            </div>
          )}
        </div>
      )}
      {shown && labels && (
        <div role="group" aria-label="Campus map">
          {BUILDINGS.map(({ id }) => (
            <a
              key={id}
              ref={(tag) => {
                tags.current[id] = tag;
              }}
              href={`#${id}`}
              className={styles.label}
              data-building={id}
              data-status={status[id]}
              data-pointed={pointed === id || undefined}
              data-hidden={inside || undefined}
              aria-label={buildingLabel(id, status[id], building.includes(id))}
              onFocus={() => setPointed(id)}
              onBlur={() => setPointed(null)}
            >
              {levels[id] !== undefined && (
                <span className={styles.levels}>
                  {Array.from({ length: HIGHEST_LEVEL }, (_, i) => (
                    <span key={i} data-on={i < levels[id]! || undefined} />
                  ))}
                </span>
              )}
              {SITES[id].label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
