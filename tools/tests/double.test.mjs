// Double and multi-function weapons (DESIGN.md §21): the doubleWeapon rule, pairing in the edit
// primitives, the plan's regrip knock-on, the direct-write follow-up, and mode children.
//
// Run from the module root:  node tools/tests/double.test.mjs

import assert from "node:assert/strict";

let idSeq = 0;
globalThis.foundry = {
  utils: { randomID: () => `r${++idSeq}`, deepClone: (o) => structuredClone(o), escapeHTML: (s) => s },
};
globalThis.game = { i18n: { localize: (k) => k, format: (k) => k }, user: { isGM: true, id: "u1" } };
globalThis.ui = { notifications: { warn() {}, info() {} } };
globalThis.pf1 = { config: { equipmentSlots: { wondrous: {}, armor: {}, clothing: {} }, unequippableLoot: [] } };
globalThis.libWrapper = { register() {} };
globalThis.Hooks = { on() {}, callAll() {}, call: () => true };
game.modules = { get: (id) => (id === "lib-wrapper" ? { active: true } : null) };

const src = (p) => import(new URL(`../../src/${p}`, import.meta.url));
const hands = await src("hands.mjs");
const { buildPlan, toUpdates } = await src("plan.mjs");
const { capture } = await src("capture.mjs");
const { normalize } = await src("store.mjs");
const edit = await src("edit.mjs");
const double = await src("double.mjs");
const { followUp } = await src("double-watch.mjs");
const { isUnequippedWeapon } = await src("unequipped.mjs");
const follow = await src("end-follow.mjs");
const copies = await src("end-copies.mjs");
const { gripCategory } = await src("grip-proficiency.mjs");

hands.registerBuiltinRules();

const EP = "pf1-equipment-profiles";

class Items extends Array {
  get(id) {
    return this.find((i) => i.id === id);
  }
}

function makeActor(defs, { disabled = [] } = {}) {
  const actor = {
    name: "Tester",
    uuid: "Actor.t",
    items: new Items(),
    itemFlags: { boolean: {} },
    getFlag: (scope, key) => (scope === EP && key === "disabledSlots" ? disabled : undefined),
  };
  defs.forEach((d, i) => actor.items.push(makeItem(d, i, actor)));
  return actor;
}

function makeItem(d, i, actor) {
  const flags = {};
  if (d.end || d.fixed) flags[EP] = { ...(d.end ? { end: d.end } : {}), ...(d.fixed ? { fixedPrimary: true } : {}) };
  return {
    id: d.id,
    name: d.id,
    type: d.type ?? "weapon",
    subType: d.subType ?? "real",
    _source: { name: d.id },
    sort: i * 100,
    actor,
    isPhysical: true,
    flags,
    system: {
      equipped: d.equipped ?? false,
      held: d.held,
      weaponSubtype: d.sub,
      hands: d.hands,
      equipmentSubtype: d.eqSub,
      baseTypes: [],
      weaponGroups: { total: new Set() },
      links: { children: (d.children ?? []).map((id) => ({ uuid: `Actor.t.Item.${id}` })) },
    },
    getName: () => d.id,
  };
}

/** Two-bladed sword: main end + off end, both two-handed by type. */
const tbs = (main = {}, off = {}) => [
  { id: "tbs", sub: "2h", hands: 2, children: ["tbsOff"], ...main },
  { id: "tbsOff", sub: "2h", hands: 2, end: "off", ...off },
];

function apply(actor, plan) {
  for (const u of toUpdates(actor, plan.changes)) {
    const item = actor.items.get(u._id);
    item.system.equipped = u["system.equipped"];
    if (u["system.held"]) item.system.held = u["system.held"];
  }
}

const ops = (plan) => plan.changes.map((c) => `${c.op}:${c.itemId}${c.to.held && c.op !== "unequip" ? `@${c.to.held}` : ""}`).sort();
const live = (a) => normalize(capture(a));
const eq = (a, id) => a.items.get(id).system.equipped === true;
const grip = (a, id) => hands.liveGrip(a.items.get(id));

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    console.error(`FAIL ${name}`);
    throw err;
  }
}

/* A. The pair and the rule */

check("A1 partners and main end", () => {
  const a = makeActor(tbs());
  const [main, off] = [a.items.get("tbs"), a.items.get("tbsOff")];
  assert.equal(double.partnerOf(main), off);
  assert.equal(double.partnerOf(off), main);
  assert.equal(double.mainEndOf(off), main);
  assert.ok(double.pairsOn1h(main) && double.pairsOn1h(off));
});

check("A2 both ends get 1h and oh beside the base 2h", () => {
  const a = makeActor(tbs());
  assert.deepEqual(hands.availableGrips(a.items.get("tbs")), ["2h", "1h", "oh"]);
  assert.deepEqual(hands.availableGrips(a.items.get("tbsOff")), ["2h", "1h", "oh"]);
  assert.equal(hands.defaultGrip(a.items.get("tbs")), "2h");
});

check("A3 an unlinked double-quality weapon is an ordinary two-hander", () => {
  const a = makeActor([{ id: "staff", sub: "2h", hands: 2 }]);
  assert.deepEqual(hands.availableGrips(a.items.get("staff")), ["2h"]);
});

check("A4 a disabled off hand leaves 1h unmet", () => {
  const a = makeActor(tbs(), { disabled: ["offHand"] });
  assert.deepEqual(hands.availableGrips(a.items.get("tbs")), ["2h", "oh"]);
});

check("A5 fixed primary: the off end is forced off-hand, the main end never goes off-hand", () => {
  const a = makeActor(tbs({ fixed: true }));
  assert.deepEqual(hands.availableGrips(a.items.get("tbsOff")), ["oh"]);
  assert.deepEqual(hands.availableGrips(a.items.get("tbs")), ["2h", "1h"]);
});

/* B. Pairing in live edits */

check("B1 wielding the main end defaults to two-handed, alone", () => {
  const a = makeActor(tbs());
  const p = live(a);
  assert.ok(edit.place(a, p, "mainHand", a.items.get("tbs"), { live: true }).ok);
  assert.deepEqual(ops(buildPlan(a, p)), ["equip:tbs@2h"]);
});

check("B2 the chain toggle to 1h pulls the off end into the off hand", () => {
  const a = makeActor(tbs({ equipped: true, held: "2h" }));
  const p = live(a);
  assert.ok(edit.toggleHeld(a, p, { live: true }));
  const plan = buildPlan(a, p);
  assert.deepEqual(ops(plan), ["equip:tbsOff@oh", "regrip:tbs@1h"]);
  apply(a, plan);
  assert.equal(grip(a, "tbs"), "1h");
  assert.equal(grip(a, "tbsOff"), "oh");
});

check("B3 toggling back to 2h lets the off end go", () => {
  const a = makeActor(tbs({ equipped: true, held: "1h" }, { equipped: true, held: "oh" }));
  const p = live(a);
  assert.ok(edit.toggleHeld(a, p, { live: true }));
  assert.deepEqual(ops(buildPlan(a, p)), ["regrip:tbs@2h", "unequip:tbsOff"]);
});

check("B4 the off end dropped in the off hand beside its 2h main end makes a pair", () => {
  const a = makeActor(tbs({ equipped: true, held: "2h" }));
  const p = live(a);
  assert.ok(edit.place(a, p, "offHand", a.items.get("tbsOff"), { live: true }).ok);
  assert.deepEqual(ops(buildPlan(a, p)), ["equip:tbsOff@oh", "regrip:tbs@1h"]);
});

check("B5 profile mode: the same drop isn't refused as a locked off hand", () => {
  const a = makeActor(tbs());
  const p = normalize({ version: 3, slots: { mainHand: { state: "item", item: { name: "tbs", type: "weapon", id: "tbs" }, held: "2h" } }, other: [] });
  assert.ok(edit.place(a, p, "offHand", a.items.get("tbsOff")).ok);
  assert.equal(p.slots.mainHand.held, "1h");
  assert.equal(p.slots.offHand.item.id, "tbsOff");
});

check("B6 swapping: the main end moved to the off hand puts the off end in the main hand", () => {
  const a = makeActor(tbs({ equipped: true, held: "1h" }, { equipped: true, held: "oh" }));
  const p = live(a);
  assert.ok(edit.place(a, p, "offHand", a.items.get("tbs"), { live: true }).ok);
  assert.deepEqual(ops(buildPlan(a, p)), ["regrip:tbs@oh", "regrip:tbsOff@1h"]);
});

check("B7 clearing either hand of a pair clears both ends", () => {
  for (const key of ["mainHand", "offHand"]) {
    const a = makeActor(tbs({ equipped: true, held: "1h" }, { equipped: true, held: "oh" }));
    const p = live(a);
    assert.ok(edit.clearSlot(a, p, key, { live: true }));
    assert.deepEqual(ops(buildPlan(a, p)), ["unequip:tbs", "unequip:tbsOff"], key);
  }
});

check("B8 pairing claims the off hand from a shield", () => {
  const a = makeActor([...tbs({ equipped: true, held: "2h" }), { id: "heavy", type: "equipment", subType: "shield", eqSub: "heavyShield" }]);
  const p = live(a);
  assert.ok(edit.place(a, p, "shield", a.items.get("heavy"), { live: true }).ok);
  // The 2h double weapon can't let go of the off hand by regripping, so it leaves.
  assert.deepEqual(ops(buildPlan(a, p)), ["equip:heavy", "unequip:tbs"]);
  apply(a, buildPlan(a, p));
  const q = live(a);
  assert.ok(edit.place(a, q, "mainHand", a.items.get("tbs"), { live: true }).ok);
  assert.ok(edit.toggleHeld(a, q, { live: true }));
  assert.deepEqual(ops(buildPlan(a, q)), ["equip:tbs@1h", "equip:tbsOff@oh", "unequip:heavy"]);
});

check("B9 a dagger in the off hand beside a 2h double weapon unequips it, never regrips it", () => {
  const a = makeActor([...tbs({ equipped: true, held: "2h" }), { id: "dagger", sub: "light" }]);
  const p = live(a);
  assert.ok(edit.place(a, p, "offHand", a.items.get("dagger"), { live: true }).ok);
  assert.deepEqual(ops(buildPlan(a, p)), ["equip:dagger@oh", "unequip:tbs"]);
});

check("B10 one-handed main end (taiaha): 1h alone is the single use, the off end pairs on its own", () => {
  const a = makeActor([
    { id: "taiaha", sub: "1h", children: ["taiahaOff"] },
    { id: "taiahaOff", sub: "1h", end: "off" },
  ]);
  const p = live(a);
  assert.ok(edit.place(a, p, "mainHand", a.items.get("taiaha"), { live: true }).ok);
  assert.deepEqual(ops(buildPlan(a, p)), ["equip:taiaha@1h"]);
  apply(a, buildPlan(a, p));
  const q = live(a);
  assert.ok(edit.place(a, q, "offHand", a.items.get("taiahaOff"), { live: true }).ok);
  assert.deepEqual(ops(buildPlan(a, q)), ["equip:taiahaOff@oh"]);
});

check("B11 fixed primary: the off end placed in the main hand lands in the off hand, main end at 1h", () => {
  const a = makeActor(tbs({ fixed: true }));
  const p = live(a);
  assert.ok(edit.place(a, p, "offHand", a.items.get("tbsOff"), { live: true }).ok);
  assert.deepEqual(ops(buildPlan(a, p)), ["equip:tbs@1h", "equip:tbsOff@oh"]);
});

/* C. Writes outside the planner */

check("C1 main end set 1h directly: pull the off end in", () => {
  const a = makeActor(tbs({ equipped: true, held: "1h" }));
  const next = followUp(a.items.get("tbs"));
  assert.equal(next.item.id, "tbs");
  assert.equal(next.grip, "1h");
});

check("C2 off end equipped directly off-hand: pull the main end in", () => {
  const a = makeActor(tbs({}, { equipped: true, held: "oh" }));
  const next = followUp(a.items.get("tbsOff"));
  assert.deepEqual([next.item.id, next.grip], ["tbsOff", "oh"]);
});

check("C3 main end unequipped directly: the off end goes too", () => {
  const a = makeActor(tbs({ held: "1h" }, { equipped: true, held: "oh" }));
  const next = followUp(a.items.get("tbs"));
  assert.deepEqual([next.item.id, next.wield], ["tbsOff", false]);
});

check("C4 main end set 2h directly: the off end goes", () => {
  const a = makeActor(tbs({ equipped: true, held: "2h" }, { equipped: true, held: "oh" }));
  const next = followUp(a.items.get("tbs"));
  assert.deepEqual([next.item.id, next.wield], ["tbsOff", false]);
});

check("C5 a consistent pair needs nothing, from either end", () => {
  const a = makeActor(tbs({ equipped: true, held: "1h" }, { equipped: true, held: "oh" }));
  assert.equal(followUp(a.items.get("tbs")), null);
  assert.equal(followUp(a.items.get("tbsOff")), null);
  const b = makeActor(tbs({ equipped: true, held: "2h" }));
  assert.equal(followUp(b.items.get("tbs")), null);
  assert.equal(followUp(b.items.get("tbsOff")), null);
});

check("C6 taiaha single use: unequipping the off end leaves the club in hand", () => {
  const a = makeActor([
    { id: "taiaha", sub: "1h", children: ["taiahaOff"], equipped: true, held: "1h" },
    { id: "taiahaOff", sub: "1h", end: "off" },
  ]);
  assert.equal(followUp(a.items.get("taiahaOff")), null);
  assert.equal(followUp(a.items.get("taiaha")), null);
});

/* D. Mode children */

check("D1 a mode child is in hand while its parent is", () => {
  const a = makeActor([
    { id: "slingStaff", sub: "2h", hands: 2, children: ["club"] },
    { id: "club", sub: "1h", end: "mode" },
  ]);
  const club = a.items.get("club");
  assert.ok(double.isModeChild(club));
  assert.equal(double.partnerOf(club), null);
  assert.ok(isUnequippedWeapon(club));
  a.items.get("slingStaff").system.equipped = true;
  assert.ok(!isUnequippedWeapon(club));
});

/* E. Swapping the primary end */

check("E1 swap trades the ends and both stay equipped", () => {
  const a = makeActor(tbs({ equipped: true, held: "1h" }, { equipped: true, held: "oh" }));
  const p = live(a);
  assert.ok(edit.canSwapEnds(a, p) && edit.swapEnds(a, p));
  apply(a, buildPlan(a, p));
  assert.ok(eq(a, "tbs") && eq(a, "tbsOff"));
  assert.equal(grip(a, "tbs"), "oh");
  assert.equal(grip(a, "tbsOff"), "1h");
  assert.equal(followUp(a.items.get("tbs")), null);
});

check("E2 no swap for a fixed primary, one end two-handed, or two unrelated weapons", () => {
  const fixed = makeActor(tbs({ fixed: true, equipped: true, held: "1h" }, { equipped: true, held: "oh" }));
  assert.ok(!edit.canSwapEnds(fixed, live(fixed)));
  const two = makeActor(tbs({ equipped: true, held: "2h" }));
  assert.ok(!edit.canSwapEnds(two, live(two)));
  const pair = makeActor([
    { id: "sword", sub: "1h", equipped: true, held: "1h" },
    { id: "knife", sub: "light", equipped: true, held: "oh" },
  ]);
  assert.ok(!edit.canSwapEnds(pair, live(pair)));
});

/* F. Following the parent */

check("F1 a child's shared fields go to the parent, the rest stays", () => {
  const a = makeActor(tbs());
  const [main] = a.items;
  Object.assign(main.system, { identified: true, hp: { offset: 0 } });
  const change = { system: { identified: false, enh: 1, hp: { offset: -3, base: 10 } } };
  main._source.system = main.system;
  assert.deepEqual(follow.divertToParent(main, change, a.items[1]), { "system.identified": false, "system.hp.offset": -3 });
  assert.deepEqual(change, { system: { enh: 1, hp: { base: 10 } } });
});

check("F2 a resubmitted value that matches the parent writes nothing", () => {
  const a = makeActor(tbs());
  const [main] = a.items;
  main.system.identified = true;
  const change = { system: { identified: true, hp: { offset: 0 } } };
  assert.equal(follow.divertToParent(main, change, a.items[1]), null);
});

check("F3 the parent's change reaches the child once", () => {
  const a = makeActor(tbs());
  const [main, off] = a.items;
  main.system.size = "sm";
  off.system.size = "med";
  const change = { system: { size: "sm" } };
  assert.deepEqual(follow.followUpdates(main, change), [{ _id: "tbsOff", system: { size: "sm" } }]);
  off.system.size = "sm";
  assert.deepEqual(follow.followUpdates(main, change), []);
  assert.deepEqual(follow.followUpdates(main, { system: { price: 3 } }), []);
});

check("F4 prepared hp is the parent's even with different maximums", () => {
  const a = makeActor(tbs());
  const [main, off] = a.items;
  main.system.hp = { max: 30, value: 18 };
  off.system.hp = { max: 10, value: 0 };
  follow.refreshEndHp(a);
  assert.deepEqual(off.system.hp, { max: 30, value: 18 });
});

/* G. Copies */

const withSource = (a) => {
  const [main, off] = a.items;
  main.system.links.supplements = [{ uuid: "Compendium.astora-mod.weapons.Item.srcOff" }];
  off.flags.pf1 = { source: "Compendium.astora-mod.weapons.Item.srcOff" };
  off.toObject = () => structuredClone({ name: "+1 Off", img: "x.png", system: { ...off.system, enh: 1, size: "med" }, flags: off.flags });
  return [main, off];
};

check("G1 the payload leaves out per-copy state", () => {
  const [, off] = withSource(makeActor(tbs()));
  const data = JSON.parse(copies.payloadOf(off));
  assert.equal(data.name, "+1 Off");
  assert.equal(data.system.enh, 1);
  for (const key of ["links", "equipped", "held", "size"]) assert.ok(!(key in data.system), key);
  assert.ok(!(EP in data.flags) && !("source" in data.flags.pf1));
});

check("G2 a copy's new child takes the payload and the copy's state", () => {
  const source = withSource(makeActor(tbs()))[1];
  const b = makeActor([{ id: "copy", sub: "2h" }]);
  const copy = b.items.get("copy");
  copy.system.links.supplements = [{ uuid: "Compendium.astora-mod.weapons.Item.srcOff" }];
  copy.system.identified = false;
  copy.system.size = "lg";
  copy.flags[EP] = { endPayload: { srcOff: copies.payloadOf(source) } };
  assert.deepEqual([...copies.missingEnd(b, "srcOff")].map((i) => i.id), ["copy"]);
  const data = copies.inherited(copy, "srcOff", source);
  assert.equal(data.name, "+1 Off");
  assert.deepEqual([data.system.enh, data.system.identified, data.system.size, data.system.quantity], [1, false, "lg", 1]);
});

check("G3 a weapon that has its end isn't missing one", () => {
  const a = makeActor(tbs());
  withSource(a);
  assert.equal(copies.missingEnd(a, "srcOff").length, 0);
});

check("G4 equipping or damage doesn't rewrite the payload; enchanting does", () => {
  assert.ok(!copies.changesPayload({ system: { equipped: true, held: "oh", hp: { offset: -1 } } }));
  assert.ok(!copies.changesPayload({ flags: { [EP]: { grips: ["1h"] } } }));
  assert.ok(copies.changesPayload({ system: { enh: 1 } }));
  assert.ok(copies.changesPayload({ flags: { "pf1-magic-equipment": { config: {} } } }));
});

/* H. Grip proficiency */

check("H1 a bastard sword is martial two-handed only", () => {
  const a = makeActor([{ id: "bs", sub: "1h", equipped: true, held: "2h" }]);
  const bs = a.items.get("bs");
  bs.flags[EP] = { gripProficiency: { "2h": "martial" } };
  assert.equal(gripCategory(bs), "martial");
  bs.system.held = "1h";
  assert.equal(gripCategory(bs), null);
});

check("H2 a taiaha is martial held alone at 1h, not as a double weapon", () => {
  const a = makeActor(tbs({ sub: "1h", hands: 1, equipped: true, held: "1h" }));
  const [main, off] = a.items;
  main.flags[EP] = { gripProficiency: { "1h": "martial" } };
  assert.equal(gripCategory(main), "martial");
  off.system.equipped = true;
  off.system.held = "oh";
  assert.equal(gripCategory(main), null);
});

check("H3 usable as a martial weapon in any grip, the off hand included", () => {
  const a = makeActor([{ id: "ads", sub: "1h", equipped: true, held: "oh" }]);
  const ads = a.items.get("ads");
  ads.flags[EP] = { gripProficiency: { "1h": "martial", "2h": "martial" } };
  assert.equal(gripCategory(ads), "martial");
});

/* I. Arriving on an actor: PF1 creates weapons equipped */

const arrive = (parent, end) => {
  const a = makeActor([{ id: "p", ...parent }]);
  return copies.inherited(a.items.get("p"), "src", { type: "weapon", flags: { [EP]: { end } } }).system;
};

check("I1 an off end arrives out of hand beside a two-handed or lone one-handed main end", () => {
  assert.equal(arrive({ sub: "2h", hands: 2, equipped: true, held: "2h" }, "off").equipped, false);
  assert.equal(arrive({ sub: "1h", equipped: true, held: "1h" }, "off").equipped, false);
  assert.equal(arrive({ sub: "2h", hands: 2, held: "1h" }, "off").equipped, false);
});

check("I2 an off end arrives in the other hand of a pair", () => {
  const at = (held) => {
    const s = arrive({ sub: "2h", hands: 2, equipped: true, held }, "off");
    return [s.equipped, s.held];
  };
  assert.deepEqual(at("1h"), [true, "oh"]);
  assert.deepEqual(at("oh"), [true, "1h"]);
});

const slingStaff = (equipped) => [
  { id: "sling", sub: "ranged", hands: 2, equipped, held: "2h", children: ["club"] },
  { id: "club", sub: "1h", end: "mode", equipped, held: "1h" },
];

check("I3 a mode child is equipped with its weapon and takes no hand", () => {
  assert.equal(arrive({ sub: "ranged", hands: 2, equipped: true }, "mode").equipped, true);
  const a = makeActor(slingStaff(true));
  const p = live(a);
  assert.equal(p.slots.mainHand.item.id, "sling");
  assert.notEqual(p.slots.offHand.item?.id, "club");
  assert.ok(!p.other.some((o) => o.item.id === "club"));
  assert.equal(hands.usage(a.items.get("club")), null);
  assert.deepEqual(ops(buildPlan(a, p)), []);
});

check("I4 equipping follows the weapon both ways for a mode child only", () => {
  const a = makeActor(slingStaff(false));
  const [sling, club] = a.items;
  sling.system.equipped = true;
  assert.deepEqual(follow.followUpdates(sling, { system: { equipped: true } }), [{ _id: "club", system: { equipped: true } }]);
  const change = { system: { equipped: false } };
  assert.deepEqual(follow.divertToParent(sling, change, club), { "system.equipped": false });
  const b = makeActor(tbs({ equipped: true }));
  assert.deepEqual(follow.followUpdates(b.items[0], { system: { equipped: true } }), []);
});

console.log(`double.test: ${passed} checks passed`);
