/**
 * @file marquee-select.js
 * @description Middle-mouse click targeting and live marquee targeting for
 * Show of Hands.
 */

import {
    MODULE_ID, debugLog,
    MARQUEE_DRAG_THRESHOLD, MARQUEE_LINE_ALPHA
} from './constants.js';
import { commitTargetSelection, performSingleTarget } from './targeting.js';
import { normalizeMarqueeStyle } from './advanced-settings-core.js';
import { getMarqueeLevelFilter, getMarqueeTokenFilter, isMiddleMouseMarqueeEnabled, tokenMatchesMarqueeFilter } from './settings.js';
import { getCurrentLevelId, tokenMatchesMarqueeLevelFilter } from './scene-levels.js';
import { normalizeRect, rectIntersectsBounds, computeMarqueeTargetUpdate } from './marquee-core.js';

let _startX = 0;
let _startY = 0;
let _startScreenX = 0;
let _startScreenY = 0;
let _isDragging = false;
let _movedBeyondThreshold = false;
let _graphics = null;
let _countLabel = null;
let _style = null;
let _color = 0;
// Targets from the start of the drag. Shift drags keep these; replace drags
// remove anything outside the box.
let _baselineTargets = new Set();
let _onPointerDown = null;
let _listenerStage = null;
let _onPointerMove = null;
let _onPointerUp = null;
let _onPointerCancel = null;
let _gestureStage = null;
let _pendingReconcile = null;
let _reconcileFrame = null;
let _lastReconcileAt = 0;
let _gesturePointerId = null;
let _gestureButton = null;

const MARQUEE_RECONCILE_INTERVAL_MS = 33;
const MIDDLE_MOUSE_BUTTON = 1;
const FALLBACK_MOUSE_POINTER_ID = 'mouse';

export function hasMiddleGesture() {
    return _gesturePointerId !== null;
}

export function isMarqueePreviewing() {
    return _isDragging;
}

function _getEventPointerId(event) {
    return event?.pointerId ?? event?.originalEvent?.pointerId ?? FALLBACK_MOUSE_POINTER_ID;
}

function _getEventButton(event) {
    return event?.originalEvent?.button ?? event?.button ?? null;
}

function _isGesturePointer(event, { requireButton = false } = {}) {
    if (_gesturePointerId === null) return false;
    if (_getEventPointerId(event) !== _gesturePointerId) return false;
    return !requireButton || _getEventButton(event) === _gestureButton;
}

/**
 * Toggle the marquee select listener on the canvas stage.
 * This handler owns all middle-mouse button interactions:
 * - Click without drag: single-token targeting
 * - Drag: marquee box select
 * @param {boolean} isEnabled
 */
export function toggleMarqueeListener(isEnabled) {
    const stage = canvas?.app?.stage;

    // Swap the stage listener whenever settings change.
    if (_listenerStage && _onPointerDown) {
        _listenerStage.off('pointerdown', _onPointerDown);
    }
    _listenerStage = null;
    _cancelActiveGesture();

    if (isEnabled && stage) {
        _onPointerDown = _handlePointerDown.bind(null);
        stage.on('pointerdown', _onPointerDown);
        _listenerStage = stage;
        debugLog("marquee", "Middle-mouse targeting/marquee listener enabled.");
    } else {
        _onPointerDown = null;
        debugLog("marquee", isEnabled
            ? "Middle-mouse targeting/marquee listener unavailable: canvas stage is missing."
            : "Middle-mouse targeting/marquee listener disabled.");
    }
}

/**
 * Clean up marquee listeners and graphics on canvas tear-down.
 */
export function cleanupMarqueeListener() {
    if (_listenerStage && _onPointerDown) {
        _listenerStage.off('pointerdown', _onPointerDown);
    }
    _listenerStage = null;
    _onPointerDown = null;
    // Canvas teardown owns target-state disposal. Remove our listeners and
    // graphics without emitting a rollback through a disappearing token layer.
    _cleanupDragState();
}

// A held-button tool can take over before the user has started a selection.
export function yieldMiddleClick(pointerId) {
    if (_gesturePointerId === null) return true;
    if (_gesturePointerId !== pointerId || _isDragging) return false;
    _cleanupDragState();
    return true;
}

function _handlePointerDown(event) {
    const button = _getEventButton(event);
    if (button !== MIDDLE_MOUSE_BUTTON) return;

    const stage = canvas?.app?.stage;
    if (!stage) return;

    // If focus loss swallowed pointerup, clear the old gesture before starting
    // another one.
    _cancelActiveGesture();

    _gesturePointerId = _getEventPointerId(event);
    _gestureButton = button;
    _baselineTargets = new Set(game.user.targets);

    // Store both world-space and screen-space starts: the rectangle is drawn in
    // world coordinates, while the drag threshold should not vary by zoom.
    const worldPos = stage.toLocal(event.global);
    _startX = worldPos.x;
    _startY = worldPos.y;
    _startScreenX = event.global.x;
    _startScreenY = event.global.y;

    debugLog("marquee", "Pointer down at world:", _startX, _startY, "screen:", _startScreenX, _startScreenY);

    // Move/up listeners belong to this middle-button gesture only.
    _onPointerMove = _handlePointerMove.bind(null);
    _onPointerUp = _handlePointerUp.bind(null);
    _onPointerCancel = _handlePointerCancel.bind(null);
    _gestureStage = stage;
    stage.on('pointermove', _onPointerMove);
    stage.on('pointerup', _onPointerUp);
    stage.on('pointerupoutside', _onPointerUp);
    stage.on('pointercancel', _onPointerCancel);
    globalThis.addEventListener?.('blur', _handleWindowBlur);
    globalThis.document?.addEventListener?.('visibilitychange', _handleVisibilityChange);
}

function _handlePointerMove(event) {
    if (!_isGesturePointer(event)) return;

    const worldPos = _gestureStage.toLocal(event.global);
    const dx = event.global.x - _startScreenX;
    const dy = event.global.y - _startScreenY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (!_isDragging) {
        if (distance < MARQUEE_DRAG_THRESHOLD) return;
        _movedBeyondThreshold = true;

        // A drag can begin while only empty-click clearing is enabled; in that
        // mode crossing the threshold suppresses single-click targeting.
        if (!isMiddleMouseMarqueeEnabled()) return;

        _isDragging = true;
        _style = normalizeMarqueeStyle(game.settings.get(MODULE_ID, "marquee-style"));
        _color = Number.parseInt(_style.color.slice(1), 16);
        debugLog("marquee", "Drag started, screen threshold exceeded");

        // Draw in canvas.controls so the marquee sits above tokens but below UI.
        _graphics = new PIXI.Graphics();
        canvas.controls.addChild(_graphics);
        _countLabel = new PIXI.Text('', {
            fontFamily: 'Signika, sans-serif', fontSize: 12, fill: 0xffffff,
            stroke: 0x171717, strokeThickness: 3
        });
        _countLabel.eventMode = 'none';
        _countLabel.alpha = 0.9;
        _countLabel.anchor.x = game.settings.get(MODULE_ID, "marquee-count-corner") === "left" ? 0 : 1;
        _graphics.addChild(_countLabel);
        globalThis.addEventListener?.('keydown', _handleDragKey, true);
    }

    // Redraw the live selection rectangle in world coordinates.
    _drawRect(_startX, _startY, worldPos.x, worldPos.y);

    // Update targets during the drag so players can see the selection before
    // release.
    const rect = normalizeRect(_startX, _startY, worldPos.x, worldPos.y);
    _scheduleTargetReconcile(rect, event.originalEvent?.shiftKey ?? false);
}

function _handlePointerUp(event) {
    if (!_isGesturePointer(event, { requireButton: true })) return;

    const isShift = event.originalEvent?.shiftKey ?? false;

    // Commit the exact release position instead of allowing an older queued
    // preview update to run after the gesture has ended.
    _cancelScheduledReconcile();

    if (_isDragging) {
        // Repeat the calculation on pointerup in case the cursor moved after the
        // last pointermove.
        const worldPos = _gestureStage.toLocal(event.global);
        const rect = normalizeRect(_startX, _startY, worldPos.x, worldPos.y);
        const tokens = _getTokensInRect(rect);

        debugLog("marquee", `Marquee select complete. Found ${tokens.length} tokens in rect`, rect);

        _reconcileTargets(tokens, isShift);
        commitTargetSelection();
    } else if (!_movedBeyondThreshold) {
        // No drag: single-click path. performSingleTarget checks the relevant
        // settings for token and empty-canvas clicks.
        performSingleTarget(isShift);
    }

    // Drop this gesture's listeners and preview graphic.
    _cleanupDragState();
}

function _handlePointerCancel(event) {
    if (!_isGesturePointer(event)) return;
    _cancelActiveGesture();
}

function _handleWindowBlur() {
    _cancelActiveGesture();
}

function _handleDragKey(event) {
    if (event.key !== 'Escape' || !_isDragging) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    _cancelActiveGesture();
}

function _handleVisibilityChange() {
    if (globalThis.document?.hidden) _cancelActiveGesture();
}

function _scheduleTargetReconcile(rect, additive) {
    _pendingReconcile = { rect, additive };
    if (_reconcileFrame !== null) return;

    const reconcileOnFrame = timestamp => {
        _reconcileFrame = null;
        if (!_pendingReconcile || !_isDragging) return;

        if ((timestamp - _lastReconcileAt) < MARQUEE_RECONCILE_INTERVAL_MS) {
            _reconcileFrame = globalThis.requestAnimationFrame(reconcileOnFrame);
            return;
        }

        const pending = _pendingReconcile;
        _pendingReconcile = null;
        _lastReconcileAt = timestamp;
        _reconcileTargets(_getTokensInRect(pending.rect), pending.additive);
        _positionCountLabel(pending.rect);
    };

    _reconcileFrame = globalThis.requestAnimationFrame(reconcileOnFrame);
}

function _positionCountLabel(rect) {
    const zoom = canvas.stage.scale.x;
    const gap = 4 / zoom;
    _countLabel.scale.set(1 / zoom);
    const screen = canvas.app.screen;
    const min = canvas.stage.toLocal({ x: 0, y: 0 });
    const max = canvas.stage.toLocal({ x: screen.width, y: screen.height });
    const width = _countLabel.width;
    const height = _countLabel.height;
    const right = _countLabel.anchor.x === 1;
    const left = right ? rect.right - gap - width : rect.left + gap;
    const above = rect.top - gap - height;
    const top = above >= min.y + gap ? above : rect.top + gap;
    const x = Math.max(min.x + gap, Math.min(left, max.x - gap - width));
    const y = Math.max(min.y + gap, Math.min(top, max.y - gap - height));
    _countLabel.position.set(right ? x + width : x, y);
}

function _cancelScheduledReconcile() {
    if (_reconcileFrame !== null) {
        globalThis.cancelAnimationFrame?.(_reconcileFrame);
        _reconcileFrame = null;
    }
    _pendingReconcile = null;
}

function _drawRect(x1, y1, x2, y2) {
    if (!_graphics) return;

    const minX = Math.min(x1, x2);
    const minY = Math.min(y1, y2);
    const width = Math.abs(x2 - x1);
    const height = Math.abs(y2 - y1);

    _graphics.clear();
    _graphics.beginFill(_color, _style.opacity);
    _graphics.lineStyle(_style.width, _color, MARQUEE_LINE_ALPHA);
    _graphics.drawRect(minX, minY, width, height);
    _graphics.endFill();
}

/**
 * Find tokens whose bounds intersect the selection rectangle.
 * GMs can target hidden tokens; players only get visible ones.
 */
function _getTokensInRect(rect) {
    const isGM = game.user.isGM;
    const tokenFilter = getMarqueeTokenFilter();
    const levelOptions = { filter: getMarqueeLevelFilter(), levelId: getCurrentLevelId() };
    const ignoreDefeated = game.settings.get(MODULE_ID, "marquee-ignore-defeated");
    const defeatedStatus = globalThis.CONFIG?.specialStatusEffects?.DEFEATED;
    // TokenDocument.combatant scans the encounter. Index it once per pass,
    // only when requested, and honor each system's Combatant.isDefeated.
    const defeated = ignoreDefeated && game.combat ? new Set() : null;
    if (defeated) {
        for (const c of game.combat.combatants) {
            if (c.isDefeated && (!c.sceneId || c.sceneId === canvas.scene.id)) defeated.add(c.tokenId);
        }
    }

    return canvas.tokens.placeables.filter(token => {
        // Apply visibility before consulting any token-specific filters.
        if (!isGM && !token.visible) return false;
        if (!tokenMatchesMarqueeLevelFilter(token, levelOptions)) return false;
        if (!tokenMatchesMarqueeFilter(token, tokenFilter)) return false;
        if (ignoreDefeated && (defeated?.has(token.id) || (defeatedStatus && token.actor?.statuses?.has(defeatedStatus)))) return false;
        return rectIntersectsBounds(rect, token.bounds);
    });
}

/**
 * Match the local user's targets to the current marquee box.
 *
 * The desired set is the tokens in the box, plus the targets from drag start
 * when Shift is held. Toggling only the differences keeps the live preview
 * steady and avoids duplicate setTarget calls.
 *
 * @param {Token[]} tokens - Tokens currently inside the selection rectangle
 * @param {boolean} additive - If true, keep the pre-drag targets in addition to the box
 */
function _reconcileTargets(tokens, additive) {
    const liveTokenIds = new Set(
        (canvas.tokens?.placeables ?? [])
            .filter(token => token?.id && !token.destroyed)
            .map(token => token.id)
    );
    const baseline = [..._baselineTargets].map(token => token.id).filter(id => liveTokenIds.has(id));
    const { desired, toAdd, toRemove } = computeMarqueeTargetUpdate({
        current: [...game.user.targets].map(token => token.id),
        inBox: tokens.map(token => token.id).filter(id => liveTokenIds.has(id)),
        baseline,
        additive
    });

    if (_countLabel) {
        _countLabel.text = additive
            ? `${desired.size} total · ${desired.size - baseline.length} new`
            : `${desired.size} ${desired.size === 1 ? 'target' : 'targets'}`;
    }
    if (toAdd.length || toRemove.length) {
        // Token#setTarget delegates to this same collection method and emits
        // the complete target set. Applying each diff separately produces one
        // network broadcast per token; replace the set atomically instead.
        if (_replaceTargetsIfChanged([...desired])) {
            debugLog("marquee", `Reconciled marquee targets: ${desired.size} targeted (additive: ${additive}, +${toAdd.length}/-${toRemove.length})`);
        }
    }
}

function _replaceTargetsIfChanged(desiredIds) {
    const desired = new Set(desiredIds);
    const current = new Set([...game.user.targets].map(token => token?.id).filter(Boolean));
    if (desired.size === current.size && [...desired].every(id => current.has(id))) return false;
    canvas.tokens.setTargets([...desired], { mode: "replace" });
    return true;
}

function _cancelActiveGesture() {
    if (_isDragging) {
        const baselineIds = [..._baselineTargets]
            .filter(token => token?.id && !token.destroyed)
            .map(token => token.id);
        if (canvas?.tokens?.setTargets) _replaceTargetsIfChanged(baselineIds);
    }
    _cleanupDragState();
}

function _cleanupDragState() {
    const stage = _gestureStage;

    _cancelScheduledReconcile();

    if (stage) {
        if (_onPointerMove) stage.off('pointermove', _onPointerMove);
        if (_onPointerUp) {
            stage.off('pointerup', _onPointerUp);
            stage.off('pointerupoutside', _onPointerUp);
        }
        if (_onPointerCancel) stage.off('pointercancel', _onPointerCancel);
    }

    globalThis.removeEventListener?.('blur', _handleWindowBlur);
    globalThis.removeEventListener?.('keydown', _handleDragKey, true);
    globalThis.document?.removeEventListener?.('visibilitychange', _handleVisibilityChange);

    if (_graphics) {
        if (_graphics.parent) _graphics.parent.removeChild(_graphics);
        _graphics.destroy({ children: true });
        _graphics = null;
        _countLabel = null;
    }

    _onPointerMove = null;
    _onPointerUp = null;
    _onPointerCancel = null;
    _gestureStage = null;
    _gesturePointerId = null;
    _gestureButton = null;
    _isDragging = false;
    _movedBeyondThreshold = false;
    _baselineTargets = new Set();
    _lastReconcileAt = 0;
}
