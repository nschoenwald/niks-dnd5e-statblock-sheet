import { MODULE_ID, VIEW_TOGGLES, ZOOM } from "./constants.mjs";
import { prepareStatblockContext } from "./embed-context.mjs";
import { SheetPreferences } from "./preferences.mjs";
import { getViewDefaults } from "./settings.mjs";
import { StatblockEnhancer } from "./statblock-enhancer.mjs";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/** Parts that only view mode shows. All others belong to edit mode, except SHARED_PARTS. */
const VIEW_PARTS = new Set(["statblock", "biographyView"]);

/** Parts of both modes: the dialog behind the warnings button in the window header. */
const SHARED_PARTS = new Set(["warnings"]);

/** Size of dnd5e's NPC sheet for users who never resized it. */
const EDIT_SIZE = { width: 700, height: 700 };

/**
 * NPC sheet showing dnd5e's stat block in view (play) mode, and dnd5e's own NPC sheet in edit mode.
 *
 * Both modes live in the same window, but only the parts of the active one are rendered; the others are hidden and
 * keep their last state until the mode changes. Hidden forms are therefore outdated and must never be submitted
 * (see _processFormData).
 */
export class StatblockSheet extends dnd5e.applications.actor.NPCActorSheet {
    constructor(options = {}) {
        super(options);
        // Unlinked token actors share their preferences with the world actor they were created from.
        this.preferences = new SheetPreferences((this.actor.token?.baseActor ?? this.actor).id);
    }

    /** @inheritdoc */
    static DEFAULT_OPTIONS = {
        classes: ["actor", "standard-form", "dnd5e2", "niks-statblock-sheet"],
        actions: {
            use: StatblockSheet.#onUseItem,
            toggleView: StatblockSheet.#onToggleView,
            zoomIn: StatblockSheet.#onZoomIn,
            zoomOut: StatblockSheet.#onZoomOut,
            zoomReset: StatblockSheet.#onZoomReset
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
        }
    };

    /**
     * Rules whose stat block layout is used.
     * @type {"2014"|"2024"}
     */
    rulesVersion = "2024";

    /**
     * The user's preferences for this NPC.
     * @type {SheetPreferences}
     */
    preferences;

    /** Mode of the current or last render. Unlike _mode, it doesn't change before the sheet is rendered again. */
    #renderedMode = null;

    /** Are the form fields in the window up to date? */
    #isFormCurrent = false;

    /** Fit the height to the stat block when the position is applied next. */
    #fitHeight = false;

    /** The next change of the size comes from the sheet itself, not from the user. */
    #isOwnResize = false;

    /** Size in view mode while the sheet is in edit mode, for NPCs without a saved size. */
    #viewSize = null;

    /** Is (or was) the view mode with the stat block rendered? */
    get #isView() {
        return !this.actor.limited && (this.#renderedMode === this.constructor.MODES.PLAY);
    }

    /* -------------------------------------------- */
    /*  Rendering                                   */
    /* -------------------------------------------- */

    /** @inheritDoc */
    _configureRenderOptions(options) {
        const requestedParts = options.parts;
        super._configureRenderOptions(options);

        // Limited actors use dnd5e's limited view as it is. If that changes, everything has to be rendered.
        if (this.actor.limited) {
            this.#renderedMode = null;
            return;
        }

        // Foundry keeps the sheet object when the window is closed, so a reopened sheet still knows its last mode. Its
        // window is new, though, and has to be built like the first time.
        const previous = options.isFirstRender ? null : this.#renderedMode;
        this.#renderedMode = this._mode;
        const isModeChange = previous !== this._mode;
        if (isModeChange && requestedParts) options.parts = Object.keys(this._configureRenderParts(options));
        if (isModeChange || !requestedParts) options.parts = options.parts.filter(id => this.#isPartNeeded(id, previous));
        if (isModeChange) this.#configureSize(options);
    }

    /**
     * Does a part have to be rendered in the current mode?
     * @param {string} id
     * @param {number|null} previous  Mode of the previous render of this window; null if there is none.
     * @returns {boolean}
     */
    #isPartNeeded(id, previous) {
        if (SHARED_PARTS.has(id)) return true;
        if (!this.#isView) return !VIEW_PARTS.has(id);
        // The first render needs all of dnd5e's parts, because it builds the window's structure from them
        return VIEW_PARTS.has(id) || (previous === null);
    }

    /**
     * Apply the size that belongs to the mode the sheet opens in or switches to. View mode uses the size saved for
     * this NPC, edit mode the one dnd5e saves for all NPC sheets. Other renders keep the current size.
     * @param {ApplicationRenderOptions} options
     */
    #configureSize(options) {
        let size;
        if (this.#isView) {
            const { width, height } = this.preferences.get();
            size = { width: width ?? this.#viewSize?.width, height: height ?? this.#viewSize?.height };
            this.#fitHeight = !size.height;
        } else {
            if (options.isFirstRender) return;
            this.#fitHeight = false;
            if (!this.minimized) this.#viewSize = { width: this.position.width, height: this.position.height };
            size = { ...EDIT_SIZE, ...game.user.getFlag("dnd5e", "sheetPrefs.npc") };
        }
        options.position ??= {};
        for (const [key, value] of Object.entries(size)) {
            if (value) options.position[key] = value;
        }
    }

    /** @inheritdoc */
    async _prepareContext(options) {
        const context = await super._prepareContext(options);
        if (!this.#isView) return context;

        context.view = this.#getView();
        if (options.parts.includes("statblock")) {
            Object.assign(context, await prepareStatblockContext(this.actor, this.rulesVersion), { name: this.actor.name });
            context.portraitArtwork = await this.actor.getPreferredArtwork();
        }
        // Enriched only while it is visible
        if (options.parts.includes("biographyView") && context.view.visibleBiography) {
            context.biographyView = await this.#prepareBiographyView(context.rollData);
        }
        return context;
    }

    /**
     * Prepare the biography below the stat block. Like the stat block, and unlike dnd5e's biography tab, it leaves out
     * secrets for everyone, including the NPC's owners. They are still in edit mode.
     * @param {object} rollData
     * @returns {Promise<{public: string, value: string, showLabel: boolean}>}
     */
    async #prepareBiographyView(rollData) {
        const { biography } = this.actor.system.details;
        const options = { secrets: false, relativeTo: this.actor, rollData };
        const [publicText, value] = await Promise.all(
            [biography.public, biography.value].map(async text => (await TextEditor.enrichHTML(text, options)).trim())
        );
        return { public: publicText, value, showLabel: !!(value && publicText) };
    }

    /** @inheritDoc */
    _replaceHTML(result, content, options) {
        super._replaceHTML(result, content, options);
        this.#isFormCurrent = !this.#isView;
        if (this.actor.limited) return;
        for (const part of content.querySelectorAll("[data-application-part]")) {
            const id = part.dataset.applicationPart;
            if (!SHARED_PARTS.has(id)) part.classList.toggle("hidden", VIEW_PARTS.has(id) !== this.#isView);
        }
    }

    /** @inheritDoc */
    async _onFirstRender(context, options) {
        await super._onFirstRender(context, options);
        this.preferences.markUsed();
    }

    /** @inheritDoc */
    async _onRender(context, options) {
        await super._onRender(context, options);
        if (this.actor.limited) return;
        if (!this.#isView) {
            // Slot pips next to dnd5e's slot config button
            if (options.parts.includes("spells")) super._renderSpellbook({ ...context, editable: false }, options);
            return;
        }
        this.#placeViewParts();
        const statblock = this.element.querySelector(".statblock.npc");
        if (statblock && options.parts.includes("statblock")) new StatblockEnhancer(this, statblock, context).enhance();
        this.#applyView();
    }

    /** @inheritDoc */
    async _postRender(context, options) {
        await super._postRender(context, options);
        // Rendering applies options.position right after this
        this.#isOwnResize = "position" in options;
    }

    /**
     * Put the stat block and the biography below it into dnd5e's main container.
     */
    #placeViewParts() {
        const container = this.element.querySelector(".main-content") ?? this.element.querySelector(".window-content");
        for (const id of VIEW_PARTS) {
            const part = this.element.querySelector(`[data-application-part="${id}"]`);
            if (part && (part.parentElement !== container)) container.append(part);
        }
        const statblock = container.querySelector(':scope > [data-application-part="statblock"]');
        const biography = container.querySelector(':scope > [data-application-part="biographyView"]');
        if (statblock && biography && (statblock.nextElementSibling !== biography)) statblock.after(biography);
    }

    // dnd5e's additions to parts that view mode doesn't render

    /** @inheritdoc */
    _renderCreateInventory() {
        if (!this.#isView) super._renderCreateInventory();
    }

    /** @inheritdoc */
    _renderAttunement(context, options) {
        if (!this.#isView) super._renderAttunement(context, options);
    }

    /** @inheritdoc */
    _renderSpellbook(context, options) {
        if (!this.#isView) super._renderSpellbook(context, options);
    }

    /* -------------------------------------------- */
    /*  Form                                        */
    /* -------------------------------------------- */

    /** @inheritDoc */
    _processFormData(event, form, formData) {
        // View mode has no form of its own. dnd5e submits when the mode changes, and the hidden fields of edit mode
        // would then overwrite everything that changed since they were rendered.
        if (!this.#isFormCurrent) return {};
        return super._processFormData(event, form, formData);
    }

    /* -------------------------------------------- */
    /*  Size                                        */
    /* -------------------------------------------- */

    /** @inheritDoc */
    setPosition(position) {
        const isOwnResize = this.#isOwnResize;
        this.#isOwnResize = false;
        const { width, height } = this.position;
        const result = super.setPosition(position);
        // Moving the window sets the size, too, and Foundry shrinks windows that don't fit the browser window. Only a
        // size the user asked for is saved.
        const isResize = position && (("width" in position) || ("height" in position))
            && ((this.position.width !== width) || (this.position.height !== height));
        if (isResize && !isOwnResize) this.#saveSize();
        return result;
    }

    /** @inheritdoc */
    _onPosition(position) {
        // In edit mode, dnd5e saves the size for all NPC sheets
        if (!this.#isView) return super._onPosition(position);
        if (this.#fitHeight) this.#fitToStatblock();
    }

    /**
     * Fit the height to the stat block. Foundry keeps the window inside the browser window.
     */
    #fitToStatblock() {
        const statblock = this.element.querySelector(".statblock.npc");
        if (!statblock || this.minimized) return;
        this.#fitHeight = false;
        if (this.element.classList.contains("visible-bio")) return;
        const height = this.element.querySelector("header").offsetHeight + statblock.offsetHeight + 30;
        this.#isOwnResize = true;
        this.setPosition({ height });
    }

    /**
     * Save the current size of view mode for this NPC, once the user stops resizing.
     */
    #saveSize() {
        const isMinimizing = ["minimized", "minimizing", "maximizing"].some(c => this.element?.classList.contains(c));
        if (!this.#isView || this.minimized || isMinimizing || this.window.windowId) return;
        const { width, height } = this.position;
        const size = {};
        if (Number.isFinite(width)) size.width = width;
        if (Number.isFinite(height)) size.height = height;
        this.#updateSize ??= foundry.utils.debounce(updates => this.preferences.update(updates), 500);
        this.#updateSize(size);
    }

    #updateSize;

    /* -------------------------------------------- */
    /*  View                                        */
    /* -------------------------------------------- */

    /**
     * What the stat block shows, and how: the preferences for this NPC on top of the defaults.
     * @returns {{doubleColumn: boolean, zoom: number, visibleBiography: boolean, showPortrait: boolean, showUses: boolean}}
     */
    #getView() {
        return { ...getViewDefaults(), ...this.preferences.get() };
    }

    /**
     * Apply layout, visibility and zoom to the rendered stat block.
     */
    #applyView() {
        const view = this.#getView();
        this.element.classList.toggle("visible-bio", !!view.visibleBiography);
        this.element.classList.toggle("visible-portrait", !!view.showPortrait);
        this.element.classList.toggle("visible-uses", !!view.showUses);
        // dnd5e's class for two columns
        this.element.querySelector(".window-content")?.classList.toggle("double-column", !!view.doubleColumn);
        for (const button of this.element.querySelectorAll('.statblock-control[data-action="toggleView"]')) {
            button.ariaPressed = String(!!view[button.dataset.preference]);
        }
        const content = this.element.querySelector(".statblock-content");
        if (content) content.style.zoom = view.zoom;
        const label = this.element.querySelector(".zoom-label");
        if (label) label.textContent = `${Math.round(view.zoom * 100)}%`;
    }

    /**
     * Save changed preferences and show them.
     * @param {object} updates  See SheetPreferences#update.
     */
    #updateView(updates) {
        this.preferences.update(updates);
        this.#applyView();
    }

    /**
     * Change the zoom by a step, within the limits.
     * @param {number} direction  1 to zoom in, -1 to zoom out.
     */
    #stepZoom(direction) {
        const { zoom } = this.#getView();
        const newZoom = Math.clamp(Math.round((zoom + (direction * ZOOM.step)) * 100) / 100, ZOOM.min, ZOOM.max);
        if (newZoom !== zoom) this.#updateView({ zoom: newZoom });
    }

    /* -------------------------------------------- */
    /*  Actions                                     */
    /* -------------------------------------------- */

    /**
     * Use an item. Shift-click posts it to chat without using it.
     * @this {StatblockSheet}
     */
    static #onUseItem(event, target) {
        const item = this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId);
        if (!item || (target.ariaDisabled === "true")) return;
        return event.shiftKey ? item.displayCard() : item.use({ event });
    }

    /**
     * Toggle one of the VIEW_TOGGLES.
     * @this {StatblockSheet}
     */
    static #onToggleView(event, target) {
        const { preference } = target.dataset;
        if (!(preference in VIEW_TOGGLES)) return;
        const value = !this.#getView()[preference];
        this.#updateView({ [preference]: value });
        // The biography is only prepared while it is visible
        if (value && (preference === "visibleBiography")) this.render({ parts: ["biographyView"] });
    }

    /** @this {StatblockSheet} */
    static #onZoomIn() {
        this.#stepZoom(1);
    }

    /** @this {StatblockSheet} */
    static #onZoomOut() {
        this.#stepZoom(-1);
    }

    /** @this {StatblockSheet} */
    static #onZoomReset() {
        this.#updateView({ zoom: null });
    }
}

export class StatblockSheet2014 extends StatblockSheet {
    rulesVersion = "2014";
}

export class StatblockSheet2024 extends StatblockSheet {
    rulesVersion = "2024";
}
