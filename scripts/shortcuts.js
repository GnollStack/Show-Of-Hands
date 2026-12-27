import { MODULE_ID } from './constants.js';
import { hasMiddleGesture } from './marquee-select.js';
import { restorePreviousTargets } from './targeting.js';
import { getCursorPrivacyBroadcastDebugState } from './privacy-broadcast.js';
import { CURSOR_SHARING_MODES, getCursorSharingMode, isTemporaryPrivacyActive, toggleTemporaryPrivacy } from './settings.js';

let locator;
let privacyBadge;

export function clearLocator() {
    locator?.remove();
    locator = null;
}

function findCursor() {
    if (!canvas?.ready) return false;
    // Read the pointer Foundry already tracks. No mouse-move listener, ping,
    // scene object, camera movement or shared activity is needed.
    const client = canvas.app?.renderer?.events?.pointer?.client;
    const point = client && Number.isFinite(client.x) && Number.isFinite(client.y) && client.x >= 0 && client.y >= 0
        ? client : canvas.clientCoordinatesFromCanvas(canvas.mousePosition);
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return false;
    clearLocator();
    const ring = document.createElement('div');
    locator = ring;
    ring.className = 'soh-local-locator';
    ring.setAttribute('aria-hidden', 'true');
    ring.style.left = point.x + 'px';
    ring.style.top = point.y + 'px';
    document.body.append(ring);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animation = ring.animate([
        { opacity: 1, transform: reduceMotion ? 'scale(1)' : 'scale(2.4)' },
        { opacity: 1, transform: 'scale(1)', offset: 0.55 },
        { opacity: 0, transform: 'scale(1)' }
    ], { duration: 950, easing: 'ease-out' });
    animation.onfinish = animation.oncancel = () => {
        if (locator === ring) clearLocator();
    };
    return true;
}

function switchPrivacy(syncPrivacy) {
    if (!isTemporaryPrivacyActive()) {
        if (getCursorSharingMode() === "private") {
            ui.notifications.info("Your saved cursor mode is already Private.");
            return true;
        }
        if (!getCursorPrivacyBroadcastDebugState().installed) {
            ui.notifications.warn("Cursor privacy is unavailable. Check Show of Hands diagnostics.");
            return true;
        }
    }
    const active = toggleTemporaryPrivacy();
    syncPrivacy();
    privacyBadge?.remove();
    privacyBadge = null;
    if (active) {
        privacyBadge = document.createElement('button');
        privacyBadge.type = 'button';
        privacyBadge.className = 'soh-private-badge';
        privacyBadge.textContent = 'Cursor private · End temporary privacy';
        privacyBadge.title = 'Resume your saved sharing mode. Reloading also ends temporary privacy.';
        privacyBadge.addEventListener('click', () => switchPrivacy(syncPrivacy), { once: true });
        document.body.append(privacyBadge);
    } else {
        ui.notifications.info("Cursor mode restored to " + CURSOR_SHARING_MODES[getCursorSharingMode()] + ".");
    }
    return true;
}

export function registerShortcuts(syncPrivacy) {
    function bind(action, name, hint, key, onDown) {
        game.keybindings.register(MODULE_ID, action, {
            name, hint, editable: [{ key, modifiers: ["Shift"] }], repeat: false, onDown
        });
    }
    bind("findCursor", "Find My Cursor", "Show a ring around your pointer on this screen only.",
        "KeyL", findCursor);
    bind("restoreTargets", "Restore Previous Targets", "Restore your last nonempty selection in this scene.",
        "KeyY", () => !hasMiddleGesture() && restorePreviousTargets());
    bind("temporaryPrivacy", "Toggle Temporary Cursor Privacy",
        "Hide both cursors until you toggle again or reload. Your saved sharing mode stays unchanged.",
        "KeyH", () => switchPrivacy(syncPrivacy));
}
