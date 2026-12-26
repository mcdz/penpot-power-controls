// ==UserScript==
// @name         Penpot Canvas UX (Figma-Style Scroll & Auto-Sidebars)
// @namespace    https://github.com/mcdz/penpot-power-controls
// @version      1.0.0
// @description  Native canvas scroll-to-zoom, Ctrl+Scroll vertical pan, Ctrl+Shift+Scroll horizontal pan, hide left sidebar, and auto-expand right sidebar only when something is selected.
// @match        https://design.penpot.app/*
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = 'penpot_canvas_ux_prefs_v1';
  const DEFAULTS = {
    figmaScroll: true,
    hideLeftSidebar: false,
    autoRightSidebar: false,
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

  // Inject minimal CSS for clean sidebar hiding
  const style = document.createElement('style');
  style.textContent = `
    body.ppc-hide-left [class*="left_sidebar"],
    body.ppc-hide-left [class*="left-sidebar"],
    body.ppc-hide-left aside[class*="left"] {
      display: none !important;
    }

    body.ppc-auto-right-hide [class*="right_sidebar"],
    body.ppc-auto-right-hide [class*="right-sidebar"],
    body.ppc-auto-right-hide aside[class*="right"] {
      display: none !important;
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
      width: 240px;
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

    .ppc-ux-hint {
      font-size: 10.5px;
      color: #a1a1aa;
      line-height: 1.4;
      border-top: 1px solid #27272a;
      padding-top: 8px;
    }
  `;
  document.head.appendChild(style);

  function applyClasses() {
    document.body.classList.toggle('ppc-hide-left', !!prefs.hideLeftSidebar);
    const shouldHideRight = !!prefs.autoRightSidebar && !hasSelection;
    document.body.classList.toggle('ppc-auto-right-hide', shouldHideRight);
  }

  // Detect whether something is selected on the Penpot canvas
  function detectSelection() {
    const rightSidebar =
      document.querySelector('[class*="right_sidebar"]') ||
      document.querySelector('[class*="right-sidebar"]') ||
      document.querySelector('aside[class*="right"]');
    if (!rightSidebar) return;

    const text = (rightSidebar.innerText || '').trim();
    // When nothing is selected, Penpot's right sidebar shows Canvas background / Page options,
    // not Position/Size/Align/Layout controls.
    const nextHasSelection =
      /\b(Position|Alignment|Flex layout|Grid layout|Constraints|Shadow|Blur|Stroke|Export)\b/i.test(text) ||
      !!rightSidebar.querySelector('[class*="element-options"], [class*="selected"]');

    if (nextHasSelection !== hasSelection) {
      hasSelection = nextHasSelection;
      applyClasses();
    }
  }

  // Watch DOM updates gently for selection changes
  let checkTimer = null;
  const observer = new MutationObserver(() => {
    if (!prefs.autoRightSidebar) return;
    if (checkTimer) return;
    checkTimer = setTimeout(() => {
      checkTimer = null;
      detectSelection();
    }, 120);
  });

  function startObserver() {
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
      applyClasses();
      detectSelection();
    } else {
      requestAnimationFrame(startObserver);
    }
  }
  startObserver();

  // Figma-style Scroll Remapper directly on the main Penpot canvas
  function isCanvasTarget(target) {
    if (!(target instanceof Element)) return false;
    // Never hijack scrolling inside sidebars, inputs, menus, modals, or plugin iframes
    if (
      target.closest(
        'aside, [class*="sidebar"], [class*="modal"], [class*="menu"], [class*="dropdown"], [class*="plugin"], iframe, input, textarea, select'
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
      if (!e.isTrusted) return; // avoid recursion on our own synthetic events
      if (!isCanvasTarget(e.target)) return;

      e.preventDefault();
      e.stopPropagation();

      let opts;
      if (e.ctrlKey && e.shiftKey) {
        // Ctrl + Shift + Scroll => Pan Left/Right
        opts = {
          deltaX: e.deltaY || e.deltaX,
          deltaY: 0,
          ctrlKey: false,
          shiftKey: false,
        };
      } else if (e.ctrlKey) {
        // Ctrl + Scroll => Pan Up/Down
        opts = {
          deltaX: 0,
          deltaY: e.deltaY,
          ctrlKey: false,
          shiftKey: false,
        };
      } else if (e.shiftKey) {
        // Shift + Scroll => Pan Left/Right
        opts = {
          deltaX: e.deltaY || e.deltaX,
          deltaY: 0,
          ctrlKey: false,
          shiftKey: false,
        };
      } else {
        // Plain Scroll => Zoom In/Out (Penpot zooms on ctrlKey: true)
        opts = {
          deltaX: e.deltaX,
          deltaY: e.deltaY,
          ctrlKey: true,
          shiftKey: false,
        };
      }

      const synthetic = new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        clientX: e.clientX,
        clientY: e.clientY,
        screenX: e.screenX,
        screenY: e.screenY,
        deltaMode: e.deltaMode,
        ...opts,
      });

      e.target.dispatchEvent(synthetic);
    },
    { capture: true, passive: false }
  );

  // Keyboard shortcuts: Alt+L toggles left sidebar, Alt+R toggles auto right sidebar
  window.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      prefs.hideLeftSidebar = !prefs.hideLeftSidebar;
      savePrefs();
      applyClasses();
      syncUI();
    } else if (e.altKey && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      prefs.autoRightSidebar = !prefs.autoRightSidebar;
      savePrefs();
      detectSelection();
      applyClasses();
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
    <div class="ppc-ux-title">Penpot Canvas UX</div>
    <label class="ppc-ux-row">
      <span>Figma Scroll on Canvas</span>
      <input type="checkbox" id="ppc-ux-scroll" />
    </label>
    <label class="ppc-ux-row">
      <span>Hide Left Sidebar (Alt+L)</span>
      <input type="checkbox" id="ppc-ux-left" />
    </label>
    <label class="ppc-ux-row">
      <span>Auto Right Sidebar (Alt+R)</span>
      <input type="checkbox" id="ppc-ux-right" />
    </label>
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
    const l = menu.querySelector('#ppc-ux-left');
    const r = menu.querySelector('#ppc-ux-right');
    if (s) s.checked = !!prefs.figmaScroll;
    if (l) l.checked = !!prefs.hideLeftSidebar;
    if (r) r.checked = !!prefs.autoRightSidebar;
  }

  function mountUI() {
    if (!document.body) return requestAnimationFrame(mountUI);
    document.body.appendChild(fab);
    document.body.appendChild(menu);
    syncUI();

    menu.querySelector('#ppc-ux-scroll').onchange = (e) => {
      prefs.figmaScroll = e.target.checked;
      savePrefs();
    };
    menu.querySelector('#ppc-ux-left').onchange = (e) => {
      prefs.hideLeftSidebar = e.target.checked;
      savePrefs();
      applyClasses();
    };
    menu.querySelector('#ppc-ux-right').onchange = (e) => {
      prefs.autoRightSidebar = e.target.checked;
      savePrefs();
      detectSelection();
      applyClasses();
    };
  }
  mountUI();
})();
