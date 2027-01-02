"use client";

import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import type { Rating } from "@/sim/types";
import { RoomView } from "../campus/rooms";
import { giveUp3D, use3D } from "../three/support";
import { MoodFace } from "../ui/pieces";
import styles from "./driver-room.module.css";

// The 3D code is large, so only devices that will show it load it.
const Scene = dynamic(() => import("./simulator-scene"), { ssr: false });

/**
 * The drivers' room: one of them drives the next circuit in the simulator and
 * the other one watches. Drawn until that is ready, and where it cannot be.
 * Scenery only, so it is hidden from screen readers.
 */
export function DriverRoom({
  trackId,
  moods = [],
}: {
  trackId: string;
  /** How each driver feels. */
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
        <RoomView id="drivers" moods={moods} />
      </div>
      {show && (
        <div className={styles.hall}>
          <Scene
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
