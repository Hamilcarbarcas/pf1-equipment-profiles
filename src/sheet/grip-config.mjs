/**
 * Grip config on weapons and attacks, and the Held selects it limits. DESIGN.md §17.3.
 *
 * The Grips row sits on the Details tab after Hands (weapons) or Held (attacks). Unset follows
 * type and Hands; a tick that matches that default clears the flag again, so the flag only exists
 * while it differs. The checkboxes carry no `name`, so the sheet's submit never sweeps them up.
 *
 * The item sheet's Held select shows the stored value, not the prepared one (§19.4): the sheet
 * submits every named input, so showing a forced grip would save it.
 */

import { CSS, MODULE_ID } from "../const.mjs";
import { registerSheetSection } from "../common/sheet/inject.mjs";
import { GRIP_PROFICIENCY } from "../grip-proficiency.mjs";
import { GRIPS, MAIN_GRIPS, availableGrips, derivedGrips, gripConfig, grips, hasHeld, storedHeld } from "../hands.mjs";

const t = (key) => game.i18n.localize(key);
const sameSet = (a, b) => a.length === b.length && a.every((g) => b.includes(g));

/** The Grips row follows Hands on a weapon, Held on anything else. */
const ANCHOR = {
  weapon: '.form-group:has(input[name="system.hands"])',
  other: '.form-group:has(select[name="system.held"])',
};

function gripsRow(item) {
  const current = gripConfig(item) ?? derivedGrips(item);
  const row = document.createElement("div");
  row.className = `form-group ${CSS}grips`;
  row.innerHTML = `
    <label data-tooltip="PF1EP.Grips.Hint">${t("PF1EP.Grips.Label")}${gripConfig(item) ? "" : ` <span class="${CSS}grips-default">(${t("PF1EP.Grips.Default")})</span>`}</label>
    <div class="form-fields">
      ${GRIPS.map((g) => `<label class="checkbox"><input type="checkbox" data-grip="${g}"${current.includes(g) ? " checked" : ""}> ${t(`PF1EP.Grip.${g}`)}</label>`).join("")}
    </div>`;

  row.addEventListener("change", async (event) => {
    const box = event.target.closest("input[data-grip]");
    if (!box) return;
    const list = GRIPS.filter((g) => row.querySelector(`input[data-grip="${g}"]`).checked);
    if (!list.length) {
      box.checked = true;
      ui.notifications.warn("PF1EP.Grips.NeedOne", { localize: true });
      return;
    }
    const same = sameSet(list, derivedGrips(item));
    await item.update({ [`flags.${MODULE_ID}.grips`]: same ? _del : list });
  });
  return row;
}

/** The simpler categories a weapon's grips can also count as, by its own category. */
const SIMPLER = { exotic: ["simple", "martial"], martial: ["simple"] };

const simplerFor = (item) => (item.type === "weapon" ? SIMPLER[item.system.subType] : null);

/** Exotic and martial weapons: the category each grip also counts as (§21.15). */
function proficiencyRow(item) {
  const simpler = simplerFor(item);
  const current = item.flags?.[MODULE_ID]?.[GRIP_PROFICIENCY] ?? {};
  const choices = simpler.map((key) => [key, t(pf1.config.weaponTypes[key]?._label ?? key)]);
  const select = (grip) =>
    `<label>${t(`PF1EP.Grip.${grip}`)}</label>
     <select data-grip="${grip}">
       <option value="">${t("PF1EP.Grips.ProfNone")}</option>
       ${choices.map(([key, label]) => `<option value="${key}"${current[grip] === key ? " selected" : ""}>${label}</option>`).join("")}
     </select>`;
  const row = document.createElement("div");
  row.className = `form-group ${CSS}grip-prof`;
  row.innerHTML = `
    <label data-tooltip="PF1EP.Grips.ProfHint">${t("PF1EP.Grips.ProfLabel")}</label>
    <div class="form-fields">${MAIN_GRIPS.map(select).join("")}</div>`;

  row.addEventListener("change", async (event) => {
    const el = event.target.closest("select[data-grip]");
    if (!el) return;
    await item.update({ [`flags.${MODULE_ID}.${GRIP_PROFICIENCY}.${el.dataset.grip}`]: el.value || _del });
  });
  return row;
}

/** Drop Held options the item can't take; the stored value stays so nothing changes silently. */
function limitHeld(select, allowed) {
  if (!select) return;
  for (const option of [...select.options]) {
    if (!option.value || option.selected || allowed.includes(option.value)) continue;
    option.remove();
  }
}

/** Select the stored Held, and note a forced grip beside it. */
function showStored(select, item) {
  if (!select) return;
  const own = storedHeld(item);
  if (select.value !== own && [...select.options].some((o) => o.value === own)) select.value = own;
  if (select.parentElement.querySelector(`.${CSS}held-forced`)) return;

  const forced = grips(item).find((g) => g.forced && g.met);
  if (!forced || forced.grip === own) return;
  const note = document.createElement("span");
  note.className = `${CSS}held-forced`;
  note.textContent = game.i18n.format("PF1EP.Grips.ForcedNow", {
    grip: t(`PF1EP.Grip.${forced.grip}`),
    source: forced.label ? t(forced.label) : "",
  });
  select.after(note);
}

/** One section per anchor: weapons and everything else put the Grips row after different fields. */
function registerGripsRow(kind) {
  registerSheetSection({
    id: `${MODULE_ID}.grips-${kind}`,
    host: "item",
    part: "details",
    anchor: ANCHOR[kind],
    required: true,
    when: (sheet) => sheet.isEditable && hasHeld(sheet.document) && (sheet.document.type === "weapon") === (kind === "weapon"),
    render: (sheet) => gripsRow(sheet.document),
  });
}

export function registerGripConfig() {
  registerGripsRow("weapon");
  registerGripsRow("other");
  registerSheetSection({
    id: `${MODULE_ID}.grip-proficiency`,
    host: "item",
    part: "details",
    anchor: `.${CSS}grips`,
    required: true,
    when: (sheet) => sheet.isEditable && !!simplerFor(sheet.document),
    render: (sheet) => proficiencyRow(sheet.document),
  });

  Hooks.on("renderItemSheetPF", (sheet, root) => {
    try {
      const item = sheet.document;
      if (!hasHeld(item)) return;
      const select = root.querySelector('select[name="system.held"]');
      showStored(select, item);
      limitHeld(select, availableGrips(item, { profile: true }));
    } catch (err) {
      console.error(`${MODULE_ID} | grip config failed:`, err);
    }
  });

  // The action's own Held override, and the attack dialog's per-use Held (§17.3).
  Hooks.on("renderActionSheet", (app, root) => {
    try {
      if (hasHeld(app.item)) limitHeld(root.querySelector('select[name="held"]'), availableGrips(app.item, { profile: true }));
    } catch (err) {
      console.error(`${MODULE_ID} | action Held limit failed:`, err);
    }
  });
  Hooks.on("renderActionDialog", (app, root) => {
    try {
      if (hasHeld(app.item)) limitHeld(root.querySelector('select[name="held"]'), availableGrips(app.item));
    } catch (err) {
      console.error(`${MODULE_ID} | attack dialog Held limit failed:`, err);
    }
  });
}
