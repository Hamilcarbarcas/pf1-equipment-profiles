/** Wrap a PF1 method through libWrapper, or directly when libWrapper is off. */

import { MODULE_ID } from "./const.mjs";

/**
 * @param {string} target  global path, e.g. "pf1.documents.actor.ActorPF.prototype.prepareData"
 * @param {Function} fn    `function (wrapped, ...args)` with `this` bound
 * @param {"WRAPPER"|"MIXED"} [type]  MIXED when `fn` may skip `wrapped`
 */
export function wrapMethod(target, fn, type = "WRAPPER") {
  if (game.modules.get("lib-wrapper")?.active) {
    libWrapper.register(MODULE_ID, target, fn, type);
    return;
  }
  const path = target.split(".");
  const name = path.pop();
  const proto = path.reduce((o, key) => o?.[key], globalThis);
  const original = proto?.[name];
  if (typeof original !== "function") {
    console.warn(`${MODULE_ID} | ${target} not found; not wrapped.`);
    return;
  }
  proto[name] = function (...args) {
    return fn.call(this, (...a) => original.apply(this, a), ...args);
  };
}
