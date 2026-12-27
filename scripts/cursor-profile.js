import { CURSOR_STATE_KEYS } from './constants.js';
import { validateCursorConfig } from './diagnostics-core.js';
import { MAX_CURSOR_NAME_OFFSET } from './socket-messages.js';

export const MAX_PROFILE_BYTES = 128 * 1024;

// Only profile data belongs in a file. Never serialize the whole form, a
// User, permission flags, local preferences or the GM's target user ID.
export function profileFromForm(data) {
    const cursorStates = {};
    for (const key of CURSOR_STATE_KEYS) {
        const read = field => data['states.' + key + '.' + field];
        cursorStates[key] = {
            image: read('image') ?? '',
            hotspotX: parseInt(read('hotspotX'), 10) || 0,
            hotspotY: parseInt(read('hotspotY'), 10) || 0,
            hotspotOffsetX: Number(read('hotspotOffsetX')) || 0,
            hotspotOffsetY: Number(read('hotspotOffsetY')) || 0,
            rotation: parseInt(read('rotation'), 10) || 0,
            width: parseInt(read('width'), 10) || 0,
            height: parseInt(read('height'), 10) || 0,
            enabled: key === 'default' || read('enabled') === true
        };
    }
    const number = (value, fallback) => Number.isFinite(parseFloat(value)) ? parseFloat(value) : fallback;
    return {
        version: 1, cursorStates, useCustomCursor: data.useCustomCursor === true,
        namePosition: data.namePosition || 'bottom-center',
        nameOffset: { x: number(data.nameOffsetX, 0), y: number(data.nameOffsetY, 1.2) }
    };
}

function onlyKeys(value, keys) {
    return Object.keys(value).every(key => keys.includes(key));
}

// Sharing a profile should never fetch arbitrary external URLs on the
// recipient's computer, embed image bytes or copy a signed download link.
function portableImage(path) {
    if (!path) return true;
    if (path.length > 4096 || path !== path.trim() || /[\\:?#\x00-\x1f]/.test(path) || path.startsWith('//')) return false;
    let decoded;
    try { decoded = decodeURIComponent(path); } catch { return false; }
    return !decoded.startsWith('//') && !/[\\:\x00-\x1f]/.test(decoded)
        && !decoded.split('/').includes('..') && /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|ico|cur)$/i.test(decoded);
}

export function validatePortableProfile(profile) {
    if (profile?.version !== 1) throw new Error("Choose a version 1 Show of Hands cursor profile.");
    const report = validateCursorConfig(profile);
    if (!report.valid) throw new Error(report.errors[0]);
    if (report.warnings.length || !onlyKeys(profile, ['version','useCustomCursor','cursorStates','nameOffset','namePosition'])
        || !onlyKeys(profile.nameOffset, ['x','y']) || Object.values(profile.nameOffset).some(n => Math.abs(n) > MAX_CURSOR_NAME_OFFSET)) {
        throw new Error("This profile has unexpected fields, states or overlay placement.");
    }
    for (const key of CURSOR_STATE_KEYS) {
        const state = profile.cursorStates[key];
        if (!onlyKeys(state, ['image','enabled','hotspotX','hotspotY','hotspotOffsetX','hotspotOffsetY','rotation','width','height'])
            || ![state.hotspotX,state.hotspotY,state.rotation,state.width,state.height].every(Number.isInteger)) {
            throw new Error("Invalid cursor fields for " + key + ".");
        }
        if (!portableImage(state.image)) throw new Error("Use a relative Foundry image path for " + key + " before sharing this profile.");
    }
    return profile;
}

export async function readProfileFile(file) {
    if (file.size > MAX_PROFILE_BYTES) throw new Error("Cursor profiles must be 128 KB or smaller.");
    let data;
    try { data = JSON.parse(await file.text()); }
    catch { throw new Error("Could not read the cursor profile. Choose a valid JSON file."); }
    return validatePortableProfile(data);
}
