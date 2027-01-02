import type { ReactNode } from "react";
import type { BuildingId } from "./buildings";

const ICONS: Record<BuildingId, ReactNode> = {
  hq: (
    <path d="M9 29V5L21 3V29M21 12L27 13V29M5 29H29M13 9H17M13 14H17M13 19H17M13 24H17" />
  ),
  development: (
    <path d="M3 21V17L9 16L13 11H19L22 16L29 18V21H26M20 21H12M6 21H3M9 24A3 3 0 1 0 9 18A3 3 0 0 0 9 24zM23 24A3 3 0 1 0 23 18A3 3 0 0 0 23 24zM3 17V10H7" />
  ),
  staff: (
    <path d="M7 17C6 2 26 2 25 17M5 15H9V22H5zM23 15H27V22H23zM25 22C25 27 21 28 17 28" />
  ),
  drivers: (
    <path d="M4 19C3 10 9 4 17 4C25 4 29 10 29 17L28 25C27 27 26 28 24 28L10 27C6 27 4 24 4 19zM29 13H17C13 13 13 20 17 20L28.500 21" />
  ),
  practice: (
    <path d="M16 28A12 12 0 1 0 16 4A12 12 0 0 0 16 28zM16 20A4 4 0 1 0 16 12A4 4 0 0 0 16 20zM16 4V12M16 20V28M4 16H12M20 16H28" />
  ),
};

/** What a building is about, in a few lines. */
export function DockIcon({ id }: { id: BuildingId }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      {ICONS[id]}
    </svg>
  );
}
