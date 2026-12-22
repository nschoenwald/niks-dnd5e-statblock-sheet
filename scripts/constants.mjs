export const MODULE_ID = "niks-dnd5e-statblock-sheet";

/** Zoom limits and step of the zoom buttons. */
export const ZOOM = { min: 0.4, max: 2.5, step: 0.15 };

/** Uses trackers show pips up to this maximum, and an editable number above it. */
export const MAX_PIPS = 10;

/**
 * The toggles in the stat block's title row, from left to right: the preference they change, and their button.
 * @type {Record<string, {icon: string, label: string}>}
 */
export const VIEW_TOGGLES = {
    showUses: { icon: "fa-circle-half-stroke", label: "NDSS.Buttons.ToggleUses" },
    showPortrait: { icon: "fa-image-portrait", label: "NDSS.Buttons.TogglePortrait" },
    doubleColumn: { icon: "fa-table-columns", label: "NDSS.Buttons.ToggleDoubleColumn" },
    visibleBiography: { icon: "fa-feather", label: "NDSS.Buttons.ToggleBiography" }
};
