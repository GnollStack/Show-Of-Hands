import { MODULE_ID, debugLog } from './constants.js';
import { isMiddleMouseTargetingEnabled } from './settings.js';

// Foundry emits one targetToken hook per token, including on a single batch
// replacement. Store only completed local selections, never individual diffs.
let history = null;

export function resetTargetHistory(user, scene) {
    history = user && scene ? { user, scene, current: targetIds(user), previous: [], pending: false } : null;
}

function targetIds(user) {
    return new Set(Array.from(user.targets, token => token.id));
}

export function commitTargetSelection() {
    if (!history || history.user !== game.user || history.scene !== canvas.scene) return;
    const next = targetIds(game.user);
    const last = history.current;
    if (next.size === last.size && [...last].every(id => next.has(id))) return;
    if (last.size) history.previous = [...last];
    history.current = next;
}

export function observeTargetChange(user) {
    const entry = history;
    if (!entry || user !== entry.user || entry.pending) return;
    entry.pending = true;
    queueMicrotask(() => {
        entry.pending = false;
        if (entry === history) commitTargetSelection();
    });
}

export function restorePreviousTargets() {
    if (!history || history.user !== game.user || history.scene !== canvas.scene || !canvas.ready) return false;
    const ids = history.previous.filter(id => {
        const token = canvas.tokens.get(id);
        return token && !token.destroyed && (game.user.isGM || (token.visible && !token.document?.hidden));
    });
    if (!ids.length) {
        ui.notifications.info("No previous targets are available on this scene.");
        return true;
    }
    const current = targetIds(game.user);
    if (ids.length !== current.size || ids.some(id => !current.has(id))) {
        canvas.tokens.setTargets(ids, { mode: "replace" });
        commitTargetSelection();
    }
    return true;
}

/**
 * Perform single-token targeting on the currently hovered token.
 * Called by marquee-select.js when a middle-click (no drag) is detected.
 * @param {boolean} isShift - Whether shift key is held for multi-targeting
 */
export function performSingleTarget(isShift) {
    if (!canvas.tokens.hover) {
        // Empty-space click without shift clears all of the local user's targets.
        // Shift means additive elsewhere in this module, so shift+empty is a no-op.
        // Independent of `middle-mouse-actions` so the clear works whether the
        // user has click targeting, drag marquee, or both enabled.
        const clearOnEmpty = game.settings.get(MODULE_ID, "clear-targets-on-empty-click");
        if (clearOnEmpty && !isShift && game.user.targets.size > 0) {
            debugLog("marquee", `Clearing ${game.user.targets.size} targets (empty-space click)`);
            // Replace once so Foundry emits a single target update instead of
            // broadcasting the shrinking full set once per token.
            canvas.tokens.setTargets([], { mode: "replace" });
        }
        return;
    }

    // On-token branch is gated by the compact middle-mouse action mode.
    if (!isMiddleMouseTargetingEnabled()) return;

    const targetAction = game.keybindings.actions.get("core.target");
    if (targetAction?.onDown) {
        debugLog("marquee", "Single target on hovered token, shift:", isShift);
        targetAction.onDown({ isShift });
    }
}
