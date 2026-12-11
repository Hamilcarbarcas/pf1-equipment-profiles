/**
 * Proficiency that depends on the grip. DESIGN.md §21.15.
 *
 * `flags.pf1-equipment-profiles.gripProficiency = { "2h": "martial" }`: held that way, the weapon
 * also counts as that category (bastard sword, dwarven waraxe, katana, great terbutje; the taiaha
 * at 1h). Weapons usable as a simpler one however they're held have both (Aldori dueling sword). The
 * off hand counts as 1h. It only ever adds proficiency. A double weapon used as one keeps its own
 * category.
 */

import { MODULE_ID } from "./const.mjs";
import { liveGrip } from "./hands.mjs";
import { partnerOf } from "./double.mjs";
import { wrapMethod } from "./wrap.mjs";

export const GRIP_PROFICIENCY = "gripProficiency";

/** The category the weapon also counts as in its current grip, or null. */
export function gripCategory(item) {
  const map = item?.type === "weapon" ? item.flags?.[MODULE_ID]?.[GRIP_PROFICIENCY] : null;
  if (!map) return null;
  const grip = liveGrip(item);
  if (grip !== "2h" && partnerOf(item)?.system?.equipped === true) return null;
  return map[grip === "oh" ? "1h" : grip] || null;
}

function hasWeaponProficiency(wrapped, item, ...args) {
  const result = wrapped(item, ...args);
  if (result) return result;
  try {
    const category = gripCategory(item);
    return !!category && !!this.system.traits?.weaponProf?.standard?.has(category);
  } catch (err) {
    console.error(`${MODULE_ID} | grip proficiency for "${item?.name}" failed`, err);
    return result;
  }
}

export function registerGripProficiency() {
  wrapMethod("pf1.documents.actor.ActorPF.prototype.hasWeaponProficiency", hasWeaponProficiency);
}
