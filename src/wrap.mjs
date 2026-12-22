/** Wrap a PF1 method through libWrapper. */

import { MODULE_ID } from "./const.mjs";

/**
 * @param {string} target  global path, e.g. "pf1.documents.ActorPF.prototype.prepareData"
 * @param {Function} fn    `function (wrapped, ...args)` with `this` bound
 * @param {"WRAPPER"|"MIXED"} [type]  MIXED when `fn` may skip `wrapped`
 */
export function wrapMethod(target, fn, type = "WRAPPER") {
  libWrapper.register(MODULE_ID, target, fn, type);
}
