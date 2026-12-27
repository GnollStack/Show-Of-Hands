import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { MODULE_ID } from '../scripts/constants.js';
import { performSingleTarget, resetTargetHistory, observeTargetChange, restorePreviousTargets } from '../scripts/targeting.js';

const previousGame = globalThis.game;
const previousCanvas = globalThis.canvas;

afterEach(() => {
    resetTargetHistory();
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousCanvas === undefined) delete globalThis.canvas;
    else globalThis.canvas = previousCanvas;
});

test('target history groups native changes and filters missing, hidden and stale targets on restore', async () => {
    const calls = installEnvironment();
    const tokens = new Map(['a', 'b', 'c', 'd'].map(id => [id, { id, visible: true, document: {} }]));
    canvas.scene = {id: 'one'};
    canvas.ready = true;
    canvas.tokens.get = id => tokens.get(id);
    canvas.tokens.setTargets = (ids, options) => {
        calls.push({ids, options});
        game.user.targets = new Set(ids.map(id => tokens.get(id)));
    };
    game.user.targets = new Set(tokens.values());
    resetTargetHistory(game.user, canvas.scene);
    for (const token of game.user.targets) {
        game.user.targets.delete(token);
        observeTargetChange(game.user);
    }
    await Promise.resolve();
    tokens.get('b').visible = false;
    tokens.get('c').document.hidden = true;
    tokens.delete('d');
    assert.equal(restorePreviousTargets(), true);
    assert.deepEqual(calls, [{ ids: ['a'], options: { mode: 'replace' } }]);
    observeTargetChange({});
    restorePreviousTargets();
    assert.equal(calls.length, 1, 'an identical restore sends nothing');
    canvas.scene = {id: 'two'};
    assert.equal(restorePreviousTargets(), false);
    assert.equal(calls.length, 1);
});

function installEnvironment() {
    const calls = [];
    globalThis.game = {
        settings: {
            get(moduleId, key) {
                assert.equal(moduleId, MODULE_ID);
                if (key === 'clear-targets-on-empty-click') return true;
                if (key === 'debug-mode') return 'off';
                if (key === 'middle-mouse-actions') return 'both';
                throw new Error(`Unexpected setting: ${key}`);
            }
        },
        user: {
            targets: new Set([{ id: 'a' }, { id: 'b' }])
        },
        keybindings: { actions: new Map() }
    };
    globalThis.canvas = {
        tokens: {
            hover: null,
            setTargets(ids, options) {
                calls.push({ ids, options });
            }
        }
    };
    return calls;
}

test('empty middle-click clears all targets with one collection update', () => {
    const calls = installEnvironment();

    performSingleTarget(false);

    assert.deepEqual(calls, [{ ids: [], options: { mode: 'replace' } }]);
});

test('shift plus empty middle-click preserves the current targets', () => {
    const calls = installEnvironment();

    performSingleTarget(true);

    assert.deepEqual(calls, []);
});
