/**
 * Attacks granted by an item. DESIGN.md §22.
 *
 * An `attack` item that is a PF1 child of a physical item, as a supplement makes it (the Dragon
 * Staff's bite, from astora-mod's combat items), is active only while that item is: unequipped,
 * the item takes the attack with it, as PF1 does for an unequipped weapon's own Changes and
 * flags. The combat tab's strike-through and the prompt on use come from ./unequipped.mjs.
 *
 * Also a roll-bonuses target, **Child Items**: a bonus on the item reaches only the items it
 * granted (the staff's +1 effective size makes its own bite 1d8 and no other bite).
 */

import { MODULE_ID } from "./const.mjs";
import { parentOf } from "./double.mjs";

const PHYSICAL = new Set(["weapon", "equipment", "loot", "consumable", "container"]);
const TARGET = "pf1.documents.item.ItemAttackPF.prototype.isActive";
const RB_MODULE_ID = "ckl-roll-bonuses";
const t = (key) => game.i18n.localize(key);

/** The physical item an attack item is a child of, on the same actor, or null. */
export function grantedBy(item) {
  if (item?.type !== "attack" || !item.actor) return null;
  const parent = parentOf(item);
  return parent && PHYSICAL.has(parent.type) ? parent : null;
}

/** A granted attack whose item isn't active (not equipped, broken to 0 hp, in a container). */
export function isGrantInactive(item) {
  const parent = grantedBy(item);
  return !!parent && !parent.isActive;
}

export function registerGrantedAttacks() {
  if (game.modules.get("lib-wrapper")?.active) {
    libWrapper.register(MODULE_ID, TARGET, function (wrapped, ...args) {
      return isGrantInactive(this) ? false : wrapped(...args);
    }, "MIXED");
    return;
  }
  // ItemAttackPF inherits the getter from ItemBasePF; define its own over it.
  const proto = pf1.documents.item.ItemAttackPF.prototype;
  const base = Object.getPrototypeOf(proto);
  Object.defineProperty(proto, "isActive", {
    configurable: true,
    get() {
      return isGrantInactive(this) ? false : Reflect.get(base, "isActive", this);
    },
  });
}

/**
 * roll-bonuses calls its ready hook during init, so this listens at load, before any init hook.
 * The target's key is `target_pf1ep-child-items`, a boolean flag like Self's.
 */
export function listenForChildTarget() {
  Hooks.once(`${RB_MODULE_ID}.ready`, registerChildTarget);
}

/** @param {object} api - The roll-bonuses API handed to the ready hook. */
function registerChildTarget(api) {
  const BaseTarget = api?.sources?.BaseTarget;
  const showEnabledLabel = api?.inputs?.showEnabledLabel;
  if (!BaseTarget || !api.utils?.registerSource || !showEnabledLabel) {
    console.error(`${MODULE_ID} | Child Items target: roll-bonuses API not usable; the target is unavailable.`);
    return;
  }

  class ChildItemsTarget extends BaseTarget {
    /** @override */
    static get sourceKey() {
      return "pf1ep-child-items";
    }

    /** @override */
    static get journal() {
      return "";
    }

    /** @override */
    static get label() {
      return t("PF1EP.ChildTarget.Label");
    }

    /** @override */
    static get tooltip() {
      return t("PF1EP.ChildTarget.Tooltip");
    }

    /** @override */
    static get isGenericTarget() {
      return true;
    }

    /** @override */
    static getHints(_source) {
      return [this.label];
    }

    /** @override */
    static showInputOnItemSheet({ html, isEditable, item }) {
      showEnabledLabel(
        { item, journal: this.journal, key: this.key, parent: html, tooltip: this.tooltip },
        { canEdit: isEditable, inputType: "target" },
      );
    }

    /**
     * The sources are the actor's active items with this target (PF1's itemFlags), so an
     * unequipped parent gives nothing.
     * @override
     */
    static _getSourcesFor(item, sources) {
      const parent = item?.links?.parent;
      return parent ? sources.filter((source) => source.id === parent.id) : [];
    }
  }

  api.utils.registerSource(ChildItemsTarget);
}
