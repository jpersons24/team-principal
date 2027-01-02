"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { CALENDAR_2026 } from "@/data/tracks";
import type { Moment } from "./lap";
import type { View } from "./simulator-scene";
import styles from "./simulator.module.css";
import still from "./still.webp";

// The 3D code is large, so only devices that will show it load it.
const Scene = dynamic(() => import("./simulator-scene"), { ssr: false });

const COLORS: [name: string, color: string][] = [
  ["Orange", "#ff5a1f"],
  ["Red", "#d9141e"],
  ["Blue", "#1556e0"],
  ["Teal", "#00a79a"],
  ["Lime", "#a5d610"],
  ["Purple", "#7a35e8"],
];

const VIEWS: [view: View, name: string][] = [
  ["tour", "Tour"],
  ["behind", "Behind"],
  ["side", "Side"],
  ["driver", "Driver"],
  ["face", "Face"],
  ["free", "Look around"],
];

const canDraw = () =>
  document.createElement("canvas").getContext("webgl2") !== null;

/** Whether to start in 3D. Everyone else gets a picture and a button. */
function strongEnough(): boolean {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const device = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (device.connection?.saveData) return false;
  if ((device.deviceMemory ?? 8) < 4 || device.hardwareConcurrency < 4) {
    return false;
  }
  return true;
}

const clockText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, "0")}`;

export function Simulator() {
  const [mode, setMode] = useState<"still" | "moving">("still");
  const [supported, setSupported] = useState(false);
  const [slow, setSlow] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [trackId, setTrackId] = useState("singapore");
  const [color, setColor] = useState(COLORS[0][1]);
  const [view, setView] = useState<View>("tour");
  const speed = useRef<HTMLElement>(null);
  const gear = useRef<HTMLElement>(null);
  const time = useRef<HTMLElement>(null);

  useEffect(() => {
    // Only the browser knows what the device can do.
    const check = requestAnimationFrame(() => {
      if (!canDraw()) return;
      setSupported(true);
      if (strongEnough()) setMode("moving");
    });
    return () => cancelAnimationFrame(check);
  }, []);

  // Straight to the page, as this changes with every picture.
  const onMoment = useCallback((moment: Moment, seconds: number) => {
    if (speed.current) {
      speed.current.textContent = String(Math.round(moment.speed * 3.6));
    }
    if (gear.current) gear.current.textContent = String(moment.gear);
    if (time.current) time.current.textContent = clockText(seconds);
  }, []);
  const onReady = useCallback(() => setReady(true), []);
  const onSlow = useCallback(() => {
    setSlow(true);
    setReady(false);
    setMode("still");
  }, []);

  const moving = mode === "moving";
  const track = CALENDAR_2026.find(({ id }) => id === trackId)!;

  return (
    <main className={styles.page}>
      <div className={styles.stage}>
        {moving && (
          <Scene
            trackId={trackId}
            color={color}
            view={view}
            playing={playing}
            startAt={6}
            onMoment={onMoment}
            onReady={onReady}
            onSlow={slow ? undefined : onSlow}
          />
        )}
        <Image
          src={still}
          alt="A driver in a moving simulator rig, in front of a wraparound screen"
          fill
          priority
          sizes="100vw"
          className={styles.still}
          data-hidden={moving && ready}
        />
      </div>

      <header className={styles.title}>
        <p>Driver simulator</p>
        <h1>{track.circuit}</h1>
      </header>

      {moving && ready && (
        <dl className={styles.numbers}>
          <div>
            <dt>km/h</dt>
            <dd ref={speed}>0</dd>
          </div>
          <div>
            <dt>Gear</dt>
            <dd ref={gear}>1</dd>
          </div>
          <div>
            <dt>Lap</dt>
            <dd ref={time}>0:00.0</dd>
          </div>
        </dl>
      )}

      {moving ? (
        <div className={styles.controls}>
          <label>
            <span>Circuit</span>
            <select
              value={trackId}
              onChange={(event) => setTrackId(event.target.value)}
            >
              {CALENDAR_2026.map(({ id, circuit }) => (
                <option key={id} value={id}>
                  {circuit}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Team color</legend>
            {COLORS.map(([name, value]) => (
              <button
                key={value}
                type="button"
                className={styles.swatch}
                style={{ background: value }}
                aria-label={name}
                aria-pressed={color === value}
                onClick={() => setColor(value)}
              />
            ))}
          </fieldset>
          <fieldset>
            <legend>Camera</legend>
            {VIEWS.map(([value, name]) => (
              <button
                key={value}
                type="button"
                className={styles.choice}
                aria-pressed={view === value}
                onClick={() => setView(value)}
              >
                {name}
              </button>
            ))}
          </fieldset>
          <button
            type="button"
            className={styles.choice}
            onClick={() => setPlaying(!playing)}
          >
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      ) : (
        <div className={styles.controls}>
          <p>
            {slow
              ? "This device was too slow for the moving version, so here is a picture."
              : "This is a still picture. The moving version works your device harder."}
          </p>
          {supported && (
            <button
              type="button"
              className={styles.choice}
              onClick={() => setMode("moving")}
            >
              Play it in 3D
            </button>
          )}
        </div>
      )}
    </main>
  );
}
