import { EXPORT_PRESETS, BG_SWATCHES, CALENDAR_SHEETS } from '../config/catalog.js';
import { state, importedModels, customPrefabs } from '../state.js';
import {
  sunLight,
  gridLinesGroup,
  updateCameraTransform,
  updateSunPosition,
  applyTheme,
  applyBackgroundMode,
  exportHighResPNG,
  exportPinGuidePNG,
} from '../engine/scene.js';
import {
  pushUndo,
  rebuildIsland,
  clearMap,
  undo,
  redo,
  updateTerrainColors,
  resetTerrainColorsToTheme,
  applyLayerVisibility,
  switchSheet,
  cloneCurrentSheetTo,
  nudgePendingBundle,
  rotatePendingBundle,
  centerPendingBundle,
  expandIslandToFitPendingBundle,
  setPendingBundleMode,
  commitPendingBundle,
  cancelPendingBundle,
} from '../engine/mapManager.js';
import { exportProjectBundle, importProjectFile } from '../io/bundleManager.js';
import {
  listServerProjects,
  saveActiveProjectToServer,
  loadServerProjectBySlug,
  deleteServerProjectBySlug,
  slugifyName,
  setSyncStatusUI,
} from '../io/serverSync.js';
import { clearAutoSave } from '../io/persistence.js';
import { loadSheetTemplate } from '../presets/layouts.js';
import { showToast } from './toast.js';
import { on, emit } from '../events.js';

function updateExportReadout() {
  const finalW = Math.round(state.exportWidth * state.exportScale);
  const finalH = Math.round(state.exportHeight * state.exportScale);
  const el = document.getElementById('export-final-res');
  if (el) el.textContent = `Output: ${finalW} × ${finalH} px`;
}

function syncBackgroundModeUI() {
  document.querySelectorAll('.bg-mode-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.bgMode === state.bgMode);
  });
  document.getElementById('bg-solid-controls').classList.toggle('hidden', state.bgMode !== 'solid');
  document.getElementById('bg-gradient-controls').classList.toggle('hidden', state.bgMode !== 'gradient');
  document.getElementById('bg-transparent-note').classList.toggle('hidden', state.bgMode !== 'transparent');
}

function syncAllControlInputs() {
  syncBackgroundModeUI();
  document.getElementById('bg-color').value = state.bgColor;
  document.getElementById('bg-color-hex').textContent = state.bgColor;
  document.getElementById('bg-grad-top').value = state.bgGradientTop;
  document.getElementById('bg-grad-bottom').value = state.bgGradientBottom;

  document.getElementById('export-preset').value = state.exportPreset;
  document.getElementById('export-w-input').value = state.exportWidth;
  document.getElementById('export-h-input').value = state.exportHeight;
  document.querySelectorAll('.scale-btn').forEach(b => {
    b.classList.toggle('active', parseInt(b.dataset.scale, 10) === state.exportScale);
  });
  updateExportReadout();
}

function syncSheetTabsUI() {
  document.querySelectorAll('.sheet-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.sheet === state.activeSheetId);
  });
  const cloneSelect = document.getElementById('clone-sheet-target');
  if (cloneSelect && cloneSelect.value === state.activeSheetId) {
    const idx = CALENDAR_SHEETS.findIndex(s => s.id === state.activeSheetId);
    const next = CALENDAR_SHEETS[(idx + 1) % CALENDAR_SHEETS.length];
    if (next) cloneSelect.value = next.id;
  }
}

export function initControls() {
  on('controls:sync', syncAllControlInputs);
  on('sheets:sync', syncSheetTabsUI);

  // 6-Sheet Calendar Tabs & Clone Sheet
  document.querySelectorAll('.sheet-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchSheet(btn.dataset.sheet));
  });
  document.getElementById('btn-clone-sheet').addEventListener('click', () => {
    const targetId = document.getElementById('clone-sheet-target').value;
    if (targetId === state.activeSheetId) {
      showToast('Pick a different destination sheet to clone into');
      return;
    }
    cloneCurrentSheetTo(targetId);
  });
  syncSheetTabsUI();

  // Layer Visibility Toggles
  document.querySelectorAll('.layer-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.layer;
      if (!(layer in state.layers)) return;
      state.layers[layer] = !state.layers[layer];
      btn.classList.toggle('off', !state.layers[layer]);
      const eye = btn.querySelector('.layer-eye');
      if (eye) eye.textContent = state.layers[layer] ? '👁' : '🚫';
      applyLayerVisibility();
    });
  });

  document.getElementById('btn-open-editor').addEventListener('click', () => emit('editor:open', null));

  // New / Reset Project (top bar)
  document.getElementById('btn-new-project').addEventListener('click', async () => {
    if (!window.confirm('Start a new project? This will clear your current scene and auto-saved state.')) return;
    await clearAutoSave();
    importedModels.clear();
    state.importedFiles.clear();
    customPrefabs.clear();
    state.sheets = {};
    state.activeSheetId = 'sheet_01';
    state.activeProjectSlug = null;
    state.activeProjectName = 'Unsaved Draft';
    setSyncStatusUI('Local Draft', 'muted');
    state.undoStack.length = 0;
    state.redoStack.length = 0;
    state.bgMode = 'solid';
    state.exportPreset = 'a3_portrait_300';
    state.exportWidth = 3508;
    state.exportHeight = 4961;
    state.exportScale = 1;
    state.camTarget.set(0, 0, 0);
    state.camZoom = 0.95;
    updateCameraTransform();
    rebuildIsland(16, 16, false);
    clearMap(false);
    applyTheme('tk');
    syncAllControlInputs();
    syncSheetTabsUI();
    emit('viewport:aspect');
    emit('palette:refresh');
    showToast('Started a new project');
  });

  // Island Size
  document.querySelectorAll('.island-quick').forEach(b => {
    b.addEventListener('click', () => {
      pushUndo();
      rebuildIsland(parseInt(b.dataset.w, 10), parseInt(b.dataset.d, 10), true);
      emit('project:dirty');
      showToast(`Island resized to ${state.islandW}×${state.islandD}`);
    });
  });

  document.getElementById('btn-apply-island').addEventListener('click', () => {
    pushUndo();
    rebuildIsland(
      parseInt(document.getElementById('island-w-input').value, 10) || 16,
      parseInt(document.getElementById('island-d-input').value, 10) || 16,
      true
    );
    emit('project:dirty');
    showToast(`Island resized to ${state.islandW}×${state.islandD}`);
  });

  // Terrain Colors
  document.getElementById('terrain-grass-color').addEventListener('input', e => {
    updateTerrainColors({ grass: e.target.value });
  });
  document.getElementById('terrain-soil-color').addEventListener('input', e => {
    updateTerrainColors({ soil: e.target.value });
  });
  document.getElementById('terrain-plaza-color').addEventListener('input', e => {
    updateTerrainColors({ plaza: e.target.value });
  });
  document.getElementById('btn-reset-terrain-colors').addEventListener('click', resetTerrainColorsToTheme);

  // Terrain & Elevation Brushes
  function syncTerrainBrushUI() {
    document.querySelectorAll('.terrain-brush-btn').forEach(btn => {
      const isActive = state.tool === 'terrain' && state.terrainBrush === btn.dataset.terrainBrush;
      btn.classList.toggle('border-emerald-500', isActive);
      btn.classList.toggle('bg-emerald-500/20', isActive);
      btn.classList.toggle('text-emerald-300', isActive);
      btn.classList.toggle('border-studio-border', !isActive);
    });
  }
  on('tool:changed', syncTerrainBrushUI);

  document.querySelectorAll('.terrain-brush-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.terrainBrush = btn.dataset.terrainBrush;
      emit('tool:set', 'terrain');
      syncTerrainBrushUI();
    });
  });

  const flattenSlider = document.getElementById('terrain-flatten-target');
  const flattenVal = document.getElementById('terrain-flatten-val');
  if (flattenSlider && flattenVal) {
    flattenSlider.addEventListener('input', e => {
      state.flattenTarget = parseInt(e.target.value, 10) || 0;
      flattenVal.textContent = state.flattenTarget > 0 ? `+${state.flattenTarget}` : String(state.flattenTarget);
    });
  }

  // 6 Calendar Anchor Themes
  document.querySelectorAll('.theme-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      applyTheme(btn.dataset.theme);
      emit('project:dirty');
    });
  });

  document.getElementById('sun-angle').addEventListener('input', e => {
    document.getElementById('sun-angle-val').textContent = `${e.target.value}°`;
    updateSunPosition(parseFloat(e.target.value));
  });

  document.getElementById('shadow-int').addEventListener('input', e => {
    document.getElementById('shadow-int-val').textContent = parseFloat(e.target.value).toFixed(1);
    sunLight.intensity = parseFloat(e.target.value);
  });

  // Background Mode & Swatches
  const swatchContainer = document.getElementById('bg-swatches');
  swatchContainer.innerHTML = '';
  BG_SWATCHES.forEach(sw => {
    const btn = document.createElement('button');
    btn.className = 'bg-swatch';
    btn.style.backgroundColor = sw.hex;
    btn.title = `${sw.name} (${sw.hex})`;
    btn.addEventListener('click', () => {
      state.bgMode = 'solid';
      state.bgColor = sw.hex;
      document.getElementById('bg-color').value = sw.hex;
      document.getElementById('bg-color-hex').textContent = sw.hex;
      syncBackgroundModeUI();
      applyBackgroundMode();
      emit('project:dirty');
    });
    swatchContainer.appendChild(btn);
  });

  document.querySelectorAll('.bg-mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.bgMode = btn.dataset.bgMode;
      syncBackgroundModeUI();
      applyBackgroundMode();
      emit('project:dirty');
    });
  });

  document.getElementById('bg-color').addEventListener('input', e => {
    state.bgColor = e.target.value;
    document.getElementById('bg-color-hex').textContent = e.target.value;
    if (state.bgMode !== 'solid') {
      state.bgMode = 'solid';
      syncBackgroundModeUI();
    }
    applyBackgroundMode();
    emit('project:dirty');
  });

  document.getElementById('bg-grad-top').addEventListener('input', e => {
    state.bgGradientTop = e.target.value;
    applyBackgroundMode();
    emit('project:dirty');
  });
  document.getElementById('bg-grad-bottom').addEventListener('input', e => {
    state.bgGradientBottom = e.target.value;
    applyBackgroundMode();
    emit('project:dirty');
  });
  syncBackgroundModeUI();

  // 6 Ready-to-Use 20x20 Sheet Templates
  const templateSelect = document.getElementById('sheet-template-select');
  const loadTemplateBtn = document.getElementById('btn-load-sheet-template');
  if (loadTemplateBtn && templateSelect) {
    loadTemplateBtn.addEventListener('click', () => {
      pushUndo();
      loadSheetTemplate(templateSelect.value);
      emit('project:dirty');
    });
  }
  document.getElementById('preset-clear').addEventListener('click', () => {
    clearMap(true);
    showToast('Map cleared');
  });

  // Guides & Camera
  document.getElementById('toggle-safezone').addEventListener('change', e => {
    state.showSafeZone = e.target.checked;
    document.getElementById('safe-zone-overlay').style.opacity = state.showSafeZone ? '1' : '0';
  });

  document.getElementById('toggle-grid').addEventListener('change', e => {
    state.showGrid = e.target.checked;
    gridLinesGroup.visible = state.showGrid;
  });

  document.getElementById('toggle-pins').addEventListener('change', e => {
    state.showPins = e.target.checked;
    emit('pins:project');
  });

  document.getElementById('btn-undo').addEventListener('click', () => {
    undo();
    emit('project:dirty');
  });
  document.getElementById('btn-redo').addEventListener('click', () => {
    redo();
    emit('project:dirty');
  });
  document.getElementById('btn-reset-cam').addEventListener('click', () => {
    state.camTarget.set(0, 0, 0);
    state.camZoom = 0.95;
    updateCameraTransform();
    emit('project:dirty');
  });

  // Project Bundle (.cal3d.zip) & Legacy JSON Save / Load
  document.getElementById('btn-export-bundle').addEventListener('click', exportProjectBundle);

  const bundleInput = document.getElementById('bundle-file-input');
  document.getElementById('btn-import-bundle').addEventListener('click', () => bundleInput.click());
  bundleInput.addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    await importProjectFile(f);
    e.target.value = '';
  });

  // Import Bundle Multi-Sheet Prompt Modal
  const importBundleModal = document.getElementById('import-bundle-modal');
  const importBundleFileEl = document.getElementById('import-bundle-filename');
  const importBundleTargetEl = document.getElementById('import-bundle-target-label');
  const importBundleSelect = document.getElementById('import-bundle-sheet-select');
  const btnImportBundleSingle = document.getElementById('btn-import-bundle-single');
  const btnImportBundleFull = document.getElementById('btn-import-bundle-full');
  const btnCloseImportBundle = document.getElementById('btn-close-import-bundle-modal');
  let activeBundlePrompt = null;

  function closeImportBundleModal() {
    if (!importBundleModal) return;
    importBundleModal.classList.add('hidden');
    importBundleModal.classList.remove('flex');
    activeBundlePrompt = null;
  }

  on('bundle:promptImport', payload => {
    if (!importBundleModal || !payload) return;
    activeBundlePrompt = payload;
    if (importBundleFileEl) importBundleFileEl.textContent = payload.fileName || 'bundle.cal3d.zip';
    const activeMeta =
      CALENDAR_SHEETS[state.activeSheetIndex] ||
      CALENDAR_SHEETS.find(s => s.id === state.activeSheetId);
    if (importBundleTargetEl) {
      importBundleTargetEl.textContent = activeMeta?.label || state.activeSheetId;
    }
    if (importBundleSelect) {
      importBundleSelect.innerHTML = '';
      (payload.nonEmptySheets || []).forEach((s, idx) => {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.label;
        if (idx === 0) opt.selected = true;
        importBundleSelect.appendChild(opt);
      });
    }
    importBundleModal.classList.remove('hidden');
    importBundleModal.classList.add('flex');
  });

  if (btnCloseImportBundle) btnCloseImportBundle.addEventListener('click', closeImportBundleModal);
  if (btnImportBundleSingle) {
    btnImportBundleSingle.addEventListener('click', () => {
      const cb = activeBundlePrompt?.onSelectSheet;
      const chosenId = importBundleSelect?.value;
      closeImportBundleModal();
      if (cb) cb(chosenId);
    });
  }
  if (btnImportBundleFull) {
    btnImportBundleFull.addEventListener('click', () => {
      const cb = activeBundlePrompt?.onLoadFullProject;
      closeImportBundleModal();
      if (cb) cb();
    });
  }

  // Floating Bundle Placement HUD
  const bpHud = document.getElementById('bundle-placement-hud');
  const bpOffsetLabel = document.getElementById('bp-offset-label');
  const bpOobBadge = document.getElementById('bp-oob-badge');
  const bpModeMerge = document.getElementById('bp-mode-merge');
  const bpModeReplace = document.getElementById('bp-mode-replace');

  function syncBundleHud() {
    if (!bpHud) return;
    const pb = state.pendingBundle;
    if (!pb) {
      bpHud.classList.add('hidden');
      return;
    }
    bpHud.classList.remove('hidden');
    if (bpOffsetLabel) {
      bpOffsetLabel.textContent = `X:${pb.offsetX || 0} Z:${pb.offsetZ || 0} • ${pb.rotation || 0}°`;
    }
    if (bpOobBadge) {
      const oob = pb.oobCount || 0;
      bpOobBadge.classList.toggle('hidden', oob === 0);
      bpOobBadge.textContent = `${oob} OOB`;
    }
    if (bpModeMerge && bpModeReplace) {
      const isMerge = pb.mode !== 'replace';
      bpModeMerge.className = isMerge
        ? 'px-2 py-1 text-[10px] font-medium bg-emerald-600/30 text-emerald-200 transition'
        : 'px-2 py-1 text-[10px] font-medium bg-studio-card text-zinc-400 hover:text-white transition';
      bpModeReplace.className = !isMerge
        ? 'px-2 py-1 text-[10px] font-medium bg-amber-600/30 text-amber-200 transition'
        : 'px-2 py-1 text-[10px] font-medium bg-studio-card text-zinc-400 hover:text-white transition';
    }
  }

  on('bundle:placementStart', syncBundleHud);
  on('bundle:updated', syncBundleHud);
  on('bundle:placementEnd', syncBundleHud);

  document.getElementById('bp-nudge-xm')?.addEventListener('click', () => nudgePendingBundle(-1, 0));
  document.getElementById('bp-nudge-xp')?.addEventListener('click', () => nudgePendingBundle(1, 0));
  document.getElementById('bp-nudge-zm')?.addEventListener('click', () => nudgePendingBundle(0, -1));
  document.getElementById('bp-nudge-zp')?.addEventListener('click', () => nudgePendingBundle(0, 1));
  document.getElementById('bp-rotate')?.addEventListener('click', rotatePendingBundle);
  document.getElementById('bp-center')?.addEventListener('click', centerPendingBundle);
  document.getElementById('bp-expand')?.addEventListener('click', expandIslandToFitPendingBundle);
  bpModeMerge?.addEventListener('click', () => setPendingBundleMode('merge'));
  bpModeReplace?.addEventListener('click', () => setPendingBundleMode('replace'));
  document.getElementById('bp-commit')?.addEventListener('click', commitPendingBundle);
  document.getElementById('bp-cancel')?.addEventListener('click', cancelPendingBundle);

  // Shared Express Server File Workflow (Open Modal, Save Overwrite, Save As New, Auto-Save)
  const openModal = document.getElementById('open-project-modal');
  const projectsListEl = document.getElementById('server-projects-list');

  async function renderServerProjectsModal() {
    if (!state.serverOnline) {
      showToast('Server offline — use Import Bundle or run `npm start`');
      return;
    }
    openModal.classList.remove('hidden');
    openModal.classList.add('flex');
    projectsListEl.innerHTML = `<p class="text-xs text-zinc-400 py-6 text-center">Loading server projects…</p>`;
    const projects = await listServerProjects();
    if (!projects.length) {
      projectsListEl.innerHTML = `<p class="text-xs text-zinc-500 py-8 text-center">No projects saved on the server yet. Click "Save As New" to create one.</p>`;
      return;
    }
    projectsListEl.innerHTML = '';
    projects.forEach(p => {
      const card = document.createElement('div');
      card.className = 'flex items-center gap-3 p-2.5 rounded-lg bg-studio-card border border-studio-border hover:border-emerald-500/50 transition';
      const thumbHtml = p.thumbnail
        ? `<img src="${p.thumbnail}" alt="" class="w-12 h-16 object-cover rounded border border-studio-border shrink-0 bg-studio-bg" />`
        : `<div class="w-12 h-16 rounded border border-studio-border bg-studio-bg flex items-center justify-center text-lg shrink-0">🗺️</div>`;
      const when = p.updatedAt ? new Date(p.updatedAt).toLocaleString() : '';
      card.innerHTML = `
        ${thumbHtml}
        <div class="min-w-0 flex-1">
          <div class="text-xs font-semibold text-white truncate">${p.name}</div>
          <div class="text-[10px] font-mono text-zinc-400 truncate">${p.slug}</div>
          <div class="text-[10px] text-zinc-500 mt-0.5">${when}</div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button class="btn-open-proj text-[11px] px-2.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition">Open</button>
          <button class="btn-del-proj text-[11px] px-2 py-1.5 rounded bg-studio-panel hover:bg-rose-900/70 border border-studio-border text-zinc-400 hover:text-rose-200 transition" title="Delete project">✕</button>
        </div>
      `;
      card.querySelector('.btn-open-proj').addEventListener('click', async () => {
        openModal.classList.add('hidden');
        openModal.classList.remove('flex');
        await loadServerProjectBySlug(p.slug);
      });
      card.querySelector('.btn-del-proj').addEventListener('click', async () => {
        if (!window.confirm(`Delete server project "${p.name}"?`)) return;
        await deleteServerProjectBySlug(p.slug);
        renderServerProjectsModal();
      });
      projectsListEl.appendChild(card);
    });
  }

  document.getElementById('btn-open-project-modal').addEventListener('click', renderServerProjectsModal);
  document.getElementById('btn-load-server').addEventListener('click', renderServerProjectsModal);
  document.getElementById('btn-close-open-modal').addEventListener('click', () => {
    openModal.classList.add('hidden');
    openModal.classList.remove('flex');
  });

  async function saveAsNewFlow() {
    const defaultName = state.activeProjectName !== 'Unsaved Draft' ? state.activeProjectName : 'sheet-01-jan-feb';
    const name = window.prompt('Save as new server project name:', defaultName);
    if (!name || !name.trim()) return;
    const trimmed = name.trim();
    await saveActiveProjectToServer({ slug: slugifyName(trimmed), name: trimmed, silent: false });
  }

  async function saveOverwriteFlow() {
    if (!state.activeProjectSlug) return saveAsNewFlow();
    await saveActiveProjectToServer({ slug: state.activeProjectSlug, name: state.activeProjectName, silent: false });
  }

  document.getElementById('btn-save-server-file').addEventListener('click', saveOverwriteFlow);
  document.getElementById('btn-save-server').addEventListener('click', saveOverwriteFlow);
  document.getElementById('btn-save-as-server-file').addEventListener('click', saveAsNewFlow);

  document.getElementById('toggle-server-autosave').addEventListener('change', e => {
    state.serverAutoSave = e.target.checked;
    showToast(state.serverAutoSave ? 'Auto-Save to Server enabled' : 'Auto-Save to Server paused');
  });

  // Output Resolution Presets, Custom W×H & Scale Multiplier
  const presetEl = document.getElementById('export-preset');
  const wInput = document.getElementById('export-w-input');
  const hInput = document.getElementById('export-h-input');

  presetEl.addEventListener('change', e => {
    const val = e.target.value;
    state.exportPreset = val;
    const found = EXPORT_PRESETS.find(p => p.id === val);
    if (found) {
      state.exportWidth = found.width;
      state.exportHeight = found.height;
      wInput.value = found.width;
      hInput.value = found.height;
    }
    updateExportReadout();
    emit('viewport:aspect');
    emit('project:dirty');
  });

  const applyCustomSize = () => {
    const w = Math.max(256, Math.min(8192, parseInt(wInput.value, 10) || state.exportWidth));
    const h = Math.max(256, Math.min(8192, parseInt(hInput.value, 10) || state.exportHeight));
    state.exportPreset = 'custom';
    presetEl.value = 'custom';
    state.exportWidth = w;
    state.exportHeight = h;
    updateExportReadout();
    emit('viewport:aspect');
    emit('project:dirty');
  };
  wInput.addEventListener('change', applyCustomSize);
  hInput.addEventListener('change', applyCustomSize);

  document.querySelectorAll('.scale-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.exportScale = parseInt(btn.dataset.scale, 10) || 1;
      document.querySelectorAll('.scale-btn').forEach(b => {
        b.classList.toggle('active', parseInt(b.dataset.scale, 10) === state.exportScale);
      });
      updateExportReadout();
      emit('project:dirty');
    });
  });
  updateExportReadout();

  // High-Res PNG Export (Clean only)
  document.getElementById('btn-export-png').addEventListener('click', () => {
    const width = Math.round(state.exportWidth * state.exportScale);
    const height = Math.round(state.exportHeight * state.exportScale);
    const suffix = state.bgMode === 'transparent' ? '-transparent' : '';
    const sheetCode = CALENDAR_SHEETS.find(s => s.id === state.activeSheetId)?.code || '01';
    const filename = `sheet${sheetCode}-${state.theme}-${width}x${height}${suffix}.png`;

    showToast(`Rendering ${width} × ${height} PNG...`);
    setTimeout(() => {
      try {
        exportHighResPNG({ width, height, filename });
        showToast(`Exported ${width} × ${height} PNG!`);
      } catch (err) {
        console.error(err);
        showToast('Export failed — try a smaller scale or resolution');
      }
    }, 60);
  });

  // High-Res Clean + Pin Guide PNG Export
  document.getElementById('btn-export-png-with-pins').addEventListener('click', () => {
    const width = Math.round(state.exportWidth * state.exportScale);
    const height = Math.round(state.exportHeight * state.exportScale);
    const suffix = state.bgMode === 'transparent' ? '-transparent' : '';
    const sheetCode = CALENDAR_SHEETS.find(s => s.id === state.activeSheetId)?.code || '01';
    const cleanFile = `sheet${sheetCode}-${state.theme}-${width}x${height}${suffix}.png`;
    const guideFile = `sheet${sheetCode}-${state.theme}-${width}x${height}-pin-guide.png`;

    showToast(`Rendering Clean + Pin Guide (${width} × ${height})...`);
    setTimeout(() => {
      try {
        exportHighResPNG({ width, height, filename: cleanFile });
        setTimeout(() => {
          exportPinGuidePNG({ width, height, filename: guideFile, pins: state.pins });
          showToast(`Exported Clean PNG + Pin Guide (${state.pins.length} pins)!`);
        }, 250);
      } catch (err) {
        console.error(err);
        showToast('Export failed — try a smaller scale or resolution');
      }
    }, 60);
  });
}
