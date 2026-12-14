import { MODULE_ID } from "./const.mjs";
import { registerSettings } from "./settings.mjs";
import { registerSheetHooks } from "./sheet/inventory-controls.mjs";
import { registerLayerSection } from "./sheet/layer-section.mjs";
import { registerActorSlotsSection } from "./sheet/actor-slots-section.mjs";
import { registerSlotBlocking } from "./actor-slots.mjs";
import { registerSettingsScroll } from "./sheet/settings-scroll.mjs";
import { registerUnequippedGuard } from "./unequipped.mjs";
import { listenForChildTarget, registerGrantedAttacks } from "./granted-attacks.mjs";
import { registerUnequippedRows } from "./sheet/unequipped-rows.mjs";
import { SlotStyleConfig } from "./apps/slot-style-config.mjs";
import { api } from "./api.mjs";
import { registerBuiltinRules } from "./hands.mjs";
import { registerHandWatch } from "./hand-watch.mjs";
import { registerGripConfig } from "./sheet/grip-config.mjs";
import { registerGripChips } from "./sheet/grip-chip.mjs";
import { registerShieldAC } from "./shield-ac.mjs";
import { listenForRollBonuses } from "./grip-bonus.mjs";
import { registerHeldPrep } from "./held-prep.mjs";
import { registerDoubleWatch } from "./double-watch.mjs";
import { registerEndFollow } from "./end-follow.mjs";
import { registerEndCopies } from "./end-copies.mjs";
import { registerEndDrop } from "./end-drop.mjs";
import { registerEndRows } from "./sheet/end-rows.mjs";
import { registerEndFilter } from "./browser-ends.mjs";
import { registerPilesFilter } from "./piles-filter.mjs";
import { registerGripProficiency } from "./grip-proficiency.mjs";

// roll-bonuses fires its ready hook during init, so listen before any init hook runs.
listenForRollBonuses();
listenForChildTarget();

Hooks.once("init", () => {
  registerSettings();

  game.settings.registerMenu(MODULE_ID, "slotStyleMenu", {
    name: "PF1EP.Settings.StyleMenu.Name",
    label: "PF1EP.Settings.StyleMenu.Label",
    hint: "PF1EP.Settings.StyleMenu.Hint",
    icon: "fa-solid fa-palette",
    type: SlotStyleConfig,
    restricted: true,
  });

  registerSheetHooks();
  registerLayerSection();
  registerActorSlotsSection();
  registerSlotBlocking();
  registerSettingsScroll();
  registerUnequippedGuard();
  registerGrantedAttacks();
  registerUnequippedRows();
  registerBuiltinRules();
  registerHandWatch();
  registerGripConfig();
  registerGripChips();
  registerShieldAC();
  registerHeldPrep();
  registerDoubleWatch();
  registerEndFollow();
  registerEndCopies();
  registerEndDrop();
  registerEndRows();
  registerEndFilter();
  registerPilesFilter();
  registerGripProficiency();
  game.modules.get(MODULE_ID).api = api;
});
