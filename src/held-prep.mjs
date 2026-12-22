/**
 * Effective grip into prepared Held. DESIGN.md §19.4.
 *
 * PF1 reads Held from prepared data (Str multiplier, combat tab, formula preview, roll data), so
 * after each actor prep the live grip is written into the prepared `system.held` and into every
 * action that has no usable Held of its own. Stored data is never written.
 *
 * The item's prepared value carries over between preps (only the changed document re-initializes),
 * so each write is marked and put back to the stored value once no override applies. PF1 rebuilds
 * the actions at every prep, from the item's value at that moment, so they are always set here.
 */

import { MODULE_ID } from "./const.mjs";
import { availableGrips, hasHeld, liveGrip, storedHeld } from "./hands.mjs";
import { isModeChild, parentOf } from "./double.mjs";
import { refreshEndHp } from "./end-follow.mjs";
import { wrapMethod } from "./wrap.mjs";

const TARGET = "pf1.documents.ActorPF.prototype.prepareData";

const normal = (held) => (held === "2h" || held === "oh" ? held : "1h");

/** Items whose prepared Held this pass overrode → the value it wrote. */
const marks = new WeakMap();

/** Write `want` over the stored grip, or put that back where this pass wrote before. */
function setItemHeld(item, want) {
  const own = storedHeld(item);
  if (want !== own) {
    item.system.held = want;
    marks.set(item, want);
    return;
  }
  if (!marks.has(item)) return;
  if (item.system.held === marks.get(item)) item.system.held = own;
  marks.delete(item);
}

/**
 * The Str multiplier a grip gives, for an action that doesn't set its own. PF1 fills in 1 before it
 * looks at the grip, so its damage preview shows ×1 for every grip; attacks work it out on their own.
 */
function setMultiplier(action, held, actor) {
  if (!action.ability || !action.hasAttack || Number.isFinite(action._source?.ability?.damageMult)) return;
  const grip = held === "oh" && actor?.changeFlags?.has("doubleSlice") ? "1h" : held;
  action.ability.damageMult = pf1.config.abilityDamageHeldMultipliers[grip] ?? 1;
}

function refreshItem(item) {
  // A multi-function weapon's other form takes its parent's grip (§21.5).
  const effective = (isModeChild(item) && liveGrip(parentOf(item))) || liveGrip(item);
  if (!effective) return;
  setItemHeld(item, effective);

  const allowed = availableGrips(item);
  for (const action of item.actions ?? []) {
    const own = action._source?.held || null;
    const held = own && allowed.includes(normal(own)) ? own : effective;
    action.held = held;
    setMultiplier(action, held, item.actor);
  }
}

/** @param {ActorPF} actor */
export function refreshHeld(actor) {
  for (const item of actor?.items ?? []) {
    if (!hasHeld(item) || !item.system || item.inContainer) continue;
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
    refreshEndHp(this);
  } catch (err) {
    console.error(`${MODULE_ID} | prepared data pass on "${this?.name}" failed:`, err);
  }
  return result;
}

/**
 * PF1 starts a use from the action's stored Held, past the prepared one. Where the stored one isn't
 * usable now, start from the prepared one instead.
 */
export function correctUseHeld(actionUse) {
  const { action, item, shared } = actionUse;
  const own = action?._source?.held;
  if (!own || shared.useOptions?.held || shared.config.held !== own || !hasHeld(item)) return;
  if (action.held && action.held !== own) shared.config.held = action.held;
}

export function registerHeldPrep() {
  wrapMethod(TARGET, prepareData);
  Hooks.on("pf1.action.configure", (actionUse) => {
    try {
      correctUseHeld(actionUse);
    } catch (err) {
      console.error(`${MODULE_ID} | Held for this use failed:`, err);
    }
  });
}
