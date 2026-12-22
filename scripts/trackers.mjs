import { MAX_PIPS } from "./constants.mjs";

/**
 * Elements for editing values right in the stat block. None of them has a form name, so the sheet's form never submits
 * them; they save on their own.
 */

/**
 * Create a number shown as text, with an input for editing it (see makeEditable). The input takes a value, or a change
 * such as `+5`, `-5` or `=5`.
 * @param {object} config
 * @param {string} config.property   Actor property the number shows.
 * @param {number} config.value      Current value.
 * @param {number} [config.max]      Upper limit.
 * @param {boolean} config.editable  Can the user change it?
 * @returns {{input: HTMLInputElement, text: HTMLElement, elements: HTMLElement[]}}  The elements to insert are the
 *   input and the text, or only the text if it isn't editable.
 */
export function createEditableNumber({ property, value, max, editable }) {
    const text = document.createElement("span");
    text.textContent = value ?? 0;
    const input = document.createElement("input");
    Object.assign(input, { type: "text", inputMode: "numeric", value: value ?? 0 });
    input.classList.add("statblock-hp-input");
    // parseInputDelta reads data-name and data-max
    input.dataset.name = property;
    if (Number.isFinite(max)) input.dataset.max = max;
    if (!editable) return { input, text, elements: [text] };
    text.classList.add("statblock-hp-text");
    return { input, text, elements: [input, text] };
}

/**
 * Let a group of editable numbers be edited together: clicking one shows the inputs of all of them, Tab moves between
 * them, and Enter or leaving the group saves them. Escape discards the changes.
 * @param {HTMLElement} container  Element holding the numbers.
 * @param {{input: HTMLInputElement, text: HTMLElement}[]} numbers
 * @param {(inputs: HTMLInputElement[]) => void} save  Saves the typed values.
 */
export function makeEditable(container, numbers, save) {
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
            // Without a focused field, Foundry would take Escape as closing all windows
            event.stopPropagation();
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
        for (const { input, text } of numbers) input.value = text.textContent;
    });
}

/**
 * Create a tracker: a pip per use, empty while it is available and filled once spent (filled from the left), or an
 * editable number of remaining uses if there are too many for pips. Clicking an empty pip spends the uses up to it,
 * clicking the last filled pip restores it, and clicking an earlier filled pip restores the uses after it.
 * @param {object} config
 * @param {number} config.max                     Maximum uses.
 * @param {number} config.spent                   Spent uses.
 * @param {(value: number, spent: number) => string} config.describe  Describes the remaining and spent uses.
 * @param {boolean} config.editable               Can the user change it?
 * @param {(spent: number) => void} config.save   Saves the new number of spent uses.
 * @returns {HTMLElement}
 */
export function createTracker({ max, spent, describe, editable, save }) {
    const value = Math.clamp(max - spent, 0, max);
    const used = max - value;
    const description = describe(value, used);
    const tracker = document.createElement("span");
    tracker.classList.add("statblock-tracker");
    tracker.dataset.tooltip = description;

    if (max > MAX_PIPS) {
        const number = createEditableNumber({ property: "value", value, max, editable });
        number.input.ariaLabel = description;
        tracker.append(...number.elements, ` / ${max}`);
        if (editable) makeEditable(tracker, [number], () => {
            const newValue = dnd5e.utils.parseInputDelta(number.input, { value });
            if ((newValue === undefined) || (newValue === "")) return;
            const remaining = Math.max(0, Math.trunc(newValue));
            if (remaining !== value) save(max - remaining);
        });
        return tracker;
    }

    tracker.classList.add("pips");
    for (let n = 1; n <= max; n++) {
        const filled = n <= used;
        const pip = document.createElement("button");
        Object.assign(pip, {
            type: "button", disabled: !editable, ariaLabel: description, ariaPressed: String(filled)
        });
        pip.classList.add("pip");
        pip.classList.toggle("filled", filled);
        pip.addEventListener("click", () => save(n === used ? n - 1 : n));
        tracker.append(pip);
    }
    return tracker;
}
