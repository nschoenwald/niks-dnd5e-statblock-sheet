import { cleanUpPreferences } from "./preferences.mjs";
import { registerSettings } from "./settings.mjs";
import { StatblockSheet, StatblockSheet2014, StatblockSheet2024 } from "./statblock-sheet.mjs";

/**
 * Re-render open stat block sheets, so changed defaults show on NPCs without their own preferences.
 */
function refreshSheets() {
    for (const app of foundry.applications.instances.values()) {
        if (app instanceof StatblockSheet) app.render();
    }
}

Hooks.once("init", () => {
    const { DocumentSheetConfig } = foundry.applications.apps;
    for (const [version, sheet] of Object.entries({ 2014: StatblockSheet2014, 2024: StatblockSheet2024 })) {
        DocumentSheetConfig.registerSheet(Actor, game.system.id, sheet, {
            types: ["npc"],
            label: `NDSS.SheetNames.${version}`
        });
    }
    registerSettings(refreshSheets);
});

Hooks.once("ready", cleanUpPreferences);
