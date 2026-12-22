/**
 * Grip bonus: a ckl-roll-bonuses bonus that gives the weapons it targets a grip while its source
 * is active. DESIGN.md §19.
 *
 * The source's own targets pick the weapons; an inactive source is invisible to roll-bonuses'
 * join, so the grip ends with it. Nothing is written to the weapon.
 *
 * Dormant without roll-bonuses: its ready hook never fires and no rule is registered.
 */

import { MODULE_ID } from "./const.mjs";
import { baseGrips, grips, hasHeld, isShield, isWeaponLike, registerRule, storedHeld, usage, watchFlag } from "./hands.mjs";

const RB_MODULE_ID = "ckl-roll-bonuses";
export const GRIP_RULE = "rollBonusGrip";
const GRIP_CHOICES = ["1h", "oh"];

/** The registered class and roll-bonuses' API, once its ready hook has handed them over. */
let BonusClass = null;
let rbApi = null;

const t = (key) => game.i18n.localize(key);
const flagKey = (field) => `${BonusClass.key}-${field}`;
const flagOf = (source, field) => source?.getFlag?.(RB_MODULE_ID, flagKey(field));

/** The bonus's presence flag, once registered. */
export const gripBonusKey = () => BonusClass?.key ?? null;

/** Test seam: install a bonus class and API without roll-bonuses. */
export function setGripBonusBackend(cls, api) {
  BonusClass = cls;
  rbApi = api;
}

/* -------------------------------------------- */
/*  Sources                                     */
/* -------------------------------------------- */

/** One source's settings. Unset fields read as the select's first choice. */
export function sourceConfig(source) {
  const grip = flagOf(source, "grip");
  return {
    source,
    grip: GRIP_CHOICES.includes(grip) ? grip : "1h",
    mode: flagOf(source, "mode") === "allow" ? "allow" : "force",
    noOtherHand: flagOf(source, "noOtherHand") === true,
  };
}

/** Settings of every active Grip source targeting this item. */
export function gripSources(item) {
  if (!BonusClass || !rbApi?.utils?.handleBonusesFor || !hasHeld(item) || !item.actor) return [];
  if (!item.actor.itemFlags?.boolean?.[BonusClass.key]?.sources?.length) return [];
  const out = [];
  try {
    rbApi.utils.handleBonusesFor(item, (_bonusType, source) => out.push(sourceConfig(source)), { specificBonusType: BonusClass });
  } catch (err) {
    console.error(`${MODULE_ID} | grip bonus: resolving sources for "${item?.name}" failed:`, err);
    return [];
  }
  return out;
}

/* -------------------------------------------- */
/*  The rule (§19.3)                            */
/* -------------------------------------------- */

// The source being active is the requirement; one function per source keeps profile badges apart.
const requirements = new WeakMap();
function requiresFor(source) {
  let fn = requirements.get(source);
  if (!fn) {
    fn = () => true;
    requirements.set(source, fn);
  }
  return fn;
}

const entryOf = (cfg) => ({ grip: cfg.grip, requires: requiresFor(cfg.source), label: cfg.source.name, icon: "fa-hand", source: cfg.source });

const warned = new Set();

/** Forces counts only where the weapon can't take the grip without it. */
function forceEntry(item) {
  const base = baseGrips(item);
  const forces = gripSources(item).filter((c) => c.mode === "force" && !base.includes(c.grip));
  if (!forces.length) return null;
  if (new Set(forces.map((c) => c.grip)).size > 1 && !warned.has(item.uuid)) {
    warned.add(item.uuid);
    console.warn(`${MODULE_ID} | grip bonus: "${item.name}" is forced into different grips; using "${forces[0].source.name}".`);
  }
  return entryOf(forces[0]);
}

function registerGripRule() {
  registerRule(GRIP_RULE, {
    applies: (item) => gripSources(item).length > 0,
    add: (item) =>
      gripSources(item)
        .filter((c) => c.mode === "allow")
        .map(entryOf),
    force: forceEntry,
    lapse: "regrip",
  });
}

/* -------------------------------------------- */
/*  Other hand can't attack (§19.5)             */
/* -------------------------------------------- */

/** A use of `item` with the other hand: an off-hand weapon, a shield attack, or a Held of OH. */
function otherHandUse(item, options = {}) {
  if (isShield(item)) {
    if (item.system?.equipped !== true) return false;
    const action = options.actionId ? item.actions?.get?.(options.actionId) : item.defaultAction;
    return !!action?.hasAttack;
  }
  if (isWeaponLike(item) && item.system?.equipped === true) return usage(item)?.side === "off";
  return hasHeld(item) && storedHeld(item) === "oh";
}

/**
 * The forced grip that forbids this use, or null.
 * @returns {{source: Item, weapon: Item}|null}
 */
export function otherHandBlock(item, options = {}) {
  const actor = item?.actor;
  if (!actor || !BonusClass || !actor.itemFlags?.boolean?.[BonusClass.key]?.sources?.length) return null;
  if (!otherHandUse(item, options)) return null;
  for (const weapon of actor.items) {
    if (weapon === item || !isWeaponLike(weapon) || weapon.system?.equipped !== true || weapon.inContainer) continue;
    const g = grips(weapon).find((e) => e.forced && e.met && e.rule === GRIP_RULE);
    if (g && sourceConfig(g.source).noOtherHand) return { source: g.source, weapon };
  }
  return null;
}

/* -------------------------------------------- */
/*  Registration                                */
/* -------------------------------------------- */

const gripLabel = (grip) => t(`PF1EP.Grip.${grip}`);

/** @param {object} api - The roll-bonuses API handed to the ready hook. */
function registerBonus(api) {
  const BaseBonus = api?.sources?.BaseBonus;
  const inputs = api?.inputs;
  if (!BaseBonus || !api.utils?.registerSource || !api.utils?.handleBonusesFor || !inputs?.keyValueSelect || !inputs?.checkboxInput) {
    console.error(`${MODULE_ID} | grip bonus: roll-bonuses API not usable; the bonus type is unavailable.`);
    return;
  }

  class GripBonus extends BaseBonus {
    /** @override */
    static get sourceKey() {
      return "pf1ep-grip";
    }

    /** @override */
    static get journal() {
      return "";
    }

    /** @override */
    static get label() {
      return t("PF1EP.GripBonus.Label");
    }

    /** @override */
    static get tooltip() {
      return t("PF1EP.GripBonus.Tooltip");
    }

    /**
     * @override
     * @param {ItemPF} source
     */
    static getHints(source) {
      const cfg = sourceConfig(source);
      const mode = t(cfg.mode === "allow" ? "PF1EP.GripBonus.Allows" : "PF1EP.GripBonus.Forces");
      const hints = [`${mode} ${gripLabel(cfg.grip)}`];
      if (cfg.noOtherHand) hints.push(t("PF1EP.GripBonus.NoOtherHand"));
      return hints;
    }

    /**
     * Presence and payload; roll-bonuses reads presence off the boolean flag.
     * @override
     * @param {ItemPF} item
     * @param {{grip?: string, mode?: string, noOtherHand?: boolean}} [config]
     */
    static async configure(item, { grip = "1h", mode = "force", noOtherHand = false } = {}) {
      // The flags are a Set, so an update writes the whole list.
      const flags = new Set(item.system.flags?.boolean ?? []).add(this.key);
      await item.update({
        "system.flags.boolean": [...flags],
        flags: {
          [RB_MODULE_ID]: {
            [`${this.key}-grip`]: grip,
            [`${this.key}-mode`]: mode,
            [`${this.key}-noOtherHand`]: !!noOtherHand,
          },
        },
      });
    }

    /**
     * @override
     * @param {{html: HTMLElement, isEditable: boolean, item: ItemPF}} options
     */
    static showInputOnItemSheet({ html, isEditable, item }) {
      const common = { item, journal: this.journal, parent: html, tooltip: this.tooltip };
      const opts = { canEdit: isEditable, inputType: "bonus" };
      inputs.keyValueSelect(
        {
          ...common,
          key: `${this.key}-mode`,
          label: t("PF1EP.GripBonus.Mode"),
          choices: [
            { key: "force", label: t("PF1EP.GripBonus.Forces") },
            { key: "allow", label: t("PF1EP.GripBonus.Allows") },
          ],
        },
        opts
      );
      inputs.keyValueSelect(
        { ...common, key: `${this.key}-grip`, label: t("PF1EP.GripBonus.Grip"), choices: GRIP_CHOICES.map((g) => ({ key: g, label: gripLabel(g) })) },
        opts
      );
      inputs.checkboxInput({ ...common, key: `${this.key}-noOtherHand`, label: t("PF1EP.GripBonus.NoOtherHand") }, opts);
    }
  }

  try {
    api.utils.registerSource(GripBonus);
    GripBonus.init?.();
    BonusClass = GripBonus;
    rbApi = api;
    watchFlag(GripBonus.key);
    registerGripRule();
  } catch (err) {
    console.error(`${MODULE_ID} | grip bonus: registering the roll-bonuses bonus failed:`, err);
  }
}

/** Registered at import: roll-bonuses fires its ready hook during init. */
export function listenForRollBonuses() {
  Hooks.once(`${RB_MODULE_ID}.ready`, registerBonus);
}

/** Test seam: the rule without roll-bonuses. */
export const registerGripRuleForTests = registerGripRule;
