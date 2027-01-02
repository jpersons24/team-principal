import { useState } from "react";
import { SWAP } from "@/data/staff";
import { overall as exact } from "@/game/driver-form";
import {
  payOff,
  stepInOffers,
  swapBlock,
  type SwapBlock,
} from "@/game/driver-swap";
import { formatMoney } from "@/game/money";
import type { DriverRatings, SaveGame } from "@/sim/types";
import { Helmet } from "../ui/art";
import { ArtTile } from "../ui/pieces";
import { Ratings } from "../opening/option-card";
import { ratingList } from "../opening/steps";
import { signed } from "../rating-changes";
import styles from "./team.module.css";

const overall = (ratings: DriverRatings) => Math.round(exact(ratings));

function reason(block: SwapBlock, save: SaveGame, cost: number): string | null {
  switch (block) {
    case "money":
      return `${formatMoney(cost - save.balance)} more than you have.`;
    case "investor":
    case "too-late":
      return null;
  }
}

/** Puts someone else in a driver's seat for the rest of the season. */
export function DriverSwap({
  save,
  driverId,
  onSwap,
}: {
  save: SaveGame;
  driverId: string;
  onSwap: (oldId: string, newId: string) => void;
}) {
  const [looking, setLooking] = useState(false);
  const driver = save.drivers.find((d) => d.id === driverId)!;
  const offers = looking ? stepInOffers(save) : [];
  const fee = payOff(save, driverId);
  const now = overall(driver.ratings);
  // The same for everyone who could step in, so any offer will do.
  const [first] = stepInOffers(save);
  const block = first && swapBlock(save, driverId, first);
  if (!first || block === "too-late") return null;
  if (block === "investor") {
    return (
      <p className={styles.note}>
        {driver.name} drives for as long as {save.rescue?.investor} has money in
        the team.
      </p>
    );
  }
  return (
    <div className={styles.swap}>
      <button
        type="button"
        className={styles.action}
        aria-expanded={looking}
        aria-label={`${looking ? "Keep" : "Replace"} ${driver.name}`}
        onClick={() => setLooking(!looking)}
      >
        {looking ? "Keep this driver" : "Replace this driver"}
      </button>
      {looking && (
        <>
          <p className={styles.note}>
            Paying off {driver.name} costs <strong>{formatMoney(fee)}</strong>.
            Their teammate’s mood drops by {-SWAP.teammate}, and the race
            engineer has to start over with the new driver.
          </p>
          <ul
            className={styles.list}
            aria-label={`Drivers who could replace ${driver.name}`}
          >
            {offers.toReversed().map((offer) => {
              const { id, name, ratings } = offer.driver;
              const cost = fee + offer.salary;
              const why = swapBlock(save, driverId, offer);
              const score = overall(ratings);
              const better = score - now;
              return (
                <li key={id}>
                  <ArtTile>
                    <Helmet id={id} />
                  </ArtTile>
                  <div>
                    <strong>{name}</strong>
                    <p>
                      Overall {score} (
                      {better === 0 ? "the same" : signed(better)}),{" "}
                      {offer.salary > 0
                        ? `${formatMoney(offer.salary)} until the season ends`
                        : "drives for free until the season ends"}
                    </p>
                    <p className={styles.note}>
                      {formatMoney(cost)} with the pay-off.{" "}
                      {why && reason(why, save, cost)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={styles.action}
                    aria-label={`Sign ${name} now`}
                    disabled={why !== null}
                    onClick={() => onSwap(driverId, id)}
                  >
                    Sign
                  </button>
                  <div className={styles.wide}>
                    <Ratings items={ratingList(ratings)} />
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
