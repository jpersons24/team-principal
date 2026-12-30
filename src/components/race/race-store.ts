import {
  answer,
  callIn,
  letPast,
  openDecisions,
  placeOf,
  playOn,
  type PlanChoice,
  setPace,
  startRace,
  switchPlan,
  type LiveRace,
  type Place,
} from "@/game/race-day";
import { describeSecondStop, type DecisionCard } from "@/game/race-messages";
import { raceView, type RaceView } from "@/game/race-view";
import type { DecisionOption, RaceSetup } from "@/sim/race-types";
import type { Compound, Pace, PlanStyle } from "@/sim/types";

export const SPEEDS = [1, 2, 3] as const;
export type Speed = (typeof SPEEDS)[number];

/** Real seconds a race takes at normal speed. */
const RACE_LENGTH = 600;
/** The dots move every frame; the tables only need a few updates a second. */
const VIEW_INTERVAL = 200;

export interface RaceSnapshot extends RaceView {
  paused: boolean;
  speed: Speed;
  /** Asks about a second stop. The race waits for the answer. */
  secondStop: DecisionCard<"pit" | "cancel"> | null;
}

type FrameListener = (placeOf: (driverId: string) => Place) => void;

/** Runs a live race against the browser's clock and tells the screen about it. */
export class RaceStore {
  readonly setup: RaceSetup;
  private race: LiveRace;
  private paused = false;
  private speed: Speed = 1;
  private secondStop: { id: string; tires: Compound } | null = null;
  private snapshot: RaceSnapshot;
  private listeners = new Set<() => void>();
  private frameListeners = new Set<FrameListener>();

  constructor(setup: RaceSetup, chosen: Record<string, PlanChoice>) {
    this.setup = setup;
    this.race = startRace(setup, chosen);
    this.snapshot = this.look();
  }

  getSnapshot = (): RaceSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Calls back with everyone's place now, and again on every frame. */
  onFrame = (listener: FrameListener): (() => void) => {
    this.frameListeners.add(listener);
    listener(this.place);
    return () => this.frameListeners.delete(listener);
  };

  /** Runs the clock until the returned function is called. */
  run = (): (() => void) => {
    let last = performance.now();
    let viewed = 0;
    let frame = 0;
    const { laps, baseLap } = this.setup.track;
    const rate = (laps * baseLap * 1.06) / RACE_LENGTH;

    const tick = (now: number) => {
      // A tab in the background gets no frames, so it must not catch up later.
      const elapsed = Math.min(100, now - last) / 1000;
      last = now;
      if (!this.paused && !this.race.over && !this.waiting()) {
        playOn(this.race, elapsed * rate * this.speed);
        this.frameListeners.forEach((listener) => listener(this.place));
        const stopped = this.race.over || this.waiting();
        if (stopped || now - viewed > VIEW_INTERVAL) {
          viewed = now;
          this.update();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  };

  setPaused = (paused: boolean) => this.change(() => (this.paused = paused));
  setSpeed = (speed: Speed) =>
    this.change(() => {
      this.speed = speed;
      this.paused = false;
    });
  setPace = (id: string, pace: Pace) =>
    this.change(() => setPace(this.race, id, pace));
  callIn = (id: string, tires: Compound | null) =>
    this.change(() => {
      if (tires && describeSecondStop(this.race, id, tires)) {
        this.secondStop = { id, tires };
      } else {
        callIn(this.race, id, tires);
      }
    });
  answerSecondStop = (option: "pit" | "cancel") =>
    this.change(() => {
      const { id, tires } = this.secondStop!;
      this.secondStop = null;
      if (option === "pit") callIn(this.race, id, tires);
    });
  switchPlan = (id: string, style: PlanStyle) =>
    this.change(() => switchPlan(this.race, id, style));
  letPast = (id: string, on: boolean) =>
    this.change(() => letPast(this.race, id, on));
  answer = (incidentId: number, option: DecisionOption) =>
    this.change(() => answer(this.race, incidentId, option));

  private place = (driverId: string): Place =>
    placeOf(
      this.race,
      this.race.state.cars.find((c) => c.entry.driver.id === driverId)!,
    );

  private waiting = () =>
    this.secondStop !== null || openDecisions(this.race).length > 0;

  private look = (): RaceSnapshot => ({
    ...raceView(this.race),
    paused: this.paused,
    speed: this.speed,
    secondStop:
      this.secondStop &&
      describeSecondStop(this.race, this.secondStop.id, this.secondStop.tires),
  });

  private change(action: () => void): void {
    action();
    this.update();
  }

  private update(): void {
    this.snapshot = this.look();
    this.listeners.forEach((listener) => listener());
  }
}
