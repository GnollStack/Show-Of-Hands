import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getIdleMode, parseAdvancedSettingsForm } from '../scripts/advanced-settings-core.js';

test('the idle menu round-trips all four existing combinations and preserves the dormant preference', () => {
    for (const disableCursorFade of [true, false]) {
        for (const idleIdentityFade of [true, false]) {
            const previous = { disableCursorFade, idleIdentityFade };
            const mode = getIdleMode(disableCursorFade, idleIdentityFade);
            assert.equal(mode, disableCursorFade ? 'keep' : idleIdentityFade ? 'identity' : 'fade');
            for (const idleMode of [mode, undefined, 'invalid', ['fade'], '__proto__']) {
                const parsed = parseAdvancedSettingsForm({idleMode}, [], previous);
                assert.equal(parsed.disableCursorFade, disableCursorFade);
                assert.equal(parsed.idleIdentityFade, idleIdentityFade);
            }
            for (const idleMode of ['keep','identity','fade']) {
                const parsed = parseAdvancedSettingsForm({idleMode, 'hiddenUsers.alice': true}, ['alice'], previous);
                assert.equal(parsed.disableCursorFade, idleMode === 'keep');
                assert.equal(parsed.idleIdentityFade, idleMode === 'keep' ? idleIdentityFade : idleMode === 'identity');
                assert.deepEqual(parsed.hiddenUsers, {alice:true});
            }
        }
    }
});

test('parseAdvancedSettingsForm preserves typed checkbox values', () => {
    const values = parseAdvancedSettingsForm({
        sharedCursorOpacity: 0.65,
        disableCursorFade: false,
        idleIdentityFade: true,
        marqueeTokenFilter: "hostile",
        marqueeLevelFilter: "viewed",
        marqueeCountCorner: "left",
        "hiddenUsers.visibleUser": false,
        "hiddenUsers.hiddenUser": true
    }, ["visibleUser", "hiddenUser"]);

    assert.deepEqual(values, {
        gmCursorEmphasis: false,
        marqueeIgnoreDefeated: false,
        marqueeStyle: {color: '#4488ff', width: 2, opacity: 0.15},
        sharedCursorOpacity: 0.65,
        disableCursorFade: false,
        idleIdentityFade: true,
        marqueeTokenFilter: "hostile",
        marqueeLevelFilter: "viewed",
        marqueeCountCorner: "left",
        hiddenUsers: { hiddenUser: true }
    });
});

test('marquee presentation accepts a zero fill and validates local input independently of toggles', () => {
    const valid = parseAdvancedSettingsForm({
        gmCursorEmphasis: true, marqueeIgnoreDefeated: true,
        marqueeColor: '#bbcc00', marqueeWidth: '5', marqueeOpacity: '0'
    });
    assert.equal(valid.gmCursorEmphasis && valid.marqueeIgnoreDefeated, true);
    assert.deepEqual(valid.marqueeStyle, {color: '#bbcc00', width: 5, opacity: 0});
    const invalid = parseAdvancedSettingsForm({
        gmCursorEmphasis: 'true', marqueeIgnoreDefeated: 1,
        marqueeColor: 'bad', marqueeWidth: 999, marqueeOpacity: -1
    });
    assert.equal(invalid.gmCursorEmphasis || invalid.marqueeIgnoreDefeated, false);
    assert.deepEqual(invalid.marqueeStyle, {color: '#4488ff', width: 6, opacity: 0});
});

test('parseAdvancedSettingsForm never treats string false as checked', () => {
    const values = parseAdvancedSettingsForm({
        disableCursorFade: "false",
        idleIdentityFade: "false",
        "hiddenUsers.anotherUser": "false"
    }, ["anotherUser"]);

    assert.equal(values.disableCursorFade, false);
    assert.equal(values.idleIdentityFade, false);
    assert.deepEqual(values.hiddenUsers, {});
    assert.equal(values.sharedCursorOpacity, 1);
    assert.equal(values.marqueeTokenFilter, "all");
    assert.equal(values.marqueeLevelFilter, "all");
    assert.equal(values.marqueeCountCorner, "right");
});

test('parseAdvancedSettingsForm ignores hidden-user keys outside the current user list', () => {
    const values = parseAdvancedSettingsForm({
        "hiddenUsers.currentPeer": true,
        "hiddenUsers.staleOrInjectedUser": true
    }, ["currentPeer"]);

    assert.deepEqual(values.hiddenUsers, { currentPeer: true });
});

test('parseAdvancedSettingsForm clamps opacity and rejects injected choices', () => {
    const tooLow = parseAdvancedSettingsForm({
        sharedCursorOpacity: -3,
        marqueeTokenFilter: "<script>",
        marqueeLevelFilter: "other-scene"
    });
    const tooHigh = parseAdvancedSettingsForm({ sharedCursorOpacity: 42 });
    const notFinite = parseAdvancedSettingsForm({ sharedCursorOpacity: "Infinity" });

    assert.equal(tooLow.sharedCursorOpacity, 0.1);
    assert.equal(tooHigh.sharedCursorOpacity, 1);
    assert.equal(notFinite.sharedCursorOpacity, 1);
    assert.equal(tooLow.marqueeTokenFilter, "all");
    assert.equal(tooLow.marqueeLevelFilter, "all");
});
