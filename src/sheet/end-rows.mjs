/**
 * Inventory rows of weapon ends. DESIGN.md §21.6.
 *
 * An end has no weight, price, or carried state of its own, and is equipped through the grips, so
 * the CSS blanks those cells and the controls that would copy or give away half a weapon.
 * pf1-enhanced-links nests the row under its weapon.
 */

import { CSS } from "../const.mjs";
import { endKind, parentOf } from "../double.mjs";

export function registerEndRows() {
  Hooks.on("renderActorSheet", (app, html) => {
    const actor = app.actor;
    const root = html instanceof HTMLElement ? html : html?.[0];
    for (const row of root?.querySelectorAll(".tab.inventory li.item[data-item-id]") ?? []) {
      const item = actor?.items?.get(row.dataset.itemId);
      if (endKind(item) && parentOf(item)) row.classList.add(`${CSS}end-row`);
    }
  });
}
