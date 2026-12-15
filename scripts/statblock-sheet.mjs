export const MODULE_ID = "niks-dnd5e-statblock-sheet";

/** Prefix of the localStorage keys holding sheet preferences: `<prefix><userId>.<actorId>`. */
export const STORAGE_PREFIX = `${MODULE_ID}.sheetPrefs.`;

/** Zoom limits and step of the zoom buttons. */
const ZOOM = { min: 0.4, max: 2.5, step: 0.15 };

/** Uses trackers show pips up to this maximum, and an editable number above it. */
const MAX_PIPS = 10;

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/**
 * Wrap each "<label> <bonus>" entry of a stat block list (e.g. "Animal Handling +5, Perception +3") whose label is
 * known. Labels are matched in full and case-insensitively, longest first, so multi-word and non-ASCII labels work.
 * @param {string} html                          The list's HTML.
 * @param {Map<string, string>} keys             Keys by lowercase label.
 * @param {(text: string, key: string) => string} wrap  Returns the replacement for a matched entry.
 * @returns {string}
 */
function linkLabeledBonuses(html, keys, wrap) {
    const labels = Array.from(keys.keys()).sort((a, b) => b.length - a.length).map(l => RegExp.escape(l));
    if (!labels.length) return html;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${labels.join("|")})\\s*[+\\-\\u2212]\\s*\\d+`, "giu");
    return html.replace(pattern, (text, label) => {
        const key = keys.get(label.toLowerCase());
        return key ? wrap(text, key) : text;
    });
}

export class StatblockSheet extends dnd5e.applications.actor.NPCActorSheet {

    rulesVersion;
    baseActor;

    /**
     * The sheet mode of the previous render, used to detect switching back to view mode.
     * @type {number|undefined}
     */
    #lastRenderedMode;
    
    constructor(options={}) {
        super(options);
        // Unlinked token actors share their preferences with the world actor they were created from.
        this.baseActor = this.actor.token?.baseActor ?? this.actor;
    }

    /** @inheritdoc */
    static DEFAULT_OPTIONS = {
        classes: ["actor", "standard-form", "dnd5e2", "niks-statblock-sheet"],
        actions: {
            use: StatblockSheet._onUseItem,
            toggleDoubleColumn: StatblockSheet._toggleDoubleColumn,
            toggleBiography: StatblockSheet._toggleBiography,
            togglePortrait: StatblockSheet._togglePortrait,
            zoomIn: StatblockSheet._zoomIn,
            zoomOut: StatblockSheet._zoomOut,
            zoomReset: StatblockSheet._zoomReset
        }
    };

    /** @inheritdoc */
    static PARTS = {
        ...super.PARTS,
        statblock: {
            container: { classes: ["main-content"], id: "main" },
            template: "systems/dnd5e/templates/actors/embeds/npc-embed.hbs"
        },
        biographyView: {
            container: { classes: ["main-content"], id: "main" },
            template: `modules/${MODULE_ID}/templates/biography.hbs`
        },
        portrait: {
            template: `modules/${MODULE_ID}/templates/portrait.hbs`
        }
    };

    /**
     * Key of this actor's preferences in localStorage. Includes the user, so users sharing a browser keep their own.
     * @type {string}
     */
    get #storageKey() {
        return `${STORAGE_PREFIX}${game.user.id}.${this.baseActor.id}`;
    }

    /**
     * Retrieve saved sheet preferences for this actor.
     * Two copies exist: localStorage (available right after a write) and the user flag (synced from the user's other
     * browsers). The newer one wins, by `lastViewed`, which every save updates.
     * @returns {Object}
     */
    _getPreferences() {
        let local = null;
        try {
            local = JSON.parse(localStorage.getItem(this.#storageKey) ?? "null");
        } catch (e) {}
        const synced = game.user.getFlag(MODULE_ID, `sheetPrefs.${this.baseActor.id}`) ?? null;
        if ( local && ((local.lastViewed ?? 0) >= (synced?.lastViewed ?? 0)) ) return local;
        return synced ?? local ?? {};
    }

    /**
     * Update sheet preferences for this actor in localStorage and the user flag.
     * @param {Object} updates  Changed values. `null` removes the saved value, so the default applies again.
     */
    async _updatePreferences(updates) {
        const prefs = { ...this._getPreferences(), ...updates, lastViewed: Date.now() };
        const flagUpdate = { ...updates, lastViewed: prefs.lastViewed };
        for ( const [key, value] of Object.entries(updates) ) {
            if ( value !== null ) continue;
            delete prefs[key];
            flagUpdate[key] = _del;
        }
        try {
            localStorage.setItem(this.#storageKey, JSON.stringify(prefs));
        } catch (e) {}
        return game.user.update({ flags: { [MODULE_ID]: { sheetPrefs: { [this.baseActor.id]: flagUpdate } } } });
    }

    /** @inheritDoc */
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        // Mark the preferences as recently used, so the cleanup in `ready` keeps them.
        if ( !foundry.utils.isEmpty(this._getPreferences()) ) this._updatePreferences({});
    }

    /** @inheritdoc */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        // Limited actors use dnd5e's limited view.
        if ( this.actor.limited ) return context;
        Object.assign(context, {
            ...await this.actor.system._prepareEmbedContext(this.rulesVersion),
            name: this.actor.name
        });
        context.biography = await this._prepareBiographyContext(context, { rollData: context.rollData });
        const defaultSettings = {
            doubleColumn: game.settings.get(MODULE_ID, "defaultLayout") === "doubleColumn",
            visibleBiography: game.settings.get(MODULE_ID, "defaultVisibleBiography"),
            zoom: game.settings.get(MODULE_ID, "defaultZoom") / 100,
            showPortrait: game.settings.get(MODULE_ID, "showPortrait")
        };
        const savedPrefs = this._getPreferences();
        context.sheetPrefs = { ...defaultSettings, ...savedPrefs };
        return context;
    }

    /** @inheritDoc */
    _configureRenderOptions(options) {
        super._configureRenderOptions(options);
        // Saved sizes belong to view mode. Apply them only when the sheet opens or switches back to view mode,
        // so re-renders in edit mode (e.g. after changing a field) keep the size the user set while editing.
        const { MODES } = this.constructor;
        const enteredPlayMode = (this._mode === MODES.PLAY) && (this.#lastRenderedMode !== MODES.PLAY);
        this.#lastRenderedMode = this._mode;
        if ( !options.isFirstRender && !enteredPlayMode ) return;
        const { width, height } = this._getPreferences();
        options.position = options.position ?? {};
        if ( width ) options.position.width = width;
        if ( height ) options.position.height = height;
    }

    /** @inheritdoc */
    _configureRenderParts(options) {
        let parts = super._configureRenderParts(options);
        // Limited actors only get dnd5e's limited parts (header and biography); show them as they are.
        if (this.actor.limited) return parts;
        if (this._mode === this.constructor.MODES.EDIT) {
            if (parts.statblock) {
                parts.statblock.classes ??= [];
                parts.statblock.classes.push("hidden");
            }
            if (parts.biographyView) {
                parts.biographyView.classes ??= [];
                parts.biographyView.classes.push("hidden");
            }
            if (parts.portrait) {
                parts.portrait.classes ??= [];
                parts.portrait.classes.push("hidden");
            }
        } else {
            Object.keys(parts).filter(p => !["statblock", "biographyView", "portrait"].includes(p)).forEach(p => {
                parts[p].classes ??= [];
                parts[p].classes.push("hidden");
            });
        }
        return parts;
    }

    /** @inheritDoc */
    async _onRender(context, options) {
        await super._onRender(context, options);
        if (this.actor.limited) return;
        // Slot pips next to dnd5e's slot config button in edit mode (our override skips this in view mode)
        this._renderSpellbook({...context, editable: false }, options);
        if (this._mode !== this.constructor.MODES.PLAY) return;

        this.#renderLayout(context);
        this.#renderControls(context);
        await this.#renderActions();
        this.#renderLegendaryTrackers();
        this.#renderUsesTrackers();
        if (this.rulesVersion === "2024") {
            this.#linkInitiative(context);
            this.#linkGear();
        }
        this.#linkAbilities();
        this.#renderSize();
        this.#renderHitPoints();
        this.#linkSkills();
        this.#activateItemLinks();
        await this.#addItemTooltips();
    }

    /* -------------------------------------------- */
    /*  View mode rendering                         */
    /* -------------------------------------------- */

    /**
     * Find the value (dd) of a stat block header entry by its label.
     * @param {string|string[]} labels  Localization keys of the label; the first one found is used.
     * @returns {HTMLElement|undefined}
     */
    #getHeaderDd(labels) {
        const labelList = (Array.isArray(labels) ? labels : [labels]).map(l => game.i18n.localize(l));
        const dt = Array.from(this.element.querySelectorAll(".statblock-header div dt"))
            .find(dt => labelList.includes(dt.innerText));
        return dt?.parentNode.querySelector("dd");
    }

    /**
     * Ability keys by their (localized) abbreviation, as the stat block shows them.
     * @type {Map<string, string>}
     */
    get #abilityKeys() {
        return new Map(Object.entries(CONFIG.DND5E.abilities)
            .map(([key, { abbreviation }]) => [abbreviation.toLowerCase(), key]));
    }

    /**
     * Place the portrait and biography, and apply the saved layout, visibility and zoom.
     * @param {object} context
     */
    #renderLayout(context) {
        const { sheetPrefs } = context;
        const title = this.element.querySelector(".statblock-title");
        const portrait = this.element.querySelector(".statblock-portrait");
        if (title && portrait && (portrait.parentNode !== title)) title.insertBefore(portrait, title.firstChild);

        // Biography below the stat block
        const statblockPart = this.element.querySelector(`[data-application-part="statblock"]`);
        const bioPart = this.element.querySelector(`[data-application-part="biographyView"]`);
        if (statblockPart && bioPart) statblockPart.after(bioPart);

        this.element.classList.toggle("visible-bio", !!sheetPrefs.visibleBiography);
        this.element.classList.toggle("visible-portrait", !!sheetPrefs.showPortrait);
        this.element.querySelector(".window-content")?.classList.toggle("double-column", !!sheetPrefs.doubleColumn);
        this.#applyZoom(sheetPrefs.zoom || 1);
    }

    /**
     * Add the toggle and zoom controls to the stat block title.
     * @param {object} context
     */
    #renderControls(context) {
        const title = this.element.querySelector(".statblock-title");
        if (!title) return;
        const addToggle = (cls, icon, action, tooltip) => {
            if (title.querySelector(`.${cls}`)) return;
            const toggle = document.createElement("i");
            toggle.classList.add("statblock-control", cls, "fa-solid", icon);
            Object.assign(toggle.dataset, { action, tooltip });
            title.appendChild(toggle);
        };
        addToggle("toggle-biography", "fa-feather", "toggleBiography", "NDSS.Buttons.ToggleBiography");
        addToggle("toggle-portrait", "fa-image-portrait", "togglePortrait", "NDSS.Buttons.TogglePortrait");
        addToggle("toggle-doublecolumn", "fa-table-columns", "toggleDoubleColumn", "NDSS.Buttons.ToggleDoubleColumn");

        if (!title.querySelector(".zoom-container")) {
            const zoomContainer = document.createElement("span");
            zoomContainer.classList.add("zoom-container", "statblock-control");
            const zoomIn = document.createElement("i");
            zoomIn.classList.add("zoom-in", "fa-solid", "fa-magnifying-glass-plus");
            Object.assign(zoomIn.dataset, { action: "zoomIn", tooltip: "NDSS.Buttons.ZoomIn" });
            const zoomLabel = document.createElement("span");
            zoomLabel.classList.add("zoom-label");
            Object.assign(zoomLabel.dataset, { action: "zoomReset", tooltip: "NDSS.Buttons.ZoomReset" });
            const zoomOut = document.createElement("i");
            zoomOut.classList.add("zoom-out", "fa-solid", "fa-magnifying-glass-minus");
            Object.assign(zoomOut.dataset, { action: "zoomOut", tooltip: "NDSS.Buttons.ZoomOut" });
            zoomContainer.append(zoomIn, zoomLabel, zoomOut);
            title.appendChild(zoomContainer);
        }
        this.#applyZoom(context.sheetPrefs.zoom || 1);
    }

    /**
     * Replace each action's text with its item's enriched description, led by a link that uses the item.
     */
    async #renderActions() {
        const actions = Array.from(this.element.querySelectorAll(".statblock-action"));
        const results = await Promise.all(actions.map(async action => {
            const nameEl = action.querySelector(".name");
            const nameText = nameEl?.innerText;
            let item = action.dataset.id ? this.actor.items.get(action.dataset.id) : null;
            if (!item && nameText) item = this.actor.items.getName(nameText);
            if (!item) return null;

            const enrichedName = document.createElement("span");
            enrichedName.classList.add("name", "statblock-roll-link-group");
            enrichedName.dataset.rollItemUuid = item.uuid;
            const uses = item.system.uses.label || (item.system.activities?.size === 1 ? item.system.activities?.contents[0]?.uses.label : undefined);
            const finalName = uses ? `${item.name} (${uses})` : item.name;
            enrichedName.innerHTML = `<span class="roll-link" data-action="use" data-item-id="${item.id}">${finalName}</span>`;

            // Links to items on this actor become item use links
            const description = (item.system.description.value || "").replace(/@UUID\[(?<uuid>[^\]]+)\](?:\{(?<name>[^\}]+)\})?/g, (match, uuid, name) => {
                const linkedDocument = foundry.utils.parseUuid(uuid, { relative: this.actor });
                const itemOnActor = (linkedDocument?.id ? this.actor.items.get(linkedDocument.id) : null) ?? (name ? this.actor.items.getName(name) : null);
                return itemOnActor ? `[[/item .${itemOnActor.id}]]` : match;
            });
            const enrichedHTML = await TextEditor.enrichHTML(description, {
                secrets: false, rollData: item.getRollData(), relativeTo: item
            });
            return { action, nameEl, enrichedName, enrichedHTML };
        }));

        for (const result of results) {
            if (!result) continue;
            const { action, nameEl, enrichedName, enrichedHTML } = result;
            nameEl?.remove();
            action.innerHTML = enrichedHTML;
            // Unwrap single wrapping divs so the name lands in the first paragraph
            while ((action.children.length === 1) && (action.children[0].tagName === "DIV")) {
                action.children[0].outerHTML = action.children[0].innerHTML;
            }
            // Descriptions without any markup (or no text at all) have no element to put the name in
            if (!action.firstElementChild) {
                const paragraph = document.createElement("p");
                paragraph.append(...action.childNodes);
                action.append(paragraph);
            }
            action.firstElementChild.prepend(enrichedName);
        }
    }

    /**
     * Show the remaining legendary actions in the section's title, and the remaining legendary resistances behind the
     * trait's name. Without that section or trait, they get their own line below the stat block's header.
     */
    #renderLegendaryTrackers() {
        const places = {
            legact: ["DND5E.LegendaryAction", ".statblock-actions.legendary .statblock-actions-title"],
            legres: ["DND5E.LegendaryResistance", '.statblock-action[data-identifier="legendary-resistance"] .name']
        };
        for (const [key, [i18n, selector]] of Object.entries(places)) {
            const { max, spent } = this.actor.system.resources[key];
            if (!max) continue;
            const tracker = this.#createTracker({
                max, spent,
                label: `${i18n}.Remaining`,
                save: value => this.actor.update({ [`system.resources.${key}.spent`]: value })
            });
            const place = this.element.querySelector(`.statblock ${selector}`);
            if (key === "legact") place?.append(tracker);
            else place?.after(tracker);
            if (place) continue;
            const line = document.createElement("div");
            line.classList.add("statblock-tracker-line");
            line.append(`${game.i18n.localize(`${i18n}.LabelPl`)} `, tracker);
            this.element.querySelector(".statblock-header")?.append(line);
        }
    }

    /**
     * Show the remaining uses (and recharge) of the stat block's items: behind the name for uses of the item or of its
     * only activity, behind the spell's link for spells cast by the item (e.g. "1/Day Each"), and in a list below the
     * description for uses of other activities.
     */
    #renderUsesTrackers() {
        for (const action of this.element.querySelectorAll(".statblock-action[data-id]")) {
            const item = this.actor.items.get(action.dataset.id);
            if (!item) continue;
            // Already shown by #renderLegendaryTrackers
            if ((item.identifier === "legendary-resistance") && this.actor.system.resources.legres.max) continue;
            const name = action.querySelector(".name");
            const { uses } = item.system;
            if (uses?.max) name?.after(this.#createTracker({
                max: uses.max, spent: uses.spent,
                label: "DND5E.UsesAvailable",
                save: spent => item.update({ "system.uses.spent": spent })
            }));

            const listed = [];
            for (const activity of item.system.activities ?? []) {
                if (!activity.uses?.max) continue;
                const tracker = this.#createTracker({
                    max: activity.uses.max, spent: activity.uses.spent,
                    label: "DND5E.UsesAvailable",
                    save: spent => item.updateActivity(activity.id, { "uses.spent": spent })
                });
                const { cachedSpell } = activity;
                const link = activity.spell?.uuid ? this.#findItemLink(action, [cachedSpell?.uuid, activity.spell.uuid]) : null;
                if (link) link.after(tracker);
                else if (name && !uses?.max && (item.system.activities.size === 1)) name.after(tracker);
                else listed.push([cachedSpell?.name ?? activity.name, tracker]);
            }
            if (!listed.length) continue;
            const list = document.createElement("p");
            list.classList.add("statblock-tracker-line");
            listed.forEach(([label, tracker], i) => list.append(`${i ? ", " : ""}${label} `, tracker));
            action.append(list);
        }
    }

    /**
     * Find the link to an item in an action's description.
     * @param {HTMLElement} action
     * @param {string[]} uuids  UUIDs the link can point to.
     * @returns {HTMLElement|undefined}
     */
    #findItemLink(action, uuids) {
        return Array.from(action.querySelectorAll(".content-link[data-uuid], .roll-link-group[data-roll-item-uuid]"))
            .find(link => uuids.includes(link.dataset.uuid ?? link.dataset.rollItemUuid));
    }

    /**
     * Create a tracker for limited uses: a pip per use, empty while it is available and filled once spent (filled from
     * the left), or an editable number if there are too many for pips. Clicking an empty pip spends the uses up to it,
     * clicking the last filled pip restores it, and clicking an earlier filled pip restores the uses after it.
     * @param {object} config
     * @param {number} config.max                     Maximum uses.
     * @param {number} config.spent                   Spent uses.
     * @param {string} config.label                   Localization key describing the remaining uses.
     * @param {(spent: number) => void} config.save   Saves the new number of spent uses.
     * @returns {HTMLElement}
     */
    #createTracker({ max, spent, label, save }) {
        const value = Math.clamp(max - spent, 0, max);
        const description = `${game.i18n.localize(label)}: ${value} / ${max}`;
        const tracker = document.createElement("span");
        tracker.classList.add("statblock-tracker");
        tracker.dataset.tooltip = description;

        if (max > MAX_PIPS) {
            const number = this.#createEditableNumber("value", value, max);
            number.input.ariaLabel = description;
            tracker.append(...number.elements, ` / ${max}`);
            this.#makeEditable(tracker, [number], () => {
                const newValue = dnd5e.utils.parseInputDelta(number.input, { value });
                if ((newValue === undefined) || (newValue === "")) return;
                const remaining = Math.max(0, Math.trunc(newValue));
                if (remaining !== value) save(max - remaining);
            });
            return tracker;
        }

        tracker.classList.add("pips");
        for (let n = 1; n <= max; n++) {
            const pip = document.createElement("button");
            pip.type = "button";
            pip.classList.add("pip");
            const used = n <= (max - value);
            pip.classList.toggle("filled", used);
            pip.disabled = !this.isEditable;
            pip.ariaLabel = description;
            pip.ariaPressed = String(used);
            pip.addEventListener("click", () => save(n === (max - value) ? n - 1 : n));
            tracker.append(pip);
        }
        return tracker;
    }

    /**
     * Make the initiative (2024) rollable.
     * @param {object} context
     */
    #linkInitiative(context) {
        const initDd = this.#getHeaderDd("DND5E.Initiative");
        if (initDd) {
            initDd.innerHTML = `<span class="rollable" aria-label="Initiative" data-action="roll" data-type="initiative">${context.summary.initiative}</span>`;
        }
    }

    /**
     * Rebuild the gear list (2024) like dnd5e's (presentation name, sorted), with links that use the items.
     * A gear text set in the stat block override is left as it is.
     */
    #linkGear() {
        const gearDd = this.#getHeaderDd("DND5E.Gear.Label");
        if (!gearDd || this.actor.flags.dnd5e?.statBlockOverride?.gear) return;
        const formatter = game.i18n.getListFormatter({ type: "unit" });
        gearDd.innerHTML = formatter.format(
            this.actor.items.filter(item => item.system.quantity && item.system.properties?.has("gear"))
                .map(item => ({ item, ...item.system.gearPresentationData() }))
                .sort((lhs, rhs) => lhs.name.localeCompare(rhs.name, game.i18n.lang))
                .map(({ item, nameHTML }) => {
                    let enrichedGear = `<span class="roll-link" data-action="use" data-item-id="${item.id}">${nameHTML}</span>`;
                    if (item.system.quantity > 1) enrichedGear += ` (${dnd5e.utils.formatNumber(item.system.quantity)})`;
                    return enrichedGear;
                })
        );
    }

    /**
     * Make ability scores, modifiers and saving throws rollable: the ability table (2024), or the ability row and
     * the saving throws entry (2014).
     */
    #linkAbilities() {
        const abilityKeys = this.#abilityKeys;
        const wrap = (el, key, save = false) => {
            el.innerHTML = `<span class="rollable${save ? " saving-throw" : ""}" data-action="roll" data-type="ability" data-ability="${key}">${el.innerHTML}</span>`;
        };

        // 2024 ability table
        this.element.querySelectorAll(".statblock-header .abilities tbody tr").forEach(tr => {
            const label = tr.querySelector("th");
            const key = abilityKeys.get(label.textContent.trim().toLowerCase());
            if (!key) return;
            wrap(label, key, true);
            wrap(tr.querySelector(".score"), key);
            wrap(tr.querySelector("td:nth-of-type(2)"), key);
            wrap(tr.querySelector("td:nth-of-type(3)"), key, true);
        });

        // 2014 ability row
        this.element.querySelectorAll(".statblock-header .ability .name").forEach(name => {
            const key = abilityKeys.get(name.textContent.trim().toLowerCase());
            if (!key) return;
            wrap(name, key, true);
            wrap(name.parentNode.querySelector(".score"), key);
        });

        // 2014 saving throws entry
        const savesDd = this.#getHeaderDd("DND5E.ClassSaves");
        if (savesDd) {
            savesDd.innerHTML = linkLabeledBonuses(savesDd.innerHTML, abilityKeys, (text, key) =>
                `<span class="rollable saving-throw" data-action="roll" data-type="ability" data-ability="${key}">${text}</span>`);
        }
    }

    /**
     * Make the creature's size in the tag line (e.g. "Large Dragon, Lawful Evil") editable: clicking it shows a select,
     * and choosing a size saves it. A size or tag text set in the stat block override is left as it is, since changing
     * the actor's size wouldn't change that text.
     */
    #renderSize() {
        const tag = this.element.querySelector(".statblock-tags");
        const override = this.actor.flags.dnd5e?.statBlockOverride ?? {};
        if (!tag || !this.isEditable || (override.tag ?? override.size ?? null) !== null) return;

        // The 2014 stat block shows the tag line in lower case, so ignore case
        const label = CONFIG.DND5E.actorSizes[this.actor.system.traits.size]?.label;
        if (!label) return;
        const match = tag.textContent.match(new RegExp(`(?<![\\p{L}\\p{N}])${RegExp.escape(label)}(?![\\p{L}\\p{N}])`, "iu"));
        if (!match) return;

        const text = document.createElement("span");
        text.classList.add("statblock-size-text");
        text.textContent = match[0];
        text.dataset.tooltip = "DND5E.Size";

        // No form name, so the sheet's form doesn't submit it. The select holds the actor's own size, like dnd5e's
        // edit mode; the text shows the size with active effects applied.
        const source = this.actor.system._source.traits.size;
        const select = document.createElement("select");
        select.classList.add("statblock-size-select");
        select.ariaLabel = game.i18n.localize("DND5E.Size");
        for (const [key, config] of Object.entries(CONFIG.DND5E.actorSizes)) {
            const option = document.createElement("option");
            Object.assign(option, { value: key, textContent: config.label });
            select.add(option);
        }
        select.value = source;

        const before = tag.textContent.slice(0, match.index);
        const after = tag.textContent.slice(match.index + match[0].length);
        tag.replaceChildren(before, text, select, after);
        tag.classList.add("statblock-editable");

        const stopEditing = () => {
            tag.classList.remove("statblock-editing");
            select.value = source;
        };
        text.addEventListener("click", () => {
            tag.classList.add("statblock-editing");
            select.focus();
            // Open the list right away. Browsers can refuse this; the select is still there to click then.
            try {
                select.showPicker();
            } catch (e) {}
        });
        select.addEventListener("change", event => {
            event.stopPropagation();
            const size = select.value;
            stopEditing();
            if (size !== source) this.actor.update({ "system.traits.size": size });
        });
        select.addEventListener("keydown", event => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            stopEditing();
        });
        select.addEventListener("blur", stopEditing);
    }

    /**
     * Show current and temporary hit points in the HP entry. Clicking either number edits both at once; without
     * temporary hit points, their field shows only while editing.
     * When the stat block override shows a Temp HP entry instead of HP (2024), its value is the editable temp HP.
     */
    #renderHitPoints() {
        const { value, temp, effectiveMax, max } = this.actor.system.attributes.hp;
        const tempLabel = game.i18n.localize("DND5E.HEAL.Type.TemporaryShort");

        const hpDd = this.#getHeaderDd(["DND5E.HP", "DND5E.HitPoints"]);
        if (hpDd) {
            const current = this.#createEditableNumber("system.attributes.hp.value", value, effectiveMax ?? max);
            hpDd.prepend(...current.elements, " / ");
            const numbers = [current];
            if ((temp > 0) || this.isEditable) {
                const tempNumber = this.#createEditableNumber("system.attributes.hp.temp", temp ?? 0);
                const tempEl = document.createElement("span");
                tempEl.classList.add("statblock-temp-hp");
                if (!(temp > 0)) tempEl.classList.add("statblock-edit-only");
                tempEl.append(" + ", ...tempNumber.elements, ` ${tempLabel}`);
                hpDd.append(tempEl);
                numbers.push(tempNumber);
            }
            this.#makeEditable(hpDd, numbers);
        }

        const tempDd = this.#getHeaderDd("DND5E.HEAL.Type.TemporaryShort");
        if (tempDd) {
            const tempNumber = this.#createEditableNumber("system.attributes.hp.temp", temp ?? 0);
            tempDd.prepend(...tempNumber.elements, " ");
            this.#makeEditable(tempDd, [tempNumber]);
        }
    }

    /**
     * Create a number shown as text, with an input for editing it (see #makeEditable). The input takes a value, or
     * a change such as `+5`, `-5` or `=5`.
     * @param {string} property  Actor property to update.
     * @param {number} value     Current value.
     * @param {number} [max]     Upper limit.
     * @returns {{input: HTMLInputElement, text: HTMLElement, elements: HTMLElement[]}}  The elements to insert are
     *   the input and the text, or only the text if the sheet isn't editable.
     */
    #createEditableNumber(property, value, max) {
        const text = document.createElement("span");
        text.innerText = value ?? 0;
        const input = document.createElement("input");
        Object.assign(input, { type: "text", inputMode: "numeric", value: value ?? 0 });
        input.classList.add("statblock-hp-input");
        // No form name, so the sheet's form doesn't submit it; parseInputDelta reads data-name and data-max
        input.dataset.name = property;
        if (Number.isFinite(max)) input.dataset.max = max;
        // Users who can only view the actor get plain text
        if (!this.isEditable) return { input, text, elements: [text] };
        text.classList.add("statblock-hp-text");
        return { input, text, elements: [input, text] };
    }

    /**
     * Let a group of editable numbers be edited together: clicking one shows the inputs of all of them, Tab moves
     * between them, and Enter or leaving the group saves them in one update. Escape discards the changes.
     * @param {HTMLElement} container  Element holding the numbers.
     * @param {{input: HTMLInputElement, text: HTMLElement}[]} numbers
     * @param {(inputs: HTMLInputElement[]) => void} [save]  Saves the typed values; by default to the actor.
     */
    #makeEditable(container, numbers, save = inputs => this.#saveNumbers(inputs)) {
        if (!this.isEditable) return;
        container.classList.add("statblock-editable");
        const inputs = numbers.map(n => n.input);
        let discard = false;

        for (const { input, text } of numbers) {
            text.addEventListener("click", () => {
                container.classList.add("statblock-editing");
                input.focus();
            });
            input.addEventListener("focus", () => input.select());
            // Saved together when editing ends; the sheet's form must not handle the field either
            input.addEventListener("change", event => event.stopPropagation());
            input.addEventListener("keydown", event => {
                if ((event.key !== "Enter") && (event.key !== "Escape")) return;
                event.preventDefault();
                discard = event.key === "Escape";
                input.blur();
            });
        }

        container.addEventListener("focusout", event => {
            if (!container.classList.contains("statblock-editing") || inputs.includes(event.relatedTarget)) return;
            container.classList.remove("statblock-editing");
            if (!discard) save(inputs);
            discard = false;
            // Show the current values again next time, in case nothing was saved
            for (const { input, text } of numbers) input.value = text.innerText;
        });
    }

    /**
     * Save the values typed into editable numbers that changed: numbers, or changes such as `+5`, `-5` or `=5`,
     * limited to 0 and data-max.
     * @param {HTMLInputElement[]} inputs
     */
    #saveNumbers(inputs) {
        const updates = {};
        for (const input of inputs) {
            const value = dnd5e.utils.parseInputDelta(input, this.actor);
            if ((value === undefined) || (value === "")) continue;
            const newValue = Math.max(0, value);
            if (newValue !== foundry.utils.getProperty(this.actor, input.dataset.name)) updates[input.dataset.name] = newValue;
        }
        if (!foundry.utils.isEmpty(updates)) this.actor.update(updates);
    }

    /**
     * Make the skills entry rollable.
     */
    #linkSkills() {
        const skillDd = this.#getHeaderDd("DND5E.Skills");
        if (!skillDd) return;
        const skillKeys = new Map(Object.entries(CONFIG.DND5E.skills).map(([key, { label }]) => [label.toLowerCase(), key]));
        skillDd.innerHTML = linkLabeledBonuses(skillDd.innerHTML, skillKeys, (text, key) =>
            `<span class="rollable" data-action="roll" data-type="skill" data-key="${key}">${text}</span>`);
    }

    /**
     * Right-click on an item link (actions, gear) opens the item's sheet.
     */
    #activateItemLinks() {
        for (const link of this.element.querySelectorAll('.statblock [data-action="use"][data-item-id]')) {
            link.addEventListener("contextmenu", event => {
                const item = this.actor.items.get(link.dataset.itemId);
                if (!item) return;
                event.preventDefault();
                event.stopPropagation();
                item.sheet.render({ force: true });
            });
        }
    }

    /**
     * Show item tooltips on action names and on item links in descriptions.
     */
    async #addItemTooltips() {
        const tooltipLinks = Array.from(this.element.querySelectorAll(".roll-link-group[data-type=item], .statblock-roll-link-group"));
        await Promise.all(tooltipLinks.map(async link => {
            let uuid = link.dataset.rollItemUuid;
            if (!uuid && link.dataset.rollItemActor) {
                const actor = await fromUuid(link.dataset.rollItemActor);
                uuid = actor?.items.getName(link.dataset.rollItemName)?.uuid;
            }
            if (uuid) {
                link.dataset.tooltip = `<section class="loading" data-uuid="${uuid}"><i class="fas fa-spinner fa-spin-pulse"></i></section>`;
            }
        }));
    }

    /** @inheritdoc */
    _renderCreateInventory() { 
        if (this._mode === this.constructor.MODES.EDIT) {
            return super._renderCreateInventory();
        }
    }
    /** @inheritdoc */
    _renderAttunement(context, options) {
        if (this._mode === this.constructor.MODES.EDIT) {
            return super._renderAttunement(context, options);
        }
    }
    /** @inheritdoc */
    _renderSpellbook(context, options) {
        if (this._mode === this.constructor.MODES.EDIT) {
            return super._renderSpellbook(context, options);
        }
    }

    /** @inheritdoc */
    _onPosition(position) {
        const statblock = this.element.querySelector(".statblock.npc");
        if ((this._mode === this.constructor.MODES.PLAY) && !this.actor.limited && statblock) {
            const prefs = this._getPreferences();
            // Fit the height to the stat block the first time, unless the biography is shown below it
            if (!prefs.height && !this.element.classList.contains("visible-bio")) {
                const headerHeight = this.element.querySelector("header").offsetHeight;
                const newHeight = headerHeight + statblock.offsetHeight + 30;
                this.element.style.height = newHeight + "px";
                position.height = newHeight;
            }
            this._saveStatblockSheetPosition ??= foundry.utils.debounce((pos) => this.#saveStatblockSheetSize(pos), 500);
            this._saveStatblockSheetPosition(position);
        } else {
            return super._onPosition(position);
        }
    }

    /**
     * Save the sheet's current size to preferences.
     * @param {ApplicationPosition} position
     */
    #saveStatblockSheetSize(position) {
        const { width, height } = position;
        const prefs = this._getPreferences();
        const updates = {};
        // Moving the window also calls this; only save when the size changed.
        if ( (width !== "auto") && (width !== prefs.width) ) updates.width = width;
        if ( (height !== "auto") && (height !== prefs.height) ) updates.height = height;
        if ( foundry.utils.isEmpty(updates) ) return;
        this._updatePreferences(updates);
    }

    static _onUseItem(event, target) {
        const { itemId } = target.closest("[data-item-id]")?.dataset ?? {};
        const item = this.actor.items.get(itemId);
        if ( !item || (target.ariaDisabled === "true") ) return;
        // Shift-click posts the item to chat without using it
        if ( event.shiftKey ) return item.displayCard();
        return item.use({ event });
    }

    static async _toggleDoubleColumn(event, target) {
        const isDoubleColumn = this.element.querySelector(".window-content").classList.contains("double-column");
        this.element.querySelector(".window-content").classList.toggle("double-column", !isDoubleColumn);
        this._updatePreferences({ doubleColumn: !isDoubleColumn });
    }

    static _toggleBiography(event, target) {
        const isVisibleBio = this.element.classList.contains("visible-bio");
        this.element.classList.toggle("visible-bio", !isVisibleBio);
        this._updatePreferences({ visibleBiography: !isVisibleBio });
    }

    /**
     * Show a zoom level on the stat block and its label.
     * @param {number} zoom
     */
    #applyZoom(zoom) {
        const statblockContentEl = this.element.querySelector(".statblock-content");
        if (statblockContentEl) statblockContentEl.style.zoom = zoom;
        const zoomLabel = this.element.querySelector(".zoom-label");
        if (zoomLabel) zoomLabel.innerText = Math.round(zoom * 100) + "%";
    }

    /**
     * Change the zoom by a step, within the limits, and save it.
     * @param {number} direction  1 to zoom in, -1 to zoom out.
     */
    #stepZoom(direction) {
        const statblockContentEl = this.element.querySelector(".statblock-content");
        const current = parseFloat(statblockContentEl?.style.zoom || 1);
        const newZoom = Math.clamp(Math.round((current + (direction * ZOOM.step)) * 100) / 100, ZOOM.min, ZOOM.max);
        if (newZoom === current) return;
        this.#applyZoom(newZoom);
        this._updatePreferences({ zoom: newZoom });
    }

    static _togglePortrait(event, target) {
        const isVisiblePortrait = this.element.classList.contains("visible-portrait");
        this.element.classList.toggle("visible-portrait", !isVisiblePortrait);
        this._updatePreferences({ showPortrait: !isVisiblePortrait });
    }

    static _zoomIn(event, target) {
        this.#stepZoom(1);
    }

    static _zoomOut(event, target) {
        this.#stepZoom(-1);
    }

    static _zoomReset(event, target) {
        this.#applyZoom(game.settings.get(MODULE_ID, "defaultZoom") / 100);
        this._updatePreferences({ zoom: null });
    }
}

export class StatblockSheet2014 extends StatblockSheet {
    rulesVersion = "2014";
}

export class StatblockSheet2024 extends StatblockSheet {
    rulesVersion = "2024";
}
