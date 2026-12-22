import { VIEW_TOGGLES } from "./constants.mjs";
import { linkLabeledBonuses, splitAtLabel } from "./text.mjs";
import { createEditableNumber, createTracker, makeEditable } from "./trackers.mjs";

const { parseUuid } = foundry.utils;

/** Elements that can't be inside a paragraph. */
const BLOCKS = "address, article, aside, blockquote, details, div, dl, figure, h1, h2, h3, h4, h5, h6, hr, ol, p, pre, secret-block, section, table, ul";

/**
 * Wrap the contents of an element in a span.
 * @param {HTMLElement} element
 * @param {string} className
 * @param {Record<string, string>} dataset
 * @returns {HTMLElement}  The span.
 */
function wrapContents(element, className, dataset) {
    const span = document.createElement("span");
    span.className = className;
    Object.assign(span.dataset, dataset);
    span.append(...element.childNodes);
    element.append(span);
    return span;
}

/**
 * Create a button with an icon.
 * @param {string} className
 * @param {string} icon     Font Awesome class of the icon.
 * @param {string} label    Localization key of the label and tooltip.
 * @param {Record<string, string>} [dataset]
 * @returns {HTMLButtonElement}
 */
function createIconButton(className, icon, label, dataset = {}) {
    const button = document.createElement("button");
    button.type = "button";
    // always-interactive: users who can only view the NPC can use them too
    button.className = `unbutton always-interactive ${className}`;
    button.ariaLabel = game.i18n.localize(label);
    Object.assign(button.dataset, { tooltip: label, ...dataset });
    const glyph = document.createElement("i");
    glyph.classList.add("fa-solid", icon);
    glyph.inert = true;
    button.append(glyph);
    return button;
}

/**
 * Turns the stat block rendered by dnd5e into an interactive one: controls, links for using items and rolling, editable
 * hit points and size, uses and status. Works on the rendered elements and runs synchronously, so the plain stat
 * block is never visible.
 */
export class StatblockEnhancer {
    /**
     * @param {StatblockSheet} sheet
     * @param {HTMLElement} statblock  The rendered `.statblock` element.
     * @param {object} context         The sheet's render context.
     */
    constructor(sheet, statblock, context) {
        this.#sheet = sheet;
        this.#statblock = statblock;
        this.#context = context;
    }

    #sheet;
    #statblock;
    #context;

    get #actor() {
        return this.#sheet.actor;
    }

    /** Can the user use items and roll for the NPC? Users who can only view it get plain text. */
    get #canUse() {
        return this.#actor.isOwner;
    }

    enhance() {
        this.#renderTitle();
        this.#renderStatus();
        this.#renderActions();
        this.#renderLegendaryTrackers();
        this.#renderUsesTrackers();
        this.#linkGear();
        if (this.#canUse) {
            this.#linkInitiative();
            this.#linkAbilities();
            this.#linkSkills();
        }
        this.#renderSize();
        this.#renderHitPoints();
        this.#activateItemLinks();
        this.#addItemTooltips();
    }

    /* -------------------------------------------- */
    /*  Helpers                                     */
    /* -------------------------------------------- */

    /**
     * Find the value (dd) of a stat block header entry by its label.
     * @param {...string} labels  Localization keys of the label.
     * @returns {HTMLElement|undefined}
     */
    #getHeaderDd(...labels) {
        const localized = labels.map(l => game.i18n.localize(l));
        return Array.from(this.#statblock.querySelectorAll(".statblock-header div > dt"))
            .find(dt => localized.includes(dt.textContent.trim()))?.parentElement.querySelector("dd");
    }

    /**
     * Turn the contents of an element into a link that uses an item.
     * @param {HTMLElement} element
     * @param {Item} item
     */
    #linkItem(element, item) {
        const link = wrapContents(element, "roll-link", { itemId: item.id });
        if (!this.#canUse) return;
        link.dataset.action = "use";
        link.draggable = true;
    }

    /**
     * Create a tracker for limited uses, hidden together with all others by the title row's toggle.
     * @param {object} config  See createTracker; `label` is the localization key describing the remaining uses.
     * @returns {HTMLElement}
     */
    #createUsesTracker({ label, ...config }) {
        const tracker = createTracker({
            ...config,
            editable: this.#sheet.isEditable,
            describe: value => `${game.i18n.localize(label)}: ${value} / ${config.max}`
        });
        tracker.classList.add("statblock-uses");
        return tracker;
    }

    /* -------------------------------------------- */
    /*  Title and status                            */
    /* -------------------------------------------- */

    /**
     * Add the portrait, the view toggles and the zoom controls to the title.
     */
    #renderTitle() {
        const title = this.#statblock.querySelector(".statblock-title");
        if (!title) return;
        const name = wrapContents(title, "statblock-name", {});

        const { src, isVideo } = this.#context.portraitArtwork ?? {};
        if (src) {
            const portrait = document.createElement("div");
            portrait.classList.add("statblock-portrait");
            const image = document.createElement(isVideo ? "video" : "img");
            image.setAttribute("src", src);
            if (isVideo) Object.assign(image, { autoplay: true, muted: true, loop: true, playsInline: true });
            else image.alt = this.#actor.name;
            image.dataset.action = "showArtwork";
            portrait.append(image);
            name.before(portrait);
        }

        const controls = document.createElement("span");
        controls.classList.add("statblock-controls");
        const zoom = document.createElement("span");
        zoom.classList.add("statblock-zoom");
        const zoomPanel = document.createElement("span");
        zoomPanel.classList.add("statblock-zoom-panel");
        const zoomReset = createIconButton("zoom-label", "fa-magnifying-glass", "NDSS.Buttons.ZoomReset", { action: "zoomReset" });
        zoomReset.replaceChildren();
        zoomPanel.append(
            createIconButton("zoom-out", "fa-magnifying-glass-minus", "NDSS.Buttons.ZoomOut", { action: "zoomOut" }),
            zoomReset,
            createIconButton("zoom-in", "fa-magnifying-glass-plus", "NDSS.Buttons.ZoomIn", { action: "zoomIn" })
        );
        zoom.append(createIconButton("statblock-control", "fa-magnifying-glass", "NDSS.Buttons.Zoom"), zoomPanel);
        controls.append(zoom);
        for (const [preference, { icon, label }] of Object.entries(VIEW_TOGGLES)) {
            controls.append(createIconButton("statblock-control", icon, label, { action: "toggleView", preference }));
        }
        title.append(controls);
    }

    /**
     * Show conditions, concentration and other effects with a status, and the death saves of an important NPC at 0 hit
     * points, below the tag line.
     */
    #renderStatus() {
        const line = document.createElement("div");
        line.classList.add("statblock-status");

        for (const effect of this.#actor.appliedEffects) {
            if (!effect.statuses.size) continue;
            const chip = document.createElement("span");
            chip.classList.add("statblock-condition");
            if (effect.img) {
                const icon = document.createElement("img");
                Object.assign(icon, { src: effect.img, alt: "" });
                chip.append(icon);
            }
            chip.append(effect.name);
            line.append(chip);
        }

        const { hp, death } = this.#actor.system.attributes;
        if (this.#context.important && !hp.value && death) line.append(this.#createDeathSaves(death));
        if (line.childNodes.length) this.#statblock.querySelector(".statblock-tags")?.after(line);
    }

    /**
     * @param {{success: number, failure: number}} death
     * @returns {HTMLElement}
     */
    #createDeathSaves(death) {
        const element = document.createElement("span");
        element.classList.add("statblock-death-saves");
        const label = document.createElement("span");
        label.textContent = game.i18n.localize("DND5E.DeathSave");
        if (this.#canUse) {
            label.classList.add("rollable");
            Object.assign(label.dataset, { action: "roll", type: "deathSave", tooltip: "DND5E.DeathSaveRoll" });
        }
        element.append(label);
        const results = {
            success: ["fa-check", "DND5E.DeathSaveSuccesses"],
            failure: ["fa-xmark", "DND5E.DeathSaveFailures"]
        };
        for (const [key, [icon, i18n]] of Object.entries(results)) {
            const glyph = document.createElement("i");
            glyph.classList.add("fa-solid", icon);
            glyph.inert = true;
            element.append(glyph, createTracker({
                max: 3,
                spent: death[key] ?? 0,
                editable: this.#sheet.isEditable,
                describe: (_, count) => `${game.i18n.localize(i18n)}: ${count} / 3`,
                save: value => this.#actor.update({ [`system.attributes.death.${key}`]: value })
            }));
        }
        return element;
    }

    /* -------------------------------------------- */
    /*  Actions                                     */
    /* -------------------------------------------- */

    /**
     * Make the name of each action, and links to the NPC's own items in its description, use the item.
     */
    #renderActions() {
        for (const action of this.#statblock.querySelectorAll(".statblock-action[data-id]")) {
            const item = this.#actor.items.get(action.dataset.id);
            const name = action.querySelector(".name");
            if (!item || !name) continue;
            this.#placeName(action, name);
            if (this.#canUse) this.#linkOwnItems(action);
            this.#linkItem(name, item);
            name.classList.add("statblock-roll-link-group");
            name.dataset.rollItemUuid = item.uuid;
        }
    }

    /**
     * Descriptions that don't start with a paragraph leave the name loose in front of them. Put it into a paragraph,
     * together with the text that follows it.
     * @param {HTMLElement} action
     * @param {HTMLElement} name
     */
    #placeName(action, name) {
        if (name.parentElement !== action) return;
        // Unwrap single wrapping divs
        const isWrapper = element => (element?.tagName === "DIV") && !element.nextElementSibling
            && !element.nextSibling?.textContent.trim() && !element.previousSibling?.textContent.trim();
        while (isWrapper(name.nextElementSibling)) name.nextElementSibling.replaceWith(...name.nextElementSibling.childNodes);

        const paragraph = document.createElement("p");
        name.before(paragraph);
        paragraph.append(name);
        while (paragraph.nextSibling && !paragraph.nextSibling.matches?.(BLOCKS)) paragraph.append(paragraph.nextSibling);
        // Nothing but the name so far: continue with the first paragraph of the description
        const next = paragraph.nextElementSibling;
        if (!paragraph.textContent.replace(name.textContent, "").trim() && (next?.tagName === "P")) {
            paragraph.append(...next.childNodes);
            next.remove();
        }
        // dnd5e styles the name only in the action's first element
        action.prepend(paragraph);
    }

    /**
     * Replace links to items (e.g. a spell in a compendium) with links that use the NPC's own copy.
     * @param {HTMLElement} action
     */
    #linkOwnItems(action) {
        for (const link of action.querySelectorAll("a.content-link[data-uuid]")) {
            const { uuid, type } = link.dataset;
            let id;
            try {
                id = parseUuid(uuid)?.id;
            } catch {
                // Broken UUIDs can still match by name
            }
            // Names only for items, and for links whose target is missing
            const byName = (type === "Item") || link.classList.contains("broken");
            const item = this.#actor.items.get(id) ?? (byName ? this.#findItemByName(link.textContent.trim(), action.dataset.id) : null);
            if (!item) continue;
            const group = document.createElement("span");
            group.classList.add("roll-link-group");
            Object.assign(group.dataset, { type: "item", rollItemUuid: item.uuid });
            group.append(link.textContent);
            this.#linkItem(group, item);
            link.replaceWith(group);
        }
    }

    /**
     * Find one of the NPC's items by name. Several features can bring their own copy of the same spell, so the copy
     * that belongs to the feature mentioning it comes first.
     * @param {string} name
     * @param {string} featureId  Id of the feature whose description mentions the item.
     * @returns {Item|undefined}
     */
    #findItemByName(name, featureId) {
        const items = this.#actor.items.filter(item => item.name === name);
        return items.find(item => item.getFlag("dnd5e", "cachedFor")?.startsWith(`.Item.${featureId}.`)) ?? items[0];
    }

    /* -------------------------------------------- */
    /*  Uses                                        */
    /* -------------------------------------------- */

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
            const { max, spent } = this.#actor.system.resources[key];
            if (!max) continue;
            const tracker = this.#createUsesTracker({
                max, spent,
                label: `${i18n}.Remaining`,
                save: value => this.#actor.update({ [`system.resources.${key}.spent`]: value })
            });
            const place = this.#statblock.querySelector(selector);
            if (place) {
                if (key === "legact") place.append(tracker);
                else place.after(tracker);
                continue;
            }
            const line = document.createElement("div");
            line.classList.add("statblock-tracker-line", "statblock-uses");
            line.append(`${game.i18n.localize(`${i18n}.LabelPl`)} `, tracker);
            this.#statblock.querySelector(".statblock-header")?.append(line);
        }
    }

    /**
     * Show the remaining uses (and recharge) of the stat block's items: behind the name for uses of the item or of its
     * only activity, behind the spell's link for spells cast by the item (e.g. "1/Day Each"), and in a list below the
     * description for uses of other activities.
     */
    #renderUsesTrackers() {
        for (const action of this.#statblock.querySelectorAll(".statblock-action[data-id]")) {
            const item = this.#actor.items.get(action.dataset.id);
            if (!item) continue;
            // Already shown by #renderLegendaryTrackers
            if ((item.identifier === "legendary-resistance") && this.#actor.system.resources.legres.max) continue;
            const name = action.querySelector(".name");
            const { uses } = item.system;
            if (uses?.max) name?.after(...this.#createItemUses(uses, spent => item.update({ "system.uses.spent": spent })));

            const listed = [];
            for (const activity of item.system.activities ?? []) {
                if (!activity.uses?.max) continue;
                const elements = this.#createItemUses(activity.uses,
                    spent => item.updateActivity(activity.id, { "uses.spent": spent }));
                // Unlike activity.cachedSpell, this finds copies that don't know their compendium source, too
                const cachedSpell = activity.spell && this.#actor.items.find(i =>
                    i.getFlag("dnd5e", "cachedFor") === activity.relativeUUID);
                const link = activity.spell?.uuid ? this.#findItemLink(action, [cachedSpell?.uuid, activity.spell.uuid]) : null;
                if (link) link.after(...elements);
                else if (name && !uses?.max && (item.system.activities.size === 1)) name.after(...elements);
                else listed.push([cachedSpell?.name ?? activity.name, elements]);
            }
            if (!listed.length) continue;
            const list = document.createElement("p");
            list.classList.add("statblock-tracker-line", "statblock-uses");
            listed.forEach(([label, elements], i) => list.append(`${i ? ", " : ""}${label} `, ...elements));
            action.append(list);
        }
    }

    /**
     * Create the tracker for the uses of an item or activity, and a button to roll its recharge once it is spent.
     * @param {object} uses
     * @param {(spent: number) => void} save
     * @returns {HTMLElement[]}
     */
    #createItemUses(uses, save) {
        const tracker = this.#createUsesTracker({ max: uses.max, spent: uses.spent, label: "DND5E.UsesAvailable", save });
        if (!this.#sheet.isEditable || !uses.spent || !uses.recovery?.some(({ period }) => period === "recharge")) return [tracker];
        const button = createIconButton("statblock-recharge statblock-uses", "fa-dice", "NDSS.Buttons.RollRecharge");
        button.addEventListener("click", event => uses.rollRecharge({ apply: true, event }));
        return [tracker, button];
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

    /* -------------------------------------------- */
    /*  Rolls and gear                              */
    /* -------------------------------------------- */

    /** Make the items of the gear list (2024) usable. */
    #linkGear() {
        for (const element of this.#statblock.querySelectorAll(".statblock-gear")) {
            const item = this.#actor.items.get(element.dataset.gearId);
            if (item) this.#linkItem(element, item);
        }
    }

    /** Make the initiative (2024) rollable. */
    #linkInitiative() {
        const dd = this.#getHeaderDd("DND5E.Initiative");
        if (dd) wrapContents(dd, "rollable", { action: "roll", type: "initiative" });
    }

    /**
     * Make ability scores, modifiers and saving throws rollable: the ability table (2024), or the ability row and the
     * saving throws entry (2014).
     */
    #linkAbilities() {
        const keys = new Map(Object.entries(CONFIG.DND5E.abilities)
            .map(([key, { abbreviation }]) => [abbreviation.toLowerCase(), key]));
        const getKey = element => keys.get(element?.textContent.trim().toLowerCase());
        const link = (element, ability, save = false) => {
            if (element) wrapContents(element, `rollable${save ? " saving-throw" : ""}`, { action: "roll", type: "ability", ability });
        };

        for (const row of this.#statblock.querySelectorAll(".statblock-header .abilities tbody tr")) {
            const label = row.querySelector("th");
            const key = getKey(label);
            if (!key) continue;
            const [score, modifier, save] = row.querySelectorAll("td");
            link(label, key, true);
            link(score, key);
            link(modifier, key);
            link(save, key, true);
        }

        for (const ability of this.#statblock.querySelectorAll(".statblock-header .ability")) {
            const label = ability.querySelector(".name");
            const key = getKey(label);
            if (!key) continue;
            link(label, key, true);
            link(ability.querySelector(".score"), key);
        }

        this.#linkBonuses("DND5E.ClassSaves", keys, (text, key) =>
            `<span class="rollable saving-throw" data-action="roll" data-type="ability" data-ability="${key}">${text}</span>`);
    }

    /** Make the skills entry rollable. */
    #linkSkills() {
        const keys = new Map(Object.entries(CONFIG.DND5E.skills).map(([key, { label }]) => [label.toLowerCase(), key]));
        this.#linkBonuses("DND5E.Skills", keys, (text, key) =>
            `<span class="rollable" data-action="roll" data-type="skill" data-key="${key}">${text}</span>`);
    }

    /**
     * Link the bonuses in a header entry (see linkLabeledBonuses).
     * @param {string} label
     * @param {Map<string, string>} keys
     * @param {(text: string, key: string) => string} wrap
     */
    #linkBonuses(label, keys, wrap) {
        const dd = this.#getHeaderDd(label);
        if (dd) dd.innerHTML = linkLabeledBonuses(dd.innerHTML, keys, wrap);
    }

    /* -------------------------------------------- */
    /*  Editable size and hit points                */
    /* -------------------------------------------- */

    /**
     * Make the creature's size in the tag line (e.g. "Large Dragon, Lawful Evil") editable: clicking it shows a select,
     * and choosing a size saves it. A size or tag text set in the stat block override is left as it is, since changing
     * the actor's size wouldn't change that text.
     */
    #renderSize() {
        const tag = this.#statblock.querySelector(".statblock-tags");
        const override = this.#actor.flags.dnd5e?.statBlockOverride ?? {};
        if (!tag || !this.#sheet.isEditable || (override.tag ?? override.size ?? null) !== null) return;

        // The 2014 stat block shows the tag line in lower case, so splitAtLabel ignores case
        const label = CONFIG.DND5E.actorSizes[this.#actor.system.traits.size]?.label;
        const parts = label ? splitAtLabel(tag.textContent, label) : null;
        if (!parts) return;

        const text = document.createElement("span");
        text.classList.add("statblock-size-text");
        text.textContent = parts.match;
        text.dataset.tooltip = "DND5E.Size";

        // The select holds the actor's own size, like dnd5e's edit mode; the text shows the size with active effects
        const source = this.#actor.system._source.traits.size;
        const select = document.createElement("select");
        select.classList.add("statblock-size-select");
        select.ariaLabel = game.i18n.localize("DND5E.Size");
        for (const [key, config] of Object.entries(CONFIG.DND5E.actorSizes)) {
            const option = document.createElement("option");
            Object.assign(option, { value: key, textContent: config.label });
            select.add(option);
        }
        select.value = source;

        tag.replaceChildren(parts.before, text, select, parts.after);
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
            } catch {
                // See above
            }
        });
        select.addEventListener("change", event => {
            event.stopPropagation();
            const size = select.value;
            stopEditing();
            if (size !== source) this.#actor.update({ "system.traits.size": size });
        });
        select.addEventListener("keydown", event => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            // Foundry would close all windows
            event.stopPropagation();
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
        const { value, temp, effectiveMax, max } = this.#actor.system.attributes.hp;
        const editable = this.#sheet.isEditable;
        const tempLabel = game.i18n.localize("DND5E.HEAL.Type.TemporaryShort");
        const createTemp = () => createEditableNumber({ property: "system.attributes.hp.temp", value: temp ?? 0, editable });
        const finish = (container, numbers) => {
            if (editable) makeEditable(container, numbers, inputs => this.#saveNumbers(inputs));
        };

        const hpDd = this.#getHeaderDd("DND5E.HP", "DND5E.HitPoints");
        if (hpDd) {
            const current = createEditableNumber({
                property: "system.attributes.hp.value", value, max: effectiveMax ?? max, editable
            });
            hpDd.prepend(...current.elements, " / ");
            const numbers = [current];
            if ((temp > 0) || editable) {
                const tempNumber = createTemp();
                const tempEl = document.createElement("span");
                tempEl.classList.add("statblock-temp-hp");
                if (!(temp > 0)) tempEl.classList.add("statblock-edit-only");
                tempEl.append(" + ", ...tempNumber.elements, ` ${tempLabel}`);
                hpDd.append(tempEl);
                numbers.push(tempNumber);
            }
            finish(hpDd, numbers);
        }

        const tempDd = this.#getHeaderDd("DND5E.HEAL.Type.TemporaryShort");
        if (tempDd) {
            const tempNumber = createTemp();
            tempDd.prepend(...tempNumber.elements, " ");
            finish(tempDd, [tempNumber]);
        }
    }

    /**
     * Save the values typed into editable numbers that changed: numbers, or changes such as `+5`, `-5` or `=5`,
     * limited to 0 and data-max.
     * @param {HTMLInputElement[]} inputs
     */
    #saveNumbers(inputs) {
        const updates = {};
        for (const input of inputs) {
            const value = dnd5e.utils.parseInputDelta(input, this.#actor);
            if ((value === undefined) || (value === "")) continue;
            const newValue = Math.max(0, value);
            const property = input.dataset.name;
            if (newValue !== (foundry.utils.getProperty(this.#actor, property) ?? 0)) updates[property] = newValue;
        }
        if (!foundry.utils.isEmpty(updates)) this.#actor.update(updates);
    }

    /* -------------------------------------------- */
    /*  Item links                                  */
    /* -------------------------------------------- */

    /**
     * Right-clicking an item link opens the item's sheet, and links can be dragged, e.g. to the hotbar.
     */
    #activateItemLinks() {
        const getItem = event => {
            const link = event.target.closest?.("[data-item-id], .roll-link-group[data-roll-item-uuid]");
            if (!link) return null;
            const { itemId, rollItemUuid } = link.dataset;
            return itemId ? this.#actor.items.get(itemId) : fromUuidSync(rollItemUuid, { strict: false });
        };
        this.#statblock.addEventListener("contextmenu", event => {
            const item = getItem(event);
            if (!item?.sheet) return;
            event.preventDefault();
            event.stopPropagation();
            item.sheet.render({ force: true });
        });
        this.#statblock.addEventListener("dragstart", event => {
            const { itemId } = event.target.closest?.("[data-item-id]")?.dataset ?? {};
            const item = this.#actor.items.get(itemId);
            if (!item) return;
            event.stopPropagation();
            event.dataTransfer.setData("text/plain", JSON.stringify(item.toDragData()));
        });
    }

    /**
     * Show item tooltips on action names and on item links in descriptions.
     */
    #addItemTooltips() {
        for (const link of this.#statblock.querySelectorAll(".roll-link-group[data-type=item], .statblock-roll-link-group")) {
            if (("tooltip" in link.dataset) || ("tooltipHtml" in link.dataset)) continue;
            const uuid = link.dataset.rollItemUuid;
            if (!uuid) continue;
            Object.assign(link.dataset, {
                tooltipHtml: `<section class="loading" data-uuid="${uuid}"><i class="fas fa-spinner fa-spin-pulse" inert></i></section>`,
                tooltipClass: "dnd5e2 dnd5e-tooltip item-tooltip document-tooltip",
                tooltipDirection: "LEFT"
            });
        }
    }
}
