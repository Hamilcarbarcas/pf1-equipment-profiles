/**
 * Combat tab grip chip and equip toggle on weapon and attack rows. DESIGN.md §17.8.
 *
 * The chip shows the current grip; a click steps to the next grip usable now through `setGrip`,
 * so a held weapon's knock-ons and gates apply. A grip the item can no longer take is marked, and
 * a click corrects it. The toggle (weapons only) equips into the grip's hand(s) through
 * `setWielded`. Both sit right-aligned so they line up down the list; a long name ellipsizes
 * rather than pushing them out of the cell.
 */

import { CSS, MODULE_ID } from "../const.mjs";
import { GRIPS, availableGrips, gripMatters, invalidHeld, isWeaponLike, liveGrip, storedHeld } from "../hands.mjs";
import { setGrip, setWielded } from "../hand-actions.mjs";
import { providerFor } from "../held-providers.mjs";
import { isModeChild } from "../double.mjs";

const t = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

function chip(item) {
  const options = availableGrips(item).filter((g) => GRIPS.includes(g));
  const current = isWeaponLike(item) && item.system.equipped === true ? liveGrip(item) : storedHeld(item);
  const invalid = item.system.equipped === true && invalidHeld(item);
  const clickable = options.length > 1 || !options.includes(current);

  const el = document.createElement("a");
  el.className = `${CSS}grip-chip`;
  el.classList.toggle("fixed", !clickable);
  el.classList.toggle("invalid", invalid);
  el.textContent = t(`PF1EP.Grip.${current}`);

  const tips = [t(pf1.config.weaponHoldTypes[current] ?? current)];
  if (invalid) tips.push(t("PF1EP.Grips.ChipInvalid"));
  else if (clickable) tips.push(t("PF1EP.Grips.ChipCycle"));
  const own = (item.actions ?? []).filter((a) => a.hasAttack && a._source?.held).map((a) => a.name);
  if (own.length) tips.push(t("PF1EP.Grips.ChipActions", { actions: own.join(", ") }));
  el.dataset.tooltip = tips.join("<br>");

  el.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!clickable) return;
    const next = options[(options.indexOf(current) + 1) % options.length];
    setGrip(item, next, { quiet: false }).catch((err) => console.error(`${MODULE_ID} | grip chip failed`, err));
  });
  return el;
}

/** Attack items have no equipped state; they get a spacer so their chips line up. Claimed items (§20) do. */
function equipToggle(item) {
  const el = document.createElement("a");
  el.className = `${CSS}equip-toggle`;
  if (!isWeaponLike(item)) {
    el.classList.add("spacer");
    return el;
  }
  const equipped = item.system.equipped === true;
  el.classList.toggle("active", equipped);
  el.innerHTML = `<i class="fa-solid fa-hand-fist"></i>`;
  el.dataset.tooltip = t(equipped ? "PF1EP.Grips.ToggleUnequip" : "PF1EP.Grips.ToggleEquip");

  el.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const onEquip = !equipped ? providerFor(item)?.onEquip : null;
    const done = onEquip ? Promise.resolve(onEquip(item)) : setWielded(item, !equipped);
    done.catch((err) => console.error(`${MODULE_ID} | equip toggle failed`, err));
  });
  return el;
}

export function registerGripChips() {
  Hooks.on("renderActorSheetPF", (app, root) => {
    try {
      const actor = app.actor;
      // Shown in Play mode too: changing a grip is play, not editing.
      if (!actor?.isOwner || !app.isEditable || !["character", "npc"].includes(actor.type)) return;
      for (const row of root.querySelectorAll(".tab.combat li.item[data-item-id]")) {
        const item = actor.items.get(row.dataset.itemId);
        const name = row.querySelector(".item-name");
        if (!gripMatters(item) || isModeChild(item) || !name || name.querySelector(`.${CSS}hand-controls`)) continue;
        const group = document.createElement("span");
        group.className = `${CSS}hand-controls`;
        group.append(chip(item), equipToggle(item));
        name.append(group);
        // The CSS ellipsizes long names to keep the controls in view; show the full name on hover.
        const h4 = name.querySelector("h4");
        h4?.addEventListener("pointerenter", () => {
          if (h4.scrollWidth > h4.clientWidth) h4.title = h4.textContent;
          else h4.removeAttribute("title");
        });
      }
    } catch (err) {
      console.error(`${MODULE_ID} | grip chips failed:`, err);
    }
  });
}
