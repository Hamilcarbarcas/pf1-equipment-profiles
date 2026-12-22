/**
 * Shield AC lost until the start of the next turn, for two causes:
 * - a buckler in use: –1 on off-hand and two-handed attacks, and its AC lost (DESIGN.md §17.9);
 * - a shield bash without Improved Shield Bash (§18).
 *
 * The AC loss is a code-built buff with a negative untyped `sac` Change, removed by this module
 * at the start of the actor's next turn rather than by PF1's duration, which counts whole rounds
 * and can't end partway through one (an attack of opportunity before the actor's turn).
 */

import { MODULE_ID } from "./const.mjs";
import { handsFreeNow, hasHeld, isBuckler, isShield } from "./hands.mjs";
import { wrapMethod } from "./wrap.mjs";

const TARGET = "pf1.components.ActionUse.prototype.applyConfig";
// Kept from when bucklers were the only cause, so buffs already on actors still end.
const FLAG = "bucklerArm";
const EXEMPT_GROUPS = ["bows", "crossbows"];
const IMPROVED_BASH = "improvedShieldBash";

const BUFF_NAMES = { buckler: "PF1EP.Buckler.BuffName", bash: "PF1EP.ShieldBash.BuffName" };

/** ActionUse → buckler id, for the post-use hook. */
const marked = new WeakMap();

const t = (key) => game.i18n.localize(key);

/** RAW: "You can use a bow or crossbow without penalty while carrying it." */
const exempt = (item) => EXEMPT_GROUPS.some((g) => item.system.weaponGroups?.total?.has(g));

const wornBuckler = (actor) =>
  actor?.items.find((i) => isBuckler(i) && i.system.equipped === true && !i.inContainer && !handsFreeNow(i)) ?? null;

/** A shield's AC as PF1 adds it, base plus enhancement, halved when broken (`base-character-model.mjs`). */
function shieldAC(shield) {
  const total = (Number(shield.system.armor?.value) || 0) + (Number(shield.system.armor?.enh) || 0);
  return shield.system.isBroken ? Math.floor(total / 2) : total;
}

/**
 * The shield a use bashed with, when that costs its AC (§18): PF1's Bash action (melee, with an
 * attack roll) on an equipped shield in hand. A buckler can't bash, an animated shield isn't in
 * the hand, and Improved Shield Bash keeps the AC.
 */
export function bashedShield(actionUse) {
  const item = actionUse?.item;
  const action = actionUse?.action;
  if (!isShield(item) || isBuckler(item) || item.system.equipped !== true || handsFreeNow(item)) return null;
  if (action?.actionType !== "mwak" || !action.hasAttack) return null;
  if (actionUse.actor?.itemFlags?.boolean?.[IMPROVED_BASH]) return null;
  return item;
}

/** After PF1's own pass, `rollData.action.held` holds the attack dialog's choice. */
function addPenalty(actionUse) {
  const item = actionUse.item;
  if (!actionUse.action?.hasAttack || !hasHeld(item) || exempt(item)) return;
  const held = actionUse.shared.rollData?.action?.held;
  if (held !== "oh" && held !== "2h") return;
  const buckler = wornBuckler(actionUse.actor);
  if (!buckler) return;
  actionUse.shared.attackBonus.push(`-1[${buckler.name}]`);
  marked.set(actionUse, buckler.id);
}

function applyConfig(wrapped, ...args) {
  const result = wrapped(...args);
  try {
    addPenalty(this);
  } catch (err) {
    console.error(`${MODULE_ID} | buckler penalty failed`, err);
  }
  return result;
}

/* -------------------------------------------- */
/*  AC loss                                     */
/* -------------------------------------------- */

const armBuffs = (actor) => actor.items.filter((i) => i.type === "buff" && i.flags?.[MODULE_ID]?.[FLAG]);

/** @param {"buckler"|"bash"} cause */
async function loseAC(actor, shield, cause) {
  const combat = game.combat;
  if (!combat?.started || !combat.getCombatantsByActor(actor).length) return;
  const ac = shieldAC(shield);
  if (ac <= 0) return;

  const stamp = { combat: combat.id, round: combat.round, turn: combat.turn, buckler: shield.id, cause };
  const change = { formula: `-${ac}`, target: "sac", type: "untyped", operator: "add" };
  const name = t(BUFF_NAMES[cause]);
  const existing = armBuffs(actor)[0];
  if (existing) {
    const id = Object.keys(existing._source.system.changes ?? {})[0] ?? foundry.utils.randomID(8);
    await existing.update({
      name,
      [`flags.${MODULE_ID}.${FLAG}`]: stamp,
      [`system.changes.${id}`]: change,
      "system.active": true,
    });
    return;
  }
  await actor.createEmbeddedDocuments("Item", [
    {
      type: "buff",
      name,
      img: shield.img,
      system: { subType: "temp", active: true, changes: { [foundry.utils.randomID(8)]: change } },
      flags: { [MODULE_ID]: { [FLAG]: stamp } },
    },
  ]);
}

/** Actor uuid → its last write, so two quick attacks can't each make the buff. */
const writes = new Map();

function queueLoss(actor, shield, cause) {
  const next = (writes.get(actor.uuid) ?? Promise.resolve())
    .then(() => loseAC(actor, shield, cause))
    .catch((err) => console.error(`${MODULE_ID} | ${cause} AC loss failed`, err))
    .finally(() => {
      if (writes.get(actor.uuid) === next) writes.delete(actor.uuid);
    });
  writes.set(actor.uuid, next);
}

/** At the actor's turn: the buff ends if it was made before this turn started. */
const startedBefore = (combat, stamp) =>
  stamp.combat !== combat.id || combat.round > stamp.round || (combat.round === stamp.round && combat.turn > stamp.turn);

async function onTurn(combat, changed) {
  if (!game.users.activeGM?.isSelf || !("turn" in changed || "round" in changed)) return;
  const actor = combat.combatant?.actor;
  if (!actor) return;
  const ended = armBuffs(actor).filter((b) => startedBefore(combat, b.flags[MODULE_ID][FLAG]));
  if (ended.length) await actor.deleteEmbeddedDocuments("Item", ended.map((b) => b.id));
}

async function onCombatEnd(combat) {
  if (!game.users.activeGM?.isSelf) return;
  for (const combatant of combat.combatants) {
    const actor = combatant.actor;
    const ended = actor ? armBuffs(actor).filter((b) => b.flags[MODULE_ID][FLAG].combat === combat.id) : [];
    if (ended.length) await actor.deleteEmbeddedDocuments("Item", ended.map((b) => b.id));
  }
}

export function registerShieldAC() {
  wrapMethod(TARGET, applyConfig);

  // Fires for each attack of a pf1-sequential-attacks sequence; the AC is lost from the first.
  Hooks.on("pf1.action.finished", (actionUse) => {
    const id = marked.get(actionUse);
    const buckler = id && actionUse.actor?.items.get(id);
    if (buckler) queueLoss(actionUse.actor, buckler, "buckler");
    const bashed = buckler ? null : bashedShield(actionUse);
    if (bashed) queueLoss(actionUse.actor, bashed, "bash");
  });
  Hooks.on("updateCombat", (combat, changed) => {
    onTurn(combat, changed).catch((err) => console.error(`${MODULE_ID} | buckler turn check failed`, err));
  });
  Hooks.on("deleteCombat", (combat) => {
    onCombatEnd(combat).catch((err) => console.error(`${MODULE_ID} | buckler cleanup failed`, err));
  });
}
