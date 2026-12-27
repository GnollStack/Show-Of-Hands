/**
 * @file cursor-config-app.js
 * @description ApplicationV2 sheet for editing Show of Hands per-user cursor
 * images, hotspots, size, rotation, and overlay name placement.
 */

import { MODULE_ID, CURSOR_POINTER_SIZE, CURSOR_SIZE_MAX, CURSOR_SOURCE_HOTSPOT_MAX, CURSOR_STATE_KEYS, CURSOR_STATE_DETAILS, NAME_POSITION_PRESETS, NAME_LABEL_OFFSET_SCALE, debugLog } from './constants.js';
import { getDefaultUserCursorConfig, getUserCursorConfig, setUserCursorConfig, summarizeCursorConfigForLog } from './settings.js';
import { applyCursorStyles, cursorValueFromImage } from './cursor-styles.js';
import { profileFromForm, readProfileFile, validatePortableProfile } from './cursor-profile.js';
import { refreshSharedCursorImage } from './cursor-sharing.js';
import { computeCursorPreviewGeometry, computeCursorSourceHotspotBounds, cursorPlacement, placeCursorPoint } from './cursor-geometry-core.js';

function readOffsets(inputs) {
    return {
        hotspotOffsetX: Number(inputs.hotspotOffsetX?.value) || 0,
        hotspotOffsetY: Number(inputs.hotspotOffsetY?.value) || 0
    };
}

function setOffsets(inputs, state = {}) {
    if (inputs.hotspotOffsetX) inputs.hotspotOffsetX.value = state.hotspotOffsetX ?? 0;
    if (inputs.hotspotOffsetY) inputs.hotspotOffsetY.value = state.hotspotOffsetY ?? 0;
}

function previewArt(inputs) {
    const { previewImg: img, width, height, rotation, hotspotX, hotspotY } = inputs;
    if (!img?.complete || !img.naturalWidth || !img.naturalHeight || !inputs.image.value.trim()) return null;
    return computeCursorPreviewGeometry(img.naturalWidth, img.naturalHeight,
        Number(width.value), Number(height.value), Number(hotspotX.value), Number(hotspotY.value), Number(rotation.value));
}

function drawArt(img, art, zoom) {
    img.style.left = art.imageLeft * zoom + 'px';
    img.style.top = art.imageTop * zoom + 'px';
    img.style.width = art.imageWidth * zoom + 'px';
    img.style.height = art.imageHeight * zoom + 'px';
    img.style.transform = art.rad ? 'rotate(' + art.rad + 'rad)' : '';
}

function drawClickPoint(section, inputs, art) {
    const { area, hotspotDot, previewImg } = inputs;
    const p = cursorPlacement(art, readOffsets(inputs));
    // A fixed frame around the art keeps the pointer map stationary during
    // a drag, even while padding switches from one side to the other.
    const w = art.width + p.marginX * 2, h = art.height + p.marginY * 2;
    const zoom = Math.min(3, 184 / Math.max(w, h));
    area.tabIndex = 0;
    area.style.width = w * zoom + 'px';
    area.style.height = h * zoom + 'px';
    area.style.setProperty('--pad-x', p.marginX * zoom + 'px');
    area.style.setProperty('--pad-y', p.marginY * zoom + 'px');
    drawArt(previewImg, art, zoom);
    hotspotDot.style.display = 'block';
    hotspotDot.style.left = (p.x + p.marginX + 0.5) * zoom + 'px';
    hotspotDot.style.top = (p.y + p.marginY + 0.5) * zoom + 'px';
    const limited = !p.marginX && !p.marginY;
    area.classList.toggle('at-limit', limited);
    section.querySelector('.ttb-point-value').textContent = 'X ' + p.x + ' · Y ' + p.y + ' px' +
        (p.padX || p.padY ? ' · Outside image' : '');
    section.querySelector('.ttb-preview-label').textContent = limited
        ? 'Click or drag the dot. Reduce the cursor size to add space outside the image.'
        : 'Click the image or blue margin. Drag the dot or use arrow keys to fine-tune it.';
}

function escapeHtml(value) {
    // Use Foundry's escaper when it exists; keep a tiny fallback for tests and
    // early-load paths.
    const foundryEscape = foundry.utils?.escapeHTML;
    if (typeof foundryEscape === "function") return foundryEscape(value ?? "");
    return String(value ?? "").replace(/[&<>"']/g, match => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[match]));
}

async function confirmCursorProfileAction({
    title,
    content,
    fallback,
    yesLabel = "Confirm",
    noLabel = "Cancel"
}) {
    const DialogV2 = foundry.applications.api?.DialogV2;
    if (DialogV2?.confirm) {
        try {
            return !!(await DialogV2.confirm({
                window: { title },
                content,
                yes: { label: yesLabel },
                no: { label: noLabel },
                rejectClose: false,
                modal: true
            }));
        } catch (error) {
            console.warn(`${MODULE_ID} | DialogV2 confirmation failed; falling back to browser confirmation.`, error);
        }
    }

    return window.confirm(fallback);
}

function clampCursorDimension(value, min = 1, max = CURSOR_SIZE_MAX) {
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return min;
    return Math.min(max, Math.max(min, number));
}

/**
 * Resolve the width/height pair produced by an aspect-ratio-locked edit.
 *
 * Keep both controls valid while preserving the requested ratio as closely as
 * integer dimensions inside the UI bounds allow. For ratios wider or taller
 * than the complete range can express, clamp to the closest valid edge pair
 * instead of leaving either form control invalid.
 */
export function computeRatioLockedDimensions({
    driver = "width",
    value,
    ratio,
    min = 1,
    max = CURSOR_SIZE_MAX
} = {}) {
    const safeMin = Math.max(1, Math.round(Number(min)) || 1);
    const safeMax = Math.max(safeMin, Math.round(Number(max)) || CURSOR_SIZE_MAX);
    const safeRatio = Number.isFinite(Number(ratio)) && Number(ratio) > 0
        ? Number(ratio)
        : 1;
    const driven = clampCursorDimension(value, safeMin, safeMax);
    let width = driver === "height" ? driven * safeRatio : driven;
    let height = driver === "height" ? driven : driven / safeRatio;

    const downScale = Math.min(1, safeMax / width, safeMax / height);
    width *= downScale;
    height *= downScale;

    const upScale = Math.max(1, safeMin / width, safeMin / height);
    if (width * upScale <= safeMax && height * upScale <= safeMax) {
        width *= upScale;
        height *= upScale;
    }

    return {
        width: clampCursorDimension(width, safeMin, safeMax),
        height: clampCursorDimension(height, safeMin, safeMax)
    };
}

/** Resolve the ratio represented by the current preview geometry. */
export function getCursorAspectRatio({ width, height, naturalWidth, naturalHeight } = {}) {
    const configuredWidth = Number(width);
    const configuredHeight = Number(height);
    const sourceWidth = Number(naturalWidth);
    const sourceHeight = Number(naturalHeight);

    if (configuredWidth > 0 && configuredHeight > 0) return configuredWidth / configuredHeight;
    if (sourceWidth > 0 && sourceHeight > 0) return sourceWidth / sourceHeight;
    return 1;
}

export class CursorConfigApp extends foundry.applications.api.HandlebarsApplicationMixin(
    foundry.applications.api.ApplicationV2
) {
    static DEFAULT_OPTIONS = {
        id: "cursor-config-app",
        tag: "form",
        form: {
            handler: CursorConfigApp.#onSubmit,
            // Close explicitly only after persistence and local refresh succeed.
            // ApplicationV2 otherwise closes after any normally resolved handler,
            // including a caught flag-write failure.
            closeOnSubmit: false
        },
        actions: {
            browseCursorImage: CursorConfigApp.#onBrowseCursorImage,
            clearCursorImage: CursorConfigApp.#onClearCursorImage,
            copyProfile: CursorConfigApp.#onCopyProfile,
            copyState: CursorConfigApp.#onCopyState,
            resetState: CursorConfigApp.#onResetState,
            exportProfile: CursorConfigApp.#onExportProfile,
            importProfile: CursorConfigApp.#onImportProfile,
            resetAll: CursorConfigApp.#onResetAll,
            resetProfile: CursorConfigApp.#onResetProfile,
            selectCursorTab: CursorConfigApp.#onSelectCursorTab,
            setNamePreset: CursorConfigApp.#onSetNamePreset
        },
        window: {
            title: "Cursor Configuration",
            icon: "fas fa-mouse-pointer",
            resizable: true
        },
        position: {
            width: 760,
            height: 740
        },
        classes: ["show-of-hands", "cursor-config"]
    };

    static PARTS = {
        form: {
            template: `modules/${MODULE_ID}/templates/cursor-config.html`
        }
    };

    constructor(options = {}) {
        super(options);
        this.targetUserId = options.targetUserId ?? game.user.id;
    }

    async _prepareContext(options) {
        const targetUser = game.users.get(this.targetUserId) ?? game.user;
        const config = getUserCursorConfig(targetUser);
        const states = foundry.utils.deepClone(config.cursorStates);
        const statesArray = CURSOR_STATE_KEYS.map(key => {
            const details = CURSOR_STATE_DETAILS[key];
            return {
                key,
                isDefault: key === "default",
                ...details,
                disabledFallbackLabel: details.disabledFallbackKey ? CURSOR_STATE_DETAILS[details.disabledFallbackKey]?.label ?? "Default" : null,
                ...states[key],
                copySources: CURSOR_STATE_KEYS.filter(other => other !== key).map(other => CURSOR_STATE_DETAILS[other]),
                hotspotMax: CURSOR_SOURCE_HOTSPOT_MAX
            };
        });
        const namePosition = config.namePosition;
        const nameOffset = config.nameOffset;
        return {
            states: statesArray,
            canBrowseFiles: game.user.can("FILES_BROWSE"),
            canConfigureUsers: game.user.isGM,
            users: game.users.map(user => ({
                id: user.id,
                name: user.name,
                selected: user.id === targetUser.id
            })),
            copyUsers: game.user.isGM ? game.users.map(user => ({
                id: user.id,
                name: user.name
            })).filter(user => user.id !== targetUser.id) : [],
            targetUserId: targetUser.id,
            playerName: targetUser.name,
            useCustomCursor: config.useCustomCursor,
            namePosition,
            nameOffsetX: nameOffset?.x ?? 0,
            nameOffsetY: nameOffset?.y ?? 1.2
        };
    }

    static #getStateSection(target) {
        return target?.closest?.('.ttb-tab-content') ?? null;
    }

    // Keep the noisy per-state selectors in one place.
    static #getStateInputs(section) {
        if (!section) return null;
        const key = section.dataset.tab;
        const input = (field) => section.querySelector(`input[name="states.${key}.${field}"]`);
        return {
            key,
            image: input("image"),
            hotspotX: input("hotspotX"),
            hotspotY: input("hotspotY"),
            hotspotOffsetX: input("hotspotOffsetX"),
            hotspotOffsetY: input("hotspotOffsetY"),
            area: section.querySelector('.ttb-point-area'),
            nameArt: section.querySelector('.ttb-name-art'),
            rotation: input("rotation"),
            width: input("width"),
            height: input("height"),
            enabled: input("enabled"),
            previewImg: section.querySelector('.ttb-preview-img'),
            hotspotDot: section.querySelector('.ttb-hotspot-dot'),
            ratioBtn: section.querySelector('.ttb-ratio-btn'),
            xValue: section.querySelector('.ttb-hotspot-x-value'),
            yValue: section.querySelector('.ttb-hotspot-y-value'),
            rotValue: section.querySelector('.ttb-rotation-value')
        };
    }

    static #syncHotspotSliderBounds(inputs) {
        const { image, previewImg, hotspotX: xSlider, hotspotY: ySlider } = inputs;
        const hasConfiguredImage = typeof image?.value === 'string' && image.value.trim().length > 0;
        const hasLoadedImage = hasConfiguredImage && previewImg?.complete !== false
            && previewImg?.naturalWidth > 0 && previewImg?.naturalHeight > 0;
        const { maxX, maxY } = computeCursorSourceHotspotBounds(
            hasLoadedImage ? previewImg.naturalWidth : 0,
            hasLoadedImage ? previewImg.naturalHeight : 0
        );
        const syncSlider = (slider, max) => {
            if (!slider) return 0;
            slider.max = String(max);
            const value = Number.parseInt(slider.value, 10);
            const clamped = Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0;
            slider.value = String(clamped);
            return clamped;
        };
        return {
            hasLoadedImage,
            x: syncSlider(xSlider, maxX),
            y: syncSlider(ySlider, maxY)
        };
    }

    static #updateStatePreview(section) {
        const inputs = CursorConfigApp.#getStateInputs(section);
        if (!inputs) return;
        const { previewImg, hotspotDot, hotspotX: xSlider, hotspotY: ySlider, rotation: rotSlider, xValue, yValue, rotValue, area, nameArt } = inputs;
        if (!xSlider || !ySlider) return;

        const { hasLoadedImage, x, y } = CursorConfigApp.#syncHotspotSliderBounds(inputs);
        const rot = rotSlider ? parseInt(rotSlider.value) : 0;
        if (xValue) xValue.textContent = x;
        if (yValue) yValue.textContent = y;
        if (rotValue) rotValue.textContent = rot;

        if (!previewImg) return;

        const trial = section.querySelector('.ttb-try-cursor');
        const hint = section.querySelector('.ttb-trial-hint');
        if (trial) trial.style.removeProperty('--ttb-trial');
        if (hint) hint.textContent = hasLoadedImage ? ""
            : inputs.image?.value ? (previewImg.complete ? "Image unavailable. Check the path." : "Loading image…")
                : "Using the native cursor for this state.";
        const mark = trial?.querySelector('.ttb-test-mark');
        if (mark) mark.hidden = true;
        const wrapper = section.querySelector('.ttb-preview-wrapper');
        section.querySelector('.ttb-preview-container')?.classList?.toggle('has-art', hasLoadedImage);
        if (!hasLoadedImage) {
            // Keep a small anchor for the overlay-name preview, but do not show
            // fabricated cursor geometry or a stale hotspot for empty/broken art.
            if (wrapper) {
                wrapper.style.width = `${CURSOR_POINTER_SIZE}px`;
                wrapper.style.height = `${CURSOR_POINTER_SIZE}px`;
            }
            previewImg.style.visibility = 'hidden';
            if (area) area.tabIndex = -1;
            if (nameArt) nameArt.hidden = true;
            if (hotspotDot) hotspotDot.style.display = 'none';
            CursorConfigApp.#queueNameLabelPosition(section);
            return;
        }

        const preview = previewArt(inputs);
        if (!preview) return;
        previewImg.style.visibility = 'visible';
        drawClickPoint(section, inputs, preview);
        if (wrapper) {
            wrapper.style.width = `${preview.width}px`;
            wrapper.style.height = `${preview.height}px`;
        }
        if (nameArt) {
            if (nameArt.src !== previewImg.src) nameArt.src = previewImg.src;
            nameArt.hidden = false;
            drawArt(nameArt, preview, 1);
        }
        CursorConfigApp.#queueNameLabelPosition(section);
        if (trial?.matches(':hover')) CursorConfigApp.#tryCursor(section);
    }

    static #tryCursor(section) {
        const inputs = CursorConfigApp.#getStateInputs(section);
        const img = inputs.previewImg;
        const pad = section.querySelector('.ttb-try-cursor');
        if (!pad || !img?.complete || !img.naturalWidth || !inputs.image.value) return;
        const state = {
            image: inputs.image.value,
            ...readOffsets(inputs),
            hotspotX: Number(inputs.hotspotX.value), hotspotY: Number(inputs.hotspotY.value),
            rotation: Number(inputs.rotation.value),
            width: Number(inputs.width.value), height: Number(inputs.height.value)
        };
        try {
            const fallback = CURSOR_STATE_DETAILS[inputs.key].nativeCursor;
            pad.style.setProperty('--ttb-trial', cursorValueFromImage(img, state, fallback));
        } catch {
            section.querySelector('.ttb-trial-hint').textContent = "Could not prepare this image. Try a local file.";
        }
    }

    #setupClickPoint(section, inputs) {
        const { area, previewImg } = inputs;
        if (!area) return;
        let owner = null;
        const move = (event, delta) => {
            const art = previewArt(inputs);
            if (!art) return;
            const rect = area.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const p = cursorPlacement(art, readOffsets(inputs));
            const x = delta ? p.x + delta[0] :
                Math.floor((event.clientX - rect.left) * (art.width + 2 * p.marginX) / rect.width) - p.marginX;
            const y = delta ? p.y + delta[1] :
                Math.floor((event.clientY - rect.top) * (art.height + 2 * p.marginY) / rect.height) - p.marginY;
            // Ignore a nudge past an edge. Recomputing the anchor there
            // could change a precise source pixel without moving the dot.
            const edgeX = Math.max(-p.marginX, Math.min(art.width - 1 + p.marginX, x));
            const edgeY = Math.max(-p.marginY, Math.min(art.height - 1 + p.marginY, y));
            if (edgeX === p.x && edgeY === p.y) return;
            const point = placeCursorPoint(art, previewImg.naturalWidth, previewImg.naturalHeight, x, y);
            inputs.hotspotX.value = point.hotspotX;
            inputs.hotspotY.value = point.hotspotY;
            setOffsets(inputs, point);
            this._formDirty = true;
            CursorConfigApp.#updateStatePreview(section);
        };
        area.addEventListener('pointerdown', event => {
            if (event.button !== 0 || owner !== null || !previewArt(inputs)) return;
            event.preventDefault();
            area.focus({ preventScroll: true });
            area.setPointerCapture(event.pointerId);
            owner = event.pointerId;
            move(event);
        });
        area.addEventListener('pointermove', event => {
            if (owner === event.pointerId) move(event);
        });
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            area.addEventListener(type, event => {
                if (owner !== event.pointerId) return;
                owner = null;
                if (type === 'pointerup') move(event);
            });
        }
        area.addEventListener('keydown', event => {
            const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
            if (!delta || event.ctrlKey || event.altKey || event.metaKey) return;
            event.preventDefault();
            event.stopPropagation();
            move(event, delta);
        });
    }

    static #queueNameLabelPosition(section) {
        if (section?.dataset?.tab !== 'default') return;
        const previewContainer = section.querySelector('.ttb-preview-container');
        const hiddenX = previewContainer?.querySelector('input[name="nameOffsetX"]');
        const hiddenY = previewContainer?.querySelector('input[name="nameOffsetY"]');
        const hiddenPos = previewContainer?.querySelector('input[name="namePosition"]');
        if (!hiddenX || !hiddenY || !hiddenPos) return;
        requestAnimationFrame(() => {
            const x = Number.parseFloat(hiddenX.value);
            const y = Number.parseFloat(hiddenY.value);
            CursorConfigApp.#positionNameLabel(
                section,
                hiddenPos.value,
                Number.isFinite(x) ? x : 0,
                Number.isFinite(y) ? y : 1.2
            );
        });
    }

    static #validateCursorImageDimensions(path) {
        if (!path) return;
        const img = new Image();
        img.onload = () => {
            if (img.width > CURSOR_SIZE_MAX || img.height > CURSOR_SIZE_MAX) {
                ui.notifications.warn(`Cursor image is ${img.width}x${img.height}px. Browser cursors should be ${CURSOR_SIZE_MAX}x${CURSOR_SIZE_MAX} or smaller for best results.`);
            }
        };
        img.onerror = () => {
            debugLog("config", `Failed to load cursor image for validation: ${path}`);
            ui.notifications.warn(`Could not load cursor image: ${path}. Check that the path is correct.`);
        };
        img.src = path;
    }

    static #updateStateImage(section, path) {
        const inputs = CursorConfigApp.#getStateInputs(section);
        if (!inputs) return;
        const { image: imageInput, previewImg } = inputs;
        const trimmedPath = path?.trim?.() ?? path ?? "";
        setOffsets(inputs);
        if (imageInput) imageInput.value = trimmedPath;
        if (previewImg) {
            if (trimmedPath) previewImg.src = trimmedPath;
            else previewImg.removeAttribute('src');
            previewImg.style.display = trimmedPath ? 'block' : 'none';
        }
        CursorConfigApp.#updateStatePreview(section);
        CursorConfigApp.#validateCursorImageDimensions(trimmedPath);
    }

    static #resetStateSection(section, state) {
        const inputs = CursorConfigApp.#getStateInputs(section);
        if (!inputs || !state) return;
        const { image: img, hotspotX: xS, hotspotY: yS, rotation: rS, width: wS, height: hS, enabled: en, previewImg: preview } = inputs;

        if (img) img.value = state.image;
        setOffsets(inputs, state);
        // A slider still bounded to the previous, smaller artwork would
        // silently clamp an imported or copied hotspot before the new load.
        if (xS) { xS.max = CURSOR_SOURCE_HOTSPOT_MAX; xS.value = state.hotspotX; }
        if (yS) { yS.max = CURSOR_SOURCE_HOTSPOT_MAX; yS.value = state.hotspotY; }
        if (rS) rS.value = state.rotation || 0;
        if (wS) wS.value = state.width || '';
        if (hS) hS.value = state.height || '';
        if (en) {
            en.checked = state.enabled;
            en.dispatchEvent(new Event('change'));
        }
        if (preview) {
            if (state.image) preview.src = state.image;
            else preview.removeAttribute?.('src');
            preview.style.display = state.image ? 'block' : 'none';
            preview.style.width = '';
            preview.style.height = '';
        }
        inputs.ratioBtn?.setAttribute('aria-pressed', 'false');
        inputs.ratioBtn?.classList.remove('locked');
        CursorConfigApp.#updateStatePreview(section);
    }

    static #setActiveNamePreset(previewContainer, presetName) {
        previewContainer?.querySelectorAll('.ttb-name-preset').forEach(button => {
            const selected = button.dataset.preset === presetName;
            button.classList.toggle('active', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
    }

    static #positionNameLabel(defaultSection, positionName, offsetX, offsetY) {
        const previewWrapper = defaultSection?.querySelector('.ttb-preview-wrapper');
        const dragLabel = defaultSection?.querySelector('.ttb-name-drag-label');
        const previewImg = defaultSection?.querySelector('.ttb-preview-img');
        if (!previewWrapper || !dragLabel) return;

        const imgW = previewWrapper.offsetWidth || previewImg?.offsetWidth || 64;
        const imgH = previewWrapper.offsetHeight || previewImg?.offsetHeight || 64;
        const anchor = positionName === "custom"
            ? { anchorX: 0.5, anchorY: 0 }
            : (NAME_POSITION_PRESETS[positionName] || { anchorX: 0.5, anchorY: 0 });
        const anchorX = (imgW / 2) + (offsetX * NAME_LABEL_OFFSET_SCALE);
        const anchorY = (imgH / 2) + (offsetY * NAME_LABEL_OFFSET_SCALE);
        const px = anchorX - (dragLabel.offsetWidth * anchor.anchorX);
        const py = anchorY - (dragLabel.offsetHeight * anchor.anchorY);
        dragLabel.style.left = `${px}px`;
        dragLabel.style.top = `${py}px`;
    }

    static #applyNamePreset(defaultSection, presetName) {
        const previewContainer = defaultSection?.querySelector('.ttb-preview-container');
        const hiddenX = previewContainer?.querySelector('input[name="nameOffsetX"]');
        const hiddenY = previewContainer?.querySelector('input[name="nameOffsetY"]');
        const hiddenPos = previewContainer?.querySelector('input[name="namePosition"]');
        const preset = NAME_POSITION_PRESETS[presetName];
        if (!previewContainer || !hiddenX || !hiddenY || !hiddenPos || !preset) return;

        hiddenPos.value = presetName;
        hiddenX.value = preset.offsetX;
        hiddenY.value = preset.offsetY;
        CursorConfigApp.#setActiveNamePreset(previewContainer, presetName);
        CursorConfigApp.#positionNameLabel(defaultSection, presetName, preset.offsetX, preset.offsetY);
    }

    static #onSelectCursorTab(event, target) {
        event.preventDefault();
        const tab = target.dataset.tab;
        const html = this.element;
        html.querySelectorAll('.ttb-tab-btn').forEach(button => {
            const selected = button.dataset.tab === tab;
            button.classList.toggle('active', selected);
            button.setAttribute('aria-pressed', String(selected));
        });
        html.querySelectorAll('.ttb-tab-content').forEach(content => {
            content.classList.toggle('active', content.dataset.tab === tab);
            // A hidden tab has zero-size art and labels during load/import.
            if (content.dataset.tab === tab) CursorConfigApp.#queueNameLabelPosition(content);
        });
    }

    static async #onResetProfile(event) {
        event.preventDefault();
        const targetUser = game.users.get(this.targetUserId) ?? game.user;
        const confirmed = await confirmCursorProfileAction({
            title: "Reset Cursor Profile",
            content: `<p>Replace the saved profile for <strong>${escapeHtml(targetUser.name)}</strong> with defaults now? Any unsaved edits will be lost.</p>`,
            fallback: `Reset the saved profile for ${targetUser.name} now and discard unsaved edits?`,
            yesLabel: "Reset saved profile"
        });
        if (!confirmed) return;

        try {
            const saved = await setUserCursorConfig(targetUser, getDefaultUserCursorConfig());
            if (targetUser.id === game.user.id) {
                await applyCursorStyles(saved.useCustomCursor);
                refreshSharedCursorImage();
            }
            ui.notifications.info(`Reset cursor profile for ${targetUser.name}.`);
            this.render({ force: true });
        } catch (err) {
            console.warn(`${MODULE_ID} | Failed to reset cursor profile for ${targetUser.name}:`, err);
            ui.notifications.error(`Could not reset cursor profile for ${targetUser.name}.`);
        }
    }

    static async #onCopyProfile(event) {
        event.preventDefault();
        const sourceUserId = this.element.querySelector('.ttb-copy-profile-select')?.value;
        const sourceUser = game.users.get(sourceUserId);
        const targetUser = game.users.get(this.targetUserId) ?? game.user;
        if (!sourceUser || !targetUser) return;
        if (sourceUser.id === targetUser.id) {
            ui.notifications.warn("Choose a different player to copy from.");
            return;
        }
        const confirmed = await confirmCursorProfileAction({
            title: "Copy Cursor Profile",
            content: `<p>Replace the saved profile for <strong>${escapeHtml(targetUser.name)}</strong> with the profile from <strong>${escapeHtml(sourceUser.name)}</strong> now? Any unsaved edits will be lost.</p>`,
            fallback: `Copy ${sourceUser.name}'s cursor profile to ${targetUser.name} now and discard unsaved edits?`,
            yesLabel: "Copy profile"
        });
        if (!confirmed) return;

        try {
            const sourceConfig = getUserCursorConfig(sourceUser);
            const saved = await setUserCursorConfig(targetUser, foundry.utils.deepClone(sourceConfig));
            if (targetUser.id === game.user.id) {
                await applyCursorStyles(saved.useCustomCursor);
                refreshSharedCursorImage();
            }
            ui.notifications.info(`Copied cursor profile from ${sourceUser.name} to ${targetUser.name}.`);
            this.render({ force: true });
        } catch (err) {
            console.warn(`${MODULE_ID} | Failed to copy cursor profile:`, err);
            ui.notifications.error("Could not copy that cursor profile.");
        }
    }

    static async #onBrowseCursorImage(event, target) {
        event.preventDefault();
        if (!game.user.can("FILES_BROWSE")) {
            ui.notifications.warn("File browsing requires permission. Enter the image path or ask your GM.");
            return;
        }
        const section = CursorConfigApp.#getStateSection(target);
        const stateKey = section?.dataset.tab;
        const imageInput = section?.querySelector(`input[name="states.${stateKey}.image"]`);
        const FilePickerImplementation = foundry.applications.apps.FilePicker?.implementation;
        if (typeof FilePickerImplementation !== "function") {
            ui.notifications.error("Foundry V14 FilePicker implementation is unavailable.");
            return;
        }

        const fp = new FilePickerImplementation({
            type: "image",
            current: imageInput?.value || "",
            callback: (path) => {
                debugLog("config", `FilePicker callback: selected path="${path}"`);
                CursorConfigApp.#updateStateImage(section, path);
                this._formDirty = true;
            }
        });
        // Foundry can leave focus on the page body after closing a nested picker.
        fp.addEventListener?.("close", () => {
            const doc = target.ownerDocument;
            if (target.isConnected && doc?.activeElement === doc?.body) {
                target.focus({ preventScroll: true });
            }
        }, { once: true });
        try {
            await fp.browse();
        } catch (error) {
            console.warn(`${MODULE_ID} | FilePicker browse failed:`, error);
            ui.notifications.error("Could not open the cursor image browser.");
        }
    }

    // An empty image path means native Foundry cursor. Reset image-only controls
    // so old size/rotation values do not hang around.
    static #applyStateImageReset(section, { image, hotspotX, hotspotY }) {
        const inputs = CursorConfigApp.#getStateInputs(section);
        if (!inputs) return;
        CursorConfigApp.#updateStateImage(section, image);
        const { hotspotX: xSlider, hotspotY: ySlider, rotation: rotSlider, width: wInput, height: hInput } = inputs;
        if (xSlider) xSlider.value = hotspotX;
        if (ySlider) ySlider.value = hotspotY;
        if (rotSlider) rotSlider.value = 0;
        if (wInput) wInput.value = '';
        if (hInput) hInput.value = '';
        CursorConfigApp.#updateStatePreview(section);
    }

    static #onClearCursorImage(event, target) {
        event.preventDefault();
        const section = CursorConfigApp.#getStateSection(target);
        CursorConfigApp.#applyStateImageReset(section, { image: "", hotspotX: 0, hotspotY: 0 });
        this._formDirty = true;
    }

    static #onCopyState(event, target) {
        event.preventDefault();
        const section = CursorConfigApp.#getStateSection(target);
        const key = section.querySelector('.ttb-state-source').value;
        if (!CURSOR_STATE_KEYS.includes(key) || section.dataset.tab === key) return;
        const profile = profileFromForm(new foundry.applications.ux.FormDataExtended(this.element).object);
        CursorConfigApp.#resetStateSection(section, { ...profile.cursorStates[key], enabled: true });
        this._formDirty = true;
        ui.notifications.info("Copied " + CURSOR_STATE_DETAILS[key].tabLabel + " into " + CURSOR_STATE_DETAILS[section.dataset.tab].tabLabel + ". Save to apply.");
    }

    static #onResetState(event, target) {
        event.preventDefault();
        const section = CursorConfigApp.#getStateSection(target);
        CursorConfigApp.#resetStateSection(section, getDefaultUserCursorConfig().cursorStates[section.dataset.tab]);
        this._formDirty = true;
        ui.notifications.info("Reset this cursor state. Save to apply.");
    }

    static #onExportProfile(event) {
        event.preventDefault();
        if (!this.element.reportValidity()) return;
        try {
            const profile = profileFromForm(new foundry.applications.ux.FormDataExtended(this.element).object);
            const json = JSON.stringify(validatePortableProfile(profile), null, 2);
            foundry.utils.saveDataToFile(json, "application/json", "show-of-hands-cursors.json");
        } catch (error) {
            ui.notifications.error(escapeHtml(error.message));
        }
    }

    static #onImportProfile(event) {
        event.preventDefault();
        this.element.querySelector('.ttb-import-file').click();
    }

    async #loadProfile(input) {
        const file = input.files[0];
        if (!file) return;
        input.value = "";
        const userId = this.targetUserId;
        const current = () => input.isConnected && userId === this.targetUserId && this.element?.contains(input);
        try {
            const profile = await readProfileFile(file);
            if (!current()) return;
            const name = game.users.get(userId)?.name ?? "this user";
            const question = "Replace the draft for " + name + "? This discards unsaved edits. Review the imported cursor settings before saving.";
            const ok = await confirmCursorProfileAction({
                title: "Import Cursor Profile", content: "<p>" + escapeHtml(question) + "</p>",
                fallback: question, yesLabel: "Load Draft"
            });
            if (!ok || !current()) return;
            this.#applyDraft(profile);
            ui.notifications.info("Loaded cursor settings. Check the image paths, then Save to apply.");
        } catch (error) {
            if (current()) ui.notifications.error(escapeHtml(error.message));
        }
    }

    static #onResetAll(event) {
        event.preventDefault();
        this.#applyDraft(getDefaultUserCursorConfig());
        ui.notifications.info("Reset all cursor profile fields to defaults. Save to apply.");
    }

    #applyDraft(profileDefaults) {
        const defaults = profileDefaults.cursorStates;
        CURSOR_STATE_KEYS.forEach(key => {
            const section = this.element.querySelector(`.ttb-tab-content[data-tab="${key}"]`);
            CursorConfigApp.#resetStateSection(section, defaults[key]);
        });

        const customCursorToggle = this.element.querySelector('input[name="useCustomCursor"]');
        if (customCursorToggle) customCursorToggle.checked = profileDefaults.useCustomCursor;

        const defaultSection = this.element.querySelector('.ttb-tab-content[data-tab="default"]');
        const previewContainer = defaultSection?.querySelector('.ttb-preview-container');
        const hiddenX = previewContainer?.querySelector('input[name="nameOffsetX"]');
        const hiddenY = previewContainer?.querySelector('input[name="nameOffsetY"]');
        const hiddenPos = previewContainer?.querySelector('input[name="namePosition"]');
        if (hiddenX) hiddenX.value = profileDefaults.nameOffset.x;
        if (hiddenY) hiddenY.value = profileDefaults.nameOffset.y;
        if (hiddenPos) hiddenPos.value = profileDefaults.namePosition;
        CursorConfigApp.#setActiveNamePreset(previewContainer, profileDefaults.namePosition);
        CursorConfigApp.#positionNameLabel(
            defaultSection,
            profileDefaults.namePosition,
            profileDefaults.nameOffset.x,
            profileDefaults.nameOffset.y
        );

        this._formDirty = true;
    }

    static #onSetNamePreset(event, target) {
        event.preventDefault();
        const defaultSection = target.closest('.ttb-tab-content[data-tab="default"]');
        CursorConfigApp.#applyNamePreset(defaultSection, target.dataset.preset);
        this._formDirty = true;
    }

    _onRender(context, options) {
        super._onRender(context, options);
        // V14 detach/attach renders move the existing Application element
        // without replacing its Handlebars content. Its listeners and dirty
        // form state therefore remain valid and must not be reset or rebound.
        const windowOptions = options?.window;
        const isMovingWindow = !!(windowOptions?.detach || windowOptions?.attach)
            || Object.prototype.hasOwnProperty.call(windowOptions ?? {}, "detached");
        if (isMovingWindow) return;

        const html = this.element;
        this._formDirty = false;

        const userSelect = html.querySelector('.ttb-user-select');
        if (userSelect) {
            userSelect.addEventListener('change', async (e) => {
                e.preventDefault();
                const currentUserId = this.targetUserId;
                const nextUserId = userSelect.value || game.user.id;
                if (nextUserId === currentUserId) return;
                const nextUser = game.users.get(nextUserId);
                if (!nextUser) {
                    userSelect.value = currentUserId;
                    return;
                }
                if (this._targetSwitchPending) {
                    userSelect.value = currentUserId;
                    return;
                }

                userSelect.value = currentUserId;
                if (this._formDirty) {
                    const currentUser = game.users.get(currentUserId) ?? game.user;

                    this._targetSwitchPending = true;
                    userSelect.disabled = true;
                    let confirmed = false;
                    try {
                        confirmed = await confirmCursorProfileAction({
                            title: "Discard Unsaved Cursor Changes?",
                            content: `<p>Discard unsaved changes for <strong>${escapeHtml(currentUser.name)}</strong> and switch to <strong>${escapeHtml(nextUser.name)}</strong>?</p>`,
                            fallback: `Discard unsaved changes for ${currentUser.name} and switch to ${nextUser.name}?`,
                            yesLabel: "Discard & Switch",
                            noLabel: "Keep Editing"
                        });
                    } finally {
                        this._targetSwitchPending = false;
                        userSelect.disabled = false;
                    }
                    if (!confirmed) return;
                }

                this._formDirty = false;
                this.targetUserId = nextUserId;
                this.render({ force: true });
            });
        }

        this._markDirtyAbortController?.abort();
        const AbortControllerClass = html.ownerDocument?.defaultView?.AbortController ?? globalThis.AbortController;
        this._markDirtyAbortController = typeof AbortControllerClass === "function"
            ? new AbortControllerClass()
            : null;
        const markDirty = (event) => {
            const target = event.target;
            if (!target?.name || target === userSelect) return;
            this._formDirty = true;
        };
        const listenerOptions = this._markDirtyAbortController
            ? { signal: this._markDirtyAbortController.signal }
            : undefined;
        html.addEventListener('input', markDirty, listenerOptions);
        html.querySelector('.ttb-import-file')?.addEventListener('change', event => this.#loadProfile(event.target), listenerOptions);
        html.addEventListener('change', markDirty, listenerOptions);
        html.addEventListener('keydown', event => {
            if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            void this.close();
        }, listenerOptions);

        this.#setupStateControls(html);
        this.#setupNameLabelDrag(html);
    }

    // Attach the controls for each cursor-state tab.
    #setupStateControls(html) {
        CURSOR_STATE_KEYS.forEach(stateKey => {
            const section = html.querySelector(`.ttb-tab-content[data-tab="${stateKey}"]`);
            const inputs = CursorConfigApp.#getStateInputs(section);
            if (!inputs) return;

            const { image: imageInput, previewImg, hotspotX: xSlider, hotspotY: ySlider, rotation: rotSlider, enabled: enableCheckbox, width: wInput, height: hInput, ratioBtn } = inputs;

            // Per-tab only; saved profiles store the resulting width/height.
            const ratioLocked = () => ratioBtn?.getAttribute('aria-pressed') === 'true';
            let lockedRatio = 1; // width / height

            const updatePreview = () => CursorConfigApp.#updateStatePreview(section);

            // Toggle aspect-ratio locking for this tab.
            if (ratioBtn) {
                ratioBtn.setAttribute('aria-pressed', 'false');
                ratioBtn.addEventListener('click', (e) => {
                    e.preventDefault();
                    const lock = !ratioLocked();
                    ratioBtn.classList.toggle('locked', lock);
                    ratioBtn.setAttribute('aria-pressed', String(lock));
                    if (lock) {
                        // If fields are blank, use the image's natural ratio.
                        lockedRatio = getCursorAspectRatio({
                            width: wInput?.value,
                            height: hInput?.value,
                            naturalWidth: previewImg?.naturalWidth,
                            naturalHeight: previewImg?.naturalHeight
                        });
                    }
                });
            }

            // Width drives height while the ratio is locked.
            if (wInput) {
                wInput.addEventListener('input', () => {
                    if (ratioLocked() && hInput) {
                        const w = parseInt(wInput.value);
                        if (Number.isFinite(w)) {
                            const dimensions = computeRatioLockedDimensions({
                                driver: "width",
                                value: w,
                                ratio: lockedRatio
                            });
                            wInput.value = dimensions.width;
                            hInput.value = dimensions.height;
                        }
                    }
                    updatePreview();
                });
            }

            // Height drives width while the ratio is locked.
            if (hInput) {
                hInput.addEventListener('input', () => {
                    if (ratioLocked() && wInput) {
                        const h = parseInt(hInput.value);
                        if (Number.isFinite(h)) {
                            const dimensions = computeRatioLockedDimensions({
                                driver: "height",
                                value: h,
                                ratio: lockedRatio
                            });
                            wInput.value = dimensions.width;
                            hInput.value = dimensions.height;
                        }
                    }
                    updatePreview();
                });
            }

            if (imageInput) {
                imageInput.addEventListener('change', () => CursorConfigApp.#updateStateImage(section, imageInput.value));
            }
            const trial = section.querySelector('.ttb-try-cursor');
            trial?.addEventListener('pointerenter', () => CursorConfigApp.#tryCursor(section));
            trial?.addEventListener('click', event => {
                const mark = trial.querySelector('.ttb-test-mark');
                const rect = trial.getBoundingClientRect();
                mark.style.left = (event.clientX - rect.left) / rect.width * 100 + '%';
                mark.style.top = (event.clientY - rect.top) / rect.height * 100 + '%';
                mark.hidden = false;
            });
            this.#setupClickPoint(section, inputs);
            if (previewImg) {
                previewImg.addEventListener('load', () => {
                    if (ratioLocked()) {
                        lockedRatio = getCursorAspectRatio({
                            width: wInput?.value,
                            height: hInput?.value,
                            naturalWidth: previewImg.naturalWidth,
                            naturalHeight: previewImg.naturalHeight
                        });
                    }
                    updatePreview();
                });
                previewImg.addEventListener('error', updatePreview);
            }
            // Moving one source slider must leave the other axis alone.
            for (const [slider, offset] of [[xSlider, inputs.hotspotOffsetX], [ySlider, inputs.hotspotOffsetY]]) slider?.addEventListener('input', () => {
                if (offset) offset.value = 0;
                updatePreview();
            });
            if (rotSlider) rotSlider.addEventListener('input', updatePreview);

            // Disabled states keep their saved values but hide the edit fields.
            if (enableCheckbox) {
                const fields = section.querySelector('.ttb-state-fields');
                const toggle = () => {
                    if (fields) fields.style.display = enableCheckbox.checked ? 'block' : 'none';
                };
                enableCheckbox.addEventListener('change', toggle);
                toggle();
            }

            updatePreview();
        });
    }

    // Hook up the draggable label in the Default tab preview.
    #setupNameLabelDrag(html) {
        const defaultSection = html.querySelector('.ttb-tab-content[data-tab="default"]');
        const dragLabel = defaultSection?.querySelector('.ttb-name-drag-label');
        if (!defaultSection || !dragLabel) return;

        const previewContainer = defaultSection.querySelector('.ttb-preview-container');
        const hiddenX = previewContainer.querySelector('input[name="nameOffsetX"]');
        const hiddenY = previewContainer.querySelector('input[name="nameOffsetY"]');
        const hiddenPos = previewContainer.querySelector('input[name="namePosition"]');
        const previewImg = defaultSection.querySelector('.ttb-preview-img');

        // Start from the saved preset/offset.
        CursorConfigApp.#setActiveNamePreset(previewContainer, hiddenPos.value);
        requestAnimationFrame(() => {
            CursorConfigApp.#positionNameLabel(defaultSection, hiddenPos.value, parseFloat(hiddenX.value), parseFloat(hiddenY.value));
        });

        // Store label movement as image-center offsets, the same space used by
        // the overlay.
        const commitLabelPosition = (newX, newY) => {
            dragLabel.style.left = `${newX}px`;
            dragLabel.style.top = `${newY}px`;
            const previewWrapper = defaultSection.querySelector('.ttb-preview-wrapper');
            const imgW = previewWrapper?.offsetWidth || previewImg?.offsetWidth || 64;
            const imgH = previewWrapper?.offsetHeight || previewImg?.offsetHeight || 64;
            const offsetX = ((newX + dragLabel.offsetWidth / 2) - imgW / 2) / NAME_LABEL_OFFSET_SCALE;
            const offsetY = (newY - imgH / 2) / NAME_LABEL_OFFSET_SCALE;
            hiddenX.value = Math.round(offsetX * 100) / 100;
            hiddenY.value = Math.round(offsetY * 100) / 100;
            hiddenPos.value = "custom";
            CursorConfigApp.#setActiveNamePreset(previewContainer, "custom");
            this._formDirty = true;
        };

        // Mouse drag path.
        let dragging = false;
        let dragStartX = 0, dragStartY = 0, labelStartX = 0, labelStartY = 0;

        dragLabel.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this._cleanupDragListeners();
            dragging = true;
            dragStartX = e.clientX;
            dragStartY = e.clientY;
            labelStartX = dragLabel.offsetLeft;
            labelStartY = dragLabel.offsetTop;

            const listenerDocument = dragLabel.ownerDocument ?? this.element?.ownerDocument ?? document;
            this._dragListenerDocument = listenerDocument;
            this._boundDocMouseMove = (moveEvent) => {
                if (!dragging) return;
                const dx = moveEvent.clientX - dragStartX;
                const dy = moveEvent.clientY - dragStartY;
                commitLabelPosition(labelStartX + dx, labelStartY + dy);
            };
            this._boundDocMouseUp = () => {
                dragging = false;
                this._cleanupDragListeners();
            };

            listenerDocument.addEventListener('mousemove', this._boundDocMouseMove);
            listenerDocument.addEventListener('mouseup', this._boundDocMouseUp, { once: true });
        });

        // Arrow keys nudge by 1px; Shift bumps that to 10px.
        dragLabel.addEventListener('keydown', (e) => {
            const step = e.shiftKey ? 10 : 1;
            let dx = 0, dy = 0;
            switch (e.key) {
                case 'ArrowLeft': dx = -step; break;
                case 'ArrowRight': dx = step; break;
                case 'ArrowUp': dy = -step; break;
                case 'ArrowDown': dy = step; break;
                default: return;
            }
            e.preventDefault();
            commitLabelPosition(dragLabel.offsetLeft + dx, dragLabel.offsetTop + dy);
        });

        // Image size changes move the coordinate space; re-place the label next frame.
        const reposOnChange = () => {
            requestAnimationFrame(() => {
                CursorConfigApp.#positionNameLabel(defaultSection, hiddenPos.value, parseFloat(hiddenX.value), parseFloat(hiddenY.value));
            });
        };
        const wInput = defaultSection.querySelector('input[name="states.default.width"]');
        const hInput = defaultSection.querySelector('input[name="states.default.height"]');
        const rotInput = defaultSection.querySelector('input[name="states.default.rotation"]');
        if (wInput) wInput.addEventListener('input', reposOnChange);
        if (hInput) hInput.addEventListener('input', reposOnChange);
        if (rotInput) rotInput.addEventListener('input', reposOnChange);
        if (previewImg) previewImg.addEventListener('load', reposOnChange);
    }

    _cleanupDragListeners() {
        const listenerDocument = this._dragListenerDocument ?? document;
        if (this._boundDocMouseMove) {
            listenerDocument.removeEventListener('mousemove', this._boundDocMouseMove);
            this._boundDocMouseMove = null;
        }
        if (this._boundDocMouseUp) {
            listenerDocument.removeEventListener('mouseup', this._boundDocMouseUp);
            this._boundDocMouseUp = null;
        }
        this._dragListenerDocument = null;
    }

    _onAttach(...args) {
        this._cleanupDragListeners();
        return super._onAttach?.(...args);
    }

    _onDetach(...args) {
        this._cleanupDragListeners();
        return super._onDetach?.(...args);
    }

    async close(options = {}) {
        if (this._formDirty && !options.submitted) {
            if (this._confirmingClose || this._targetSwitchPending) return this;
            this._confirmingClose = true;
            try {
                const discard = await confirmCursorProfileAction({
                    title: "Discard Unsaved Cursor Changes?",
                    content: "<p>Close the cursor editor and discard your unsaved changes?</p>",
                    fallback: "Close the cursor editor and discard your unsaved changes?",
                    yesLabel: "Discard & Close", noLabel: "Keep Editing"
                });
                if (!discard) return this;
            } finally {
                this._confirmingClose = false;
            }
        }
        return super.close(options);
    }

    _onClose(options) {
        this._cleanupDragListeners();
        this._markDirtyAbortController?.abort();
        this._markDirtyAbortController = null;
        super._onClose(options);
    }

    static async #onSubmit(event, form, formData) {
        const data = formData?.object ?? new foundry.applications.ux.FormDataExtended(form).object;
        const targetUserId = game.user.isGM ? (data.targetUserId || game.user.id) : game.user.id;
        const targetUser = game.users.get(targetUserId);
        if (!targetUser) {
            ui.notifications.error("Could not find that player to save cursor settings.");
            return;
        }
        let saved;
        try {
            saved = await setUserCursorConfig(targetUser, profileFromForm(data));
        } catch (e) {
            console.warn(`${MODULE_ID} | Failed to save cursor configuration for ${targetUser.name}:`, e);
            ui.notifications.error(`Could not save cursor configuration for ${targetUser.name}.`);
            return;
        }
        debugLog("config", `onSubmit: saved cursor config for ${targetUser.name}:`, summarizeCursorConfigForLog(saved));

        if (targetUser.id === game.user.id) {
            await applyCursorStyles(saved.useCustomCursor);
            refreshSharedCursorImage();
        }

        ui.notifications.info(`Cursor configuration saved for ${targetUser.name}!`);
        await this.close({ submitted: true });
    }
}
