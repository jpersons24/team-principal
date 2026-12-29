"use client";

import { useSyncExternalStore } from "react";
import { BUILDINGS, type BuildingId } from "./buildings";

function subscribe(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/**
 * The building the player is in, or null on the campus map. It lives in the
 * address, so the browser's back button leaves a building.
 */
export function useBuilding(): BuildingId | null {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => "",
  );
  return BUILDINGS.find((b) => b.id === hash)?.id ?? null;
}

export function leaveBuilding(): void {
  if (!window.location.hash) return;
  window.history.replaceState(null, "", window.location.pathname);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
