import { MODULE_ID, LEGACY_MODULE_ID } from './constants.js';
import { tokenMatchesMarqueeFilter } from './settings.js';

// Live-world automation for MCP diagnostics only. It never reads the test
// suite; when explicitly confirmed, it creates flagged temporary tokens and
// cleans up only tokens that still carry those module-owned markers.
export const FIXTURE_PREFIX = "SOH-MCP-FIXTURE";
export const LEGACY_FIXTURE_PREFIX = "TTB-MCP-FIXTURE";
export const FIXTURE_FLAG = "mcpAutomationFixture";

const EXPECTED_LABELS = Object.freeze({
    all: ["Friendly", "Hostile", "Neutral"],
    hostile: ["Hostile"],
    neutral: ["Neutral"],
    friendly: ["Friendly"],
    nonFriendly: ["Hostile", "Neutral"]
});

function collectionSize(collection) {
    if (!collection) return 0;
    if (typeof collection.size === "number") return collection.size;
    if (typeof collection.length === "number") return collection.length;
    return 0;
}

function collectionToArray(collection) {
    if (!collection) return [];
    if (Array.isArray(collection)) return collection;
    if (Array.isArray(collection.contents)) return collection.contents;
    try {
        return [...collection];
    } catch {
        return [];
    }
}

function getActiveScene() {
    return canvas?.scene ?? game.scenes?.active ?? null;
}

function getWorldId() {
    return game.world?.id ?? null;
}

function normalizeRunId(runId) {
    if (runId === undefined || runId === null || runId === "") {
        return `run-${crypto.randomUUID()}`;
    }

    const normalized = String(runId);
    if (!/^[A-Za-z0-9_-]+$/.test(normalized)) {
        throw new Error("runId may contain only letters, numbers, underscores, and hyphens.");
    }
    return normalized;
}

function getErrorMessage(error) {
    return error?.message ?? String(error);
}

function makeCleanupFailureError(primaryError, cleanupError) {
    return new AggregateError(
        [primaryError, cleanupError],
        `Diagnostics automation failed (${getErrorMessage(primaryError)}), and cleanup also failed `
        + `(${getErrorMessage(cleanupError)}). Temporary fixtures may remain.`
    );
}

function getSceneCounts(scene = getActiveScene()) {
    return {
        worldId: getWorldId(),
        sceneId: scene?.id ?? null,
        tokens: collectionSize(scene?.tokens),
        actors: collectionSize(game.actors),
        scenes: collectionSize(game.scenes),
        items: collectionSize(game.items),
        journals: collectionSize(game.journal)
    };
}

function getDispositions() {
    const dispositions = CONST.TOKEN_DISPOSITIONS ?? {};
    return {
        hostile: dispositions.HOSTILE ?? -1,
        neutral: dispositions.NEUTRAL ?? 0,
        friendly: dispositions.FRIENDLY ?? 1
    };
}

function makeFixtureMarker({ runId, fixtureName, scene }) {
    return {
        runId,
        fixtureName,
        worldId: getWorldId(),
        sceneId: scene?.id ?? null,
        createdAt: new Date().toISOString()
    };
}

function readDocumentFlag(document, scope, key) {
    try {
        if (typeof document?.getFlag === "function") return document.getFlag(scope, key);
    } catch (error) {
        if (scope !== LEGACY_MODULE_ID) throw error;
        // Foundry rejects inactive old package scopes; raw flags may still hold
        // cleanup markers from pre-rename diagnostics runs.
    }
    return document?.flags?.[scope]?.[key];
}

function isFixtureToken(document, { runId, scene = getActiveScene() } = {}) {
    const name = String(document?.name ?? "");
    if (!name.startsWith(FIXTURE_PREFIX) && !name.startsWith(LEGACY_FIXTURE_PREFIX)) return false;

    // Name plus marker keeps cleanup narrow: old fixtures can be removed after
    // the rename, but unrelated tokens with similar names are left alone.
    const marker = readDocumentFlag(document, MODULE_ID, FIXTURE_FLAG) ?? readDocumentFlag(document, LEGACY_MODULE_ID, FIXTURE_FLAG);
    if (!marker || typeof marker !== "object") return false;
    if (marker.worldId !== getWorldId()) return false;
    if (marker.sceneId !== scene?.id) return false;
    if (runId && marker.runId !== runId) return false;
    return true;
}

function findFixtureTokens({ runId, scene = getActiveScene() } = {}) {
    return collectionToArray(scene?.tokens).filter(document => isFixtureToken(document, { runId, scene }));
}

function getTokenDocument(tokenOrDocument) {
    return tokenOrDocument?.document ?? tokenOrDocument;
}

function makeFilterToken(document) {
    return {
        visible: !document.hidden,
        document,
        disposition: document.disposition
    };
}

async function createTokenFixtures(scene, runId) {
    // Use Foundry's built-in mystery-man icon so release zips do not need any
    // bundled test art or generated assets for diagnostics.
    const dispositions = getDispositions();
    const baseX = Math.max(0, Math.round((canvas?.dimensions?.sceneX ?? 100) + 100));
    const baseY = Math.max(0, Math.round((canvas?.dimensions?.sceneY ?? 100) + 100));
    const gridSize = Math.max(50, Number(canvas?.grid?.size ?? scene.grid?.size ?? 100) || 100);

    const specs = [
        { key: "hostile", label: "Hostile", disposition: dispositions.hostile, x: baseX, y: baseY },
        { key: "neutral", label: "Neutral", disposition: dispositions.neutral, x: baseX + gridSize, y: baseY },
        { key: "friendly", label: "Friendly", disposition: dispositions.friendly, x: baseX + (gridSize * 2), y: baseY }
    ];

    const data = specs.map(spec => {
        const fixtureName = `${FIXTURE_PREFIX}-${runId}-${spec.label}`;
        return {
            name: fixtureName,
            x: spec.x,
            y: spec.y,
            width: 1,
            height: 1,
            hidden: false,
            disposition: spec.disposition,
            actorLink: false,
            texture: {
                src: "icons/svg/mystery-man.svg"
            },
            flags: {
                [MODULE_ID]: {
                    [FIXTURE_FLAG]: makeFixtureMarker({ runId, fixtureName, scene })
                }
            }
        };
    });

    const created = await scene.createEmbeddedDocuments("Token", data);
    return created.map(getTokenDocument).map(document => ({
        id: document.id,
        name: document.name,
        disposition: document.disposition,
        marker: document.getFlag?.(MODULE_ID, FIXTURE_FLAG) ?? null
    }));
}

async function exerciseMarqueeFilters(createdTokens, scene) {
    const originalFilter = game.settings.get(MODULE_ID, "marquee-token-filter");
    const tokenDocs = createdTokens
        .map(token => scene?.tokens?.get?.(token.id))
        .filter(Boolean);

    const results = [];
    let primaryError = null;
    try {
        for (const [filter, expected] of Object.entries(EXPECTED_LABELS)) {
            await game.settings.set(MODULE_ID, "marquee-token-filter", filter);
            const matched = tokenDocs
                .filter(document => tokenMatchesMarqueeFilter(makeFilterToken(document)))
                .map(document => document.name);
            const labels = matched.map(name => name.split("-").at(-1)).sort();
            results.push({
                filter, matched, expected, actual: labels,
                pass: game.settings.get(MODULE_ID, "marquee-token-filter") === filter
                    && JSON.stringify(labels) === JSON.stringify(expected)
            });
        }
    } catch (error) {
        primaryError = error;
        throw error;
    } finally {
        try {
            await game.settings.set(MODULE_ID, "marquee-token-filter", originalFilter);
        } catch (restoreError) {
            if (!primaryError) throw restoreError;
            throw new AggregateError(
                [primaryError, restoreError],
                `Marquee filter exercise failed (${getErrorMessage(primaryError)}), and restoring the original setting also failed `
                + `(${getErrorMessage(restoreError)}).`
            );
        }
    }

    return {
        restoredSetting: "marquee-token-filter",
        restored: game.settings.get(MODULE_ID, "marquee-token-filter") === originalFilter,
        originalFilter,
        results
    };
}

async function cleanupFixturesInScene(scene, { runId } = {}) {
    const before = getSceneCounts(scene);
    const fixtures = findFixtureTokens({ runId, scene });
    const tokenIds = fixtures.map(document => document.id).filter(Boolean);

    if (tokenIds.length) {
        await scene.deleteEmbeddedDocuments("Token", tokenIds);
    }

    const remainingFixtures = findFixtureTokens({ runId, scene });
    const cleanupVerified = !remainingFixtures.length && tokenIds.every(id => !scene.tokens.get(id));
    return {
        success: cleanupVerified,
        cleanupVerified,
        runId: runId ?? null,
        fixturePrefix: FIXTURE_PREFIX,
        fixtureFlag: FIXTURE_FLAG,
        before,
        after: getSceneCounts(scene),
        deletedCount: tokenIds.length,
        deletedIds: tokenIds,
        remainingFixtures: remainingFixtures.length
    };
}

export async function cleanupFixtures({ runId } = {}) {
    const scene = getActiveScene();
    if (!scene) throw new Error("MCP Diagnostics Automation requires an active scene.");
    return cleanupFixturesInScene(scene, { runId });
}

export async function runAutomation({
    cleanupBefore = true,
    cleanupAfter = true,
    runId
} = {}) {
    const scene = getActiveScene();
    if (!scene) throw new Error("MCP Diagnostics Automation requires an active scene.");

    const normalizedRunId = normalizeRunId(runId);
    const before = getSceneCounts(scene);
    const steps = [];
    const checks = [];

    if (cleanupBefore !== false) {
        // A generated ID must never turn pre-cleanup into an all-runs delete.
        const result = await cleanupFixturesInScene(scene, { runId: normalizedRunId });
        if (!result.cleanupVerified) throw new Error("Previous fixtures remain for this run.");
        steps.push({
            step: "cleanupBefore", name: "cleanupBefore", pass: true, result
        });
    }

    let cleanupResult = null;
    let createdTokens = [];
    let primaryError = null;
    try {
        createdTokens = await createTokenFixtures(scene, normalizedRunId);
        steps.push({
            step: "createFixtures", name: "createFixtures",
            pass: createdTokens.length === 3 && new Set(createdTokens.map(t => t.id)).size === 3
                && createdTokens.every(t => isFixtureToken(scene.tokens.get(t.id), { runId: normalizedRunId, scene })),
            createdCount: createdTokens.length,
            createdTokens
        });

        const result = await exerciseMarqueeFilters(createdTokens, scene);
        for (const { filter, pass, actual, expected } of result.results) {
            checks.push({
                name: "filter-" + filter, status: pass ? "pass" : "fail",
                details: { expected, actual }
            });
        }
        steps.push({
            step: "exerciseMarqueeFilters", name: "exerciseMarqueeFilters",
            pass: result.restored && result.results.every(entry => entry.pass), result
        });
    } catch (error) {
        primaryError = error;
        throw error;
    } finally {
        if (cleanupAfter !== false) {
            try {
                cleanupResult = await cleanupFixturesInScene(scene, { runId: normalizedRunId });
                steps.push({
                    step: "cleanupAfter", name: "cleanupAfter",
                    pass: cleanupResult.cleanupVerified && createdTokens.every(token => !scene.tokens.get(token.id)),
                    result: cleanupResult
                });
            } catch (cleanupError) {
                if (!primaryError) throw cleanupError;
                console.error(`${MODULE_ID} | Automation cleanup also failed after the primary error:`, cleanupError);
                throw makeCleanupFailureError(primaryError, cleanupError);
            }
        }
    }

    const remainingFixtures = findFixtureTokens({ runId: normalizedRunId, scene }).length;
    return {
        success: steps.every(step => step.pass),
        runId: normalizedRunId,
        fixturePrefix: FIXTURE_PREFIX,
        fixtureFlag: FIXTURE_FLAG,
        before,
        after: getSceneCounts(scene),
        cleanupBefore: cleanupBefore !== false,
        cleanupAfter: cleanupAfter !== false,
        cleanupResult,
        remainingFixtures,
        checks,
        steps
    };
}

export function getFixtureStatus({ runId } = {}) {
    const scene = getActiveScene();
    const fixtures = scene ? findFixtureTokens({ runId, scene }) : [];
    return {
        fixturePrefix: FIXTURE_PREFIX,
        fixtureFlag: FIXTURE_FLAG,
        worldId: getWorldId(),
        sceneId: scene?.id ?? null,
        activeSceneOnly: true,
        count: fixtures.length,
        fixtures: fixtures.map(document => ({
            id: document.id,
            name: document.name,
            marker: typeof document.getFlag === "function" ? document.getFlag(MODULE_ID, FIXTURE_FLAG) : null
        }))
    };
}
