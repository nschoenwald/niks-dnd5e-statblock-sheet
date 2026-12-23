// Which parts the sheet renders, with stand-ins for Foundry's and dnd5e's classes
import assert from "node:assert/strict";
import test from "node:test";

const MODES = { PLAY: 1, EDIT: 2 };
const EDIT_PARTS = ["header", "sidebar", "features"];
const VIEW_PARTS = ["statblock", "biographyView"];

class NPCActorSheet {
    static MODES = MODES;
    static PARTS = Object.fromEntries([...EDIT_PARTS, "warnings"].map(id => [id, {}]));
    actor = { id: "npc", limited: false };
    position = { width: 700, height: 700 };
    minimized = false;
    _mode = MODES.PLAY;
    _configureRenderParts() {
        return { ...this.constructor.PARTS };
    }
    _configureRenderOptions(options) {
        options.parts ??= Object.keys(this._configureRenderParts(options));
    }
}

globalThis.dnd5e = { applications: { actor: { NPCActorSheet } } };
globalThis.foundry = { utils: {}, applications: { ux: { TextEditor: { implementation: {} } } } };
globalThis.game = { user: { id: "user", getFlag: () => undefined } };
const { StatblockSheet } = await import("../scripts/statblock-sheet.mjs");

/** Parts of a render, sorted. */
function render(sheet, options = {}) {
    sheet._configureRenderOptions(options);
    return options.parts.toSorted();
}

const ALL = [...EDIT_PARTS, ...VIEW_PARTS, "warnings"].toSorted();
const VIEW = [...VIEW_PARTS, "warnings"].toSorted();
const EDIT = [...EDIT_PARTS, "warnings"].toSorted();

test("renders everything first, then only the active mode", () => {
    const sheet = new StatblockSheet();
    assert.deepEqual(render(sheet, { isFirstRender: true }), ALL);
    assert.deepEqual(render(sheet), VIEW);
    sheet._mode = MODES.EDIT;
    assert.deepEqual(render(sheet), EDIT);
});

test("renders everything again when a closed sheet is reopened", () => {
    const sheet = new StatblockSheet();
    render(sheet, { isFirstRender: true });
    // Foundry keeps the sheet object after closing, but builds a new window
    assert.deepEqual(render(sheet, { isFirstRender: true }), ALL);
    sheet._mode = MODES.EDIT;
    assert.deepEqual(render(sheet), EDIT);
});
