/**
 * Effective grip into prepared Held. DESIGN.md §19.4.
 *
 * PF1 reads Held from prepared data (Str multiplier, combat tab, formula preview, roll data), so
 * after each actor prep the live grip is written into the prepared `system.held` and into any
 * action whose own Held isn't usable now. Stored data is never written.
 *
 * Prepared values carry over between preps (only the changed document re-initializes), so each
 * write is marked and put back to the stored value once no override applies.
 */

import { MODULE_ID } from "./const.mjs";
import { availableGrips, hasHeld, liveGrip, rawStoredHeld, storedHeld } from "./hands.mjs";

const TARGET = "pf1.documents.actor.ActorPF.prototype.prepareData";

const normal = (held) => (held === "2h" || held === "oh" ? held : "1h");

/** Prepared holder (`item.system` or an action) → the value this pass wrote there. */
const marks = new WeakMap();

/** Write `want` over the stored `raw`, or put `raw` back where this pass wrote before. */
function setHeld(holder, want, raw) {
  if (want !== raw) {
    if (holder.held !== want) holder.held = want;
    marks.set(holder, want);
    return;
  }
  if (!marks.has(holder)) return;
  if (holder.held === marks.get(holder)) holder.held = raw;
  marks.delete(holder);
}

function refreshItem(item) {
  const effective = liveGrip(item);
  if (!effective) return;
  const raw = rawStoredHeld(item);
  setHeld(item.system, effective !== storedHeld(item) ? effective : raw, raw);

  const allowed = availableGrips(item);
  for (const action of item.actions ?? []) {
    const own = action._source?.held ?? null;
    const want = own && !allowed.includes(normal(own)) ? effective : own;
    setHeld(action, want, own);
  }
}

/** @param {ActorPF} actor */
export function refreshHeld(actor) {
  for (const item of actor?.items ?? []) {
    if (!hasHeld(item) || !item.system) continue;
    try {
      refreshItem(item);
    } catch (err) {
      console.error(`${MODULE_ID} | prepared Held for "${item.name}" on "${actor.name}" failed:`, err);
    }
  }
}

function prepareData(wrapped, ...args) {
  const result = wrapped(...args);
  try {
    refreshHeld(this);
  } catch (err) {
    console.error(`${MODULE_ID} | prepared Held pass on "${this?.name}" failed:`, err);
  }
  return result;
}

export function registerHeldPrep() {
  if (game.modules.get("lib-wrapper")?.active) {
    libWrapper.register(MODULE_ID, TARGET, prepareData, "WRAPPER");
    return;
  }
  const proto = pf1.documents.actor.ActorPF.prototype;
  const original = proto.prepareData;
  proto.prepareData = function (...args) {
    return prepareData.call(this, (...a) => original.apply(this, a), ...args);
  };
}
