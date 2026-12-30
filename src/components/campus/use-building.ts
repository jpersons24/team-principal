"use client";

import { useSyncExternalStore } from "react";
import { BUILDINGS, type BuildingId } from "./buildings";

function subscribe(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

function useHash(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => "",
  );
}

/**
 * The building the player is in, or null on the campus map. It lives in the
 * address, so the browser's back button leaves a building.
 */
export function useBuilding(): BuildingId | null {
  const hash = useHash();
  return BUILDINGS.find((b) => b.id === hash)?.id ?? null;
}

/** True while the player is at the track, which has an address of its own. */
export const useAtRace = () => useHash() === "race";

export function leaveBuilding(): void {
  if (!window.location.hash) return;
  window.history.replaceState(null, "", window.location.pathname);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
