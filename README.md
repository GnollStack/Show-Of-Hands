<div align="center">

# Show of Hands

**Faster targeting, marquee selection, and custom cursors for Foundry VTT.**

[![Latest Release](https://img.shields.io/github/v/release/GnollStack/Show-Of-Hands?label=Latest%20Release&style=flat-square)](https://github.com/GnollStack/Show-Of-Hands/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/GnollStack/Show-Of-Hands/show-of-hands.zip?label=Downloads&style=flat-square&color=green)](https://github.com/GnollStack/Show-Of-Hands/releases)
[![Latest Downloads](https://img.shields.io/github/downloads/GnollStack/Show-Of-Hands/latest/show-of-hands.zip?label=Latest%20Downloads&style=flat-square)](https://github.com/GnollStack/Show-Of-Hands/releases/latest)
[![Foundry VTT v14](https://img.shields.io/badge/Foundry-v14-orange?style=flat-square)](https://foundryvtt.com)
[![Patreon: Bazaar Patron](https://img.shields.io/badge/Patreon-Bazaar%20Patron-F96854?style=flat-square&logo=patreon&logoColor=white)](https://www.patreon.com/cw/GnollStack)
[![Discord: Bakshi's Bazaar](https://img.shields.io/badge/Discord-Bakshi%27s%20Bazaar-5865F2?style=flat-square&logo=discord&logoColor=white)](https://discord.gg/tcdYk54fxC)

*Who doesn't like customized cursors!?*

[Preview](#preview) · [Quick Start](#quick-start) · [Features](#features) · [Use It For](#use-it-for) · [Installation](#installation) · [Changelog](https://github.com/GnollStack/bakshis-bazaar-archives/blob/main/show-of-hands/CHANGELOG.md) · [Compatibility](#compatibility) · [API](#developer-api) · [Bakshi's Bazaar](#bakshis-bazaar) · [Community](#community) · [Contributing](#contributing) · [AI Use](#ai-assisted-development) · [License](#license-permissions)

</div>

---

<div align="center">

## Feature Index

| Feature | What it does |
| :--- | :--- |
| **[Middle-Mouse Targeting](#middle-mouse-targeting)** | Target tokens instantly without switching canvas tools. |
| **[Marquee Box Select](#marquee-box-select)** | Drag a rectangle to target groups quickly, with optional filters. |
| **[Custom Cursors](#custom-cursors)** | Give Foundry per-state cursor art, hotspot control, and live previews. |
| **[Multiplayer Cursor Sharing](#multiplayer-cursor-sharing)** | See where other players are pointing without relying on the default cursor dot alone. |
| **[GM Pull Ping View](#gm-pull-ping-view)** | Bring viewers to a point while keeping their zoom, matching GM zoom, or fitting the GM's view to each screen. |
| **[Cursor Name Labels](#shared-cursor-name-labels)** | Place movable player labels next to shared cursors. |

*Foundry already has targeting and cursor presence. Show of Hands makes them faster, more visible, and easier to customize.*

</div>

---

<div align="center">

<a id="preview"></a>

## Preview

</div>

<div align="center">

<img width="1608" height="660" alt="Show of Hands targeting and shared cursors" src="https://raw.githubusercontent.com/GnollStack/bakshis-bazaar-archives/main/show-of-hands/gifs/show-of-hands-preview.gif" />

</div>

---

<div align="center">

<a id="quick-start"></a>

## Quick Start

</div>

1. Install and enable **Show of Hands** in your world.
2. Open the **Settings** sidebar tab, choose **Game Settings**, and pick the **Show of Hands: Targeting & Cursors** category.
3. Set **Middle-Mouse Actions** to **Click + Drag** for both single-token targeting and marquee selection.
4. Open **Cursor Settings** to choose cursor images, hotspots, cursor sizes, and shared overlay name placement.
5. Set **Cursor Sharing Mode** to decide whether you share your cursor, receive only, or stay private.

To change these shortcuts, open the **Settings** sidebar tab, choose **Controls Configuration** and select **Show of Hands: Targeting & Cursors**.

| Shortcut | Action |
| --- | --- |
| **Shift + L** | **Find My Cursor** briefly circles your pointer on your screen. Other players see no ping. |
| **Shift + Y** | **Restore Previous Targets** brings back your previous nonempty selection, including after an accidental clear. |
| **Shift + H** | **Toggle Temporary Cursor Privacy** hides your cursor. Press again or click the privacy badge to resume your saved mode. |

---

<div align="center">

<a id="features"></a>

## Features

</div>

<a id="middle-mouse-targeting"></a>

### Middle-Mouse Targeting

**Target tokens with the mousewheel button instead of swapping to the targeting tool.**

- **Middle-click** a token to target it.
- **Shift + Middle-click** a token to add it to your existing targets.
- **Middle-click empty canvas** to clear your current targets when that setting is enabled.
- **Shift + Middle-click empty canvas** keeps existing targets.
- Works like pressing `T`, but without interrupting your active tool.
- Restore Previous Targets works with single clicks, the native targeting tool and completed marquee selections. It skips deleted tokens and tokens a player can no longer see. Changing scenes or reloading clears the history.

---

<a id="marquee-box-select"></a>

### Marquee Box Select

Hold the middle mouse button and drag to target several tokens at once.

- **Middle-click + drag** draws a selection rectangle on the canvas.
- **Shift + middle-drag** adds selected tokens to your current targets.
- A small count above the box’s top-right corner shows how many targets you will have on release. With Shift it also shows how many are new. Only you see the count. To move it to the left, choose **Advanced Settings → Marquee Targeting → Target Count Position → Top Left**.
- Press **Escape** during a drag to cancel and restore the targets you had when you started.
- Dragging over empty space without Shift clears targets.
- Optional token filters can limit marquee selection to hostile, neutral, friendly, or non-friendly tokens.
- Optional level filtering can limit marquee targeting to the currently viewed Scene Level when Foundry exposes one.
- Turn on **Ignore defeated tokens** in Advanced Settings to skip combatants marked defeated and tokens with the system's defeated status. Shift keeps any targets you already had. Single clicks still work on defeated tokens.
- Choose the box color, border width and fill opacity under **Advanced Settings → Marquee Targeting**. The preview shows your changes before you save. **Reset box style** restores the original blue box.
- GMs and co-GMs can target all tokens, including hidden ones.
- Players can only target tokens visible to them.

<div align="center">

<img width="1027" height="863" alt="Marquee box selection targeting several tokens" src="https://raw.githubusercontent.com/GnollStack/bakshis-bazaar-archives/main/show-of-hands/images/show-of-hands-marquee-select.png" />

</div>

<details>
<summary><strong>Marquee targeting details</strong></summary>

- Drag threshold is `10` pixels before the gesture becomes a marquee selection.
- Single-click targeting and drag marquee targeting are controlled together by **Middle-Mouse Actions**: Off, Click to Target, Drag Marquee, or Click + Drag.
- Marquee filters live in **Advanced Settings** to keep the normal settings list compact.
- Scene Level filtering is only used when the runtime exposes level context and **Advanced Settings > Marquee Targeting > Level Filter** is set to **Viewed Level Only**.

</details>

---

<a id="custom-cursors"></a>

### Custom Cursors

Cursor Settings and Advanced Settings follow Foundry's application theme. The enlarged preview shows a dashed line around your cursor image. Click the image or the blue margin to place the red dot. Drag it or use the arrow keys to move it one pixel at a time. For example, place the dot just beyond a pointing finger so you can see exactly what you're clicking.

The margin allows up to 12 extra pixels on each side. It narrows as the cursor approaches the 128 px limit. Reduce the width or height if you need more room. Only the preview is magnified. Click either test panel to try the actual cursor and see where your click lands.

To reuse a design, open the destination tab, choose a state under **Copy from** and click **Copy here**. The new state starts enabled and can be edited independently. **Reset state** resets just that tab. Both actions change the draft until you save.

Open **Profile tools** to move or reset a profile.

- **Export JSON** downloads the draft, including all nine states and the overlay name position. Copy custom art separately to the same Foundry paths in the other installation. The file contains image paths, such as `icons/svg/sword.svg`, and leaves out artwork, player IDs and sharing preferences.
- **Import JSON** accepts files up to 128 KB and asks before replacing your draft. **Load defaults** resets the draft for all states. Review the previews and click **Save** to apply either change.
- **Reset saved profile** and the GM's **Copy profile** replace the saved profile as soon as you confirm. Both discard unsaved edits.

Closing **Cursor Settings** with unsaved edits lets you **Keep Editing** or **Discard & Close**.

Replace Foundry's default browser cursor with your own image for each cursor state. Each state is a tab in **Cursor Settings**:

| State | When Active |
| --- | --- |
| Default | Normal cursor on the canvas and UI. |
| Hover | Mouse is over a token or clickable Foundry UI control. |
| Pressed | Primary mouse button is down during a default or clickable interaction, after press and before release/cancellation. Dragging keeps its separate cursor. |
| Grab | Mouse is over draggable headers, rows, or drag sources. |
| Dragging | A draggable UI element is actively being dragged. |
| Resize | Mouse is over a window resize handle. |
| Text | Mouse is over a text field or editor. |
| Target | Targeting tool is active. |
| Panning | Right-click dragging to pan. |

Per-state customization includes FilePicker-backed image paths, click hotspot position, rotation from `0-359` degrees, width and height controls, aspect-ratio locking, state enablement, live preview, native fallback previews, and profile copy/reset controls. Hotspot sliders use the loaded source image's pixel dimensions, then scale that point with the image into the browser's 128px cursor limit. Show of Hands ships without cursor artwork; leave an image path empty to use Foundry's native cursor for that state.

<div align="center">

<img width="760" height="740" alt="Cursor Settings in the light theme with the red click point above a paw in the blue margin, a separate shared name preview and two test panels" src="https://raw.githubusercontent.com/GnollStack/bakshis-bazaar-archives/main/show-of-hands/images/show-of-hands-cursor-settings.png" />

</div>

<details>
<summary><strong>Cursor configuration details</strong></summary>

Click **Cursor Settings** in module settings to open the configuration UI. GMs can choose a player at the top of the window before saving; connected players automatically apply GM changes to their own cursor profile.

For each cursor state you can:

1. Set an image by typing a path or using the Browse button to choose a file available to Foundry.
2. Clear the image path to use Foundry's native cursor for that state.
3. Place the dot in the enlarged preview or use the Hotspot X and Y sliders to pick a source pixel.
4. Rotate the cursor from `0-359` degrees.
5. Resize it with width and height controls.
6. Enable or disable non-default states.
7. Preview each state's native fallback cursor directly in the config UI.
8. In the Default tab, drag the preview label or use preset buttons to position the module's shared overlay name.
9. Reset a profile to defaults or copy a profile from another player.

The live preview shows the cursor image with a red dot marking the hotspot. The draggable name label controls only the module's shared overlay name; Foundry's built-in cursor name is configured separately through **Built-In Foundry Cursor Elements**. Players can use their own cursor image files anywhere Foundry's FilePicker can read them.

</details>

---

<a id="multiplayer-cursor-sharing"></a>

### Multiplayer Cursor Sharing

See other players' cursors on the canvas in real time. Each shared cursor appears as either the player's synced custom cursor image or a colored arrow fallback using that player's Foundry color.

- Cursor positions update about 30 times a second, with smoothing so remote motion stays readable.
- Custom cursor images are shared between players.
- Cursor size stays the same at any canvas zoom.
- **Shared Cursor Size** sets the base size for remote cursors. In Advanced Settings, you can make shared GM cursor artwork 50% larger on your screen without enlarging the names.
- **Shared Cursor Size**, **Show Shared Cursor Names (Overlay)** and **Built-In Foundry Cursor Elements** are per-player settings: each player chooses how other people's cursors look on their own screen, so the GM's choices do not change what players see.
- Only cursors from players on the same scene are shown.
- Cursor images refresh when sharing is turned on after other players have already connected.
- **Cursor Sharing Mode** can share your cursor, receive only, or fully hide your cursor from others.
- Temporary privacy hides both the shared cursor and the built-in Foundry cursor. A local badge stays visible until you switch back or reload. A saved **Private** mode stays private. Pings and targets remain visible to other players.
- Sharing respects Foundry's core **Display Mouse Cursor** permission.
- Open **Advanced Settings → Hide individual cursors** to choose whose shared cursors to hide on your screen.
- In **Advanced Settings → After 5 seconds idle**, choose **Fade out**, **Fade to names and dots** or **Keep cursors visible**.

<div align="center">

<img width="640" height="590" alt="Dark Advanced Settings window with shared cursor preferences, marquee filters and a blue selection box preview" src="https://raw.githubusercontent.com/GnollStack/bakshis-bazaar-archives/main/show-of-hands/images/show-of-hands-advanced-settings.png" />

</div>

<details>
<summary><strong>Privacy and visibility details</strong></summary>

**Cursor Sharing Mode** has three options:

| Mode | Behavior |
| --- | --- |
| Share My Cursor | Send your module cursor and receive others. |
| Receive Only | Stop sharing your custom cursor while seeing others. Your built-in Foundry cursor may still be visible. |
| Private | Hide your cursor from others, including Foundry's built-in cursor dot and name. |

Private mode also wraps native cursor activity so canvas pings do not reveal your cursor through Foundry's built-in cursor display.

</details>

---

<a id="gm-pull-ping-view"></a>

### GM Pull Ping View

As GM, use **Shift + hold left-click** on the canvas to send a pull ping using [Foundry's normal ping gesture](https://foundryvtt.com/article/pings/). Choose **Game Settings > Show of Hands: Targeting & Cursors > GM Pull Ping View** to control the camera behavior for the world:

| Mode | What viewers see |
| --- | --- |
| Keep Player Zoom | Center on the selected point while keeping each viewer's current zoom. |
| Match GM Zoom (Foundry VTT default) | Center on the selected point and use the GM's numeric zoom, preserving Foundry's usual behavior. |
| Fit GM View (default) | Fit the GM's full canvas map area around the selected point, adjusting zoom for each viewer's screen size. |

Fit GM View uses the GM's canvas viewport and zoom at the moment of the ping. Smaller or differently shaped screens zoom to include that entire map area. Different aspect ratios can show extra map at the edges; there are no added borders or cropping. Foundry's camera limits still apply and can prevent a complete fit at extreme zoom levels.

Pulls work in Share My Cursor, Receive Only, and Private cursor modes. Viewers must already be on the same scene and level. The camera moves once, and everyone remains free to pan or zoom afterward. Reload all connected clients after updating before testing these modes.

---

<a id="shared-cursor-name-labels"></a>

### Shared Cursor Name Labels

Place a player name label next to each shared cursor. The module overlay label is separate from Foundry's built-in cursor name. You can use preset positions or drag the label into a custom position in the Default tab of the Cursor Settings preview. Per-user positioning is synced to other clients.

When **Show Shared Cursor Names (Overlay)** is enabled, the module hides Foundry's default white cursor name only for peers who have an active Show of Hands overlay, while preserving the native color dot when applicable. Native-only and Receive Only peers keep their Foundry name, so nobody shows up with two labels or an anonymous dot.

---

<a id="built-in-foundry-cursor-elements"></a>

### Built-In Foundry Cursor Elements

Control Foundry's native cursor dot and name independently from the module overlay.

| Option | What's Shown |
| --- | --- |
| Show Player Names & Color Dots | Both Foundry default elements visible. |
| Show Only Player Names | Foundry name label visible, color dot hidden. |
| Show Only Color Dots | Color dot visible, Foundry name label hidden. |
| Hide Both | All Foundry default cursor elements hidden. |

---

### More Details

<details>
<summary><strong>Idle identity fade-in</strong></summary>

With **Fade to names and dots**, any hidden Foundry name or color dot fades in as the shared cursor fades out.

| Foundry Elements Setting | What Fades In on Idle |
| --- | --- |
| Hide Both | Both name and color dot. |
| Show Only Player Names | Color dot. |
| Show Only Color Dots | Player name. |
| Show Player Names & Color Dots | Nothing. |

</details>

<details>
<summary><strong>Advanced settings</strong></summary>

Open **Advanced Settings** from module settings to tune less-common behavior without crowding the main Foundry settings list.

- Adjust shared cursor opacity and fade behavior.
- Filter marquee targeting by token disposition.
- Filter marquee targeting to the current viewed Scene Level when scene level context is available.
- Hide specific players' shared cursors on your own client.
- View and copy diagnostics for troubleshooting.

</details>

<details>
<summary><strong>Troubleshooting</strong></summary>

**Cursors not appearing for other players:**

- Make sure the player whose cursor is missing has **Cursor Sharing Mode** set to **Share My Cursor**.
- Make sure Foundry's **Display Mouse Cursor** permission is enabled for that player role.
- Make sure that player is not using **Private** mode.
- Verify both players are on the same scene.
- Switch **Cursor Sharing Mode** back to **Share My Cursor** to rebroadcast that player's cursor image.
- Check the browser console (`F12`) for errors.
- Set Debug Mode to **Cursor Sharing** to see socket messages.

**Custom cursor not displaying:**

- Ensure the image path is valid and the file exists.
- Keep cursor images at `128x128` or smaller for best browser compatibility.
- Clear the image path to confirm the native cursor fallback, then choose a known-good image file through Browse.
- Set Debug Mode to **Cursor CSS & Settings** for detailed logging.

**Shared cursor name placement not behaving as expected:**

- Enable **Show Shared Cursor Names (Overlay)** to see the module's movable label.
- Foundry's default white cursor name is hidden only when that peer has an active module overlay; native-only peers keep their Foundry label.
- Use the Default tab in **Cursor Settings** to drag the overlay name label or choose a preset position.
- Name placement uses the same fixed screen-space offsets in the preview and live overlay; changing a viewer's Shared Cursor Size scales the art without multiplying the saved label offset.

**Middle-mouse targeting not working:**

- Verify **Middle-Mouse Actions** is set to **Click to Target** or **Click + Drag**.
- Make sure you're clicking directly on a token.
- If you moved the mouse more than the marquee threshold before release, the click is treated as a drag gesture instead of a single-target click.
- Some mice and trackpads may not have a middle button.

**Marquee box select not working:**

- Verify **Middle-Mouse Actions** is set to **Drag Marquee** or **Click + Drag**.
- Make sure you drag at least `10` pixels to trigger the selection rectangle.
- Marquee selection can remain enabled even when middle-click targeting is disabled.
- Check **Advanced Settings > Marquee Targeting** if a token disposition or level filter is active.
- Players can only target tokens visible to them.
- Set Debug Mode to **Marquee Box Select** to see selection details.

Set **Debug Mode** in module settings to focus console output:

| Mode | Use For |
| --- | --- |
| Cursor CSS & Settings | Cursor settings migration, image load checks, generated cursor CSS. |
| State Detection | Token hover, active targeting tool, and panning cursor classes. |
| Cursor Sharing | Socket messages, cursor image broadcasts, cursor image requests. |
| Marquee Box Select | Middle-click targeting, drag threshold, selected token counts. |

Useful browser console checks:

```javascript
game.settings.get("show-of-hands", "settings-version")
game.settings.get("show-of-hands", "middle-mouse-actions")
game.settings.get("show-of-hands", "cursor-sharing-mode")
game.user.getFlag("show-of-hands", "cursorConfig")
game.activeTool
document.getElementById("board")?.classList.toString()
```

The module also exposes a compact support snapshot in the console:

```javascript
game.modules.get("show-of-hands").api.getDebugState()
ShowOfHands.getDebugState()
```

</details>

---

<div align="center">

<a id="use-it-for"></a>

## Use It For

</div>

| Use case | What it looks like |
| --- | --- |
| **Fast combat targeting** | Middle-click enemies without changing canvas tools. |
| **Area targeting** | Drag a marquee over a cluster of visible tokens and target the whole group at once. |
| **Table presence** | Show player cursors with readable, movable name labels. |
| **Cursor theming** | Give the whole Foundry UI custom cursor art for hover, drag, targeting, panning, and text states. |
| **Privacy** | Receive other cursors while hiding your own, or go fully private when needed. |

<details>
<summary><strong>Recipe: quick group target</strong></summary>

1. Set **Middle-Mouse Actions** to **Click + Drag**.
2. Hold the middle mouse button on the canvas.
3. Drag across the tokens you want to target.
4. Release to replace your current targets, or hold Shift while dragging to add to them.

</details>

<details>
<summary><strong>Recipe: shared cursor labels</strong></summary>

1. Enable **Show Shared Cursor Names (Overlay)**.
2. Open **Cursor Settings**.
3. Use the Default tab preview to drag the overlay label or choose a preset.
4. Set **Built-In Foundry Cursor Elements** to show only the native color dot, or hide both native elements.

</details>

---

<div align="center">

<a id="installation"></a>

## Installation

</div>

1. Foundry -> **Add-on Modules** -> **Install Module**.
2. Search for "Show of Hands", or paste this manifest URL:

```text
https://github.com/GnollStack/Show-Of-Hands/releases/latest/download/module.json
```

> [!IMPORTANT]
> `show-of-hands` and the legacy `target-the-beastie` are distinct Foundry packages. Install Show of Hands, disable the legacy module, and never enable both together. On first load, Show of Hands imports compatible legacy settings and the local user's cursor profile. Verify the migrated profile before uninstalling the legacy package.

3. Enable the module in your world.
4. Configure it under **Game Settings > Show of Hands: Targeting & Cursors**.

| Requirement | Version |
| --- | --- |
| Foundry VTT | v14 only; verified on 14.371 |

---

<div align="center">

<a id="compatibility"></a>

## Compatibility

</div>

**Module version:** `14.3.0`

**Foundry VTT:** v14 only; verified on **14.371**.

**Game systems:** works in any system; tested in **dnd5e 5.3.3**. Targeting, cursor styling, and cursor sharing work at the canvas and UI level and don't use dnd5e data.

**Browsers:** cursor customization relies on browser cursor image support. Keep cursor images at `128x128` or smaller for best compatibility.

<details>
<summary><strong>Scene Levels notes</strong></summary>

The optional viewed-level marquee filter only activates when Foundry exposes scene level observations. If no level context is available, marquee targeting continues to operate on visible tokens normally.

</details>

<details>
<summary><strong>Foundry cursor permission notes</strong></summary>

Cursor sharing respects Foundry's core **Display Mouse Cursor** permission. If that permission blocks a player role, the module will not force that player's cursor to appear through the normal sharing path.

</details>

---

<div align="center">

<a id="developer-api"></a>

## Developer API

</div>

Access:

```javascript
const api = game.modules.get("show-of-hands").api;
```

Show of Hands' public API is small and support-oriented.

<details>
<summary><strong>Support state and cursor utilities</strong></summary>

```javascript
api.getDebugState()
api.refreshSharedCursorImage()
api.syncHiddenRemoteCursors()
```

`getDebugState()` also exists on the global helper:

```javascript
ShowOfHands.getDebugState()
```

</details>

<details>
<summary><strong>Diagnostics actions</strong></summary>

```javascript
api.diagnostics.actions.getStatus()
api.diagnostics.actions.validateSettings()
api.diagnostics.actions.validateAssets()
api.diagnostics.actions.validateV14Runtime()
api.diagnostics.actions.collectClientDiagnostics()
api.diagnostics.actions.runSmokeTests()
api.diagnostics.actions.validateCursorConfig()
api.diagnostics.actions.validateCursorAssets()
api.diagnostics.actions.openWindow({ window: "cursor" })
api.diagnostics.actions.refreshClient({ delayMs: 250 })
```

Read-only diagnostics are gated behind GM-only debug settings. Mutating fixture automation additionally requires `confirmMutation: true`:

```javascript
api.diagnostics.actions.runAutomation({ confirmMutation: true })
api.diagnostics.actions.cleanupFixtures({ confirmMutation: true })
```

</details>

<details>
<summary><strong>Notes for other module authors</strong></summary>

- Foundry stores `--cursor-*` values inline on the root element; overriding them only in a stylesheet can leave the native cursor active.
- Hover states use CSS selectors and Foundry's native cursor families rather than document-wide JavaScript hover listeners.

</details>

### Example macros

**Copy a compact debug snapshot to the console.**

```javascript
console.log(game.modules.get("show-of-hands").api.getDebugState());
```

**Refresh the shared cursor image after changing a cursor asset.**

```javascript
game.modules.get("show-of-hands").api.refreshSharedCursorImage();
```

**Open the cursor configuration window through diagnostics.** Requires the diagnostics gates to be enabled.

```javascript
game.modules.get("show-of-hands").api.diagnostics.actions.openWindow({ window: "cursor" });
```

---

<div align="center">

<a id="bakshis-bazaar"></a>

## Bakshi's Bazaar

*Show of Hands is free. My premium modules are released as **Bakshi's Bazaar** for [Bazaar Patrons](https://www.patreon.com/cw/GnollStack) and install through Foundry's Premium Content.*

</div>

| Module | What it adds |
| --- | --- |
| **[5e Activity Importer](https://foundryvtt.com/packages/5e-activity-importer)** | Adds activities and Active Effects to dnd5e Items from YAML, or imports complete Items together with 5e Item Importer. |
| **[Custom Currency 5e](https://foundryvtt.com/packages/custom-currency-5e)** | Custom coins, exchange rates, regional markets, and physical coin items on native dnd5e sheets. |
| **[FileSmith](https://foundryvtt.com/packages/filesmith)** | Folder colors, multi-select, clipboard actions, and move undo for Foundry's sidebar. |
| **[Immersive Vision FX](https://foundryvtt.com/packages/immersive-vision-fx)** | Soft vision and light edges, creature vision profiles, cave light, and eyeshine. |
| **[Traffick](https://foundryvtt.com/packages/traffick)** | Party trading, merchant catalogs, perceived prices, and appraisal checks for dnd5e. |

A Bazaar Patron membership includes:

- Every Bakshi's Bazaar premium module while your membership is active, including ongoing updates and new modules as they're added.
- Patron-only channels in the [Bakshi's Bazaar Discord](https://discord.gg/tcdYk54fxC).
- Priority module support.
- A direct place to share feedback and feature suggestions. Suggestions are welcome and taken seriously, but development priorities remain at my discretion.

Everyone is welcome in the [Bakshi's Bazaar Discord](https://discord.gg/tcdYk54fxC): the public channels cover release announcements, questions, and feature ideas, and patrons also get the patron-only channels and priority support. Bug reports for Show of Hands still go to [GitHub issues](https://github.com/GnollStack/Show-Of-Hands/issues), as described under Community.

---

<div align="center">

<a id="community"></a>

## Community

</div>

- **Report bugs** - [open an issue](https://github.com/GnollStack/Show-Of-Hands/issues) with your Foundry version, module version, steps to reproduce, console logs, and screenshots or short clips when useful.
- **Ask on Discord** - anyone can ask questions in the public channels of the [Bakshi's Bazaar Discord](https://discord.gg/tcdYk54fxC). Bazaar Patrons get priority support in the patron-only channels.
- **Request features** - tell me what happened at your table and what you wish the module could do.
- **Star the repo** - if the module is useful at your table, a star helps other GMs find it.
- **Watch releases** - follow the repo for updates, compatibility notes, and new feature releases.

---

<div align="center">

<a id="contributing"></a>

## Contributing

</div>

Bug reports, feature ideas, reproduction notes, documentation fixes, and localization ideas are welcome.

I am not generally accepting unsolicited code PRs for features, refactors, architecture, or behavior changes. This is still my module and my codebase; I will decide how features are designed and implemented unless I explicitly say otherwise.

- **Bug reports** - include Foundry version, module version, a console log, and the steps to reproduce. Screenshots or short clips help a lot.
- **Feature requests** - tell me what happened at your table and what you wish the module could do.
- **Pull requests** - please do not open code PRs unless I ask for one. Open an issue with the idea instead.
- **Code ownership** - core implementation, architecture, and release decisions remain with me unless stated otherwise.
- **Translations and docs** - typo fixes, wording suggestions, and localization ideas are welcome by issue first. I do not have a public translation setup yet, so I will fold useful wording in myself.

I may adapt, decline, or implement submitted ideas. Any accepted contribution or submitted project material may be released under the same EULA as the rest of the module.

---

<div align="center">

<a id="ai-assisted-development"></a>

## AI-Assisted Development

</div>

This module is developed and maintained with the help of AI-assisted tools for coding, debugging, and testing.

I care about the quality, behavior, performance, security, and long-term maintainability of this module, and I take full responsibility for what ships. AI assistance does not replace review, testing, debugging, or security and design judgment.

AI is used here as a tool under my direction to make Foundry better and allow for long term mod support while still having a life outside of building and maintaining my free and premium modules.

If you are uncomfortable using software developed with AI-assisted tools, this module is not for you.

---

<div align="center">

<a id="license-permissions"></a>

## License & Permissions

</div>

### Proprietary EULA

This module is licensed under the **GnollStack Proprietary EULA**.
It is **Free for Personal Use**, meaning you can use it in your home games, stream it, or modify it for your own table without restriction.

However, **Commercial Redistribution is Strictly Prohibited.**
You may **NOT** sell this module, bundle it within paid content such as Patreon maps or adventures, or host it as a commercial service without prior written consent.

### Commercial Licensing

I am open to partnerships. If you are a map maker, adventure writer, or developer who wishes to use this module commercially, please contact me. Commercial licenses are available for:

- Bundling this module with paid VTT content.
- Official integration into commercial systems.
- Custom feature development for your specific product.

### Contact

For licensing inquiries or permission slips:

- **Discord:** `GnollStack` (Preferred)
- **Email:** `Somedudeed@gmail.com`
- *Please do not open GitHub Issues for commercial licensing discussions. But feel free to contact me via Discord or Email.*

---

<div align="center">

**Author:** [GnollStack](https://github.com/GnollStack) - **Compatibility:** Foundry VTT v14 - **Version:** 14.3.0

[Back to Top](#show-of-hands)

</div>
