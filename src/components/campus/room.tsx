"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import type { Rating } from "@/sim/types";
import { giveUp3D, use3D } from "../three/support";
import { MoodFace } from "../ui/pieces";
import type { Sky } from "./backdrop";
import type { BuildingId } from "./buildings";
import styles from "./room.module.css";
import { RoomView } from "./rooms";

// The 3D code is large, so only devices that will show it load it.
const Simulator = dynamic(() => import("../simulator/simulator-scene"), {
  ssr: false,
});
const Scene = dynamic(() => import("../rooms-3d/room-scene"), { ssr: false });

/**
 * The inside of a building in 3D, with the mood of those who work there over
 * their heads. Drawn until that is ready, and where it cannot be.
 * Scenery only, so it is hidden from screen readers.
 */
export function Room({
  id,
  trackId,
  sky,
  moods = [],
}: {
  id: BuildingId;
  /** The next circuit. */
  trackId: string;
  sky: Sky;
  moods?: Rating[];
}) {
  const { show, moving } = use3D();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const over = useRef<(HTMLElement | null)[]>([]);
  return (
    <div
      className={styles.room}
      data-ready={(show && ready) || undefined}
      aria-hidden
    >
      <div className={styles.drawn}>
        <RoomView id={id} moods={moods} />
      </div>
      {show && (
        <div className={styles.hall}>
          {id === "drivers" ? (
            <Simulator
              trackId={trackId}
              color="#ff5a1f"
              view={moving ? "tour" : "behind"}
              playing={moving}
              startAt={6}
              teammate
              over={over}
              onReady={onReady}
              onSlow={giveUp3D}
            />
          ) : (
            <Scene
              id={id}
              trackId={trackId}
              sky={sky}
              moving={moving}
              over={over}
              onReady={onReady}
              onSlow={giveUp3D}
            />
          )}
          {moods.slice(0, 2).map((score, i) => (
            <span
              key={i}
              ref={(item) => {
                over.current[i] = item;
              }}
              className={styles.mood}
            >
              <MoodFace score={score} />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
