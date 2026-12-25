# Changelog

All notable changes to this project will be documented in this file.

## Unreleased

### Changed
- **No secrets in the stat block**: Secret blocks in descriptions and the biography no longer show in the stat block, not even for GMs and owners. They are still there in edit mode.

## 14.5.1

### Fixed
- **Broken edit mode**: Edit mode lost its layout if the NPC's sheet had been closed and opened again before.

## 14.5.0

### Added
- **Hide the uses circles**: A new icon in the stat block's title row shows or hides the circles for limited uses, recharge and legendary actions and resistances. It is remembered per NPC like the portrait and the two columns, and on by default. A new world setting changes that default.
- **Roll recharge**: A spent recharge ability shows a dice button that rolls its recharge.
- **Conditions and death saves**: Conditions and concentration show below the creature's type, and so do the death saves of important NPCs at 0 hit points.
- **Drag to the hotbar**: Drag the name of an attack, action or feature to the hotbar to make a macro.
- **Your own defaults**: Every user can set a personal default layout and zoom.
- **Public biography**: The biography below the stat block includes the public one.
- All settings have a description now.

### Changed
- **Faster sheets**: Stat blocks open and update faster, without elements popping in late.
- **Clearer icons**: The title row icons work with the keyboard, and inactive ones are dimmed, so they are easy to tell apart on light and dark sheets.
- Edit mode uses the size you gave D&D 5e's own NPC sheets, separate from the stat block's size.
- Clicking the portrait shows it in full size. It is the token's image if you chose that in edit mode, and videos work, too.

### Fixed
- Players who can only view an NPC could roll its abilities, saves and skills.
- Secret text in descriptions was missing for GMs and owners.
- The hit point maximum ignored bonuses to it.
- Long names no longer run under the icons in the title row.
- Large stat blocks no longer open partly below the screen.
- The saved window size was sometimes overwritten when a window was minimized or the browser window got smaller.
- Special characters in item names could break the stat block.
- The name of some actions appeared in the middle of the text.
- Escape while editing hit points or the size closed the window instead of only cancelling.
- Spells link to the right copy when several features grant the same spell.

## 14.4.1

### Changed
- **Uses circles turned around**: For limited uses, recharge, limited spells and legendary actions and resistances, an empty circle now means available and a filled circle means used. Click an empty circle to use it, a filled one to restore it.

## 14.4.0

### Added
- **Change the size from the stat block**: Click the creature's size below its name (e.g. "Large") and pick another one, without switching to edit mode.
- **Legendary actions and resistances**: The stat block shows how many are left as small circles. Click them to spend or restore one.
- **Limited uses and recharge**: Abilities with limited uses or recharge show what is left in the same way, and so do limited spells ("1/Day Each").

### Fixed
- Actions without a description, or with plain text only, no longer lose their name.

### Changed
- Requires Foundry 14.371 and D&D 5e 6.1.2 or newer.

## 14.3.1

### Changed
- **Foundry 14.371**: Verified with Foundry 14.371. Nothing else changes.

## 14.3.0

### Added
- **Temporary hit points from the stat block**: Clicking the hit points now also shows a field for temporary hit points, so you can give an NPC temp HP without switching to edit mode. Tab moves between the fields, Enter or clicking elsewhere saves both, Escape cancels.

## 14.2.2

### Fixed
- **Carolingian UI**: The portrait is now really kept free of the header color overlay; 14.2.1 didn't work in a real game.

## 14.2.1

### Fixed
- **Carolingian UI**: The header color overlay is back on the stat block, as on other NPC sheets. Only the portrait is kept free of it, so it shows its real colors.

## 14.2.0

### Added
- **Temporary hit points**: When an NPC has temporary hit points, the stat block shows them next to its hit points, and you can click them to change them like hit points.
- **More ways to click an action**: Shift-click an action or gear item to post it to chat without using it. Right-click it to open the item's sheet.

### Improved
- Changing a default setting (layout, zoom, biography, portrait) now updates open stat blocks right away.
- The **Default Zoom** setting goes up to 250%, like the zoom buttons.

## 14.1.2

### Changed
- New default settings: stat blocks open in **two columns** at **130%** zoom. Worlds where a GM already changed these settings keep their values, and NPCs you already adjusted keep theirs.

## 14.1.1

### Fixed
- **Carolingian UI**: The portrait and title of the stat block were tinted by the header color overlay that Carolingian UI draws on NPC sheets. The overlay is now only shown in edit mode, where the sheet has a header.

## 14.1.0

### Added
- **Portrait toggle**: A new button in the stat block's title row shows or hides the NPC's portrait, remembered per NPC. The **Show Portrait** setting is now **Show Portrait by Default** and applies to NPCs you haven't toggled yet.

### Fixed
- **Limited NPCs**: Players with Limited permission saw an empty sheet. They now see the usual limited view with the NPC's name, portrait and biography.
- **Hit points**: Typing `+5` or `-5` into the stat block's hit points could set them to 5 or 0 instead of changing them. Changes now work as on the regular sheet, including `=` to set a value, and stay within the maximum.
- **Skills, abilities and saves**: Skills with more than one word (Animal Handling, Sleight of Hand) can be rolled from the stat block now. Ability, save and skill rolls also work when D&D 5e runs in another language, such as German.
- **Zoom**: Zooming out stops at 40% instead of breaking the layout, and zooming in stops at 250%. Reset now goes to the default zoom from the settings, and stays reset on your other browsers.
- **Gear**: The gear list keeps D&D 5e's sorting and item names, and a gear text you entered in the stat block override is shown as you wrote it.
- **Preferences**: Changes made on another browser now show up on this one. Users who share a browser keep separate preferences. The window height fit on first opening now leaves room when the biography is shown by default.

### Improved
- The sheet saves your preferences far less often: when you change something and when you open an NPC, no longer on every update of the NPC or every move of the window.

## 14.0.1

### Improved
- Removed leftover code from older D&D 5e versions. No visible changes.

## 14.0.0

First release as Nik's DnD5e Statblock Sheet, based on 5e Statblock Sheet by Aioros.

### Added
- **Free resizing and zoom**: Resize the window to any size and zoom the stat block in or out. Size, zoom, layout and biography visibility are remembered per NPC.
- **Preferences follow you**: Your sheet preferences are shared between your browsers. Old preferences of NPCs you haven't opened in 180 days are cleaned up.
- **Defaults**: World settings for the default layout, zoom and biography visibility.
- **Show Portrait**: A world setting to show the NPC's portrait next to its name.
- **German translation.**

### Fixed
- Resizing the sheet in edit mode no longer snaps back to the stat block size after every change.
