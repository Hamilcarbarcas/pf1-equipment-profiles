# Changelog

All notable changes to this module are documented here. Release notes are taken from the section
matching each release tag.

## [Unreleased]

### Changed
- **Requires Foundry v14 and PF1 v12.** Use an earlier release on Foundry v13.
- **libWrapper is required.** It was recommended before.
- **Disabled Equipment Slots** moved from the character sheet's Settings tab, which PF1 v12 removed,
  to its settings window.
- The Inventory tab row, the grip chip, and the equip toggle work in the sheet's Play mode.
- The damage shown on the Combat tab uses the Strength multiplier for the weapon's grip. PF1 v12
  shows ×1 for every grip.

### Fixed
- Items inside a container are never matched, equipped, or counted as held. PF1 v12 lists them with
  the actor's other items.

### Added
- **Attacks an item grants** (an attack added with the item, as a supplement, like the Dragon
  Staff's bite) are active only while that item is equipped; otherwise they're grayed out and ask
  before attacking, like an unequipped weapon.
- **Child Items target for Roll Bonuses:** a bonus on an item reaches only the items it adds as
  its children, such as an attack it grants.
- **Double weapons:** a double weapon's off end is its own weapon item, linked to the main end, so
  spells and effects can target one end. The two ends move together: setting one end one-handed
  puts the other end in the off hand, putting an end in the off hand brings the other end into the
  main hand one-handed, going two-handed or putting either end away frees both. Either end can be
  primary unless the weapon is marked fixed-primary. A double weapon whose main end is one-handed
  (the taiaha) can still be held alone as a one-handed weapon. Also applies to the PF1 inventory
  equip toggle and the Held select. `api.double` gives `partnerOf`, `mainEndOf`, `parentOf`,
  `endChildrenOf`, `endKind`, `isDoubleEnd`, `isModeChild`.
- **Swap ends:** with both ends of a double weapon in hand, a button under the equipment window's
  chain swaps which end is primary.
- **Both ends are one object:** identified, carried, broken, size, and hit points are shared,
  whichever end you change them on. Copying, trading, or packing the weapon keeps the other end's
  enchantments. Dragging one end into a container or onto another character asks whether to move
  the whole weapon. With Item Piles, an end can't be dropped, traded, or sold alone (a filter is added to
  its Item Filters once per world).
- **Weapon ends hidden in the Items browser:** items tagged `Weapon End` are left out of the
  compendium browser until **Show weapon ends** is ticked, or the tag is chosen in the Tags filter.
- **Grip Proficiency** on exotic and martial weapons: a grip in which the weapon also counts as a
  simpler category, such as a bastard sword, martial in two hands.
- **Multi-function weapons:** a weapon's other form (a sling staff's club) can be a linked child
  weapon. It's equipped with its weapon, takes the weapon's grip, and never takes a hand.
- **Other modules' items can be held like weapons** (held-item providers, `api.hands.registerHeld`):
  they take a hand, have a grip, show the grip chip and equip toggle on the Combat tab, get the
  unequipped prompt, and show in the equipment window's hand slots. A provider can keep its items out
  of saved profiles, skip the prompt for uses not made in hand, or ask something before equipping.
  `api.hands` also gains `setWielded` and `isWeaponLike`.
- **Shield bash costs the shield's AC** until the start of your next turn, as the rules say, unless
  you have Improved Shield Bash (read from the `improvedShieldBash` boolean flag). Uses the same
  temporary buff as the buckler's arm-in-use rule.
- **Equipment window:** a paper doll with your portrait, icon slots for every PF1 equipment slot,
  main and off hand, two ring slots, and two bars for any number of items: one for clothing, one
  for everything else. Opened from the **Equipment** button on the Inventory tab, it equips your
  character directly: drag an item onto a slot, or select a slot and click an item.
  Double-click or right-click a slot to unequip it.
- **Equipment profiles:** pick a profile from the Inventory tab's dropdown and **Equip** it, or
  **Edit** it or make a **New** one in the same window, without changing what you're wearing. A ✓
  marks profiles that are already fully equipped. In a profile, slots can be set to an item,
  **Empty**, or **Ignore**.
- From the equipment window, **Save to Profile** and **Save as New** save what you're wearing.
- A chain between the hands shows and switches the grip. A two-handed weapon shows in both hand
  slots.
- Equipping changes only what needs changing, sets each weapon's hold to match its hand, and
  reports items it couldn't find, including ones packed in a container.
- Items are matched by name, so profiles survive packing, unpacking, and identification.
- **Disabled Equipment Slots** on the character sheet's Settings tab: turn off slots a character
  can't use. They disappear from the equipment window, and items needing them can't be equipped
  from anywhere.
- **Over Armor** slot for armor worn over another suit, tucked under the Armor slot until used,
  with a warning when it's over heavy armor. Armor gets a **Wearable with other armor** checkbox
  on its Advanced tab; armored coats and kilts are on by default.
- **Slot Icons** settings (GM): pick the icon for each empty slot, and set the icons' color and
  hue.
- **Announce in Chat** setting: post a card listing what changed.
- **Unequipped weapons** are grayed out and struck through on the Combat tab, and attacking with
  one asks first, with an **Attack Anyway** option. Covers the sheet, hotbar, token HUD, and
  macros. Turn it off with the **Unequipped Weapons** setting.
- **Shield slot:** shields have their own slot, tucked behind the off hand. A buckler, or a
  shield while animated, leaves the off hand free, so a buckler and an off-hand weapon can be
  worn together. Saved profiles move their shield over on their own.
- **Grips:** the Combat tab shows the grip of each weapon and each attack with an attack roll
  (1H, 2H, OH) beside its name; click it to switch. Weapons and attacks get a **Grips** row on the
  Details tab to set which grips they can take, and the Held choices offer only those.
- **Equip toggle:** a fist beside each weapon's grip on the Combat tab equips or unequips it.
  Equipping puts the weapon in the hand(s) its grip names and unequips whatever was there.
- **Animated shields:** while a buff with the boolean flag `animatedShield` is active, the shield
  needs no hand. When it ends, choose **Re-grab** or **Drop**.
- **Grip bonus** (needs Roll Bonuses): a buff or feature with the **Grip (Equipment Profiles)**
  bonus gives the weapons it targets a one-handed or off-hand grip while it's active. **Forces**
  makes it the only grip (a polearm choked up); **Allows** offers it beside the weapon's own (a
  lance while mounted). Optionally, attacks with the other hand ask first. Nothing is written to
  the weapon, so the grip ends cleanly with the buff; if something is then in the way, choose
  **Regrip Two-Handed** or **Stow**.
- **PF1's Strength multiplier follows the grip** on the Combat tab and in rolls, including a
  weapon whose stored Held it can't take (a greatsword stored as one-handed now gets 1.5×).
- **Bucklers:** attacking off-hand or two-handed with a buckler worn takes –1 and, in combat,
  costs the buckler's AC until the start of your next turn. Bows and crossbows don't count.
- API at `game.modules.get("pf1-equipment-profiles").api`, with equip gates and hooks for other
  modules, and hand rules under `api.hands`.

### Fixed
- The character sheet's **Settings** tab no longer jumps back to the top when you tick a box on
  it, including PF1's own settings.
- Hand prompts now go to the same user as the rest of the actor's turn work (`actor.activeOwner`),
  rather than a separate copy of its owner order.

---

Earlier releases: see [GitHub Releases](https://github.com/Hamilcarbarcas/pf1-equipment-profiles/releases).

### Changed
- The **Equipment Profiles** section is hidden on armor that isn't marked wearable over other armor. Tick it under **Optional Sections** on the Advanced tab to show it (shared sheet kit 1.8.0).
