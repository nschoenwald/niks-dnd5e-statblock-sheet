import { MODULE_ID, ZOOM } from "./constants.mjs";

/** Value of the personal settings that means "use the world's default". */
const WORLD_DEFAULT = { layout: "default", zoom: 0 };

/**
 * Register the module's settings.
 * @param {() => void} onChange  Called after any of them changed.
 */
export function registerSettings(onChange) {
    const register = (key, name, data) => game.settings.register(MODULE_ID, key, {
        name: `NDSS.Settings.${name}.Name`,
        hint: `NDSS.Settings.${name}.Hint`,
        scope: "world",
        config: true,
        onChange,
        ...data
    });
    const layouts = {
        auto: "NDSS.Settings.DefaultLayout.Auto",
        doubleColumn: "NDSS.Settings.DefaultLayout.DoubleColumn"
    };

    register("showPortrait", "ShowPortrait", { type: Boolean, default: false });
    register("showUses", "ShowUses", { type: Boolean, default: true });
    register("defaultVisibleBiography", "DefaultVisibleBiography", { type: Boolean, default: false });
    register("defaultLayout", "DefaultLayout", { type: String, default: "doubleColumn", choices: layouts });
    register("defaultZoom", "DefaultZoom", {
        type: Number,
        default: 130,
        range: { min: ZOOM.min * 100, step: ZOOM.step * 100, max: ZOOM.max * 100 }
    });

    // Personal defaults, because layout and zoom depend on the user's screen
    register("userLayout", "UserLayout", {
        scope: "user",
        type: String,
        default: WORLD_DEFAULT.layout,
        choices: { [WORLD_DEFAULT.layout]: "NDSS.Settings.WorldDefault", ...layouts }
    });
    const zoomChoices = { [WORLD_DEFAULT.zoom]: "NDSS.Settings.WorldDefault" };
    for (let zoom = ZOOM.min * 100; zoom <= ZOOM.max * 100; zoom += ZOOM.step * 100) zoomChoices[zoom] = `${zoom}%`;
    register("userZoom", "UserZoom", { scope: "user", type: Number, default: WORLD_DEFAULT.zoom, choices: zoomChoices });
}

/**
 * The view of NPCs without their own preferences: the user's personal defaults, then the world's.
 * @returns {{doubleColumn: boolean, zoom: number, visibleBiography: boolean, showPortrait: boolean, showUses: boolean}}
 */
export function getViewDefaults() {
    const get = key => game.settings.get(MODULE_ID, key);
    const userLayout = get("userLayout");
    const layout = userLayout === WORLD_DEFAULT.layout ? get("defaultLayout") : userLayout;
    return {
        doubleColumn: layout === "doubleColumn",
        zoom: (get("userZoom") || get("defaultZoom")) / 100,
        visibleBiography: get("defaultVisibleBiography"),
        showPortrait: get("showPortrait"),
        showUses: get("showUses")
    };
}
