/**
 * Inventory tab row: profile dropdown, Equip, Edit, New. DESIGN.md §9.
 */

import { CSS, MODULE_ID } from "../const.mjs";
import { applyProfile, isPending } from "../apply.mjs";
import { isCurrent, requirementSuffix } from "../plan.mjs";
import { getSelected, setSelected } from "../selection.mjs";
import { listProfiles } from "../store.mjs";
import { EquipWindow } from "../apps/equip-window.mjs";
import { registerSheetSection } from "../common/sheet/inject.mjs";

const esc = foundry.utils.escapeHTML;
const t = (key) => game.i18n.localize(key);

export function registerSheetHooks() {
  registerSheetSection({
    id: `${MODULE_ID}.profile-row`,
    host: "actor",
    part: "inventory",
    anchor: ".tab.inventory > header",
    required: true,
    // Swapping gear is play, not editing.
    play: "interactive",
    when: (app) => app.actor?.isOwner && ["character", "npc"].includes(app.actor.type),
    render: (app, context) => (context?.isLootSheet ? null : buildRow(app.actor)),
  });
}

function buildRow(actor) {
  const profiles = listProfiles(actor);
  const current = new Set(profiles.filter((p) => isCurrent(actor, p)).map((p) => p.id));

  let selectedId = getSelected(actor);
  if (!profiles.some((p) => p.id === selectedId)) {
    selectedId = profiles.find((p) => current.has(p.id))?.id ?? profiles[0]?.id ?? null;
  }

  const row = document.createElement("div");
  row.className = `${CSS}controls`;
  row.dataset.actorUuid = actor.uuid;

  const button = (action, icon, label) =>
    `<button type="button" data-pep="${action}"><i class="fa-solid ${icon}" inert></i> ${esc(t(label))}</button>`;

  const parts = [button("live", "fa-user-shield", "PF1EP.Controls.Equipment")];
  if (profiles.length) {
    const options = profiles
      .map((p) => {
        const mark = current.has(p.id) ? "✓ " : "";
        return `<option value="${p.id}"${p.id === selectedId ? " selected" : ""}>${mark}${esc(p.name)}${esc(requirementSuffix(actor, p))}</option>`;
      })
      .join("");
    parts.push(
      `<select class="${CSS}select" data-tooltip="PF1EP.Controls.Select">${options}</select>`,
      button("equip", "fa-shirt", "PF1EP.Controls.Equip"),
      button("edit", "fa-pen-to-square", "PF1EP.Controls.Edit")
    );
  } else {
    parts.push(`<span class="${CSS}spacer"></span>`);
  }
  parts.push(button("new", "fa-plus", "PF1EP.Controls.New"));
  row.innerHTML = parts.join("");

  const select = row.querySelector("select");
  select?.addEventListener("change", () => setSelected(actor, select.value));

  row.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-pep]");
    if (!btn) return;
    event.preventDefault();
    event.stopPropagation();
    const id = select?.value ?? null;
    const profile = profiles.find((p) => p.id === id) ?? null;
    switch (btn.dataset.pep) {
      case "live":
        EquipWindow.openLive(actor);
        break;
      case "equip":
        if (profile) applyProfile(actor, profile, { source: "sheet" });
        break;
      case "edit":
        if (profile) EquipWindow.open(actor, profile.id);
        break;
      case "new":
        EquipWindow.open(actor, null);
        break;
    }
  });

  if (isPending(actor)) {
    row.classList.add("pending");
    for (const el of row.querySelectorAll("button, select")) {
      if (el.dataset.pep !== "live") el.disabled = true;
    }
  }
  return row;
}
