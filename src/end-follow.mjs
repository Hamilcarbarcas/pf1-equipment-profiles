/**
 * An end or mode child follows its parent: one object, one state. DESIGN.md §21.7.
 *
 * The parent holds the state. Its FOLLOWED fields are copied to the children when they change, and
 * a write to one on a child goes to the parent instead. Hit points aren't copied: the ends can have
 * different enhancement bonuses, so different maximums. The child's prepared hp is the parent's.
 */

import { MODULE_ID } from "./const.mjs";
import { endChildrenOf, endKind, parentOf } from "./double.mjs";

/** `system` fields an end shares with the weapon it is part of. */
export const FOLLOWED = ["identified", "carried", "broken", "size"];

/** A mode child is in hand whenever its weapon is (§21.5); an off end has a hand of its own. */
const followedBy = (child) => (endKind(child) === "mode" ? [...FOLLOWED, "equipped"] : FOLLOWED);

const isFollow = (options) => options?.[MODULE_ID]?.follow === true;

/** PF1 leaves a field out of the stored data while it has its default. */
const DEFAULTS = { identified: true, carried: true, equipped: true, broken: false, size: "med" };
const stored = (item) => item._source?.system ?? item.system ?? {};
const storedField = (item, key) => stored(item)[key] ?? DEFAULTS[key];

/** The parent's fields `child` follows, as a `system` update. */
export function followedState(parent, child) {
  return Object.fromEntries(followedBy(child).map((key) => [key, storedField(parent, key)]));
}

/**
 * Take the shared fields out of a child's pending change.
 * @returns {object|null} the update the parent needs, or null.
 */
export function divertToParent(parent, change, child) {
  const sys = change?.system;
  if (!sys) return null;
  const update = {};
  for (const key of followedBy(child)) {
    if (!(key in sys)) continue;
    if ((sys[key] ?? DEFAULTS[key]) !== storedField(parent, key)) update[`system.${key}`] = sys[key];
    delete sys[key];
  }
  // PF1 has already turned an hp edit into an offset from the (shared) maximum.
  if (sys.hp && "offset" in sys.hp) {
    if ((sys.hp.offset || 0) !== (stored(parent).hp?.offset || 0)) update["system.hp.offset"] = sys.hp.offset;
    delete sys.hp.offset;
  }
  return Object.keys(update).length ? update : null;
}

/** Child updates that bring the children in line with `parent` after `change`. */
export function followUpdates(parent, change) {
  if (!change?.system) return [];
  const updates = [];
  for (const child of endChildrenOf(parent)) {
    const system = {};
    for (const key of followedBy(child)) {
      const value = storedField(parent, key);
      if (key in change.system && storedField(child, key) !== value) system[key] = value;
    }
    if (Object.keys(system).length) updates.push({ _id: child.id, system });
  }
  return updates;
}

/** Prepared hp of every end is its parent's, so broken and destroyed agree. Run after actor prep. */
export function refreshEndHp(actor) {
  for (const item of actor?.items ?? []) {
    if (!endKind(item)) continue;
    const hp = parentOf(item)?.system?.hp;
    if (!hp || !item.system?.hp) continue;
    item.system.hp.max = hp.max;
    item.system.hp.value = hp.value;
  }
}

export function registerEndFollow() {
  Hooks.on("preUpdateItem", (item, change, options) => {
    if (isFollow(options) || !endKind(item)) return;
    const parent = parentOf(item);
    const update = parent && divertToParent(parent, change, item);
    if (update) parent.update(update).catch((err) => console.error(`${MODULE_ID} | updating ${parent.name} failed`, err));
  });

  Hooks.on("updateItem", (item, change, options, userId) => {
    if (userId !== game.user.id || !item.actor || item.type !== "weapon") return;
    const updates = followUpdates(item, change);
    if (!updates.length) return;
    item.actor
      .updateEmbeddedDocuments("Item", updates, { [MODULE_ID]: { follow: true } })
      .catch((err) => console.error(`${MODULE_ID} | updating the other end of ${item.name} failed`, err));
  });
}
