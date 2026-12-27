// Count delivery by authenticated sender. Keep cursor coordinates, cursor
// images and unrelated socket payloads out of scenario results.
const moduleId = "show-of-hands";
const setting = "cursor-sharing-mode";
const copy = "mcp-standards-14371-dec12";
let state;

export function clear() {
  if (!state) return false;
  state.counts = {};
  return true;
}

function add(user, field) {
  if (!state?.peers.has(user)) return;
  const counts = state.counts[user] ??= {};
  counts[field] = (counts[field] ?? 0) + 1;
}

function activity(user, data) {
  if (Number.isFinite(data?.cursor?.x) || Number.isFinite(data?.cursor?.y)) add(user, "native");
  if (data?.ping) add(user, "ping");
}

function message(data, sender) {
  if (["cursorMove", "hiddenPing", "gmPullView"].includes(data?.type)) add(sender, data.type);
}

export async function begin() {
  if (state || game.world.id !== copy || !canvas.ready || !game.settings.get(moduleId, "enableMcpDiagnostics") ||
      !game.modules.get("lib-wrapper")?.active || !game.user.hasPermission("PING_CANVAS")) return false;
  const peers = game.users.filter(u => u.active);
  if (peers.length !== 3 || peers.filter(u => u.isGM).length !== 1) return false;
  const controls = canvas.controls;
  const original = controls.handlePing;
  const own = Object.getOwnPropertyDescriptor(controls, "handlePing");
  function countPing(user, ...args) {
    add(user?.id, "handled");
    return original.call(this, user, ...args);
  }
  state = { scene: canvas.scene, controls, own, original, countPing, socket: game.socket, peers: new Set(peers.map(u => u.id)),
    counts: {}, previous: game.settings.get(moduleId, setting),
    raw: game.settings.storage.get("client").getItem(moduleId + "." + setting),
    view: { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y, scale: canvas.stage.scale.x },
    targets: [...game.user.targets].map(t => t.id), selection: canvas.tokens.controlled.map(t => t.id) };
  controls.handlePing = countPing;
  game.socket.on("userActivity", activity);
  game.socket.on("module." + moduleId, message);
  await canvas.pan({ x: 3600, y: 2750, scale: 0.7 });
  canvas.tokens.releaseAll();
  return game.user.targets.size === 0 && !canvas.tokens.controlled.length;
}

export async function mode(value) {
  if (!state || !["share", "receive", "private"].includes(value)) return false;
  await game.settings.set(moduleId, setting, value);
  await new Promise(resolve => setTimeout(resolve, 250));
  const debug = game.modules.get(moduleId).api.getDebugState();
  clear();
  return debug.cursorSharingMode === value && debug.cursorPrivateMode === (value === "private");
}

export function read(from) {
  const user = from === "gm" ? game.users.find(u => u.isGM && u.active) : game.users.getName(from);
  if (!state || !state.peers.has(user?.id) || state.socket !== game.socket || state.scene !== canvas.scene ||
      state.controls.handlePing !== state.countPing) return null;
  return { native: 0, ping: 0, cursorMove: 0, hiddenPing: 0, gmPullView: 0, handled: 0, ...state.counts[user.id] };
}

export async function check(from, kind) {
  const deadline = performance.now() + 4000;
  do {
    await new Promise(resolve => setTimeout(resolve, 150));
    const c = read(from);
    if (!c) return false;
    const visible = game.modules.get(moduleId).api.getDebugState().cursorOverlay.cursorCount;
    // Volatile cursorMove may be coalesced. Native userActivity also drives
    // the overlay. Require real coordinates from both peers and both overlays.
    if (kind === "share" && c.native > 0 && visible === 2) return true;
    if (kind === "private" && (c.native || c.cursorMove || c.ping || c.gmPullView || c.hiddenPing > 1 || c.handled > 1)) return false;
    if (kind === "private" && c.hiddenPing === 1 && c.handled === 1 && visible === 0) return true;
  } while (performance.now() < deadline);
  return false;
}

export async function peers(kind) {
  if (!state || !game.socket.connected) return false;
  const results = await Promise.all([...state.peers].filter(id => id !== game.user.id).map(id => {
    const user = game.users.get(id);
    return user?.active && check(user.isGM ? "gm" : user.name, kind);
  }));
  return results.length === 2 && results.every(Boolean);
}

export async function restore() {
  if (!state) return true;
  const s = state;
  s.socket.off("userActivity", activity);
  s.socket.off("module." + moduleId, message);
  const intact = s.controls.handlePing === s.countPing;
  if (intact) {
    if (s.own) Object.defineProperty(s.controls, "handlePing", s.own);
    else delete s.controls.handlePing;
  }
  state = undefined;
  if (game.world.id !== copy || canvas.scene !== s.scene) return false;
  if (s.previousPull !== undefined) await game.settings.set(moduleId, "gm-pull-view-mode", s.previousPull);
  await game.settings.set(moduleId, setting, s.previous);
  const storage = game.settings.storage.get("client");
  const key = moduleId + "." + setting;
  if (s.raw === null) storage.removeItem(key);
  else storage.setItem(key, s.raw);
  await canvas.pan(s.view);
  if (!s.selection.length) canvas.tokens.releaseAll();
  else for (const [i, id] of s.selection.entries()) canvas.tokens.get(id)?.control({ releaseOthers: !i });
  for (const target of [...game.user.targets]) if (!s.targets.includes(target.id)) target.setTarget(false, { releaseOthers: false });
  for (const id of s.targets) canvas.tokens.get(id)?.setTarget(true, { releaseOthers: false });
  return intact && s.controls.handlePing === s.original && s.socket === game.socket &&
    storage.getItem(key) === s.raw && game.settings.get(moduleId, setting) === s.previous;
}

// Stage a different zoom and center on each receiving client. The only pull
// comes from the GM's trusted Shift + hold gesture in the scenario.
export async function stagePull(view, sharing) {
  if (!state || state.scene !== canvas.scene) return false;
  if (game.user.isGM) {
    const key = "gm-pull-view-mode";
    if (!game.settings.storage.get("world").contents.some(s => s.key === moduleId + "." + key)) return false;
    state.previousPull ??= game.settings.get(moduleId, key);
    await game.settings.set(moduleId, key, view);
    if (!await mode(sharing) || game.settings.get(moduleId, key) !== view) return false;
  }
  const scale = game.user.isGM ? 1 : game.user.name === "Test Player (owner)" ? 0.65 : 0.8;
  await canvas.pan({ x: 3400, y: 2600, scale });
  state.start = canvas.stage.scale.x;
  clear();
  return Math.abs(state.start - scale) < 0.01;
}

export function gmScreen() {
  const { width, height } = canvas.app.renderer.screen;
  return { width, height, scale: canvas.stage.scale.x };
}

export async function checkPull(view, sharing, gm) {
  const { width, height } = canvas.app.renderer.screen;
  const fit = Math.min(width / gm.width, height / gm.height) * gm.scale;
  const expected = game.user.isGM ? gm.scale : view === "keep" ? state.start : view === "fit" ? fit : gm.scale;
  const deadline = performance.now() + 5500;
  let result;
  do {
    await new Promise(resolve => setTimeout(resolve, 160));
    const { x, y } = canvas.stage.pivot;
    const received = read("gm");
    if (!received) return { ok: false };
    const { native, cursorMove, hiddenPing, gmPullView, ping, handled } = received;
    const route = view === "native" ? sharing === "private" ? hiddenPing : ping : gmPullView;
    const safe = sharing !== "private" || (native === 0 && cursorMove === 0 && ping === 0);
    const delivered = game.user.isGM || (route === 1 && hiddenPing + gmPullView + ping === 1);
    const actual = canvas.stage.scale.x;
    const centered = Math.hypot(x - 3600, y - 2750) <= 4;
    const ok = safe && delivered && handled === 1 && centered && Math.abs(expected - actual) <= 0.002;
    result = { ok, view, sharing, expected, actual, centered, received };
    if (ok) return result;
  } while (performance.now() < deadline);
  return result;
}
