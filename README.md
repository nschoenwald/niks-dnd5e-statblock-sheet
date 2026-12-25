# Nik's DnD5e Statblock Sheet

![Foundry v14](https://img.shields.io/badge/Foundry-v14-orange)
[![Latest Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-dnd5e-statblock-sheet/latest/module.zip?label=latest%20downloads)](https://github.com/nschoenwald/niks-dnd5e-statblock-sheet/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-dnd5e-statblock-sheet/module.zip?label=total%20downloads)](https://github.com/nschoenwald/niks-dnd5e-statblock-sheet/releases)

**Nik's DnD5e Statblock Sheet** shows D&D 5e NPCs as compact stat blocks, just like the ones in the books. Everything
you need at the table is clickable. When you want to change something, switch to edit mode and you get the full dnd5e
NPC sheet.

Based on [5e Statblock Sheet](https://github.com/Aioros/5e-statblock-sheet) by Aioros.

---

## Compatibility

- **Foundry VTT**: V14 (14.371 or newer)
- **System**: D&D 5e 6.1 (6.1.2 or newer)
- **Languages**: English and German.

---

## Installation

This module isn't in Foundry's package browser. To install it, open **Add-on Modules** on Foundry's setup screen, click **Install Module**, paste this URL into **Manifest URL** and click **Install**:

```
https://github.com/nschoenwald/niks-dnd5e-statblock-sheet/releases/latest/download/module.json
```

---

## Features

### Two stat block sheets

The module adds two sheets for NPCs: **Stat Block 2014 (Nik)** and **Stat Block 2024 (Nik)**, matching the stat block
layouts of the two rule sets. Pick one in the NPC's sheet configuration, or set it as the default sheet for NPCs.

### Clickable stat block

- Attacks, actions, features and gear use the item when clicked; hovering shows the item's tooltip.
  Shift-click posts the item to chat without using it, right-click opens the item's sheet. Drag an item's name to the
  hotbar to make a macro.
- Ability scores, saving throws, skills and (2024) initiative roll when clicked.
- Click the hit points to edit them together with the temporary hit points: type a new value, `+5` / `-5` to change
  them, or `=5` to set them. Tab moves between the two fields, Enter or clicking elsewhere saves, Escape cancels.
  Temporary hit points also show next to the hit points whenever the NPC has any.
- Click the creature's size below its name to pick another one.
- Small circles track limited uses, recharge abilities, limited spells ("1/Day Each"), legendary actions and legendary
  resistances: an empty circle is available, a filled one is used. Click an empty circle to use it, a filled one to
  restore it. With more than 10 uses you get a number to edit instead. A spent recharge ability shows a dice button
  that rolls its recharge.
- Conditions, concentration and other active statuses show below the creature's type. An important NPC at 0 hit points
  also gets its death saves there: click the label to roll, the circles to set them.

Players who can view an NPC but don't own it see the same stat block, without using items or rolling the NPC's
abilities. Secret blocks in descriptions and the biography don't show in the stat block for anyone, not even the GM;
switch to edit mode to read them.

### View controls

The icons in the title row of the stat block, from left to right. Active ones are bright, inactive ones dimmed, and
they work with the keyboard, too:

- **Zoom** (magnifier): hover to zoom in or out (40% to 250%); click the percentage to go back to the default zoom.
- **Uses** (half-filled circle): shows or hides the circles and numbers for limited uses, recharge, and legendary
  actions and resistances.
- **Portrait**: shows the NPC's portrait next to its name, or its token if you chose that in edit mode. Click it to see
  it in full size.
- **Two Columns**: splits the stat block into two columns for wide windows.
- **Biography** (feather): shows the NPC's biography, including the public one, below the stat block.

### Edit mode

Switch the sheet to edit mode with dnd5e's toggle and the full NPC sheet appears in the same window. Switch back to
return to the stat block. Each mode has its own window size: edit mode uses the size you gave dnd5e's NPC sheets, and the
stat block the one you gave this NPC.

### Remembered per NPC

Window size, zoom, layout, and what is shown (uses, portrait, biography) are remembered per NPC and per user (shared by
all tokens of the same actor), and follow you to other browsers: the most recent change wins. Preferences for NPCs you
haven't opened in 180 days are cleaned up automatically. Until you resize an NPC's window, its height fits the stat
block.

### Limited permission

Players with Limited permission on an NPC see D&D 5e's limited view (name, portrait and biography), not the stat block.

### Settings

In **Configure Settings**. Changes show right away on open sheets of NPCs you haven't adjusted.

For the whole world, set by the GM:

- **Show Portrait by Default**: shows the portrait for NPCs you haven't toggled yet.
- **Show Uses by Default**: shows the circles for limited uses for NPCs you haven't toggled yet (default: on).
- **Show Biography by Default**: opens the biography for NPCs you haven't adjusted yet.
- **Default Layout**: one or two columns for NPCs you haven't adjusted yet (default: two columns).
- **Default Zoom (%)**: the starting zoom, 40% to 250% (default: 130%).

For yourself, used instead of the world's defaults:

- **My Default Layout** and **My Default Zoom**: handy when your screen is much larger or smaller than the GM's.

---

## Coming from 5e Statblock Sheet

This module is a separate package and can be installed next to the original. Its sheets, settings and saved window
preferences are its own: NPCs that use the original module's sheets keep them until you pick one of this module's
sheets.

---

## License

This work is licensed under the Foundry Virtual Tabletop
[EULA - Limited License Agreement for module development](https://foundryvtt.com/article/license/).
This module is licensed under the [GNU Affero General Public License v3](LICENSE). It is a modified version of
[5e Statblock Sheet](https://github.com/Aioros/5e-statblock-sheet) by Aioros, also licensed under the AGPL v3.
