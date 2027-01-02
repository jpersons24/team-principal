/** The calendar is from 2026, and every season races on the same days. */
export const raceDate = (date: string, season: number): Date =>
  new Date(`${season}${date.slice(4)}T12:00:00Z`);
