// Penpot Power Controls — Plugin Sandbox
// Controls viewport zoom, pan, frame navigation, and persistent settings.

const DEFAULT_SETTINGS = {
  sensitivity: 0.14,
  invertScroll: false,
  minZoom: 0.05,
  maxZoom: 32,
  panSpeed: 1.0,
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

function saveSettings(settings) {
  try {
    penpot.localStorage.setItem('ppc_settings', JSON.stringify(settings));
  } catch (_) {}
}

let settings = loadSettings();

penpot.ui.open('Power Controls', `index.html?theme=${penpot.theme}`, {
  width: 320,
  height: 520,
});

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

function sendState() {
  penpot.ui.sendMessage({
    type: 'state',
    zoom: penpot.viewport.zoom,
    selectionCount: penpot.selection.length,
    pageName: penpot.currentPage ? penpot.currentPage.name : '',
    boards: getBoards(),
    settings,
    theme: penpot.theme,
  });
}

// Keep UI updated when theme, page, or selection changes
penpot.on('themechange', (theme) => {
  penpot.ui.sendMessage({ type: 'theme', theme });
});

penpot.on('selectionchange', () => {
  penpot.ui.sendMessage({
    type: 'selection',
    selectionCount: penpot.selection.length,
  });
});

penpot.on('pagechange', () => {
  sendState();
});

// Handle commands from UI
penpot.ui.onMessage((msg) => {
  if (!msg || typeof msg !== 'object') return;

  switch (msg.type) {
    case 'init': {
      sendState();
      break;
    }

    case 'wheel-zoom': {
      const direction = settings.invertScroll ? 1 : -1;
      const factor = Math.exp(direction * msg.deltaY * settings.sensitivity * 0.01);
      const nextZoom = clamp(
        penpot.viewport.zoom * factor,
        settings.minZoom,
        settings.maxZoom
      );
      penpot.viewport.zoom = nextZoom;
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
        x: center.x + (msg.dx * settings.panSpeed) / zoom,
        y: center.y + (msg.dy * settings.panSpeed) / zoom,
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

    case 'focus-board': {
      const board = penpot.currentPage?.getShapeById(msg.boardId);
      if (board) {
        penpot.selection = [board];
        penpot.viewport.zoomIntoView([board]);
        penpot.ui.sendMessage({ type: 'zoom', zoom: penpot.viewport.zoom });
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
