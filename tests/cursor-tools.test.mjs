import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeCursorPreviewGeometry, pickSourceHotspot } from '../scripts/cursor-geometry-core.js';
import { MAX_PROFILE_BYTES, profileFromForm, readProfileFile, validatePortableProfile } from '../scripts/cursor-profile.js';
import { getDefaultUserCursorConfig, isCursorBroadcastEnabled, isCursorPrivateMode, toggleTemporaryPrivacy } from '../scripts/settings.js';
import { registerShortcuts } from '../scripts/shortcuts.js';

test('picking a resized, capped, rotated and UI-scaled cursor returns the original point', () => {
    for (const angle of [0, 38, 90, 180, 270, 357]) {
        const preview = computeCursorPreviewGeometry(600, 200, 0, 110, 150, 60, angle);
        const rect = { left: 45, top: 90, width: preview.width / 2, height: preview.height / 2 };
        const point = pickSourceHotspot(preview, rect, rect.left + preview.hotspotX / 2, rect.top + preview.hotspotY / 2, 600, 200);
        const again = computeCursorPreviewGeometry(600, 200, 0, 110, point.x, point.y, angle);
        assert.ok(Math.abs(again.hotspotX - preview.hotspotX) <= 1, 'x at ' + angle);
        assert.ok(Math.abs(again.hotspotY - preview.hotspotY) <= 1, 'y at ' + angle);
    }
    const box = { left: 0, top: 0, width: 50, height: 50 };
    assert.equal(pickSourceHotspot(computeCursorPreviewGeometry(50, 50, 0, 0, 0, 0, 45), box, 1, 1, 50, 50), null);
    assert.deepEqual(pickSourceHotspot(computeCursorPreviewGeometry(50, 50, 0, 0, 0, 0), box, 50, 50, 50, 50), { x: 49, y: 49 });
});

test('profile exchange round-trips draft fields without user IDs, preferences or credentials', async () => {
    const draft = profileFromForm({
        useCustomCursor: true, 'states.default.image': 'icons/my%20pointer.webp',
        'states.default.hotspotX': '511', 'states.hover.enabled': true, 'states.hover.rotation': '180',
        namePosition: 'custom', nameOffsetY: '0', nameOffsetX: '-1.75', targetUserId: 'private-id',
        'cursor-sharing-mode': 'private'
    });
    const file = new Blob([JSON.stringify(validatePortableProfile(draft))]);
    const read = await readProfileFile(file);
    assert.deepEqual(read, draft);
    assert.equal(read.cursorStates.default.hotspotX, 511);
    assert.equal(read.nameOffset.y, 0);
    assert.equal(read.cursorStates.hover.rotation, 180);
    assert.ok(!('targetUserId' in read) && !('cursor-sharing-mode' in read));
});

test('profile exchange keeps rotated point adjustments, reads older drafts and rejects invalid offsets', async () => {
    const draft = profileFromForm({ 'states.default.image': 'icons/hand.webp',
        'states.default.hotspotOffsetX': '-4.1234', 'states.default.hotspotOffsetY': '7' });
    const roundTrip = () => readProfileFile(new Blob([JSON.stringify(draft)]));
    assert.deepEqual(await roundTrip(), draft);
    assert.equal(draft.cursorStates.default.hotspotOffsetX, -4.1234);
    delete draft.cursorStates.default.hotspotOffsetX;
    delete draft.cursorStates.default.hotspotOffsetY;
    assert.deepEqual(await roundTrip(), draft);
    for (const value of [null, '12', true, {}, 500, -10000]) {
        draft.cursorStates.default.hotspotOffsetX = value;
        await assert.rejects(roundTrip(), /hotspotOffsetX/);
    }
});

test('malformed, oversized, external or incompatible profile files are rejected before preview', async () => {
    await assert.rejects(readProfileFile({size: MAX_PROFILE_BYTES + 1, text() { assert.fail(); }}), /128 KB/);
    await assert.rejects(readProfileFile(new Blob(['{'])), /valid JSON/);
    for (const path of ['//host/art.png', 'https://host/a.png', '../icon.svg', 'data:image/png;base64,xxxx',
        'javascript:alert(1)', 'icons/b.png?secret=x', '/%2Fother.test/a.png', 'icons/%2e%2e/test.png', 'file:///foo.webp']) {
        const profile = getDefaultUserCursorConfig();
        profile.cursorStates.drag.image = path;
        assert.throws(() => validatePortableProfile(profile), /relative Foundry/);
    }
    for (const mutate of [
        p => delete p.cursorStates.text, p => p.cursorStates.click.width = -1,
        p => p.cursorStates.default.rotation = 90.5, p => p.version = 2,
        p => p.cursorStates.hover.extra = 1, p => p.targetUserId = 'gm',
        p => p.nameOffset.x = 101, p => p.useCustomCursor = 'true',
        p => p.cursorStates.default.enabled = false
    ]) {
        const profile = getDefaultUserCursorConfig();
        mutate(profile);
        await assert.rejects(readProfileFile(new Blob([JSON.stringify(profile)])));
    }
});

test('temporary privacy restores the saved mode, never downgrades Private or persists overrides', t => {
    const saved = globalThis.game;
    t.after(() => { globalThis.game = saved; });
    let mode;
    globalThis.game = { settings: { get: () => mode } };
    for (mode of ['share', 'receive', 'private']) {
        assert.equal(toggleTemporaryPrivacy(), mode !== 'private');
        assert.equal(isCursorPrivateMode(), true);
        assert.equal(isCursorBroadcastEnabled(), false);
        assert.equal(toggleTemporaryPrivacy(), false);
        assert.equal(isCursorPrivateMode(), mode === 'private');
        assert.equal(isCursorBroadcastEnabled(), mode === 'share');
    }
    mode = 'share';
    toggleTemporaryPrivacy();
    mode = 'private';
    toggleTemporaryPrivacy();
    assert.equal(isCursorPrivateMode(), true, 'a preference changed during temporary privacy still applies');
});

test('three editable shortcuts are single-press and finding the pointer stays local', t => {
    const saved = {game: globalThis.game, canvas: globalThis.canvas, document: globalThis.document, window: globalThis.window};
    t.after(() => Object.assign(globalThis, saved));
    const actions = new Map();
    globalThis.game = {keybindings: { register(namespace, action, data) {
        assert.equal(namespace, 'show-of-hands');
        assert.equal(data.repeat, false);
        assert.deepEqual(data.editable[0].modifiers, ['Shift']);
        actions.set(action, data);
    }}};
    globalThis.canvas = {ready: true, app: {renderer: {events: {pointer: {client: {x: 250, y: 124}}}}}};
    const animated = {};
    let ring;
    globalThis.window = {matchMedia: () => ({matches: true})};
    globalThis.document = {
        body: {append(el) { ring = el; }},
        createElement: () => ({style: {}, animate: () => animated, setAttribute() {}, remove() { ring = null; }})
    };
    registerShortcuts(() => assert.fail());
    assert.deepEqual([...actions.keys()], ['findCursor','restoreTargets','temporaryPrivacy']);
    assert.deepEqual([...actions.values()].map(action => action.editable[0].key), ['KeyL','KeyY','KeyH']);
    actions.get('findCursor').onDown();
    assert.deepEqual(ring.style, {left: '250px', top: '124px'});
    animated.onfinish();
    assert.equal(ring, null);
});
