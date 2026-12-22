/**
 * Text helpers without any Foundry dependency (tested in tests/).
 */

/**
 * Wrap each "<label> <bonus>" entry of a stat block list (e.g. "Animal Handling +5, Perception +3") whose label is
 * known. Labels are matched in full and case-insensitively, longest first, so multi-word and non-ASCII labels work.
 * @param {string} html                          The list's HTML.
 * @param {Map<string, string>} keys             Keys by lowercase label.
 * @param {(text: string, key: string) => string} wrap  Returns the replacement for a matched entry.
 * @returns {string}
 */
export function linkLabeledBonuses(html, keys, wrap) {
    const labels = Array.from(keys.keys()).sort((a, b) => b.length - a.length).map(l => RegExp.escape(l));
    if (!labels.length) return html;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(${labels.join("|")})\\s*[+\\-\\u2212]\\s*\\d+`, "giu");
    return html.replace(pattern, (text, label) => {
        const key = keys.get(label.toLowerCase());
        return key ? wrap(text, key) : text;
    });
}

/**
 * Find a label as a whole word, ignoring case.
 * @param {string} text
 * @param {string} label
 * @returns {{before: string, match: string, after: string}|null}
 */
export function splitAtLabel(text, label) {
    const match = text.match(new RegExp(`(?<![\\p{L}\\p{N}])${RegExp.escape(label)}(?![\\p{L}\\p{N}])`, "iu"));
    if (!match) return null;
    return {
        before: text.slice(0, match.index),
        match: match[0],
        after: text.slice(match.index + match[0].length)
    };
}

/**
 * Escape HTML except for `<em>`, the only markup dnd5e puts around the (unescaped) item names of its gear list.
 * @param {string} html
 * @returns {string}
 */
export function escapeExceptEmphasis(html) {
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return String(html).replace(/<\/?em>|[&<>"']/g, match => entities[match] ?? match);
}
