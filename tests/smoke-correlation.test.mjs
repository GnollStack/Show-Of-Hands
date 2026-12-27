import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDiagnostics } from '../scripts/diagnostics.js';
import { getSettingDefault, SETTING_DEFINITIONS } from '../scripts/settings.js';

function fixture(t) {
    const settings = new Map(SETTING_DEFINITIONS.map(d => [d.key, getSettingDefault(d)]));
    settings.set('enableMcpDiagnostics', true);
    settings.set('debug-mode', 'cursor');
    const events = [];
    t.mock.method(console, 'info', (...args) => events.push(args));
    const saved = new Map(['game', 'canvas', 'foundry'].map(k => [k, globalThis[k]]));
    t.after(() => {
        for (const [key, value] of saved) {
            if (value === undefined) delete globalThis[key];
            else globalThis[key] = value;
        }
    });
    globalThis.game = {
        version: '14.371', user: { id: 'gm', active: true, isGM: true }, users: [],
        settings: { get: (_id, key) => settings.get(key), settings: new Map() },
        configureCursors() {}, scenes: {}, modules: new Map()
    };
    globalThis.canvas = { ready: true, controls: { cursors: {} }, registerMouseMoveHandler() {} };
    globalThis.foundry = { utils: { mergeObject: (base, overrides) => ({ ...base, ...overrides }) }, applications: {
        api: { ApplicationV2: class {}, HandlebarsApplicationMixin() {}, DialogV2: { confirm() {} } },
        apps: { FilePicker: { implementation: class {} } }, ux: { FormDataExtended: class {} }
    } };
    const diagnostics = createDiagnostics({ getDebugState: () => ({
        cursorSharing: { active: true, broadcastEnabled: true, registeredMouseHandler: true }
    }) });
    return { diagnostics, events, settings, smoke: diagnostics.actions.runSmokeTests };
}

test('an unlabelled smoke stays quiet and identified checks report the actual verdict', async t => {
    const { smoke, events } = fixture(t);
    const plain = await smoke();
    assert.equal(plain.report?.passed, true, plain.error ?? JSON.stringify(plain.report?.checks.filter(c => c.status === 'fail')));
    assert.equal('runId' in plain, false);
    const runId = 'a'.repeat(80);
    const ok = await smoke({ runId, privateArgument: 'never log this' });
    assert.equal(ok.runId, runId);
    assert.equal(ok.success, true);
    delete game.configureCursors;
    const failure = await smoke({ runId: 'check-2' });
    assert.equal(failure.success, false);
    assert.equal(failure.report.passed, false);
    assert.equal(failure.runId, 'check-2');
    assert.deepEqual(events, [
        ['show-of-hands | runSmokeTests | ' + runId + ' | passed'],
        ['show-of-hands | runSmokeTests | check-2 | failed']
    ]);
});

test('overlapping internal exceptions retain separate IDs and never log exception payloads', async t => {
    const { smoke, events } = fixture(t);
    Object.defineProperty(game, 'actors', { get() { throw new Error('inventory unavailable'); } });
    const ids = ['failure-A', 'failure_B'];
    const replies = await Promise.all(ids.map(runId => smoke({ runId })));
    for (const [i, reply] of replies.entries()) {
        assert.equal(reply.success, false);
        assert.equal(reply.runId, ids[i]);
        assert.match(reply.error, /inventory unavailable/);
    }
    assert.deepEqual(events, ids.map(id => ['show-of-hands | runSmokeTests | ' + id + ' | failed']));
});

test('bad IDs and closed gates stop before work and cannot authorize fixtures', async t => {
    const { diagnostics, smoke, settings, events } = fixture(t);
    let reads = 0;
    Object.defineProperty(game, 'actors', { get() { reads++; return []; } });
    for (const runId of [null, 1, {}, '', 'x|ok', 'a\nb', 'z'.repeat(81)]) {
        const reply = await smoke({ runId });
        assert.equal(reply.success, false);
        assert.match(reply.error, /Invalid smoke run ID/);
    }
    assert.equal(diagnostics.getMutationAvailability({ runId: 'safe' }).available, false);
    game.user.isGM = false;
    assert.equal((await smoke({ runId: 'player' })).diagnosticsAvailable, false);
    game.user.isGM = true;
    game.user.active = false;
    assert.equal((await smoke({ runId: 'inactive' })).diagnosticsAvailable, false);
    game.user.active = true;
    settings.set('debug-mode', 'off');
    assert.equal((await smoke({ runId: 'quiet' })).diagnosticsAvailable, false);
    settings.set('debug-mode', 'cursor');
    settings.set('enableMcpDiagnostics', false);
    assert.equal((await smoke({ runId: 'closed' })).diagnosticsAvailable, false);
    assert.equal(reads, 0);
    assert.deepEqual(events, []);
});
