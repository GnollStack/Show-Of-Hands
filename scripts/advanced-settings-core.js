import { MARQUEE_LINE_COLOR, MARQUEE_FILL_ALPHA, MARQUEE_LINE_WIDTH } from './constants.js';

export const DEFAULT_MARQUEE_STYLE = Object.freeze({
    color: "#" + MARQUEE_LINE_COLOR.toString(16).padStart(6, "0"),
    width: MARQUEE_LINE_WIDTH,
    opacity: MARQUEE_FILL_ALPHA
});

// Two stored switches yield three visible behaviors. Keeping the cursor
// visible takes precedence and leaves the dormant identity preference alone.
export const IDLE_MODES = Object.freeze({
    fade: "Fade out",
    identity: "Fade to names and dots",
    keep: "Keep cursors visible"
});

export function getIdleMode(disableCursorFade, idleIdentityFade) {
    if (disableCursorFade) return "keep";
    return idleIdentityFade ? "identity" : "fade";
}

export function normalizeMarqueeStyle(style) {
    const { color, width, opacity } = style ?? {};
    const bounded = (value, min, max, fallback) => {
        if (typeof value === "string" && value.trim()) value = Number(value);
        return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
    };
    return {
        color: typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_MARQUEE_STYLE.color,
        width: Math.round(bounded(width, 1, 6, DEFAULT_MARQUEE_STYLE.width)),
        opacity: bounded(opacity, 0, 1, DEFAULT_MARQUEE_STYLE.opacity)
    };
}

/**
 * Convert the typed object produced by Foundry's FormDataExtended into the
 * values persisted by Advanced Settings.
 *
 * Checkbox values are deliberately compared with true. Treating FormData
 * strings such as "false" as booleans would turn unchecked controls on.
 */
export function parseAdvancedSettingsForm(formObject = {}, otherUserIds = [], previous = formObject) {
    const opacity = Number.parseFloat(formObject.sharedCursorOpacity);
    const normalizedOpacity = Number.isFinite(opacity)
        ? Math.min(1, Math.max(0.1, opacity))
        : 1;
    const tokenFilters = new Set(["all", "hostile", "neutral", "friendly", "nonFriendly"]);
    const levelFilters = new Set(["all", "viewed"]);
    const hiddenUsers = {};
    const idle = typeof formObject.idleMode === "string" && Object.hasOwn(IDLE_MODES, formObject.idleMode)
        ? formObject.idleMode : getIdleMode(previous.disableCursorFade === true, previous.idleIdentityFade === true);

    for (const userId of otherUserIds) {
        // FormDataExtended.object preserves dotted field names. Accept an
        // expanded object too so this helper remains safe for direct callers.
        const value = formObject[`hiddenUsers.${userId}`] ?? formObject.hiddenUsers?.[userId];
        if (value === true) hiddenUsers[userId] = true;
    }

    return {
        sharedCursorOpacity: normalizedOpacity,
        gmCursorEmphasis: formObject.gmCursorEmphasis === true,
        marqueeIgnoreDefeated: formObject.marqueeIgnoreDefeated === true,
        marqueeStyle: normalizeMarqueeStyle({
            color: formObject.marqueeColor,
            width: formObject.marqueeWidth,
            opacity: formObject.marqueeOpacity
        }),
        disableCursorFade: idle === "keep",
        idleIdentityFade: idle === "keep" ? previous.idleIdentityFade === true : idle === "identity",
        marqueeTokenFilter: tokenFilters.has(formObject.marqueeTokenFilter)
            ? formObject.marqueeTokenFilter
            : "all",
        marqueeLevelFilter: levelFilters.has(formObject.marqueeLevelFilter)
            ? formObject.marqueeLevelFilter
            : "all",
        marqueeCountCorner: formObject.marqueeCountCorner === "left" ? "left" : "right",
        hiddenUsers
    };
}
