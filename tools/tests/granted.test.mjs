// Attacks granted by an item (DESIGN.md §22): an attack child of a physical item is active, and
// usable without a prompt, only while that item is.
//
// Run from the module root:  node tools/tests/granted.test.mjs

import assert from "node:assert/strict";

globalThis.foundry = { utils: { escapeHTML: (s) => s } };
globalThis.game = { i18n: { localize: (k) => k, format: (k) => k }, user: { isGM: true, id: "u1" } };
globalThis.ui = { notifications: { warn() {}, info() {} } };
globalThis.Hooks = { on() {}, callAll() {}, call: () => true };
game.modules = { get: () => null };                                   // no libWrapper: the fallback getter

class ItemBasePF {
  get isActive() {
    return this.type === "attack" ? true : this.system.equipped === true;
  }
}
class ItemAttackPF extends ItemBasePF {}
class ItemWeaponPF extends ItemBasePF {}
globalThis.pf1 = {
  config: { equipmentSlots: { wondrous: {}, armor: {}, clothing: {} }, unequippableLoot: [] },
  documents: { item: { ItemAttackPF, ItemPF: ItemBasePF } },
};

const src = (p) => import(new URL(`../../src/${p}`, import.meta.url));
const { grantedBy, isGrantInactive, registerGrantedAttacks, listenForChildTarget } = await src("granted-attacks.mjs");
const { isUnequippedWeapon } = await src("unequipped.mjs");
registerGrantedAttacks();

class Items extends Array {
  get(id) {
    return this.find((i) => i.id === id);
  }
}
const actor = { items: new Items() };
function make(Cls, data) {
  const item = Object.assign(new Cls(), { actor, links: {}, system: { links: { children: [] } }, ...data });
  actor.items.push(item);
  return item;
}

const staff = make(ItemBasePF, { id: "staff", type: "equipment", system: { equipped: false, links: { children: [{ uuid: ".Item.bite" }] } } });
const bite = make(ItemAttackPF, { id: "bite", type: "attack", subType: "natural" });
const claw = make(ItemAttackPF, { id: "claw", type: "attack", subType: "natural" });
const sword = make(ItemWeaponPF, { id: "sword", type: "weapon", system: { equipped: false, links: { children: [{ uuid: ".Item.cut" }] } } });
const cut = make(ItemAttackPF, { id: "cut", type: "attack", subType: "weapon" });
const feat = make(ItemBasePF, { id: "feat", type: "feat", system: { links: { children: [{ uuid: ".Item.gore" }] } } });
const gore = make(ItemAttackPF, { id: "gore", type: "attack", subType: "natural" });

let n = 0;
const check = (name, fn) => {
  fn();
  n++;
  console.log(`ok ${n} ${name}`);
};

check("found by the parent's child links", () => assert.equal(grantedBy(bite), staff));
check("found by PF1's links.parent", () => {
  bite.links.parent = staff;
  assert.equal(grantedBy(bite), staff);
});
check("an attack of its own grants nothing", () => assert.equal(grantedBy(claw), null));
check("a feat's child attack isn't a granted one", () => assert.equal(grantedBy(gore), null));
check("not on an actor: nothing", () => assert.equal(grantedBy({ type: "attack" }), null));

check("staff not equipped: the bite is inactive", () => {
  assert.equal(isGrantInactive(bite), true);
  assert.equal(bite.isActive, false);
});
check("staff not equipped: the bite counts as unequipped", () => assert.equal(isUnequippedWeapon(bite), true));
check("staff equipped: the bite is active", () => {
  staff.system.equipped = true;
  assert.equal(bite.isActive, true);
  assert.equal(isUnequippedWeapon(bite), false);
});
check("other attacks keep PF1's state", () => {
  assert.equal(claw.isActive, true);
  assert.equal(gore.isActive, true);
  assert.equal(isUnequippedWeapon(claw), false);
});
check("a weapon's own attack follows the weapon", () => {
  assert.equal(cut.isActive, false);
  sword.system.equipped = true;
  assert.equal(cut.isActive, true);
});
check("the parent's own state is untouched", () => {
  staff.system.equipped = false;
  assert.equal(staff.isActive, false);
  assert.equal(isUnequippedWeapon(staff), false);              // equipment isn't a weapon
});

// The roll-bonuses Child Items target, registered through its API.
const hooks = {};
Hooks.once = (name, fn) => (hooks[name] = fn);
listenForChildTarget();
class BaseTarget {
  static get key() {
    return `target_${this.sourceKey}`;
  }
}
let registered = null;
hooks["ckl-roll-bonuses.ready"]({
  sources: { BaseTarget },
  inputs: { showEnabledLabel() {} },
  utils: { registerSource: (cls) => (registered = cls) },
});
check("the target registers under its own key", () => assert.equal(registered?.key, "target_pf1ep-child-items"));
check("a bonus on the staff reaches its bite", () => assert.deepEqual(registered._getSourcesFor(bite, [staff, sword]), [staff]));
check("and no other attack", () => {
  assert.deepEqual(registered._getSourcesFor(claw, [staff, sword]), []);
  assert.deepEqual(registered._getSourcesFor(cut, [staff]), []);
});
check("an inactive staff isn't a source, so nothing", () => assert.deepEqual(registered._getSourcesFor(bite, [sword]), []));
check("no roll-bonuses API: nothing registered, no throw", () => {
  hooks["ckl-roll-bonuses.ready"]({});
});

console.log(`\nall ${n} passed`);
