// Tests of the logic that doesn't need Foundry: node --test tests/*.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { EXPIRATION_MS, isExpired, mergePreferences, newestPreferences } from "../scripts/preferences.mjs";
import { escapeExceptEmphasis, linkLabeledBonuses, splitAtLabel } from "../scripts/text.mjs";

// Browsers have it, older Node versions don't
RegExp.escape ??= text => text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");

const link = (text, labels) => linkLabeledBonuses(text,
    new Map(Object.entries(labels)), (match, key) => `[${key}:${match}]`);

test("links skills with several words and non-ASCII letters", () => {
    assert.equal(link("Animal Handling +5, Perception \u22121", { "animal handling": "ani", perception: "prc" }),
        "[ani:Animal Handling +5], [prc:Perception \u22121]");
    assert.equal(link("Überlebenskunst +3", { "überlebenskunst": "sur" }), "[sur:Überlebenskunst +3]");
});

test("leaves unknown labels and parts of words alone", () => {
    assert.equal(link("Lore +2, Folklore +3", { lore: "lor" }), "[lor:Lore +2], Folklore +3");
    assert.equal(link("Arcana +2", {}), "Arcana +2");
});

test("finds the size as a whole word in any case", () => {
    assert.deepEqual(splitAtLabel("Medium swarm of tiny beasts", "Tiny"),
        { before: "Medium swarm of ", match: "tiny", after: " beasts" });
    assert.equal(splitAtLabel("Destiny", "Tiny"), null);
});

test("escapes item names but keeps dnd5e's emphasis", () => {
    assert.equal(escapeExceptEmphasis('<em>A & B</em> (<img src=x onerror="y">)'),
        "<em>A &amp; B</em> (&lt;img src=x onerror=&quot;y&quot;&gt;)");
});

test("uses the newest copy of the preferences", () => {
    const older = { zoom: 1, lastViewed: 1 };
    const newer = { zoom: 2, lastViewed: 2 };
    assert.equal(newestPreferences(null, older, newer), newer);
    assert.equal(newestPreferences(newer, older), newer);
    assert.deepEqual(newestPreferences(null, undefined), {});
});

test("null removes a preference", () => {
    assert.deepEqual(mergePreferences({ zoom: 2, width: 5 }, { zoom: null }, 9), { width: 5, lastViewed: 9 });
});

test("expires unused and broken preferences", () => {
    const now = EXPIRATION_MS * 2;
    assert.equal(isExpired({ lastViewed: now - 1 }, now), false);
    assert.equal(isExpired({ lastViewed: now - EXPIRATION_MS }, now), true);
    assert.equal(isExpired({}, now), true);
    assert.equal(isExpired(null, now), true);
});
