/**
 * Unequipped weapons: ask before using one. DESIGN.md §16. Also asks before using a weapon held
 * in a grip it can no longer take (§17.6 fallback), and before an other-hand attack a forced grip
 * forbids (§19.5).
 *
 * PF1 rolls an unequipped weapon like an equipped one; its `canUse` getter checks `equipped`
 * but nothing calls it. This wraps `Action#use`, the one entry point the sheets, hotbar, token
 * HUD, action sheet, and macros share, and asks before the use goes ahead.
 */

import { KEYS, setting } from "./settings.mjs";
import { invalidHeld, isWeaponLike } from "./hands.mjs";
import { providerFor } from "./held-providers.mjs";
import { confirmInvalidUse, confirmOtherHand } from "./hand-actions.mjs";
import { otherHandBlock } from "./grip-bonus.mjs";
import { isModeChild, parentOf } from "./double.mjs";
import { grantedBy, isGrantInactive } from "./granted-attacks.mjs";
import { wrapMethod } from "./wrap.mjs";

const TARGET = "pf1.models.components.Action.prototype.use";

let enabled = true;

/** Refreshed by the setting's onChange; `game.settings.get` is too slow for every use. */
export function setUnequippedEnabled(value) {
  enabled = value !== false;
}

export const unequippedEnabled = () => enabled;

/** A weapon (or claimed item, §20) on an actor that is not equipped. */
export function isUnequippedWeapon(item) {
  // A multi-function weapon's other form is in hand while its parent is (§21.5).
  if (isModeChild(item)) return parentOf(item).system?.equipped !== true;
  // An attack an item grants goes with that item (§22).
  if (grantedBy(item)) return isGrantInactive(item);
  return isWeaponLike(item) && !!item.actor && item.system?.equipped !== true;
}

/**
 * A claimed item's use that isn't made in hand (a torch's Light action) skips the guard; one whose
 * provider has its own unequipped flow runs that instead of the prompt (§20.1).
 * @returns {Promise<boolean|null>} null when the default prompt applies.
 */
async function providerUnequipped(item, options) {
  const provider = providerFor(item);
  if (!provider) return null;
  if (provider.usesHand && !provider.usesHand(item, options ?? {})) return true;
  if (provider.unequippedUse) return !!(await provider.unequippedUse(item, options ?? {}));
  return null;
}

/** Resolves true to go ahead. Closing the dialog cancels. */
async function confirmUse(item) {
  const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
  const escape = foundry.utils.escapeHTML;
  const parent = grantedBy(item);
  const body = parent
    ? t("PF1EP.Unequipped.GrantedBody", { item: escape(item.name), parent: escape(parent.name) })
    : t("PF1EP.Unequipped.Body", { item: escape(item.name) });
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: t("PF1EP.Unequipped.Title"), icon: "fa-solid fa-hand" },
    content: `<p>${body}</p>`,
    buttons: [
      { action: "use", label: t("PF1EP.Unequipped.UseAnyway"), icon: "fa-solid fa-sword" },
      { action: "cancel", label: t("Cancel"), icon: "fa-solid fa-xmark", default: true },
    ],
    rejectClose: false,
  });
  return choice === "use";
}

/**
 * pf1-sequential-attacks runs each attack of a sequence, and its Edit Options dialog, as another
 * use of the same action. The use that opened the sequence has asked already.
 */
const isContinued = (options) => !!(options?.sequentialAttacks?.step || options?.sequentialAttacks?.edit);

/** `this` is the action. */
async function guardedUse(wrapped, ...args) {
  const item = this.item;
  if (!item || isContinued(args[0])) return wrapped(...args);
  const options = { ...args[0], actionId: this.id };
  if (enabled && isUnequippedWeapon(item)) {
    const handled = await providerUnequipped(item, options);
    if (handled === false) return undefined;
    if (handled === null && !(await confirmUse(item))) return undefined;
  } else if (item.actor && item.system?.equipped === true && invalidHeld(item)) {
    if (!(await confirmInvalidUse(item))) return undefined;
  }
  const block = otherHandBlock(item, options);
  if (block && !(await confirmOtherHand(item, block))) return undefined;
  return wrapped(...args);
}

export function registerUnequippedGuard() {
  setUnequippedEnabled(setting(KEYS.unequippedWeapons));
  // MIXED: a cancelled use never reaches the wrapped call.
  wrapMethod(TARGET, guardedUse, "MIXED");
}
