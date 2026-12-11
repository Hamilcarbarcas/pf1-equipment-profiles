/**
 * Double weapons outside the planner. DESIGN.md §21.3.
 *
 * The edit primitives pair both ends inside one profile edit. PF1's inventory equip toggle and the
 * item sheet's Held select write one item directly, so after such a write the writing client moves
 * the other end through `setGrip` / `setWielded`, which reach the same pairing. A write that
 * already leaves the pair consistent changes nothing, so the follow-up converges.
 */

import { MODULE_ID } from "./const.mjs";
import { liveGrip } from "./hands.mjs";
import { pairsOn1h, partnerOf } from "./double.mjs";
import { setGrip, setWielded } from "./hand-actions.mjs";

/**
 * What to do after `item` changed, or null when the pair is consistent.
 * @returns {{item: Item, wield: false} | {item: Item, grip: string} | null}
 */
export function followUp(item) {
  const other = partnerOf(item);
  if (!other) return null;
  const on = item.system?.equipped === true;
  const otherOn = other.system?.equipped === true;
  const otherGrip = otherOn ? liveGrip(other) : null;
  const otherPaired = otherGrip === "oh" || (otherGrip === "1h" && pairsOn1h(other));

  if (!on) return otherOn && otherPaired ? { item: other, wield: false } : null;
  const grip = liveGrip(item);
  if (grip === "2h") return otherOn ? { item: other, wield: false } : null;
  if (grip === "oh") return otherGrip === "1h" ? null : { item, grip: "oh" };
  if (grip === "1h" && pairsOn1h(item)) return otherGrip === "oh" ? null : { item, grip: "1h" };
  return null;
}

export function registerDoubleWatch() {
  Hooks.on("updateItem", (item, change, options, userId) => {
    if (userId !== game.user.id || options?.[MODULE_ID]) return;
    const sys = change?.system;
    if (!sys || !("equipped" in sys || "held" in sys)) return;
    const next = followUp(item);
    if (!next) return;
    const opts = { gates: false, quiet: true };
    const done = "wield" in next ? setWielded(next.item, next.wield, opts) : setGrip(next.item, next.grip, opts);
    Promise.resolve(done).catch((err) => console.error(`${MODULE_ID} | double weapon follow-up failed`, err));
  });
}
