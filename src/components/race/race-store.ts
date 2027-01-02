import {
  answer,
  bothOut,
  callIn,
  cancelCall,
  currentPlan,
  letPast,
  openDecisions,
  placeOf,
  planStart,
  playOn,
  runToEnd,
  type PlanChoice,
  setPace,
  setStints,
  startRace,
  type LiveRace,
  type Place,
} from "@/game/race-day";
import { addStop, moveStop, removeStint, setTires } from "@/game/plan-editor";
import {
  describeCall,
  describeDecision,
  type CallAnswer,
  type DecisionCard,
} from "@/game/race-messages";
import type { Calls } from "@/game/morale";
import { recordRace } from "@/game/race-record";
import { raceView, type RaceView } from "@/game/race-view";
import { lightsAt, type StartLights } from "@/game/start-lights";
import { createReport } from "@/sim/race";
import type { DecisionOption, RaceReport, RaceSetup } from "@/sim/race-types";
import type { Compound, Pace, RaceRecord } from "@/sim/types";

export const SPEEDS = [0.5, 1, 2, 3] as const;
export type Speed = (typeof SPEEDS)[number];

/** Real seconds a race takes at normal speed. */
const RACE_LENGTH = 600;
/** The dots move every frame; the tables only need a few updates a second. */
const VIEW_INTERVAL = 200;
/** Milliseconds the news that both cars are out stays up before the results. */
const BOTH_OUT = 2500;

export interface RaceSnapshot extends RaceView {
  paused: boolean;
  speed: Speed;
  /** The start lights. The race only runs once they are out. */
  lights: StartLights;
  /** What the strategist thinks of a call. The race waits for the answer. */
  doubt: DecisionCard<CallAnswer> | null;
  /** Both of the player's cars are out, so the results come next. */
  bothOut: boolean;
}

/** Makes a finished race count. */
export type FinishRace = (
  round: number,
  report: RaceReport,
  record: RaceRecord,
  calls: Calls,
) => void;

const isAdvised = <Option extends string>(
  { choices }: DecisionCard<Option>,
  option: Option,
) => choices.find((c) => c.option === option)?.advised === true;

type FrameListener = (placeOf: (driverId: string) => Place) => void;

/** Runs a live race against the browser's clock and tells the screen about it. */
export class RaceStore {
  readonly setup: RaceSetup;
  /** Which race of the season it is, from 1. */
  readonly round: number;
  private race: LiveRace;
  private paused = false;
  private speed: Speed = 1;
  /** Milliseconds since the cars lined up, until the lights are gone. */
  private onGrid = 0;
  private lights: StartLights = 0;
  /** Milliseconds since both of the player's cars were out, or null. */
  private outFor: number | null = null;
  private doubt: {
    id: string;
    card: DecisionCard<CallAnswer>;
  } | null = null;
  /** How the player took the advice so far, which the race team remembers. */
  private taken: Calls = { backed: 0, overruled: 0 };
  private snapshot: RaceSnapshot;
  private listeners = new Set<() => void>();
  private frameListeners = new Set<FrameListener>();

  constructor(
    setup: RaceSetup,
    round: number,
    chosen: Record<string, PlanChoice>,
  ) {
    this.round = round;
    this.setup = setup;
    this.race = startRace(setup, chosen);
    this.snapshot = this.look();
  }

  /** Everything about the race, once it is over. */
  report = (): RaceReport => createReport(this.race.state);

  /** What it takes to run the race again, once it is over. */
  record = (): RaceRecord => recordRace(this.race);

  calls = (): Calls => ({ ...this.taken });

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
      if (!this.paused) this.runLights(elapsed * 1000);
      if (this.outFor !== null) {
        this.endEarly(elapsed * 1000);
      } else if (this.running()) {
        playOn(this.race, elapsed * rate * this.speed);
        this.frameListeners.forEach((listener) => listener(this.place));
        if (!this.race.over && bothOut(this.race)) this.outFor = 0;
        const stopped =
          this.race.over || this.outFor !== null || this.waiting();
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
  /** Asks the strategist about a call first. The race waits for the answer. */
  callIn = (id: string, tires: Compound) =>
    this.change(() => {
      const card = describeCall(this.race, id, tires);
      if (card) this.doubt = { id, card };
    });
  answerDoubt = (option: CallAnswer) =>
    this.change(() => {
      // A second click can land before the prompt is gone.
      if (!this.doubt) return;
      const { id, card } = this.doubt;
      this.doubt = null;
      // Asking first and then listening is no more than asking.
      if (!isAdvised(card, option)) this.taken.overruled++;
      if (option === "cancel") return;
      const { strategy } = card.choices.find((c) => c.option === option)!;
      callIn(this.race, id, strategy!.tires);
    });
  cancelCall = (id: string) => this.change(() => cancelCall(this.race, id));
  moveStop = (id: string, stint: number, lap: number) =>
    this.change(() =>
      setStints(
        this.race,
        id,
        moveStop(currentPlan(this.race, id), stint, lap),
      ),
    );
  setTires = (id: string, stint: number, tires: Compound) =>
    this.change(() =>
      setStints(
        this.race,
        id,
        setTires(currentPlan(this.race, id), stint, tires),
      ),
    );
  addStop = (id: string) =>
    this.change(() => {
      const done = planStart(this.race, id).lap - 1;
      setStints(this.race, id, addStop(currentPlan(this.race, id), done));
    });
  /** Leaves out the stop that ends a stint, so its tires stay on for longer. */
  removeStop = (id: string, stint: number) =>
    this.change(() =>
      setStints(
        this.race,
        id,
        removeStint(currentPlan(this.race, id), stint + 1),
      ),
    );
  letPast = (id: string, on: boolean) =>
    this.change(() => letPast(this.race, id, on));
  answer = (incidentId: number, option: DecisionOption) =>
    this.change(() => {
      // A second click can land before the prompt is gone.
      const open = openDecisions(this.race).find((i) => i.id === incidentId);
      if (!open) return;
      const card = describeDecision(this.race, open);
      this.taken[isAdvised(card, option) ? "backed" : "overruled"]++;
      answer(this.race, incidentId, option);
    });

  private place = (driverId: string): Place =>
    placeOf(
      this.race,
      this.race.state.cars.find((c) => c.entry.driver.id === driverId)!,
    );

  /** The lights keep to real time, whatever the speed of the race. */
  private runLights(elapsed: number): void {
    if (this.lights === null) return;
    this.onGrid += elapsed;
    const lights = lightsAt(this.onGrid, this.setup.seed);
    if (lights !== this.lights) this.change(() => (this.lights = lights));
  }

  /** With nobody left to manage, the rest of the race takes no time at all. */
  private endEarly(elapsed: number): void {
    if (this.outFor === null || this.race.over) return;
    this.outFor += elapsed;
    if (this.outFor >= BOTH_OUT) this.change(() => runToEnd(this.race));
  }

  private running = () =>
    !this.paused &&
    typeof this.lights !== "number" &&
    !this.race.over &&
    !this.waiting();

  private waiting = () =>
    this.doubt !== null || openDecisions(this.race).length > 0;

  private look = (): RaceSnapshot => ({
    ...raceView(this.race),
    paused: this.paused,
    speed: this.speed,
    lights: this.lights,
    doubt: this.doubt?.card ?? null,
    bothOut: this.outFor !== null,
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
