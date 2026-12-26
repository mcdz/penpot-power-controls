// ==UserScript==
// @name         Penpot Canvas UX (Figma-Style Scroll & Auto-Sidebars)
// @namespace    https://github.com/mcdz/penpot-power-controls
// @version      1.3.0
// @description  Native canvas scroll-to-zoom, Ctrl+Scroll vertical pan, Ctrl+Shift+Scroll horizontal pan, right-click drag to pan, hide left sidebar, hide bottom color/typography bar, auto-expand right sidebar on selection, and toggleable Figma-inspired Sleek Minimal theme.
// @updateURL    https://mcdz.github.io/penpot-power-controls/penpot-canvas-ux.user.js
// @downloadURL  https://mcdz.github.io/penpot-power-controls/penpot-canvas-ux.user.js
// @match        https://design.penpot.app/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'penpot_canvas_ux_prefs_v1';
  const DEFAULTS = {
    figmaScroll: true,
    rightDragPan: false,
    hideLeftSidebar: false,
    autoRightSidebar: false,
    hidePaletteBar: false,
    sleekTheme: false,
  };

  function loadPrefs() {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
    } catch {
      return { ...DEFAULTS };
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  let prefs = loadPrefs();
  let menuOpen = false;
  let hasSelection = false;

  // Helpers to reliably find Penpot sidebars & palette bar across hashed CSS module names
  function findLeftSidebar() {
    return (
      document.querySelector('[data-testid="left-sidebar"]') ||
      document.querySelector('[class*="left_sidebar"]') ||
      document.querySelector('[class*="left-sidebar"]') ||
      document.querySelector('aside[class*="left"]') ||
      [...document.querySelectorAll('aside')].find((el) => {
        const r = el.getBoundingClientRect();
        return r.left < 60 && r.width > 120 && r.height > 200;
      }) ||
      null
    );
  }

  function findRightSidebar() {
    return (
      document.querySelector('[data-testid="right-sidebar"]') ||
      document.querySelector('[class*="right_sidebar"]') ||
      document.querySelector('[class*="right-sidebar"]') ||
      document.querySelector('[class*="settings_bar"]') ||
      document.querySelector('[class*="settings-bar"]') ||
      document.querySelector('aside[class*="right"]') ||
      [...document.querySelectorAll('aside')].find((el) => {
        const r = el.getBoundingClientRect();
        return r.right > window.innerWidth - 60 && r.width > 180 && r.height > 200;
      }) ||
      null
    );
  }

  function findPaletteBars() {
    const matched = new Set();
    const direct = document.querySelectorAll(
      '[data-testid="color-palette"], [data-testid="typography-palette"], [class*="colorpalette"], [class*="color-palette"], [class*="palette_container"], [class*="palette-container"], [class*="palette_wrapper"], [class*="palette-wrapper"], [class*="text_palette"], [class*="text-palette"], [class*="typo_palette"], [class*="typo-palette"]'
    );
    for (const el of direct) {
      if (el.closest('aside, [class*="sidebar"], [class*="modal"]')) continue;
      // Walk up slightly if wrapped in a slim bottom bar container (height <= 96px)
      let target = el;
      let parent = el.parentElement;
      while (
        parent &&
        parent !== document.body &&
        !parent.closest('aside, [class*="sidebar"]') &&
        parent.getBoundingClientRect().height > 0 &&
        parent.getBoundingClientRect().height <= 110 &&
        parent.getBoundingClientRect().bottom >= window.innerHeight - 10
      ) {
        target = parent;
        parent = parent.parentElement;
      }
      matched.add(target);
    }

    // Fallback: locate the bottom-docked bar containing color/typography palette toggles
    if (matched.size === 0) {
      const bottomBars = [...document.querySelectorAll('div, section, footer')].filter((el) => {
        if (el.closest('aside, [class*="sidebar"], [class*="modal"], #ppc-ux-menu')) return false;
        const r = el.getBoundingClientRect();
        if (r.height < 28 || r.height > 100 || r.width < 200) return false;
        if (r.bottom < window.innerHeight - 10) return false;
        const t = (el.textContent || '').toLowerCase();
        return t.includes('color') && t.includes('typograph');
      });
      if (bottomBars.length) {
        // Pick the smallest container enclosing both
        bottomBars.sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
        matched.add(bottomBars[0]);
      }
    }

    return [...matched];
  }

  // Inject minimal UI styling for the floating UX menu
  const style = document.createElement('style');
  style.textContent = `
    .ppc-hidden {
      display: none !important;
    }

    /* ===== Figma-Inspired Sleek Minimal Theme ===== */
    body.ppc-sleek {
      --ppc-bg: #1e1e1e;
      --ppc-surface: #2c2c2c;
      --ppc-border: rgba(255, 255, 255, 0.08);
      --ppc-text: #e5e5e5;
      --ppc-muted: #9b9b9b;
      --ppc-accent: #0d99ff;
      font-size: 11px !important;
      letter-spacing: -0.005em;
    }

    body.ppc-sleek aside,
    body.ppc-sleek [class*="left_sidebar"],
    body.ppc-sleek [class*="left-sidebar"],
    body.ppc-sleek [class*="right_sidebar"],
    body.ppc-sleek [class*="right-sidebar"],
    body.ppc-sleek [class*="settings_bar"],
    body.ppc-sleek [class*="settings-bar"] {
      background: var(--ppc-bg) !important;
      border-color: var(--ppc-border) !important;
      box-shadow: none !important;
    }

    body.ppc-sleek [class*="left_sidebar"],
    body.ppc-sleek [class*="left-sidebar"],
    body.ppc-sleek [class*="right_sidebar"],
    body.ppc-sleek [class*="right-sidebar"] {
      max-width: 248px !important;
    }

    body.ppc-sleek aside button,
    body.ppc-sleek aside input,
    body.ppc-sleek aside select,
    body.ppc-sleek [class*="sidebar"] button,
    body.ppc-sleek [class*="sidebar"] input {
      border-radius: 5px !important;
      min-height: 24px !important;
      font-size: 11px !important;
      box-shadow: none !important;
    }

    body.ppc-sleek aside input,
    body.ppc-sleek [class*="sidebar"] input {
      background: var(--ppc-surface) !important;
      border: 1px solid transparent !important;
      padding-top: 2px !important;
      padding-bottom: 2px !important;
    }

    body.ppc-sleek aside input:hover,
    body.ppc-sleek [class*="sidebar"] input:hover {
      border-color: var(--ppc-border) !important;
    }

    body.ppc-sleek aside input:focus,
    body.ppc-sleek [class*="sidebar"] input:focus {
      border-color: var(--ppc-accent) !important;
      outline: none !important;
    }

    body.ppc-sleek [class*="element-list"],
    body.ppc-sleek [class*="layer-row"],
    body.ppc-sleek [class*="element-list-body"] > div {
      min-height: 26px !important;
      padding-top: 2px !important;
      padding-bottom: 2px !important;
    }

    body.ppc-sleek [class*="section-title"],
    body.ppc-sleek [class*="element-set-title"] {
      font-size: 10.5px !important;
      font-weight: 600 !important;
      padding-top: 6px !important;
      padding-bottom: 4px !important;
      letter-spacing: 0.01em !important;
    }

    body.ppc-sleek [class*="toolbar"] {
      background: rgba(30, 30, 30, 0.92) !important;
      backdrop-filter: blur(10px) !important;
      border: 1px solid var(--ppc-border) !important;
      border-radius: 10px !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35) !important;
    }

    body.ppc-sleek ::-webkit-scrollbar {
      width: 6px !important;
      height: 6px !important;
    }
    body.ppc-sleek ::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.14) !important;
      border-radius: 999px !important;
    }
    body.ppc-sleek ::-webkit-scrollbar-track {
      background: transparent !important;
    }

    #ppc-ux-fab {
      position: fixed;
      bottom: 14px;
      left: 14px;
      z-index: 9999;
      background: #18181b;
      color: #f4f4f5;
      border: 1px solid #3f3f46;
      border-radius: 999px;
      padding: 6px 11px;
      font-family: Inter, system-ui, sans-serif;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
      opacity: 0.85;
      transition: opacity 0.15s ease, border-color 0.15s ease;
    }
    #ppc-ux-fab:hover {
      opacity: 1;
      border-color: #7c3aed;
    }

    #ppc-ux-menu {
      position: fixed;
      bottom: 48px;
      left: 14px;
      z-index: 9999;
      width: 260px;
      background: #18181b;
      color: #f4f4f5;
      border: 1px solid #3f3f46;
      border-radius: 12px;
      padding: 12px;
      font-family: Inter, system-ui, sans-serif;
      font-size: 12px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
      display: none;
      flex-direction: column;
      gap: 9px;
    }
    #ppc-ux-menu.open { display: flex; }

    .ppc-ux-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #a1a1aa;
    }

    .ppc-ux-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
    }

    .ppc-ux-status {
      font-size: 10px;
      color: #71717a;
    }

    .ppc-ux-hint {
      font-size: 10.5px;
      color: #a1a1aa;
      line-height: 1.4;
      border-top: 1px solid #27272a;
      padding-top: 8px;
    }
  `;
  document.head.appendChild(style);

  function applyVisibility() {
    document.body.classList.toggle('ppc-sleek', !!prefs.sleekTheme);

    const left = findLeftSidebar();
    if (left) {
      left.classList.toggle('ppc-hidden', !!prefs.hideLeftSidebar);
    }

    const right = findRightSidebar();
    if (right) {
      const shouldHideRight = !!prefs.autoRightSidebar && !hasSelection;
      right.classList.toggle('ppc-hidden', shouldHideRight);
    }

    const palettes = findPaletteBars();
    for (const bar of palettes) {
      bar.classList.toggle('ppc-hidden', !!prefs.hidePaletteBar);
    }

    const statusEl = menu.querySelector('#ppc-ux-status');
    if (statusEl) {
      statusEl.textContent = prefs.autoRightSidebar
        ? hasSelection
          ? 'Selection detected → right panel shown'
          : 'Nothing selected → right panel hidden'
        : 'Auto right panel: off';
    }
  }

  // Detect whether a real shape/frame is selected (not just Canvas background / Grid settings)
  function detectSelection() {
    const right = findRightSidebar();
    if (!right) return;

    // Temporarily inspect text content (innerText can be empty when display:none, so use textContent)
    const text = (right.textContent || '').replace(/\s+/g, ' ').trim();

    // When NOTHING is selected, Penpot shows "Canvas background" / "Show grid" without X/Y/W/H inputs
    const isCanvasOnly = /\bCanvas background\b/i.test(text);
    const hasElementControls =
      /\b(Flex layout|Grid layout|Constraints|Blend mode|Corner radius|Pass through|Opacity)\b/i.test(text) ||
      !!right.querySelector('[data-testid="x-input"], [data-testid="y-input"], [class*="measures"], [class*="element-options"]');

    const nextHasSelection = isCanvasOnly ? false : hasElementControls;

    if (nextHasSelection !== hasSelection) {
      hasSelection = nextHasSelection;
    }
    applyVisibility();
  }

  // Watch DOM updates gently for selection & palette mounting
  let checkTimer = null;
  const observer = new MutationObserver(() => {
    if (checkTimer) return;
    checkTimer = setTimeout(() => {
      checkTimer = null;
      if (prefs.autoRightSidebar) {
        detectSelection();
      } else {
        applyVisibility();
      }
    }, 100);
  });

  function startObserver() {
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
      detectSelection();
      applyVisibility();
    } else {
      requestAnimationFrame(startObserver);
    }
  }
  startObserver();

  // Figma-style Scroll Remapper directly on the main Penpot canvas
  function isCanvasTarget(target) {
    if (!(target instanceof Element)) return false;
    if (
      target.closest(
        'aside, [class*="sidebar"], [class*="modal"], [class*="menu"], [class*="dropdown"], [class*="plugin"], [class*="palette"], iframe, input, textarea, select'
      )
    ) {
      return false;
    }
    return !!target.closest('[class*="viewport"], main, svg');
  }

  window.addEventListener(
    'wheel',
    (e) => {
      if (!prefs.figmaScroll) return;
      if (!e.isTrusted) return;
      if (!isCanvasTarget(e.target)) return;

      e.preventDefault();
      e.stopPropagation();

      let opts;
      if (e.ctrlKey && e.shiftKey) {
        opts = { deltaX: e.deltaY || e.deltaX, deltaY: 0, ctrlKey: false, shiftKey: false };
      } else if (e.ctrlKey) {
        opts = { deltaX: 0, deltaY: e.deltaY, ctrlKey: false, shiftKey: false };
      } else if (e.shiftKey) {
        opts = { deltaX: e.deltaY || e.deltaX, deltaY: 0, ctrlKey: false, shiftKey: false };
      } else {
        opts = { deltaX: e.deltaX, deltaY: e.deltaY, ctrlKey: true, shiftKey: false };
      }

      e.target.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          clientX: e.clientX,
          clientY: e.clientY,
          screenX: e.screenX,
          screenY: e.screenY,
          deltaMode: e.deltaMode,
          ...opts,
        })
      );
    },
    { capture: true, passive: false }
  );

  // Right-click and drag to pan (synthesizes middle-button drag only after moving > 4px)
  let rPanActive = false;
  let rPanDragging = false;
  let rPanStartX = 0;
  let rPanStartY = 0;
  let rPanTarget = null;
  let rSuppressContext = false;

  function dispatchMiddleEvent(type, target, src) {
    target.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: src.clientX,
        clientY: src.clientY,
        screenX: src.screenX,
        screenY: src.screenY,
        button: 1,
        buttons: type === 'mouseup' ? 0 : 4,
      })
    );
  }

  window.addEventListener(
    'mousedown',
    (e) => {
      if (!prefs.rightDragPan || !e.isTrusted) return;
      if (e.button !== 2) return;
      if (!isCanvasTarget(e.target)) return;

      rPanActive = true;
      rPanDragging = false;
      rPanStartX = e.clientX;
      rPanStartY = e.clientY;
      rPanTarget = e.target;
    },
    { capture: true }
  );

  window.addEventListener(
    'mousemove',
    (e) => {
      if (!rPanActive || !e.isTrusted || !rPanTarget) return;
      const dist = Math.hypot(e.clientX - rPanStartX, e.clientY - rPanStartY);
      if (!rPanDragging && dist > 4) {
        rPanDragging = true;
        rSuppressContext = true;
        dispatchMiddleEvent('mousedown', rPanTarget, {
          clientX: rPanStartX,
          clientY: rPanStartY,
          screenX: e.screenX - (e.clientX - rPanStartX),
          screenY: e.screenY - (e.clientY - rPanStartY),
        });
      }
      if (rPanDragging) {
        e.preventDefault();
        e.stopPropagation();
        dispatchMiddleEvent('mousemove', rPanTarget, e);
      }
    },
    { capture: true, passive: false }
  );

  window.addEventListener(
    'mouseup',
    (e) => {
      if (!rPanActive || !e.isTrusted) return;
      if (e.button !== 2) return;
      if (rPanDragging && rPanTarget) {
        e.preventDefault();
        e.stopPropagation();
        dispatchMiddleEvent('mouseup', rPanTarget, e);
      }
      rPanActive = false;
      rPanDragging = false;
      rPanTarget = null;
    },
    { capture: true }
  );

  window.addEventListener(
    'contextmenu',
    (e) => {
      if (rSuppressContext) {
        e.preventDefault();
        e.stopPropagation();
        rSuppressContext = false;
      }
    },
    { capture: true }
  );

  // Keyboard shortcuts: Alt+L left sidebar, Alt+R auto right sidebar, Alt+C palette bar, Alt+T theme, Alt+P right-drag pan
  window.addEventListener('keydown', (e) => {
    if (!e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'l') {
      e.preventDefault();
      prefs.hideLeftSidebar = !prefs.hideLeftSidebar;
      savePrefs();
      applyVisibility();
      syncUI();
    } else if (key === 'r') {
      e.preventDefault();
      prefs.autoRightSidebar = !prefs.autoRightSidebar;
      savePrefs();
      detectSelection();
      applyVisibility();
      syncUI();
    } else if (key === 'c') {
      e.preventDefault();
      prefs.hidePaletteBar = !prefs.hidePaletteBar;
      savePrefs();
      applyVisibility();
      syncUI();
    } else if (key === 't') {
      e.preventDefault();
      prefs.sleekTheme = !prefs.sleekTheme;
      savePrefs();
      applyVisibility();
      syncUI();
    } else if (key === 'p') {
      e.preventDefault();
      prefs.rightDragPan = !prefs.rightDragPan;
      savePrefs();
      syncUI();
    }
  });

  // Floating mini UX control button
  const fab = document.createElement('button');
  fab.id = 'ppc-ux-fab';
  fab.textContent = 'UX';
  fab.title = 'Penpot Canvas UX Settings';

  const menu = document.createElement('div');
  menu.id = 'ppc-ux-menu';
  menu.innerHTML = `
    <div class="ppc-ux-title">Penpot Canvas UX v1.3</div>
    <label class="ppc-ux-row">
      <span>Figma Scroll on Canvas</span>
      <input type="checkbox" id="ppc-ux-scroll" />
    </label>
    <label class="ppc-ux-row">
      <span>Right-Click Drag Pan (Alt+P)</span>
      <input type="checkbox" id="ppc-ux-rpan" />
    </label>
    <label class="ppc-ux-row">
      <span>Sleek Minimal Theme (Alt+T)</span>
      <input type="checkbox" id="ppc-ux-sleek" />
    </label>
    <label class="ppc-ux-row">
      <span>Hide Left Sidebar (Alt+L)</span>
      <input type="checkbox" id="ppc-ux-left" />
    </label>
    <label class="ppc-ux-row">
      <span>Auto Right Sidebar (Alt+R)</span>
      <input type="checkbox" id="ppc-ux-right" />
    </label>
    <label class="ppc-ux-row">
      <span>Hide Color & Typo Bar (Alt+C)</span>
      <input type="checkbox" id="ppc-ux-palette" />
    </label>
    <div class="ppc-ux-status" id="ppc-ux-status"></div>
    <div class="ppc-ux-hint">
      <b>Scroll</b>: Zoom · <b>Ctrl+Scroll</b>: Up/Down<br />
      <b>Ctrl+Shift+Scroll</b>: Left/Right
    </div>
  `;

  fab.onclick = () => {
    menuOpen = !menuOpen;
    menu.classList.toggle('open', menuOpen);
  };

  function syncUI() {
    const s = menu.querySelector('#ppc-ux-scroll');
    const rp = menu.querySelector('#ppc-ux-rpan');
    const t = menu.querySelector('#ppc-ux-sleek');
    const l = menu.querySelector('#ppc-ux-left');
    const r = menu.querySelector('#ppc-ux-right');
    const p = menu.querySelector('#ppc-ux-palette');
    if (s) s.checked = !!prefs.figmaScroll;
    if (rp) rp.checked = !!prefs.rightDragPan;
    if (t) t.checked = !!prefs.sleekTheme;
    if (l) l.checked = !!prefs.hideLeftSidebar;
    if (r) r.checked = !!prefs.autoRightSidebar;
    if (p) p.checked = !!prefs.hidePaletteBar;
  }

  function mountUI() {
    if (!document.body) return requestAnimationFrame(mountUI);
    document.body.appendChild(fab);
    document.body.appendChild(menu);
    syncUI();
    applyVisibility();

    menu.querySelector('#ppc-ux-scroll').onchange = (e) => {
      prefs.figmaScroll = e.target.checked;
      savePrefs();
    };
    menu.querySelector('#ppc-ux-rpan').onchange = (e) => {
      prefs.rightDragPan = e.target.checked;
      savePrefs();
    };
    menu.querySelector('#ppc-ux-sleek').onchange = (e) => {
      prefs.sleekTheme = e.target.checked;
      savePrefs();
      applyVisibility();
    };
    menu.querySelector('#ppc-ux-left').onchange = (e) => {
      prefs.hideLeftSidebar = e.target.checked;
      savePrefs();
      applyVisibility();
    };
    menu.querySelector('#ppc-ux-right').onchange = (e) => {
      prefs.autoRightSidebar = e.target.checked;
      savePrefs();
      detectSelection();
      applyVisibility();
    };
    menu.querySelector('#ppc-ux-palette').onchange = (e) => {
      prefs.hidePaletteBar = e.target.checked;
      savePrefs();
      applyVisibility();
    };
  }
  mountUI();
})();
