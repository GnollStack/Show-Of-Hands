/**
 * @file advanced-settings-app.js
 * @description ApplicationV2 sheet for Show of Hands advanced cursor,
 * marquee, visibility, and diagnostics settings.
 */

import { MODULE_ID, MODULE_TITLE } from './constants.js';
import { getHiddenSharedCursorUserIds, MARQUEE_COUNT_CORNERS, MARQUEE_LEVEL_FILTERS, MARQUEE_TOKEN_FILTERS } from './settings.js';
import { DEFAULT_MARQUEE_STYLE, IDLE_MODES, getIdleMode, normalizeMarqueeStyle, parseAdvancedSettingsForm } from './advanced-settings-core.js';

function readIdleSettings() {
    return {
        disableCursorFade: game.settings.get(MODULE_ID, "disable-cursor-fade"),
        idleIdentityFade: game.settings.get(MODULE_ID, "idle-identity-fade")
    };
}

function choiceEntries(choices, selected) {
    return Object.entries(choices).map(([value, label]) => ({
        value,
        label,
        selected: value === selected
    }));
}

function getDiagnosticsText() {
    try {
        const api = game.modules.get(MODULE_ID)?.api;
        const status = api?.diagnostics?.actions?.getStatus?.();
        const state = status?.success === false
            ? { ...status, debugState: api?.getDebugState?.() ?? {} }
            : (status ?? api?.getDebugState?.() ?? {});
        return JSON.stringify(state, null, 2);
    } catch (e) {
        return JSON.stringify({ error: e.message }, null, 2);
    }
}

export class AdvancedSettingsApp extends foundry.applications.api.HandlebarsApplicationMixin(
    foundry.applications.api.ApplicationV2
) {
    static DEFAULT_OPTIONS = {
        id: "ttb-advanced-settings",
        tag: "form",
        form: {
            handler: AdvancedSettingsApp.#onSubmit,
            closeOnSubmit: true
        },
        actions: {
            resetMarqueeStyle: AdvancedSettingsApp.#resetMarqueeStyle,
            copyDiagnostics: AdvancedSettingsApp.#onCopyDiagnostics,
            refreshDiagnostics: AdvancedSettingsApp.#onRefreshDiagnostics
        },
        window: {
            title: `${MODULE_TITLE} Advanced Settings`,
            icon: "fas fa-sliders",
            resizable: true
        },
        position: {
            width: 640,
            height: 590
        },
        classes: ["show-of-hands", "ttb-advanced-settings"]
    };

    static PARTS = {
        form: {
            template: `modules/${MODULE_ID}/templates/advanced-settings.html`
        }
    };

    async _prepareContext(options) {
        const { disableCursorFade, idleIdentityFade } = readIdleSettings();
        const hiddenUsers = getHiddenSharedCursorUserIds();
        const users = game.users
            .filter(user => user.id !== game.user.id)
            .map(user => ({
                id: user.id,
                name: user.name,
                active: user.active,
                hidden: hiddenUsers.has(user.id)
            }));

        return {
            gmCursorEmphasis: game.settings.get(MODULE_ID, "gm-cursor-emphasis"),
            marqueeIgnoreDefeated: game.settings.get(MODULE_ID, "marquee-ignore-defeated"),
            marqueeStyle: normalizeMarqueeStyle(game.settings.get(MODULE_ID, "marquee-style")),
            sharedCursorOpacity: game.settings.get(MODULE_ID, "shared-cursor-opacity"),
            idleModes: choiceEntries(IDLE_MODES, getIdleMode(disableCursorFade, idleIdentityFade)),
            marqueeTokenFilters: choiceEntries({ ...MARQUEE_TOKEN_FILTERS, all: "All dispositions" }, game.settings.get(MODULE_ID, "marquee-token-filter")),
            marqueeLevelFilters: choiceEntries({ ...MARQUEE_LEVEL_FILTERS, all: "All levels" }, game.settings.get(MODULE_ID, "marquee-level-filter")),
            marqueeCountCorners: choiceEntries(MARQUEE_COUNT_CORNERS, game.settings.get(MODULE_ID, "marquee-count-corner")),
            users,
            hasUsers: users.length > 0,
            diagnostics: getDiagnosticsText()
        };
    }

    _onRender(context, options) {
        super._onRender(context, options);
        const windowOptions = options?.window;
        const isMovingWindow = !!(windowOptions?.detach || windowOptions?.attach)
            || Object.prototype.hasOwnProperty.call(windowOptions ?? {}, "detached");
        if (isMovingWindow) return;

        const style = this.element.querySelector('.ttb-marquee-style');
        if (style) {
            style.addEventListener('input', () => AdvancedSettingsApp.#showMarqueeStyle(style));
            AdvancedSettingsApp.#showMarqueeStyle(style);
        }
        const slider = this.element.querySelector('#ttb-shared-cursor-opacity');
        const output = this.element.querySelector('.ttb-shared-cursor-opacity-value');
        if (!slider || !output) return;

        const updateOpacityOutput = () => {
            output.textContent = Math.round(Number(slider.value) * 100) + '%';
        };
        slider.addEventListener('input', updateOpacityOutput);
        updateOpacityOutput();
    }

    static #showMarqueeStyle(style) {
        const color = style.querySelector('[name="marqueeColor"]').value;
        const width = style.querySelector('[name="marqueeWidth"]').value;
        const opacity = Number(style.querySelector('[name="marqueeOpacity"]').value);
        const preview = style.querySelector('.ttb-marquee-swatch');
        preview.style.border = width + 'px solid ' + color;
        preview.style.backgroundColor = color + Math.round(opacity * 255).toString(16).padStart(2, "0");
        style.querySelector('output[for="ttb-marquee-width"]').textContent = width + ' px';
        style.querySelector('output[for="ttb-marquee-opacity"]').textContent = Math.round(opacity * 100) + '%';
    }

    static #resetMarqueeStyle(event, target) {
        event.preventDefault();
        const style = target.closest('.ttb-marquee-style');
        style.querySelector('[name="marqueeColor"]').value = DEFAULT_MARQUEE_STYLE.color;
        style.querySelector('[name="marqueeWidth"]').value = DEFAULT_MARQUEE_STYLE.width;
        style.querySelector('[name="marqueeOpacity"]').value = DEFAULT_MARQUEE_STYLE.opacity;
        AdvancedSettingsApp.#showMarqueeStyle(style);
    }

    static async #onCopyDiagnostics(event) {
        event.preventDefault();
        const diagnostics = this.element.querySelector('.ttb-diagnostics-output')?.value ?? getDiagnosticsText();
        try {
            await navigator.clipboard.writeText(diagnostics);
            ui.notifications.info("Diagnostics copied.");
        } catch {
            ui.notifications.warn("Could not copy diagnostics from this browser context.");
        }
    }

    static #onRefreshDiagnostics(event) {
        event.preventDefault();
        const output = this.element.querySelector('.ttb-diagnostics-output');
        if (output) output.value = getDiagnosticsText();
    }

    static async #onSubmit(event, form, formData) {
        const formObject = formData?.object ?? new foundry.applications.ux.FormDataExtended(form).object;
        const otherUserIds = game.users
            .filter(user => user.id !== game.user.id)
            .map(user => user.id);
        const values = parseAdvancedSettingsForm(formObject, otherUserIds, readIdleSettings());

        await game.settings.set(MODULE_ID, "shared-cursor-opacity", values.sharedCursorOpacity);
        await game.settings.set(MODULE_ID, "gm-cursor-emphasis", values.gmCursorEmphasis);
        await game.settings.set(MODULE_ID, "marquee-ignore-defeated", values.marqueeIgnoreDefeated);
        await game.settings.set(MODULE_ID, "marquee-style", values.marqueeStyle);
        await game.settings.set(MODULE_ID, "disable-cursor-fade", values.disableCursorFade);
        await game.settings.set(MODULE_ID, "idle-identity-fade", values.idleIdentityFade);
        await game.settings.set(MODULE_ID, "marquee-token-filter", values.marqueeTokenFilter);
        await game.settings.set(MODULE_ID, "marquee-level-filter", values.marqueeLevelFilter);
        await game.settings.set(MODULE_ID, "marquee-count-corner", values.marqueeCountCorner);
        await game.settings.set(MODULE_ID, "hidden-shared-cursor-users", values.hiddenUsers);

        ui.notifications.info(`${MODULE_TITLE} advanced settings saved.`);
    }
}
