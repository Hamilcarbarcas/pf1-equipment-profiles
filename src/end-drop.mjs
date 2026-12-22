/**
 * Dragging one end of a double weapon into a container or onto another actor. DESIGN.md §21.7.
 *
 * Half a weapon can't go anywhere alone, so the drop asks: the whole weapon, only this end, or
 * nothing. Drops on the same actor's sheet are sorting and pass through.
 */

import { CSS, MODULE_ID } from "./const.mjs";
import { endKind, parentOf } from "./double.mjs";
import { wrapMethod } from "./wrap.mjs";

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** The weapon a dragged end belongs to, or null when the item isn't an end on an actor. */
const weaponOf = (item) => (item instanceof Item && endKind(item) ? parentOf(item) : null);

/** @returns {Promise<Item|null>} the item to drop instead, or null to stop. */
async function choose(item, parent) {
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: t("PF1EP.Ends.Drop.Title"), icon: "fa-solid fa-link" },
    classes: [`${CSS}hand-prompt`],
    content: `<p>${t("PF1EP.Ends.Drop.Body", { end: `<strong>${esc(item.name)}</strong>`, weapon: `<strong>${esc(parent.name)}</strong>` })}</p>`,
    buttons: [
      { action: "whole", label: t("PF1EP.Ends.Drop.Whole"), icon: "fa-solid fa-link", default: true },
      { action: "end", label: t("PF1EP.Ends.Drop.OnlyEnd"), icon: "fa-solid fa-link-slash" },
      { action: "cancel", label: t("Cancel"), icon: "fa-solid fa-xmark" },
    ],
    rejectClose: false,
  });
  if (choice === "end") return item;
  return choice === "whole" ? parent : null;
}

/** The actor sheet hands over the dropped Item. */
async function onActorDrop(wrapped, event, item, ...args) {
  const parent = weaponOf(item);
  if (!parent || item.actor === this.actor) return wrapped(event, item, ...args);
  const next = await choose(item, parent);
  return next ? wrapped(event, next, ...args) : undefined;
}

/** The container sheet hands over the drag data. `containerId` marks a drag out of a container. */
async function onContainerDrop(wrapped, event, data, ...args) {
  const item = data?.type === "Item" && data.uuid && !data.containerId ? await fromUuid(data.uuid) : null;
  const parent = weaponOf(item);
  if (!parent) return wrapped(event, data, ...args);
  const next = await choose(item, parent);
  return next ? wrapped(event, { ...data, uuid: next.uuid }, ...args) : undefined;
}

export function registerEndDrop() {
  for (const [target, fn] of [
    ["pf1.applications.actor.abstract.ActorSheetPF.prototype._onDropItem", onActorDrop],
    ["pf1.applications.item.ContainerSheetPF.prototype._onDropItem", onContainerDrop],
  ]) {
    try {
      wrapMethod(target, fn, "MIXED");
    } catch (err) {
      console.error(`${MODULE_ID} | wrapping ${target} failed`, err);
    }
  }
}
