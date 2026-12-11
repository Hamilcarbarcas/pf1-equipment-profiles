/**
 * Double weapons: the main-end weapon and its off-end child. DESIGN.md §21.
 *
 * The off end is a weapon item linked from the main end by a PF1 supplement, so PF1 records it in
 * the main end's `system.links.children`. The child carries `flags.pf1-equipment-profiles.end`:
 * "off" for a double weapon's other end, "mode" for a multi-function weapon's other form (§21.5).
 */

import { MODULE_ID } from "./const.mjs";
import { isTwoHandedOnly } from "./hands.mjs";

/** "off" | "mode" | null. */
export const endKind = (item) => item?.flags?.[MODULE_ID]?.end ?? null;

/** Item ids in `item`'s PF1 child links. Link uuids may be relative (".Item.x") or full. */
const childIds = (item) =>
  (item?.system?.links?.children ?? []).map((link) => String(link?.uuid ?? "").split(".").at(-1)).filter(Boolean);

/** The item whose child links hold `child`, on the same actor, or null. */
export function parentOf(child) {
  const actor = child?.actor;
  if (!actor) return null;
  const linked = child.links?.parent;
  if (linked && linked.actor === actor) return linked;
  return actor.items.find((i) => i !== child && childIds(i).includes(child.id)) ?? null;
}

/** A child of `parent` with the given end kind, or null. */
function childOfKind(parent, kind) {
  const actor = parent?.actor;
  if (!actor || parent.type !== "weapon") return null;
  for (const id of childIds(parent)) {
    const child = actor.items.get(id);
    if (child?.type === "weapon" && endKind(child) === kind) return child;
  }
  return null;
}

/** Every end or mode child of `parent` on its actor. */
export function endChildrenOf(parent) {
  const actor = parent?.actor;
  if (!actor || parent.type !== "weapon") return [];
  return childIds(parent)
    .map((id) => actor.items.get(id))
    .filter((child) => child?.type === "weapon" && endKind(child));
}

/** A double weapon's off end on its actor, or null. */
export const offEndOf = (parent) => childOfKind(parent, "off");

/** A double weapon's off end whose main end is on the same actor. */
export const isOffEnd = (item) => item?.type === "weapon" && endKind(item) === "off" && !!parentOf(item);

/** The other end of a double weapon: the main end for an off end, the off end for a main end. */
export function partnerOf(item) {
  if (item?.type !== "weapon") return null;
  if (endKind(item) === "off") return parentOf(item);
  return offEndOf(item);
}

export const isDoubleEnd = (item) => !!partnerOf(item);

/** The main end of the pair `item` belongs to, or null. */
export function mainEndOf(item) {
  if (isOffEnd(item)) return parentOf(item);
  return offEndOf(item) ? item : null;
}

/** The main end stays primary: the off end only ever goes in the off hand (§21.3, the kusarigama). */
export const fixedPrimary = (item) => !!mainEndOf(item)?.flags?.[MODULE_ID]?.fixedPrimary;

/**
 * Going 1H puts the other end in the off hand (§21.3): always for an off end, and for a main end
 * that is two-handed by type. A one-handed main end (the taiaha) held 1H is its single-weapon use.
 */
export function pairsOn1h(item) {
  if (!isDoubleEnd(item)) return false;
  return isOffEnd(item) || isTwoHandedOnly(item);
}

/** A multi-function weapon's other form, with its parent on the same actor (§21.5). */
export const isModeChild = (item) => item?.type === "weapon" && endKind(item) === "mode" && !!parentOf(item);
