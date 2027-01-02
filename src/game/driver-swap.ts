import {
  NUMBER_ONE_TEAMMATE_MORALE,
  STARTING_MORALE,
} from "../data/economy.ts";
import { MARKET_RACES, SWAP } from "../data/staff.ts";
import { CALENDAR_2026 } from "../data/tracks.ts";
import { RELEASE_SHARE } from "../data/winter.ts";
import { yearSeed } from "../sim/season.ts";
import type { DriverContract, SaveGame } from "../sim/types.ts";
import { newForm } from "./driver-form.ts";
import type { DriverOffer } from "./offers.ts";
import { roundTo } from "./random.ts";
import { freeDrivers } from "./winter.ts";

// A driver can be replaced during the season too. It costs more than waiting
// for the winter: the old one gets paid off, and their engineer starts again.

const ownTeam = (save: SaveGame) =>
  save.teams.find((t) => t.id === save.playerTeamId)!;

const shareLeft = ({ racesCompleted }: SaveGame) =>
  (CALENDAR_2026.length - racesCompleted) / CALENDAR_2026.length;

/** What a driver gets who has to go now. Their pay so far is theirs to keep. */
export function payOff(save: SaveGame, driverId: string): number {
  const { salary, seasonsLeft } = save.driverContracts[driverId];
  const seasons = seasonsLeft - 1 + shareLeft(save);
  return roundTo(Math.abs(salary) * seasons * RELEASE_SHARE, 50_000);
}

/** Five drivers without a seat, for the rest of this season. */
export function stepInOffers(save: SaveGame): DriverOffer[] {
  const month = Math.floor(save.racesCompleted / MARKET_RACES);
  const seed = yearSeed(save.seed, save.season) + month + 1;
  return freeDrivers(save, seed, save.season, SWAP.offers).map((offer) => ({
    ...offer,
    // Backers only put money in before a season, or this would be a business.
    salary: roundTo(Math.max(0, offer.salary) * shareLeft(save), 50_000),
  }));
}

export type SwapBlock = "too-late" | "investor" | "money";

/** Why a driver cannot be replaced by this one, or null if they can. */
export function swapBlock(
  save: SaveGame,
  driverId: string,
  offer: DriverOffer,
): SwapBlock | null {
  if (CALENDAR_2026.length - save.racesCompleted < SWAP.races) {
    return "too-late";
  }
  const { rescue } = save;
  if (rescue?.terms.kind === "driver" && rescue.terms.driverId === driverId) {
    return "investor";
  }
  const cost = payOff(save, driverId) + offer.salary;
  return save.balance < cost ? "money" : null;
}

/** Puts another driver in a seat, without any money changing hands. */
export function replaceDriver(
  save: SaveGame,
  oldId: string,
  newId: string,
  contract: Omit<DriverContract, "status">,
): SaveGame {
  const mateId = ownTeam(save).driverIds.find((id) => id !== oldId)!;
  const mate = save.driverContracts[mateId];
  const { morale } = save;
  return {
    ...save,
    teams: save.teams.map((t) =>
      t.id === save.playerTeamId
        ? {
            ...t,
            driverIds: t.driverIds.map((id) => (id === oldId ? newId : id)) as [
              string,
              string,
            ],
          }
        : t,
    ),
    driverContracts: {
      [mateId]: mate,
      [newId]: { ...contract, status: "equal" },
    },
    driverForm: { [mateId]: save.driverForm[mateId], [newId]: newForm() },
    training: save.training.filter((t) => t.driverId !== oldId),
    morale: {
      ...morale,
      drivers: {
        [mateId]: Math.max(
          0,
          (morale.drivers[mateId] ?? STARTING_MORALE) + SWAP.teammate,
        ),
        [newId]:
          STARTING_MORALE +
          (mate.status === "number-one" ? NUMBER_ONE_TEAMMATE_MORALE : 0),
      },
    },
  };
}

/** Replaces a driver for the rest of the season. */
export function swapDriver(
  save: SaveGame,
  oldId: string,
  newId: string,
): SaveGame {
  const offer = stepInOffers(save).find((o) => o.driver.id === newId);
  if (!offer || !ownTeam(save).driverIds.includes(oldId)) return save;
  if (swapBlock(save, oldId, offer)) return save;
  return {
    ...replaceDriver(save, oldId, newId, {
      salary: offer.salary,
      seasonsLeft: 1,
      pointsBonus: offer.pointsBonus,
    }),
    version: save.version + 1,
    balance: save.balance - payOff(save, oldId) - offer.salary,
  };
}
