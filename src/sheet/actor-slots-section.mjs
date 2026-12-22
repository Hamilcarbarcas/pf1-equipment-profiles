/**
 * "Disabled Equipment Slots" block in PF1's character settings window. DESIGN.md §3.7.
 */

import { CSS, MODULE_ID } from "../const.mjs";
import { TOGGLES, disabledSet, setDisabled, toggleLabel } from "../actor-slots.mjs";
import { registerSheetSection } from "../common/sheet/inject.mjs";

const esc = (s) => foundry.utils.escapeHTML(s);
const t = (key) => game.i18n.localize(key);

function markup(actor) {
  const off = disabledSet(actor);
  const boxes = TOGGLES.map(
    (key) =>
      `<label class="checkbox"><input type="checkbox" data-pep-slot="${key}"${off.has(key) ? " checked" : ""}> ${esc(toggleLabel(key))}</label>`
  ).join("");
  return `<fieldset class="${CSS}actor-slots">
  <legend>${esc(t("PF1EP.ActorSlots.Title"))}</legend>
  <div class="${CSS}slot-toggles">${boxes}</div>
  <p class="hint">${esc(t("PF1EP.ActorSlots.Hint"))}</p>
</fieldset>`;
}

export function registerActorSlotsSection() {
  registerSheetSection({
    id: `${MODULE_ID}.disabled-slots`,
    host: "CharacterSettingsPF",
    part: "main",
    anchor: ".utility-functions",
    position: "beforebegin",
    when: (app) => app.document.isOwner && ["character", "npc"].includes(app.document.type),
    render: (app) => markup(app.document),
    activate: (app, block, { signal }) => {
      block.addEventListener(
        "change",
        () => {
          const ticked = [...block.querySelectorAll("input[data-pep-slot]:checked")];
          setDisabled(app.document, new Set(ticked.map((el) => el.dataset.pepSlot))).catch((err) =>
            console.error(`${MODULE_ID} | saving disabled slots failed`, err)
          );
        },
        { signal }
      );
    },
  });
}
