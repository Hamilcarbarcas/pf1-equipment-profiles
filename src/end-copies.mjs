/**
 * The off end survives copies, trades, and containers. DESIGN.md §21.8.
 *
 * PF1 makes supplements anew whenever the parent is created, from the compendium, so an edited off
 * end would come back mundane. The parent carries its children's data in
 * `flags.pf1-equipment-profiles.endPayload`, keyed by the child's compendium id, each a JSON string
 * so Foundry's deep merge can't leave old keys behind. A new child takes it on creation, along with
 * the parent's shared state (§21.7).
 */

import { MODULE_ID } from "./const.mjs";
import { endChildrenOf, endKind, parentOf } from "./double.mjs";
import { FOLLOWED, followedState } from "./end-follow.mjs";
import { isTwoHandedOnly, storedHeld } from "./hands.mjs";

const PAYLOAD = "endPayload";

/** `system` fields that belong to the copy on the actor, not to the end itself. */
const NOT_CARRIED = new Set(["links", "equipped", "held", "quantity", ...FOLLOWED]);

const lastId = (uuid) => String(uuid ?? "").split(".").at(-1) || null;

/** Compendium id PF1 made this child from. */
export const sourceIdOf = (child) => lastId(child?.flags?.pf1?.source);

/** The child's own data as the parent carries it. */
export function payloadOf(child) {
  const { name, img, system = {}, flags = {} } = child.toObject();
  for (const key of NOT_CARRIED) delete system[key];
  if (system.hp) delete system.hp.offset;
  delete flags.core;
  delete flags[MODULE_ID];
  if (flags.pf1) delete flags.pf1.source;
  return JSON.stringify({ name, img, system, flags });
}

/** The change touches something the payload carries. */
export function changesPayload(change) {
  if ("name" in change || "img" in change) return true;
  if (Object.keys(change.flags ?? {}).some((scope) => scope !== MODULE_ID && scope !== "core")) return true;
  return Object.entries(change.system ?? {}).some(([key, value]) => {
    if (NOT_CARRIED.has(key)) return false;
    return key !== "hp" || Object.keys(value ?? {}).some((k) => k !== "offset");
  });
}

const hasSupplement = (item, id) => (item.system?.links?.supplements ?? []).some((s) => lastId(s?.uuid) === id);

/** Weapons on the actor that supplement this compendium end and have none yet. */
export function missingEnd(actor, sourceId) {
  if (!sourceId) return [];
  return actor.items.filter(
    (i) => i.type === "weapon" && hasSupplement(i, sourceId) && !endChildrenOf(i).some((c) => sourceIdOf(c) === sourceId)
  );
}

/**
 * A new off end's hand. PF1 creates weapons equipped, which would put it beside a main end held
 * two-handed; it is in hand only when the main end arrived held as half of a pair (§21.3).
 */
function offEndHand(parent) {
  const held = storedHeld(parent);
  const paired = parent.system?.equipped === true && (held === "oh" || (held === "1h" && isTwoHandedOnly(parent)));
  return { equipped: paired, held: paired && held === "oh" ? "1h" : "oh" };
}

/** The data the parent carries for this end, or null. */
export function carriedData(parent, sourceId) {
  const raw = parent.flags?.[MODULE_ID]?.[PAYLOAD]?.[sourceId];
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw) ?? null;
  } catch (err) {
    console.error(`${MODULE_ID} | ${parent.name}: unreadable data for its other end`, err);
    return null;
  }
}

/**
 * What a new child takes from its parent. Carried data is the whole end: a field it lacks is at
 * PF1's default, and its actions and changes are the only ones, so the hook below replaces the
 * compendium's with it rather than merging.
 */
export function inherited(parent, sourceId, child) {
  const carried = carriedData(parent, sourceId) ?? {};
  // PF1 adds up quantities when two of the same weapon arrive together; each gets its own end.
  const hand = endKind(child) === "off" ? offEndHand(parent) : {};
  return { ...carried, system: { ...(carried.system ?? {}), ...followedState(parent, child), ...hand, quantity: 1 } };
}

/** The stored fields carried data leaves out. */
const ownFields = (item) => Object.fromEntries(Object.entries(item._source.system).filter(([key]) => NOT_CARRIED.has(key)));

export function registerEndCopies() {
  Hooks.on("preCreateItem", (item) => {
    if (!endKind(item) || !(item.parent instanceof Actor)) return;
    const sourceId = sourceIdOf(item);
    const [parent] = missingEnd(item.parent, sourceId);
    if (!parent) return;
    const data = inherited(parent, sourceId, item);
    if (carriedData(parent, sourceId)) data.system = _replace({ ...ownFields(item), ...data.system });
    item.updateSource(data);
  });

  Hooks.on("updateItem", (item, change, options, userId) => {
    if (userId !== game.user.id || !item.actor) return;

    if (endKind(item) && changesPayload(change)) {
      const parent = parentOf(item);
      const sourceId = sourceIdOf(item);
      if (!parent || !sourceId) return;
      const payload = payloadOf(item);
      if (parent.flags?.[MODULE_ID]?.[PAYLOAD]?.[sourceId] === payload) return;
      parent
        .update({ [`flags.${MODULE_ID}.${PAYLOAD}.${sourceId}`]: payload }, { render: false })
        .catch((err) => console.error(`${MODULE_ID} | saving ${item.name} on ${parent.name} failed`, err));
      return;
    }

    // PF1 just linked one weapon's end. If others arrived with it, it made only one for all of them:
    // make the next. Its own link brings this hook back for the one after.
    if (!change.system?.links?.children) return;
    for (const child of endChildrenOf(item)) {
      const [next] = missingEnd(item.actor, sourceIdOf(child)).filter((i) => i.id !== item.id);
      if (!next || !next.system.links.supplements.every((s) => lastId(s?.uuid) === sourceIdOf(child))) continue;
      next.constructor
        ._createSupplements([next], item.actor)
        .catch((err) => console.error(`${MODULE_ID} | adding the other end of ${next.name} failed`, err));
      return;
    }
  });
}
