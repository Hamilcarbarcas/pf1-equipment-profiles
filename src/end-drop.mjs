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

/** The dragged end's parent, or null when the drop isn't an end on an actor. */
async function draggedEnd(data) {
  if (data?.type !== "Item" || !data.uuid || data.containerId) return null;
  const item = await fromUuid(data.uuid);
  if (!(item instanceof Item) || !endKind(item)) return null;
  const parent = parentOf(item);
  return parent ? { item, parent } : null;
}

/** @returns {Promise<object|null>} the drop data to go on with, or null to stop. */
async function redirect(data, { item, parent }) {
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
  if (choice === "end") return data;
  if (choice !== "whole") return null;
  return { ...data, uuid: parent.uuid, ...("itemId" in data ? { itemId: parent.id } : {}) };
}

async function onActorDrop(wrapped, event, data) {
  const found = await draggedEnd(data);
  if (!found || found.item.actor === this.actor) return wrapped(event, data);
  const next = await redirect(data, found);
  return next ? wrapped(event, next) : undefined;
}

async function onContainerDrop(wrapped, event, data) {
  const found = await draggedEnd(data);
  if (!found) return wrapped(event, data);
  const next = await redirect(data, found);
  return next ? wrapped(event, next) : undefined;
}

export function registerEndDrop() {
  for (const [target, fn] of [
    ["pf1.applications.actor.ActorSheetPF.prototype._onDropItem", onActorDrop],
    ["pf1.applications.item.ItemSheetPF_Container.prototype._onDropItem", onContainerDrop],
  ]) {
    try {
      wrapMethod(target, fn, "MIXED");
    } catch (err) {
      console.error(`${MODULE_ID} | wrapping ${target} failed`, err);
    }
  }
}
