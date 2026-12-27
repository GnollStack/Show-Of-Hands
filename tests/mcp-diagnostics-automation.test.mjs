import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';

import { cleanupFixtures, runAutomation } from '../scripts/mcp-diagnostics-automation.js';

const savedGlobals = Object.fromEntries(
    ['game', 'canvas', 'CONST'].map(key => [key, globalThis[key]])
);

afterEach(() => {
    for (const [key, value] of Object.entries(savedGlobals)) {
        if (value === undefined) delete globalThis[key];
        else globalThis[key] = value;
    }
});

function makeScene(id, { deleteError = null } = {}) {
    const documents = [];
    const tokens = {
        get size() { return documents.length; },
        get contents() { return [...documents]; },
        get(tokenId) { return documents.find(document => document.id === tokenId); }
    };

    return {
        id,
        grid: { size: 100 },
        tokens,
        async createEmbeddedDocuments(type, data) {
            assert.equal(type, 'Token');
            const created = data.map((source, index) => ({
                ...source,
                id: `${id}-${documents.length + index}`,
                getFlag(scope, key) { return this.flags?.[scope]?.[key]; }
            }));
            documents.push(...created);
            return created;
        },
        async deleteEmbeddedDocuments(type, ids) {
            assert.equal(type, 'Token');
            if (deleteError) throw deleteError;
            for (const tokenId of ids) {
                const index = documents.findIndex(document => document.id === tokenId);
                if (index >= 0) documents.splice(index, 1);
            }
        }
    };
}

function marqueeScene() {
    const scene = makeScene('scene');
    let filter = 'neutral';
    globalThis.CONST = { TOKEN_DISPOSITIONS: { HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 } };
    globalThis.canvas = { scene };
    globalThis.game = {
        world: { id: 'world' }, scenes: [scene],
        settings: {
            get: () => filter,
            async set(_id, _key, value) { filter = value; }
        }
    };
    return scene;
}

test('automatic pre-cleanup with no supplied ID leaves another run intact', async () => {
    const scene = marqueeScene();
    await runAutomation({ runId: 'earlier', cleanupAfter: false });
    const prior = scene.tokens.contents.map(t => t.id);
    assert.equal(prior.length, 3);
    const result = await runAutomation();
    assert.equal(result.success, true);
    assert.ok(result.runId);
    assert.equal(result.checks.length, 5);
    assert.equal(result.cleanupResult.deletedCount, 3);
    assert.deepEqual(scene.tokens.contents.map(t => t.id), prior);
    assert.equal(game.settings.get(), 'neutral');
    assert.equal((await cleanupFixtures({ runId: 'wrong' })).deletedCount, 0);
    assert.deepEqual((await cleanupFixtures({ runId: 'earlier' })).deletedIds, prior);
});

test('the wrong disposition fails the real filter comparisons and still restores the scene', async () => {
    const scene = marqueeScene();
    const create = scene.createEmbeddedDocuments;
    scene.createEmbeddedDocuments = async (...args) => {
        const tokens = await create(...args);
        tokens[0].disposition = 1;
        return tokens;
    };
    const result = await runAutomation({ runId: 'wrong-filter' });
    assert.equal(result.success, false);
    assert.deepEqual(result.checks.filter(c => c.status === 'fail').map(c => c.name),
        ['filter-hostile', 'filter-friendly', 'filter-nonFriendly']);
    assert.equal(game.settings.get(), 'neutral');
    assert.equal(scene.tokens.size, 0);
});

test('an acknowledged delete that only strips markers cannot pass as verified cleanup', async () => {
    const scene = marqueeScene();
    scene.deleteEmbeddedDocuments = async () => {
        for (const token of scene.tokens.contents) token.flags = {};
    };
    const result = await runAutomation({ runId: 'still-here' });
    assert.equal(result.remainingFixtures, 0);
    assert.equal(scene.tokens.size, 3);
    assert.equal(result.success, false);
    assert.equal(result.cleanupResult.cleanupVerified, false);
    assert.equal(result.steps.at(-1).pass, false);
});

test('automation cleans its captured scene when an exercise fails after scene activation changes', async () => {
    const primaryError = new Error('exercise failed');
    const fixtureScene = makeScene('fixture-scene');
    const otherScene = makeScene('other-scene');
    let filter = 'all';

    globalThis.CONST = {
        TOKEN_DISPOSITIONS: { HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 }
    };
    globalThis.canvas = {
        scene: fixtureScene,
        dimensions: { sceneX: 0, sceneY: 0 },
        grid: { size: 100 }
    };
    globalThis.game = {
        world: { id: 'test-world' },
        actors: [],
        scenes: [fixtureScene, otherScene],
        items: [],
        journal: [],
        settings: {
            get(_moduleId, key) {
                if (key === 'marquee-token-filter') return filter;
                if (key === 'debug-mode') return 'off';
                throw new Error(`Unexpected setting: ${key}`);
            },
            async set(_moduleId, key, value) {
                assert.equal(key, 'marquee-token-filter');
                filter = value;
                if (value === 'hostile') {
                    globalThis.canvas.scene = otherScene;
                    throw primaryError;
                }
            }
        }
    };

    await assert.rejects(
        runAutomation({ cleanupBefore: false, cleanupAfter: true, runId: 'cleanup-test' }),
        error => {
            assert.equal(error, primaryError);
            assert.equal(error instanceof AggregateError, false);
            assert.match(error.message, /exercise failed/);
            return true;
        }
    );

    assert.equal(fixtureScene.tokens.size, 0);
    assert.equal(otherScene.tokens.size, 0);
});

test('automation preserves a cleanup-only failure when the exercise succeeds', async () => {
    const cleanupError = new Error('cleanup failed');
    const fixtureScene = makeScene('fixture-scene', { deleteError: cleanupError });
    let filter = 'all';

    globalThis.CONST = {
        TOKEN_DISPOSITIONS: { HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 }
    };
    globalThis.canvas = {
        scene: fixtureScene,
        dimensions: { sceneX: 0, sceneY: 0 },
        grid: { size: 100 }
    };
    globalThis.game = {
        world: { id: 'test-world' },
        actors: [],
        scenes: [fixtureScene],
        items: [],
        journal: [],
        settings: {
            get(_moduleId, key) {
                if (key === 'marquee-token-filter') return filter;
                if (key === 'debug-mode') return 'off';
                throw new Error(`Unexpected setting: ${key}`);
            },
            async set(_moduleId, key, value) {
                assert.equal(key, 'marquee-token-filter');
                filter = value;
            }
        }
    };

    await assert.rejects(
        runAutomation({ cleanupBefore: false, cleanupAfter: true, runId: 'cleanup-only-test' }),
        error => {
            assert.equal(error, cleanupError);
            assert.equal(error instanceof AggregateError, false);
            return true;
        }
    );

    assert.equal(fixtureScene.tokens.size, 3);
    assert.equal(filter, 'all');
});

test('automation surfaces both the primary and cleanup failures when both occur', async () => {
    const primaryError = new Error('exercise failed');
    const cleanupError = new Error('cleanup failed');
    const fixtureScene = makeScene('fixture-scene', { deleteError: cleanupError });
    const otherScene = makeScene('other-scene');
    let filter = 'all';

    globalThis.CONST = {
        TOKEN_DISPOSITIONS: { HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 }
    };
    globalThis.canvas = {
        scene: fixtureScene,
        dimensions: { sceneX: 0, sceneY: 0 },
        grid: { size: 100 }
    };
    globalThis.game = {
        world: { id: 'test-world' },
        actors: [],
        scenes: [fixtureScene, otherScene],
        items: [],
        journal: [],
        settings: {
            get(_moduleId, key) {
                if (key === 'marquee-token-filter') return filter;
                if (key === 'debug-mode') return 'off';
                throw new Error(`Unexpected setting: ${key}`);
            },
            async set(_moduleId, key, value) {
                assert.equal(key, 'marquee-token-filter');
                filter = value;
                if (value === 'hostile') {
                    globalThis.canvas.scene = otherScene;
                    throw primaryError;
                }
            }
        }
    };

    const originalConsoleError = console.error;
    const loggedErrors = [];
    console.error = (...args) => loggedErrors.push(args);
    try {
        await assert.rejects(
            runAutomation({ cleanupBefore: false, cleanupAfter: true, runId: 'double-failure-test' }),
            error => {
                assert.ok(error instanceof AggregateError);
                assert.match(error.message, /automation failed \(exercise failed\)/i);
                assert.match(error.message, /cleanup also failed \(cleanup failed\)/i);
                assert.match(error.message, /fixtures may remain/i);
                assert.equal(error.errors.length, 2);
                assert.equal(error.errors[0], primaryError);
                assert.equal(error.errors[1], cleanupError);
                return true;
            }
        );
    } finally {
        console.error = originalConsoleError;
    }

    assert.equal(loggedErrors.length, 1);
    assert.match(loggedErrors[0][0], /cleanup also failed/i);
    assert.equal(loggedErrors[0][1], cleanupError);

    assert.equal(fixtureScene.tokens.size, 3);
    assert.equal(otherScene.tokens.size, 0);
    assert.equal(filter, 'all');
});

test('automation preserves both exercise and setting-restore failures and still cleans fixtures', async () => {
    const primaryError = new Error('exercise write failed');
    const restoreError = new Error('setting restore failed');
    const fixtureScene = makeScene('fixture-scene');
    let filter = 'all';
    let exerciseFailed = false;

    globalThis.CONST = {
        TOKEN_DISPOSITIONS: { HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1 }
    };
    globalThis.canvas = {
        scene: fixtureScene,
        dimensions: { sceneX: 0, sceneY: 0 },
        grid: { size: 100 }
    };
    globalThis.game = {
        world: { id: 'test-world' },
        actors: [],
        scenes: [fixtureScene],
        items: [],
        journal: [],
        settings: {
            get(_moduleId, key) {
                if (key === 'marquee-token-filter') return filter;
                if (key === 'debug-mode') return 'off';
                throw new Error(`Unexpected setting: ${key}`);
            },
            async set(_moduleId, key, value) {
                assert.equal(key, 'marquee-token-filter');
                if (value === 'hostile') {
                    exerciseFailed = true;
                    throw primaryError;
                }
                if (exerciseFailed && value === 'all') throw restoreError;
                filter = value;
            }
        }
    };

    await assert.rejects(
        runAutomation({ cleanupBefore: false, cleanupAfter: true, runId: 'restore-failure-test' }),
        error => {
            assert.ok(error instanceof AggregateError);
            assert.match(error.message, /exercise failed \(exercise write failed\)/i);
            assert.match(error.message, /restoring the original setting also failed \(setting restore failed\)/i);
            assert.deepEqual(error.errors, [primaryError, restoreError]);
            return true;
        }
    );

    assert.equal(fixtureScene.tokens.size, 0, 'fixture cleanup still runs after both setting errors');
});
