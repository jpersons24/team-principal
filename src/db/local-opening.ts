"use client";

import { useSyncExternalStore } from "react";
import type { Opening } from "../game/opening.ts";

/** The opening as kept in this browser until full saves exist. */
export interface StoredOpening {
  opening: Opening;
  /** True once the player has signed everyone and started the season. */
  started: boolean;
}

const KEY = "team-principal:opening:v1";
const listeners = new Set<() => void>();

let cachedText: string | null = null;
let cachedValue: StoredOpening | null = null;
/** Used when the browser refuses to store anything, as in some private windows. */
let memoryText: string | null = null;

const isTextOrNull = (value: unknown) =>
  value === null || typeof value === "string";

function parse(text: string | null): StoredOpening | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as StoredOpening;
    const { opening } = value;
    const valid =
      typeof value.started === "boolean" &&
      Number.isInteger(opening.seed) &&
      typeof opening.teamName === "string" &&
      [opening.sponsor, opening.engine, opening.director].every(isTextOrNull) &&
      Array.isArray(opening.drivers) &&
      opening.drivers.length === 2 &&
      opening.drivers.every(isTextOrNull) &&
      [null, 0, 1].includes(opening.numberOne);
    return valid ? value : null;
  } catch {
    return null;
  }
}

function read(): StoredOpening | null {
  let text = memoryText;
  try {
    text = localStorage.getItem(KEY) ?? memoryText;
  } catch {
    // Storage is blocked; the copy in memory still works.
  }
  if (text !== cachedText) {
    cachedText = text;
    cachedValue = parse(text);
  }
  return cachedValue;
}

export function saveOpening(value: StoredOpening | null): void {
  memoryText = value && JSON.stringify(value);
  try {
    if (memoryText) localStorage.setItem(KEY, memoryText);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked or full; keep playing from memory.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The saved opening, null if there is none, or undefined before the page is ready. */
export function useOpening(): StoredOpening | null | undefined {
  return useSyncExternalStore(subscribe, read, () => undefined);
}
