import test from "node:test";
import assert from "node:assert/strict";
import { begin, check, clear, read, restore } from "./scenarios/cursor-probe.mjs";

test("private ping evidence rejects leaked positions, duplicate handlers and a missing sender", async t => {
    const listeners = new Map();
    const gm = { id: "gm", isGM: true, active: true };
    const player = { id: "owner", active: true, targets: new Set(), hasPermission: () => true };
    const other = { id: "other", active: true };
    const handlePing = () => 7;
    const storage = new Map();
    const socket = {
        on: (event, fn) => listeners.set(event, fn),
        off: (event, fn) => { if (listeners.get(event) === fn) listeners.delete(event); }
    };
    const controls = { handlePing };
    t.after(() => { delete globalThis.game; delete globalThis.canvas; });
    globalThis.canvas = { ready: true, controls, scene: {}, stage: { pivot: { x: 1, y: 2 }, scale: { x: 1 } },
        pan: async () => {}, tokens: { controlled: [], releaseAll() {} } };
    globalThis.game = {
        world: { id: "mcp-standards-14371-dec12" }, user: player, users: [player, other, gm], socket,
        modules: new Map([["lib-wrapper", { active: true }], ["show-of-hands", {
            api: { getDebugState: () => ({ cursorOverlay: { cursorCount: 0 } }) } }]]),
        settings: { get: (_, key) => key === "enableMcpDiagnostics" || "share", set: async () => {},
            storage: new Map([["client", { getItem: k => storage.get(k) ?? null, removeItem: k => storage.delete(k) }]]) }
    };
    assert.equal(await begin(), true);
    assert.equal(await begin(), false);
    const announce = listeners.get("module.show-of-hands");
    const ping = () => {
        announce({ type: "hiddenPing" }, gm.id);
        assert.equal(controls.handlePing(gm, {}), 7);
    };
    announce({ type: "hiddenPing", userId: gm.id }, undefined);
    assert.equal(read("gm").hiddenPing, 0);
    ping();
    assert.equal(await check("gm", "private"), true);
    controls.handlePing(gm, {});
    assert.equal(await check("gm", "private"), false);
    clear();
    ping();
    listeners.get("userActivity")(gm.id, { cursor: { x: 0, y: 0 } });
    assert.equal(await check("gm", "private"), false);
    clear();
    ping();
    announce({ type: "cursorMove" }, gm.id);
    assert.equal(await check("gm", "private"), false);
    assert.equal(await restore(), true);
    assert.equal(controls.handlePing, handlePing);
    assert.equal(listeners.size, 0);
});
