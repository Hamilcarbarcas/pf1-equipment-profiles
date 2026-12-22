/**
 * Weapon ends out of the Items compendium browser. DESIGN.md §21.6.
 *
 * An end only means something with its weapon, which brings it. Entries tagged "Weapon End" are
 * hidden until Show weapon ends is ticked or the tag is chosen in the Tags filter.
 */

import { MODULE_ID } from "./const.mjs";

const TAG = "Weapon End";
const SHOW = "show";

export function registerEndFilter() {
  const browser = pf1.applications?.compendiumBrowser;
  if (!browser?.ItemBrowser || !browser.filters?.CheckboxFilter) {
    console.warn(`${MODULE_ID} | compendium browser not found; weapon ends stay listed.`);
    return;
  }
  const { CheckboxFilter, common } = browser.filters;

  class WeaponEndFilter extends CheckboxFilter {
    static id = "pf1ep-weapon-ends";
    static label = "PF1EP.Browser.Ends";
    static type = "weapon";
    static indexField = "system.tags";

    /** One box: no search field, no AND / OR switch. */
    get hasSearch() {
      return false;
    }

    get hasControls() {
      return false;
    }

    prepareChoices() {
      this.choices = new foundry.utils.Collection([[SHOW, { key: SHOW, label: game.i18n.localize("PF1EP.Browser.ShowEnds") }]]);
    }

    /** Always applied: an unticked box is what hides them. */
    get active() {
      return true;
    }

    /** Ticked or not, as the sidebar should show it. */
    getData() {
      const data = super.getData();
      data.active = !!this.choices?.get(SHOW)?.active;
      return data;
    }

    applyFilter(entry) {
      if (this.choices?.get(SHOW)?.active) return true;
      const tags = entry.system?.tags;
      if (!Array.isArray(tags) || !tags.includes(TAG)) return true;
      const tagFilter = this.compendiumBrowser?.filters?.find((f) => f instanceof common.TagFilter);
      return !!tagFilter?.choices?.get(TAG)?.active;
    }
  }

  browser.ItemBrowser.filterClasses.push(WeaponEndFilter);
}
