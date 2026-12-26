// Penpot Power Controls — Plugin Sandbox
// Hosted at: https://mcdz.github.io/penpot-power-controls/

const UI_BASE_URL = 'https://mcdz.github.io/penpot-power-controls/index.html';

const DEFAULT_SETTINGS = {
  sensitivity: 0.14,
  panSpeed: 1.0,
  invertScroll: false,
  minZoom: 0.05,
  maxZoom: 32,
  nudgeSmall: 1,
  nudgeBig: 8,
  miniMode: true,
  iconTabs: true,
};

function loadSettings() {
  try {
    const raw = penpot.localStorage.getItem('ppc_settings');
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (_) {}
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(next) {
  try {
    penpot.localStorage.setItem('ppc_settings', JSON.stringify(next));
  } catch (_) {}
}

let settings = loadSettings();

const FULL_SIZE = { width: 320, height: 580 };
const MINI_SIZE = { width: 200, height: 200 };

penpot.ui.open(
  'Power Controls',
  `${UI_BASE_URL}?theme=${penpot.theme}`,
  settings.miniMode ? MINI_SIZE : FULL_SIZE
);

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getBoards() {
  const page = penpot.currentPage;
  if (!page) return [];
  return page.root.children
    .filter((s) => s.type === 'board')
    .sort((a, b) => (a.y === b.y ? a.x - b.x : a.y - b.y))
    .map((b) => ({
      id: b.id,
      name: b.name,
      w: Math.round(b.width),
      h: Math.round(b.height),
    }));
}

function getSelectionColors() {
  const sel = penpot.selection;
  if (!sel.length) return [];
  const seen = new Set();
  const colors = [];
  const info = penpot.shapesColors(sel);
  for (const entry of info) {
    if (entry.color) {
      const hex = entry.color.toUpperCase();
      if (!seen.has(hex)) {
        seen.add(hex);
        colors.push(hex);
      }
    }
  }
  return colors.slice(0, 24);
}

function sendSelection() {
  penpot.ui.sendMessage({
    type: 'selection',
    selectionCount: penpot.selection.length,
    colors: getSelectionColors(),
  });
}

function sendState() {
  penpot.ui.sendMessage({
    type: 'state',
    zoom: penpot.viewport.zoom,
    selectionCount: penpot.selection.length,
    colors: getSelectionColors(),
    pageName: penpot.currentPage ? penpot.currentPage.name : '',
    boards: getBoards(),
    settings,
    theme: penpot.theme,
  });
}

try {
  penpot.on('themechange', (theme) => {
    penpot.ui.sendMessage({ type: 'theme', theme });
  });
} catch (_) {}

try {
  penpot.on('selectionchange', () => {
    sendSelection();
  });
} catch (_) {}

try {
  penpot.on('pagechange', () => {
    sendState();
  });
} catch (_) {}

function applyGapSpacing(axis, gap) {
  const sel = [...penpot.selection];
  if (sel.length < 2) return;
  const g = Number(gap) || 0;
  if (axis === 'h') {
    sel.sort((a, b) => a.x - b.x);
    let cursorX = sel[0].x;
    for (let i = 0; i < sel.length; i++) {
      if (i > 0) sel[i].x = cursorX;
      cursorX = sel[i].x + sel[i].width + g;
    }
  } else {
    sel.sort((a, b) => a.y - b.y);
    let cursorY = sel[0].y;
    for (let i = 0; i < sel.length; i++) {
      if (i > 0) sel[i].y = cursorY;
      cursorY = sel[i].y + sel[i].height + g;
    }
  }
}

function applyGridArrange({ cols, gapH, gapV }) {
  const sel = [...penpot.selection];
  if (sel.length < 2) return 0;
  const c = Math.max(1, Math.floor(Number(cols) || 1));
  const gh = Number(gapH) || 0;
  const gv = Number(gapV) || 0;

  // Sort in reading order (top-to-bottom, left-to-right)
  sel.sort((a, b) => (Math.abs(a.y - b.y) < 10 ? a.x - b.x : a.y - b.y));

  const originX = Math.min(...sel.map((s) => s.x));
  const originY = Math.min(...sel.map((s) => s.y));

  let cursorY = originY;
  for (let rowStart = 0; rowStart < sel.length; rowStart += c) {
    const row = sel.slice(rowStart, rowStart + c);
    let cursorX = originX;
    let rowMaxH = 0;
    for (const item of row) {
      item.x = cursorX;
      item.y = cursorY;
      cursorX += item.width + gh;
      if (item.height > rowMaxH) rowMaxH = item.height;
    }
    cursorY += rowMaxH + gv;
  }
  return sel.length;
}

function applyBulkRename({ prefix, suffix, autoNumber, startAt, pad }) {
  const sel = [...penpot.selection];
  if (!sel.length) return 0;
  sel.sort((a, b) => (a.y === b.y ? a.x - b.x : a.y - b.y));
  const start = Number.isFinite(Number(startAt)) ? Number(startAt) : 1;
  const p = Math.max(0, Number(pad) || 0);
  sel.forEach((shape, idx) => {
    const base = shape.name;
    const num = autoNumber ? String(start + idx).padStart(p, '0') : '';
    shape.name = `${prefix || ''}${autoNumber ? num + (base ? ' ' : '') : ''}${base}${suffix || ''}`;
  });
  return sel.length;
}

penpot.ui.onMessage((msg) => {
  if (!msg || typeof msg !== 'object') return;

  switch (msg.type) {
    case 'init': {
      sendState();
      break;
    }

    // Zoom & Pan
    case 'wheel-zoom': {
      const direction = settings.invertScroll ? 1 : -1;
      const factor = Math.exp(direction * msg.deltaY * settings.sensitivity * 0.01);
      penpot.viewport.zoom = clamp(
        penpot.viewport.zoom * factor,
        settings.minZoom,
        settings.maxZoom
      );
      penpot.ui.sendMessage({ type: 'zoom', zoom: penpot.viewport.zoom });
      break;
    }

    case 'set-zoom': {
      penpot.viewport.zoom = clamp(
        Number(msg.zoom) || 1,
        settings.minZoom,
        settings.maxZoom
      );
      penpot.ui.sendMessage({ type: 'zoom', zoom: penpot.viewport.zoom });
      break;
    }

    case 'step-zoom': {
      const factor = msg.direction === 'in' ? 1.25 : 0.8;
      penpot.viewport.zoom = clamp(
        penpot.viewport.zoom * factor,
        settings.minZoom,
        settings.maxZoom
      );
      penpot.ui.sendMessage({ type: 'zoom', zoom: penpot.viewport.zoom });
      break;
    }

    case 'pan': {
      const zoom = penpot.viewport.zoom || 1;
      const center = penpot.viewport.center;
      penpot.viewport.center = {
        x: center.x + ((msg.dx || 0) * settings.panSpeed) / zoom,
        y: center.y + ((msg.dy || 0) * settings.panSpeed) / zoom,
      };
      break;
    }

    case 'zoom-reset': {
      penpot.viewport.zoomReset();
      penpot.ui.sendMessage({ type: 'zoom', zoom: penpot.viewport.zoom });
      break;
    }

    case 'zoom-fit-all': {
      penpot.viewport.zoomToFitAll();
      penpot.ui.sendMessage({ type: 'zoom', zoom: penpot.viewport.zoom });
      break;
    }

    case 'zoom-selection': {
      if (penpot.selection.length > 0) {
        penpot.viewport.zoomIntoView(penpot.selection);
        penpot.ui.sendMessage({ type: 'zoom', zoom: penpot.viewport.zoom });
      }
      break;
    }

    // Align, Distribute, Gap Spacing, Nudge
    case 'align-h': {
      if (penpot.selection.length >= 2) {
        penpot.alignHorizontal(penpot.selection, msg.dir);
      }
      break;
    }

    case 'align-v': {
      if (penpot.selection.length >= 2) {
        penpot.alignVertical(penpot.selection, msg.dir);
      }
      break;
    }

    case 'distribute-h': {
      if (penpot.selection.length >= 3) {
        penpot.distributeHorizontal(penpot.selection);
      }
      break;
    }

    case 'distribute-v': {
      if (penpot.selection.length >= 3) {
        penpot.distributeVertical(penpot.selection);
      }
      break;
    }

    case 'space-gap': {
      applyGapSpacing(msg.axis, msg.gap);
      break;
    }

    case 'grid-arrange': {
      const count = applyGridArrange(msg);
      if (count > 0) {
        penpot.ui.sendMessage({ type: 'toast', text: `Arranged ${count} item(s) into grid` });
      }
      break;
    }

    case 'nudge': {
      const sel = penpot.selection;
      if (!sel.length) break;
      const step = Number(msg.step) || 1;
      const dx = msg.dx * step;
      const dy = msg.dy * step;
      for (const s of sel) {
        s.x += dx;
        s.y += dy;
      }
      break;
    }

    // Frames
    case 'focus-board': {
      const board = penpot.currentPage?.getShapeById(msg.boardId);
      if (board) {
        penpot.selection = [board];
        penpot.viewport.zoomIntoView([board]);
        penpot.ui.sendMessage({ type: 'zoom', zoom: penpot.viewport.zoom });
        sendSelection();
      }
      break;
    }

    case 'refresh-boards': {
      penpot.ui.sendMessage({
        type: 'boards',
        boards: getBoards(),
        pageName: penpot.currentPage ? penpot.currentPage.name : '',
      });
      break;
    }

    // Tools: Bulk Rename, Select by Type, Colors
    case 'bulk-rename': {
      const count = applyBulkRename(msg);
      penpot.ui.sendMessage({ type: 'toast', text: `Renamed ${count} layer(s)` });
      break;
    }

    case 'select-by-type': {
      const page = penpot.currentPage;
      if (!page) break;
      let matches = [];
      if (msg.shapeType === 'board') {
        matches = page.root.children.filter((s) => s.type === 'board');
      } else if (msg.shapeType === 'image') {
        matches = page.findShapes().filter(
          (s) => Array.isArray(s.fills) && s.fills.some((f) => f.fillImage)
        );
      } else {
        matches = page.findShapes({ type: msg.shapeType });
      }
      penpot.selection = matches;
      sendSelection();
      penpot.ui.sendMessage({ type: 'toast', text: `Selected ${matches.length} ${msg.shapeType}(s)` });
      break;
    }

    // Settings & Mini Mode
    case 'toggle-mini': {
      settings = { ...settings, miniMode: !!msg.miniMode };
      saveSettings(settings);
      const sz = settings.miniMode ? MINI_SIZE : FULL_SIZE;
      penpot.ui.resize(sz.width, sz.height);
      penpot.ui.sendMessage({ type: 'settings', settings });
      break;
    }

    case 'save-settings': {
      settings = { ...settings, ...msg.settings };
      saveSettings(settings);
      penpot.ui.sendMessage({ type: 'settings', settings });
      break;
    }

    case 'reset-settings': {
      settings = { ...DEFAULT_SETTINGS };
      saveSettings(settings);
      penpot.ui.sendMessage({ type: 'settings', settings });
      break;
    }
  }
});
