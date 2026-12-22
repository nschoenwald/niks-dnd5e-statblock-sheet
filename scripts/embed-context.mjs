import { escapeExceptEmphasis } from "./text.mjs";

const TextEditor = foundry.applications.ux.TextEditor.implementation;

/** Raw descriptions containing a secret block. */
const SECRET = /<section[^>]*\bclass="[^"]*\bsecret\b/i;

/**
 * Items of the gear list, with their presentation data, in dnd5e's order.
 * @param {Actor} actor
 * @returns {{item: Item, name: string, nameHTML: string}[]}
 */
function getGear(actor) {
    return actor.items.filter(item => item.system.quantity && item.system.properties?.has("gear"))
        .map(item => ({ item, ...item.system.gearPresentationData() }))
        .sort((lhs, rhs) => lhs.name.localeCompare(rhs.name, game.i18n.lang));
}

/**
 * Prepare the context of dnd5e's stat block template for this module's sheet. Everything that ends up as HTML in the
 * template has to be changed here, before it is rendered; the rest is added to the rendered stat block afterwards
 * (see StatblockEnhancer).
 * @param {Actor} actor
 * @param {"2014"|"2024"} rulesVersion
 * @returns {Promise<object>}
 */
export async function prepareStatblockContext(actor, rulesVersion) {
    const context = await actor.system._prepareEmbedContext(rulesVersion);
    const override = actor.flags.dnd5e?.statBlockOverride ?? {};

    // Gear: one element per item, which gets its link later. dnd5e doesn't escape the item names. A gear text set in
    // the stat block override is shown as it is.
    const gear = context.definitions.lower.find(entry => entry.label === "DND5E.Gear.Label");
    if (gear && !override.gear) {
        gear.allowHTML = true;
        gear.definitions = [game.i18n.getListFormatter({ type: "unit" }).format(getGear(actor).map(({ item, nameHTML }) => {
            const quantity = item.system.quantity > 1 ? ` (${dnd5e.utils.formatNumber(item.system.quantity)})` : "";
            return `<span class="statblock-gear" data-gear-id="${item.id}">${escapeExceptEmphasis(nameHTML)}</span>${quantity}`;
        }))];
    }

    // Hit points: dnd5e shows the maximum without bonuses to it
    const { max, effectiveMax } = actor.system.attributes.hp;
    const hp = context.definitions.upper.find(entry => ["DND5E.HP", "DND5E.HitPoints"].includes(entry.label));
    if (hp && !override.hp && Number.isFinite(effectiveMax) && (effectiveMax !== max)) hp.definitions[0] = effectiveMax;

    // Secrets: dnd5e leaves them out for everyone, but the NPC's owners may see them
    if (actor.isOwner) {
        const actions = Object.values(context.actionSections).flatMap(section => section.actions);
        await Promise.all(actions.map(async action => {
            const item = actor.items.get(action.dataset.id);
            const source = item?.system.description.value;
            if (!source || !SECRET.test(source)) return;
            const description = await TextEditor.enrichHTML(source, {
                secrets: true, rollData: item.getRollData(), relativeTo: item
            });
            // The template puts the name right after the opening tag, as dnd5e does it
            action.openingTag = description.match(/^\s*<p(?:\s[^>]+)?>/i)?.[0];
            action.description = action.openingTag ? description.slice(action.openingTag.length) : description;
        }));
    }
    return context;
}
