import { MODULE_ID } from "./constants.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Preferences of NPCs that weren't opened for this long are deleted. */
export const EXPIRATION_MS = 180 * DAY_MS;

/** How often the cleanup runs, and how often opening an NPC marks its preferences as used. */
export const REFRESH_MS = 7 * DAY_MS;

/** Prefix of the localStorage keys holding sheet preferences: `<prefix><userId>.<actorId>`. */
export const STORAGE_PREFIX = `${MODULE_ID}.sheetPrefs.`;

/* -------------------------------------------- */
/*  Logic without Foundry (tested in tests/)    */
/* -------------------------------------------- */

/**
 * The most recently saved of several copies of the preferences; the first one wins a tie.
 * @param {...(object|null|undefined)} copies
 * @returns {object}
 */
export function newestPreferences(...copies) {
    return copies.reduce((newest, copy) => {
        if (!copy || (typeof copy !== "object")) return newest;
        return !newest || ((copy.lastViewed ?? 0) > (newest.lastViewed ?? 0)) ? copy : newest;
    }, null) ?? {};
}

/**
 * Apply changes to preferences. `null` removes a value, so the default applies again.
 * @param {object} prefs
 * @param {object} updates
 * @param {number} now
 * @returns {object}
 */
export function mergePreferences(prefs, updates, now) {
    const merged = { ...prefs, ...updates, lastViewed: now };
    for (const [key, value] of Object.entries(updates)) {
        if (value === null) delete merged[key];
    }
    return merged;
}

/**
 * Were these preferences last used too long ago to keep them (or are they broken)?
 * @param {*} prefs
 * @param {number} now
 * @returns {boolean}
 */
export function isExpired(prefs, now) {
    const lastViewed = prefs?.lastViewed;
    return !lastViewed || ((now - lastViewed) >= EXPIRATION_MS);
}

/* -------------------------------------------- */

/**
 * The current user's sheet preferences for one actor: size, zoom, layout and visibility.
 * They are kept in localStorage (available right after a write) and in a user flag (synced to the user's other
 * browsers). The newer copy wins, by `lastViewed`, which every save updates.
 */
export class SheetPreferences {
    /** @param {string} actorId */
    constructor(actorId) {
        this.#actorId = actorId;
    }

    #actorId;

    /** Last saved values, in case localStorage isn't available and the flag hasn't been updated yet. */
    #memory = null;

    /** Includes the user, so users sharing a browser keep their own. */
    get #storageKey() {
        return `${STORAGE_PREFIX}${game.user.id}.${this.#actorId}`;
    }

    /** @returns {object} */
    get() {
        let local = null;
        try {
            local = JSON.parse(localStorage.getItem(this.#storageKey) ?? "null");
        } catch {
            // Not available or broken: use the other copies
        }
        return newestPreferences(this.#memory, local, game.user.getFlag(MODULE_ID, `sheetPrefs.${this.#actorId}`));
    }

    /**
     * @param {object} updates  Changed values. `null` removes the saved value, so the default applies again.
     * @returns {Promise}
     */
    async update(updates) {
        const prefs = this.#memory = mergePreferences(this.get(), updates, Date.now());
        try {
            localStorage.setItem(this.#storageKey, JSON.stringify(prefs));
        } catch {
            // Not available or full: the flag is enough
        }
        const flag = { ...updates, lastViewed: prefs.lastViewed };
        for (const [key, value] of Object.entries(updates)) {
            if (value === null) flag[key] = _del;
        }
        return game.user.update({ flags: { [MODULE_ID]: { sheetPrefs: { [this.#actorId]: flag } } } });
    }

    /**
     * Mark existing preferences as used, so the cleanup keeps them. Writes at most once a week.
     */
    markUsed() {
        const prefs = this.get();
        if (foundry.utils.isEmpty(prefs) || ((Date.now() - (prefs.lastViewed ?? 0)) < REFRESH_MS)) return;
        this.update({});
    }
}

/* -------------------------------------------- */

/**
 * Delete the preferences of NPCs the user hasn't opened for a long time, once a week.
 */
export async function cleanUpPreferences() {
    const now = Date.now();
    if ((now - (game.user.getFlag(MODULE_ID, "lastCleanupTimestamp") ?? 0)) < REFRESH_MS) return;

    try {
        for (const key of Object.keys(localStorage)) {
            if (!key.startsWith(STORAGE_PREFIX)) continue;
            let prefs = null;
            try {
                prefs = JSON.parse(localStorage.getItem(key));
            } catch {
                // Broken entries are removed
            }
            if (isExpired(prefs, now)) localStorage.removeItem(key);
        }
    } catch {
        // localStorage isn't available
    }

    // One update for the expired flags and the timestamp
    const update = { lastCleanupTimestamp: now };
    const expired = Object.entries(game.user.getFlag(MODULE_ID, "sheetPrefs") ?? {})
        .filter(([, prefs]) => isExpired(prefs, now));
    if (expired.length) update.sheetPrefs = Object.fromEntries(expired.map(([actorId]) => [actorId, _del]));
    await game.user.update({ flags: { [MODULE_ID]: update } });
}
