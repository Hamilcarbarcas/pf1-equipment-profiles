/**
 * Item Piles: an end is never dropped, traded, or sold by itself. DESIGN.md §21.7.
 *
 * Adds one entry to Item Piles' world Item Filters. Done once per world, so a GM who removes the
 * entry keeps it removed.
 */

import { MODULE_ID } from "./const.mjs";
import { KEYS } from "./settings.mjs";

const PATH = `flags.${MODULE_ID}.end`;

export async function addPilesFilter() {
  if (!game.user.isActiveGM || !game.modules.get("item-piles")?.active) return;
  if (game.settings.get(MODULE_ID, KEYS.pilesFilter)) return;
  const api = game.itempiles?.API;
  const filters = api?.ITEM_FILTERS;
  if (!Array.isArray(filters)) return;
  if (!filters.some((f) => f.path === PATH)) {
    await api.setItemFilters([...foundry.utils.deepClone(filters), { path: PATH, filters: "off,mode" }]);
  }
  await game.settings.set(MODULE_ID, KEYS.pilesFilter, true);
}

export function registerPilesFilter() {
  Hooks.once("ready", () => {
    addPilesFilter().catch((err) => console.error(`${MODULE_ID} | adding the Item Piles filter failed`, err));
  });
}
