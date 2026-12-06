/**
 * Held-item providers. DESIGN.md §20.
 *
 * Another module claims items that aren't weapons (an improvised torch, a chair picked up off the
 * floor) and says how they're held. A claimed item is treated as a weapon everywhere hands matter:
 * it takes a hand slot, has a grip, shows the grip chip and equip toggle, and gets the unequipped
 * prompt. It stores its state in PF1's own fields, `system.equipped` and `system.held`, so nothing
 * here needs to know where a provider keeps its config.
 */

import { MODULE_ID } from "./const.mjs";

/** id → provider, in registration order. */
const providers = new Map();

/**
 * @param {string} id
 * @param {object} provider
 * @param {(item: Item) => boolean} provider.test  Claims the item. First provider to claim wins.
 * @param {(item: Item) => string[]} provider.grips  Base grips, e.g. `["1h", "oh"]`.
 * @param {boolean} [provider.capture=true]  Saved profiles include the item.
 * @param {(item: Item, options: object) => boolean} [provider.usesHand]  Whether this use (by
 *   `options.actionId`) is made with the item in hand. Defaults to true. Uses that aren't skip the
 *   unequipped prompt (a torch's Light action).
 * @param {(item: Item, options: object) => Promise<boolean>} [provider.unequippedUse]  Replaces the
 *   unequipped prompt for this item. Resolves true to go ahead with the use.
 * @param {(item: Item) => Promise<any>} [provider.onEquip]  The combat tab's equip toggle calls this
 *   instead of equipping, for a provider that asks something first (the generic improvised weapon's
 *   popover). The provider equips through `api.hands.setWielded` itself.
 */
export function registerHeld(id, provider) {
  if (!id || typeof provider?.test !== "function" || typeof provider.grips !== "function") {
    throw new Error(`${MODULE_ID} | registerHeld needs an id, test(), and grips()`);
  }
  providers.set(id, { capture: true, ...provider, id });
}

export function unregisterHeld(id) {
  providers.delete(id);
}

/** The provider claiming `item`, or null. */
export function providerFor(item) {
  if (!item || !providers.size) return null;
  for (const provider of providers.values()) {
    try {
      if (provider.test(item)) return provider;
    } catch (err) {
      console.error(`${MODULE_ID} | held provider "${provider.id}" failed`, err);
    }
  }
  return null;
}

export const isClaimed = (item) => !!providerFor(item);

/** The provider's base grips for a claimed item, or null. */
export function providerGrips(item) {
  const provider = providerFor(item);
  if (!provider) return null;
  try {
    const list = provider.grips(item);
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.error(`${MODULE_ID} | held provider "${provider.id}" grips failed`, err);
    return [];
  }
}
