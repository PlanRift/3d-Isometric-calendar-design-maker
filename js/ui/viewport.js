import * as THREE from 'three';
import { ASSETS, FRUSTUM_HEIGHT, EXPORT_PRESETS } from '../config/catalog.js';
import {
  state,
  groundCells,
  propInstances,
  propOccupancy,
  freeInstances,
  customPrefabs,
  importedModels,
  allocUid,
  getAssetMeta,
  getFreeMeta,
} from '../state.js';
import {
  canvasEl,
  a3FrameEl,
  workspaceEl,
  camera,
  worldGroup,
  freeGroup,
  ghostGroup,
  terrainColumnsGroup,
  gridLinesGroup,
  selectionRing,
  eraseHighlightBox,
  getRaycastPlane,
  updateCameraTransform,
  resizeA3Viewport,
  projectWorldToScreen,
} from '../engine/scene.js';
import { on, emit } from '../events.js';
import { importProjectFile } from '../io/bundleManager.js';
import { showToast } from './toast.js';
import {
  cellKey,
  getEffectiveFootprint,
  canPlaceProp,
  pushUndo,
  serializeProject,
  placeAt,
  placeFreeProp,
  removePropInstance,
  removeFreeInstance,
  undo,
  redo,
  updateTileCounter,
  rebuildGhost,
  getGhostFootprintMesh,
  getTileElevation,
  getTileBaseY,
  getFootprintBaseY,
  applyTerrainBrushAt,
  getTerrainBrushSize,
  refreshWaterFX,
  nudgePendingBundle,
  rotatePendingBundle,
  commitPendingBundle,
  cancelPendingBundle,
} from '../engine/mapManager.js';
import { selectMapObject, deselectMapObject } from './inspector.js';
import { rotateSelection } from './palette.js';
import { closeBuildingEditor, deleteSelectedEditorPart } from './buildingEditor.js';

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function setRay(clientX, clientY) {
  const rect = canvasEl.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
}

function getGroundHit(clientX, clientY) {
  setRay(clientX, clientY);
  if (terrainColumnsGroup.children.length) {
    const colHits = raycaster.intersectObjects(terrainColumnsGroup.children, true);
    if (colHits.length) {
      const h = colHits[0];
      const cell = h.object.userData?.terrainCell;
      if (cell) {
        return { x: h.point.x, z: h.point.z, gx: cell.gx, gz: cell.gz };
      }
      return { x: h.point.x, z: h.point.z, gx: Math.round(h.point.x), gz: Math.round(h.point.z) };
    }
  }
  const plane = getRaycastPlane();
  if (!plane) return null;
  const hits = raycaster.intersectObject(plane);
  if (!hits.length) return null;
  const pt = hits[0].point;
  return { x: pt.x, z: pt.z, gx: Math.round(pt.x), gz: Math.round(pt.z) };
}

function getFreePropHit(clientX, clientY) {
  setRay(clientX, clientY);
  const hits = raycaster.intersectObjects(freeGroup.children, true).filter(h => h.object.visible);
  if (!hits.length) return null;
  return hits[0].object.userData.freeUid ?? null;
}

function getLandmarkHit(clientX, clientY) {
  setRay(clientX, clientY);
  const hits = raycaster
    .intersectObjects([...worldGroup.children, ...freeGroup.children], true)
    .filter(h => {
      let cur = h.object;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    });
  if (hits.length) return hits[0].point;
  const plane = getRaycastPlane();
  if (!plane) return null;
  const gHits = raycaster.intersectObject(plane);
  return gHits.length ? gHits[0].point : null;
}

function findTabForAsset(assetId) {
  for (const key of ['roads', 'water', 'large', 'small', 'nature']) {
    if (ASSETS[key]?.some(a => a.id === assetId)) return key;
  }
  if (customPrefabs.has(assetId)) return 'prefabs';
  if (importedModels.has(assetId)) return 'imported';
  return 'roads';
}

function activateTabUI(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tabName));
}

function sampleWithEyedropper(clientX, clientY) {
  const freeUid = getFreePropHit(clientX, clientY);
  if (freeUid !== null) {
    const fp = freeInstances.get(freeUid);
    if (!fp) return;
    const meta = getFreeMeta(fp.id);
    state.selectedFreeId = fp.id;
    state.freeRotDeg = fp.rotDeg;
    state.freeScale = fp.scale;
    if (meta?.type === 'person' && fp.config) state.personCfg = { ...state.personCfg, ...fp.config };
    if (meta?.type === 'vehicle' && fp.config) state.vehicleCfg = { ...state.vehicleCfg, ...fp.config };
    activateTabUI('free');
    emit('tool:set', 'free');
    document.getElementById('rot-label').textContent = `${Math.round(state.freeRotDeg)}°`;
    emit('palette:refresh');
    rebuildGhost();
    showToast(`Eyedropper: ${meta ? meta.name : fp.id}`);
    return;
  }

  const hit = getGroundHit(clientX, clientY);
  if (!hit) return;
  const key = cellKey(hit.gx, hit.gz);
  let assetId = null;
  let rot = 0;

  if (propOccupancy.has(key)) {
    const inst = propInstances.get(propOccupancy.get(key));
    if (inst) {
      assetId = inst.id;
      rot = inst.rot;
    }
  } else if (groundCells.has(key)) {
    const g = groundCells.get(key);
    assetId = g.id;
    rot = g.rot;
  }

  if (!assetId) return;
  const meta = getAssetMeta(assetId);
  state.selectedAssetId = assetId;
  state.rotationStep = rot;
  activateTabUI(findTabForAsset(assetId));
  emit('tool:set', 'place');
  document.getElementById('rot-label').textContent = `${rot * 90}°`;
  emit('palette:refresh');
  rebuildGhost();
  showToast(`Eyedropper: ${meta ? meta.name : assetId}`);
}

export function updatePinOverlayPositions() {
  const overlay = document.getElementById('pin-overlay');
  if (!overlay) return;
  overlay.style.display = state.showPins ? 'block' : 'none';
  if (!state.showPins) return;

  const w = a3FrameEl.clientWidth;
  const h = a3FrameEl.clientHeight;
  overlay.querySelectorAll('.callout-pin').forEach(el => {
    const uid = Number(el.dataset.uid);
    const pin = state.pins.find(p => p.uid === uid);
    if (!pin) return;
    const pt = projectWorldToScreen(pin.x, pin.y, pin.z, w, h);
    el.style.left = `${pt.x}px`;
    el.style.top = `${pt.y}px`;
    el.style.opacity = pt.inView ? '1' : '0';
  });
}

export function renderPinOverlay() {
  const overlay = document.getElementById('pin-overlay');
  if (!overlay) return;
  overlay.innerHTML = '';

  state.pins.forEach(pin => {
    const el = document.createElement('div');
    el.className = 'callout-pin';
    el.dataset.uid = String(pin.uid);
    el.innerHTML = `
      <span class="pin-dot"></span>
      <div class="pin-pill">
        <button class="pin-num" title="Click to cycle number 1–4">${pin.num}</button>
        <span class="pin-label" title="Click to edit label">${pin.label}</span>
        <button class="pin-del" title="Remove pin">✕</button>
      </div>
    `;
    el.querySelector('.pin-num').addEventListener('click', e => {
      e.stopPropagation();
      pin.num = (Number(pin.num) % 4) + 1;
      renderPinOverlay();
      emit('project:dirty');
    });
    el.querySelector('.pin-label').addEventListener('click', e => {
      e.stopPropagation();
      const next = window.prompt('Callout micro-label:', pin.label);
      if (next !== null) {
        pin.label = next.trim() || `Callout ${pin.num}`;
        renderPinOverlay();
        emit('project:dirty');
      }
    });
    el.querySelector('.pin-del').addEventListener('click', e => {
      e.stopPropagation();
      pushUndo();
      state.pins = state.pins.filter(p => p.uid !== pin.uid);
      renderPinOverlay();
      emit('project:dirty');
    });
    overlay.appendChild(el);
  });

  updatePinOverlayPositions();
}

const paintedKeysThisStroke = new Set();
const lastPointer = { x: 0, y: 0, valid: false };
let eraseStrokeSnapshot = null;
let eraseStrokeDidErase = false;
let isDraggingBundle = false;
let bundleDragStart = { gx: 0, gz: 0, offsetX: 0, offsetZ: 0 };

function eraseAtPointer(clientX, clientY, recordHistory = false) {
  const freeUid = getFreePropHit(clientX, clientY);
  if (freeUid !== null) {
    removeFreeInstance(freeUid, recordHistory);
    return true;
  }
  const hit = getGroundHit(clientX, clientY);
  if (!hit) return false;
  const key = cellKey(hit.gx, hit.gz);
  if (propOccupancy.has(key)) {
    removePropInstance(propOccupancy.get(key), recordHistory);
    return true;
  }
  if (groundCells.has(key)) {
    if (recordHistory) pushUndo();
    worldGroup.remove(groundCells.get(key).mesh);
    groundCells.delete(key);
    refreshWaterFX();
    updateTileCounter();
    if (recordHistory) emit('project:dirty');
    return true;
  }
  return false;
}

function recordEraseStrokeUndoIfNeeded() {
  if (!eraseStrokeDidErase && eraseStrokeSnapshot !== null) {
    state.undoStack.push(eraseStrokeSnapshot);
    if (state.undoStack.length > 40) state.undoStack.shift();
    state.redoStack.length = 0;
    eraseStrokeDidErase = true;
  }
}

export function updateHeaderBadge() {
  const badge = document.getElementById('header-island-badge');
  if (!badge) return;
  const preset = EXPORT_PRESETS.find(p => p.id === state.exportPreset);
  const label = preset ? preset.short : `${state.exportWidth}×${state.exportHeight}`;
  badge.textContent = `${state.islandW}×${state.islandD} • ${label}`;
}

function updateSafeZoneOverlay() {
  const overlay = document.getElementById('safe-zone-overlay');
  if (!overlay) return;
  const aspect = state.exportWidth / Math.max(state.exportHeight, 1);

  if (aspect < 0.85) {
    // Portrait Calendar layout (A3 Portrait, A4 Portrait, Social 4:5)
    const isSocial = state.exportPreset === 'social_4x5';
    overlay.innerHTML = `
      <div class="h-[10%] border-b border-dashed border-sky-500/70 bg-sky-500/5 flex items-start justify-between px-3 py-1.5">
        <span class="text-[10px] font-display font-semibold uppercase tracking-wider text-sky-900 bg-white/85 px-1.5 py-0.5 rounded shadow-sm">
          Header Zone (10%)
        </span>
      </div>
      <div class="h-[45%] border-b-2 border-dashed border-emerald-600/80 flex items-end justify-between px-3 py-1.5">
        <span class="text-[10px] font-display font-semibold uppercase tracking-wider text-emerald-900 bg-white/85 px-1.5 py-0.5 rounded shadow-sm">
          Hero Isometric Map (Top 55%)
        </span>
      </div>
      <div class="h-[35%] px-[5%] py-2 flex items-center justify-center">
        <div class="w-full h-full rounded-lg border-2 border-dashed border-rose-500/80 bg-white/55 backdrop-blur-[1px] flex flex-col items-center justify-center text-center p-2 shadow-inner">
          <span class="text-[11px] font-display font-bold uppercase tracking-wider text-rose-700">
            ${isSocial ? 'Caption / Title Safe Area (35%)' : 'Floating Calendar Card (35%)'}
          </span>
          <span class="text-[9px] text-rose-900/80 mt-0.5">
            Keep hero landmarks above or below this zone
          </span>
        </div>
      </div>
      <div class="h-[10%] border-t border-dashed border-amber-600/70 bg-amber-500/10 flex items-center justify-between px-3">
        <span class="text-[10px] font-display font-semibold uppercase tracking-wider text-amber-900 bg-white/85 px-1.5 py-0.5 rounded shadow-sm">
          Bottom Strip (10%) — Extra Landmarks & CTA
        </span>
      </div>`;
  } else {
    // Landscape or Square layout (A3 Landscape, 1:1 Square, Custom wide)
    overlay.innerHTML = `
      <div class="w-full h-full p-[5%] flex flex-col justify-between">
        <div class="w-full h-full rounded-md border-2 border-dashed border-emerald-600/80 flex flex-col justify-between p-2.5">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-display font-semibold uppercase tracking-wider text-emerald-900 bg-white/85 px-1.5 py-0.5 rounded shadow-sm">
              Print / Safe Margin (5%)
            </span>
            <span class="text-[10px] font-mono text-sky-900 bg-white/85 px-1.5 py-0.5 rounded shadow-sm">
              ${state.exportWidth} × ${state.exportHeight}
            </span>
          </div>
          <div class="flex justify-end">
            <span class="text-[10px] font-display font-semibold uppercase tracking-wider text-amber-900 bg-white/85 px-1.5 py-0.5 rounded shadow-sm">
              ${aspect > 1.05 ? 'Landscape Hero Frame' : 'Square 1:1 Hero Frame'}
            </span>
          </div>
        </div>
      </div>`;
  }
}

export function updateViewportAspect() {
  resizeA3Viewport();
  updateSafeZoneOverlay();
  updateHeaderBadge();
}

export function initViewport() {
  on('viewport:updateBadge', updateHeaderBadge);
  on('viewport:aspect', updateViewportAspect);
  on('pins:refresh', renderPinOverlay);
  on('pins:project', updatePinOverlayPositions);
  canvasEl.addEventListener('contextmenu', e => e.preventDefault());

  // Drag-and-drop .cal3d.zip / .prefab.zip / .json onto main viewport
  const dropOverlay = document.getElementById('workspace-drop-overlay');
  let dragCounter = 0;
  workspaceEl.addEventListener('dragenter', e => {
    if (state.editorOpen) return;
    e.preventDefault();
    dragCounter++;
    if (dropOverlay) {
      dropOverlay.classList.remove('hidden');
      dropOverlay.classList.add('flex');
    }
  });
  workspaceEl.addEventListener('dragover', e => {
    if (state.editorOpen) return;
    e.preventDefault();
  });
  workspaceEl.addEventListener('dragleave', () => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0 && dropOverlay) {
      dropOverlay.classList.add('hidden');
      dropOverlay.classList.remove('flex');
    }
  });
  workspaceEl.addEventListener('drop', async e => {
    if (state.editorOpen) return;
    e.preventDefault();
    dragCounter = 0;
    if (dropOverlay) {
      dropOverlay.classList.add('hidden');
      dropOverlay.classList.remove('flex');
    }
    const file = e.dataTransfer?.files?.[0];
    if (file) await importProjectFile(file);
  });

  canvasEl.addEventListener('pointerdown', e => {
    if (state.editorOpen) return;

    // Quick Drag-to-Delete in any tool mode: Shift + Right-Click
    if (e.button === 2 && e.shiftKey) {
      e.preventDefault();
      state.isErasing = true;
      eraseStrokeSnapshot = serializeProject();
      eraseStrokeDidErase = false;
      document.body.classList.add('erasing');
      if (eraseAtPointer(e.clientX, e.clientY, false)) {
        recordEraseStrokeUndoIfNeeded();
      }
      return;
    }

    if (e.button === 2 || e.button === 1 || (e.button === 0 && (state.spacePressed || e.shiftKey))) {
      state.isPanning = true;
      state.panStart = { x: e.clientX, y: e.clientY };
      document.body.classList.add('panning');
      return;
    }
    if (e.button !== 0) return;

    // Eyedropper: Option / Alt + Click samples any placed grid or free object
    if (e.altKey) {
      e.preventDefault();
      sampleWithEyedropper(e.clientX, e.clientY);
      return;
    }

    // Pending Bundle Placement Mode: click-and-drag on the island slides the bundle across grid tiles
    if (state.pendingBundle) {
      const hit = getGroundHit(e.clientX, e.clientY);
      if (hit) {
        isDraggingBundle = true;
        bundleDragStart = {
          gx: hit.gx,
          gz: hit.gz,
          offsetX: state.pendingBundle.offsetX || 0,
          offsetZ: state.pendingBundle.offsetZ || 0,
        };
        document.body.classList.add('dragging-prop');
      }
      return;
    }

    if (state.tool === 'pin') {
      const pt = getLandmarkHit(e.clientX, e.clientY);
      if (!pt) return;
      pushUndo();
      const usedNums = new Set(state.pins.map(p => Number(p.num)));
      let num = 1;
      for (let i = 1; i <= 4; i++) {
        if (!usedNums.has(i)) { num = i; break; }
      }
      if (usedNums.size >= 4) num = (state.pins.length % 4) + 1;
      state.pins.push({
        uid: allocUid(),
        num,
        label: `Callout ${num}`,
        x: Number(pt.x.toFixed(3)),
        y: Number(pt.y.toFixed(3)),
        z: Number(pt.z.toFixed(3)),
      });
      renderPinOverlay();
      emit('project:dirty');
      showToast(`Placed Pin #${num} — click label to rename`);
      return;
    }

    if (state.tool === 'erase') {
      state.isErasing = true;
      eraseStrokeSnapshot = serializeProject();
      eraseStrokeDidErase = false;
      document.body.classList.add('erasing');
      if (eraseAtPointer(e.clientX, e.clientY, false)) {
        recordEraseStrokeUndoIfNeeded();
      }
      return;
    }

    if (state.tool === 'select') {
      const freeUid = getFreePropHit(e.clientX, e.clientY);
      if (freeUid !== null) {
        selectMapObject('free', freeUid);
        state.isDraggingFree = true;
        pushUndo();
        document.body.classList.add('dragging-prop');
        return;
      }
      const hit = getGroundHit(e.clientX, e.clientY);
      if (hit && propOccupancy.has(cellKey(hit.gx, hit.gz))) {
        selectMapObject('grid', propOccupancy.get(cellKey(hit.gx, hit.gz)));
      } else {
        deselectMapObject();
      }
      return;
    }

    const hit = getGroundHit(e.clientX, e.clientY);
    if (!hit) return;

    if (state.tool === 'terrain') {
      pushUndo();
      state.isPainting = true;
      paintedKeysThisStroke.clear();
      const key = cellKey(hit.gx, hit.gz);
      if (applyTerrainBrushAt(hit.gx, hit.gz, state.terrainBrush, false)) {
        paintedKeysThisStroke.add(key);
      }
      return;
    }

    if (state.tool === 'free') {
      const fx = state.freeSnap ? Math.round(hit.x * 4) / 4 : hit.x;
      const fz = state.freeSnap ? Math.round(hit.z * 4) / 4 : hit.z;
      placeFreeProp(fx, fz, state.selectedFreeId, state.freeRotDeg, state.freeScale, 0, null, true);
    } else if (state.selectedAssetId) {
      const meta = getAssetMeta(state.selectedAssetId);
      const is1x1 = meta && (meta.w || 1) === 1 && (meta.d || 1) === 1;
      if (is1x1) {
        pushUndo();
        state.isPainting = true;
        paintedKeysThisStroke.clear();
        const key = cellKey(hit.gx, hit.gz);
        if (placeAt(hit.gx, hit.gz, state.selectedAssetId, state.rotationStep, false)) {
          paintedKeysThisStroke.add(key);
        }
      } else {
        placeAt(hit.gx, hit.gz, state.selectedAssetId, state.rotationStep, true);
      }
    }
  });

  window.addEventListener('pointermove', e => {
    if (state.editorOpen) return;
    lastPointer.x = e.clientX;
    lastPointer.y = e.clientY;
    lastPointer.valid = true;

    if (isDraggingBundle && state.pendingBundle) {
      const hit = getGroundHit(e.clientX, e.clientY);
      if (hit) {
        const nextOx = bundleDragStart.offsetX + (hit.gx - bundleDragStart.gx);
        const nextOz = bundleDragStart.offsetZ + (hit.gz - bundleDragStart.gz);
        if (nextOx !== state.pendingBundle.offsetX || nextOz !== state.pendingBundle.offsetZ) {
          nudgePendingBundle(nextOx - (state.pendingBundle.offsetX || 0), nextOz - (state.pendingBundle.offsetZ || 0));
        }
      }
      return;
    }

    if (state.isErasing) {
      if (eraseAtPointer(e.clientX, e.clientY, false)) {
        recordEraseStrokeUndoIfNeeded();
      }
      eraseHighlightBox.visible = false;
      const hit = getGroundHit(e.clientX, e.clientY);
      if (hit) {
        ghostGroup.visible = state.tool === 'erase';
        ghostGroup.position.set(hit.gx, 0, hit.gz);
        document.getElementById('grid-coords').textContent = `Erase: ${hit.gx}, ${hit.gz}`;
      }
      return;
    }

    if (state.isPanning) {
      const dx = e.clientX - state.panStart.x;
      const dy = e.clientY - state.panStart.y;
      state.panStart = { x: e.clientX, y: e.clientY };
      const worldPerPx = (FRUSTUM_HEIGHT / state.camZoom) / canvasEl.getBoundingClientRect().height;
      state.camTarget.addScaledVector(new THREE.Vector3(1, 0, -1).normalize(), -dx * worldPerPx);
      state.camTarget.addScaledVector(new THREE.Vector3(-1, 0, -1).normalize(), dy * worldPerPx * 1.45);
      updateCameraTransform();
      return;
    }

    if (state.isDraggingFree && state.selectedObj?.kind === 'free') {
      const hit = getGroundHit(e.clientX, e.clientY);
      const fp = freeInstances.get(state.selectedObj.uid);
      if (hit && fp) {
        fp.x = state.freeSnap ? Math.round(hit.x * 4) / 4 : hit.x;
        fp.z = state.freeSnap ? Math.round(hit.z * 4) / 4 : hit.z;
        const baseY = getTileBaseY(Math.round(fp.x), Math.round(fp.z));
        fp.mesh.position.set(fp.x, baseY + fp.y, fp.z);
        selectionRing.position.set(fp.x, baseY + fp.y + 0.04, fp.z);
        document.getElementById('grid-coords').textContent = `Pos: ${fp.x.toFixed(1)}, ${fp.z.toFixed(1)}`;
      }
      return;
    }

    if (state.isPainting && state.tool === 'terrain') {
      const hit = getGroundHit(e.clientX, e.clientY);
      if (hit) {
        const key = cellKey(hit.gx, hit.gz);
        const isBrush1x1 = getTerrainBrushSize(state.terrainBrush) === 1;
        if (isBrush1x1 && !paintedKeysThisStroke.has(key)) {
          if (applyTerrainBrushAt(hit.gx, hit.gz, state.terrainBrush, false)) {
            paintedKeysThisStroke.add(key);
          }
        }
        ghostGroup.visible = true;
        ghostGroup.position.set(hit.gx, getTileBaseY(hit.gx, hit.gz), hit.gz);
        document.getElementById('grid-coords').textContent = `Elev: ${getTileElevation(hit.gx, hit.gz)} (${hit.gx},${hit.gz})`;
      }
      return;
    }

    if (state.isPainting && state.tool === 'place' && state.selectedAssetId) {
      const hit = getGroundHit(e.clientX, e.clientY);
      if (hit) {
        const key = cellKey(hit.gx, hit.gz);
        if (!paintedKeysThisStroke.has(key)) {
          if (placeAt(hit.gx, hit.gz, state.selectedAssetId, state.rotationStep, false)) {
            paintedKeysThisStroke.add(key);
          }
        }
        ghostGroup.visible = true;
        ghostGroup.position.set(hit.gx, getTileBaseY(hit.gx, hit.gz), hit.gz);
        document.getElementById('grid-coords').textContent = `Paint: ${hit.gx}, ${hit.gz}`;
      }
      return;
    }

    // Red hover highlight in Delete / Eraser mode (X)
    if (state.tool === 'erase') {
      const freeUid = getFreePropHit(e.clientX, e.clientY);
      if (freeUid !== null) {
        const fp = freeInstances.get(freeUid);
        if (fp) {
          eraseHighlightBox.setFromObject(fp.mesh);
          eraseHighlightBox.visible = true;
          ghostGroup.visible = false;
          document.getElementById('grid-coords').textContent = `Erase Free Prop`;
          return;
        }
      }
      const hit = getGroundHit(e.clientX, e.clientY);
      if (hit) {
        const key = cellKey(hit.gx, hit.gz);
        if (propOccupancy.has(key)) {
          const inst = propInstances.get(propOccupancy.get(key));
          if (inst) {
            eraseHighlightBox.setFromObject(inst.mesh);
            eraseHighlightBox.visible = true;
            ghostGroup.visible = true;
            ghostGroup.position.set(hit.gx, 0, hit.gz);
            document.getElementById('grid-coords').textContent = `Erase: ${hit.gx}, ${hit.gz}`;
            return;
          }
        }
        eraseHighlightBox.visible = false;
        ghostGroup.visible = true;
        ghostGroup.position.set(hit.gx, 0, hit.gz);
        document.getElementById('grid-coords').textContent = `Erase: ${hit.gx}, ${hit.gz}`;
      } else {
        eraseHighlightBox.visible = false;
        ghostGroup.visible = false;
        document.getElementById('grid-coords').textContent = 'Pos: —';
      }
      return;
    }
    eraseHighlightBox.visible = false;

    const hit = getGroundHit(e.clientX, e.clientY);
    if (hit && state.tool !== 'select' && state.tool !== 'pin') {
      ghostGroup.visible = true;
      if (state.tool === 'terrain') {
        const sz = getTerrainBrushSize(state.terrainBrush);
        const offset = sz % 2 === 0 ? -0.5 : 0;
        ghostGroup.position.set(hit.gx + offset, getTileBaseY(hit.gx, hit.gz), hit.gz + offset);
        document.getElementById('grid-coords').textContent = `Elev: ${getTileElevation(hit.gx, hit.gz)} (${hit.gx},${hit.gz})`;
      } else if (state.tool === 'free') {
        const fx = state.freeSnap ? Math.round(hit.x * 4) / 4 : hit.x;
        const fz = state.freeSnap ? Math.round(hit.z * 4) / 4 : hit.z;
        ghostGroup.position.set(fx, getTileBaseY(Math.round(fx), Math.round(fz)), fz);
        document.getElementById('grid-coords').textContent = `Free: ${fx.toFixed(1)}, ${fz.toFixed(1)}`;
      } else if (state.tool === 'erase') {
        ghostGroup.position.set(hit.gx, getTileBaseY(hit.gx, hit.gz), hit.gz);
        document.getElementById('grid-coords').textContent = `Grid: ${hit.gx}, ${hit.gz}`;
      } else {
        const meta = getAssetMeta(state.selectedAssetId);
        const ghostFootprintMesh = getGhostFootprintMesh();
        if (meta) {
          const { effW, effD } = getEffectiveFootprint(meta, state.rotationStep);
          const baseY = meta.layer === 'ground' ? getTileBaseY(hit.gx, hit.gz) : getFootprintBaseY(hit.gx, hit.gz, effW, effD);
          ghostGroup.position.set(hit.gx + (effW - 1) / 2, baseY, hit.gz + (effD - 1) / 2);
          if (ghostFootprintMesh && meta.layer === 'prop') {
            ghostFootprintMesh.material.color.set(
              canPlaceProp(hit.gx, hit.gz, effW, effD) ? '#10b981' : '#ef4444'
            );
          }
        }
        document.getElementById('grid-coords').textContent = `Grid: ${hit.gx},${hit.gz} (E:${getTileElevation(hit.gx, hit.gz)})`;
      }
    } else {
      ghostGroup.visible = false;
      document.getElementById('grid-coords').textContent = hit ? `Pos: ${hit.gx}, ${hit.gz}` : 'Pos: —';
    }
  });

  window.addEventListener('pointerup', () => {
    const wasMoving = state.isPanning || state.isDraggingFree || state.isPainting;
    const didErase = state.isErasing && eraseStrokeDidErase;
    state.isPanning = false;
    state.isDraggingFree = false;
    state.isPainting = false;
    state.isErasing = false;
    isDraggingBundle = false;
    eraseStrokeSnapshot = null;
    eraseStrokeDidErase = false;
    paintedKeysThisStroke.clear();
    document.body.classList.remove('panning', 'dragging-prop', 'erasing');
    if (wasMoving || didErase) emit('project:dirty');
  });

  canvasEl.addEventListener(
    'wheel',
    e => {
      if (state.editorOpen) return;
      e.preventDefault();
      state.camZoom = Math.min(3.5, Math.max(0.35, state.camZoom * (e.deltaY > 0 ? 0.92 : 1.08)));
      updateCameraTransform();
    },
    { passive: false }
  );

  window.addEventListener('keydown', e => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;

    const isBackspaceOrDel = e.key === 'Delete' || e.key === 'Backspace';

    if (state.editorOpen) {
      if (e.key === 'Escape') {
        closeBuildingEditor();
      } else if ((isBackspaceOrDel || e.code === 'KeyX') && deleteSelectedEditorPart()) {
        e.preventDefault();
      }
      return;
    }

    if (e.code === 'Space') {
      state.spacePressed = true;
      e.preventDefault();
      return;
    }

    // Undo / Redo (Cmd/Ctrl + Z / Y)
    if (
      (e.ctrlKey || e.metaKey) &&
      ((e.shiftKey && e.code === 'KeyZ') || e.code === 'KeyY')
    ) {
      e.preventDefault();
      redo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      undo();
      return;
    }

    // Ignore other shortcuts when Ctrl/Cmd/Alt is held
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Pending Bundle Placement Mode keyboard shortcuts
    if (state.pendingBundle) {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitPendingBundle();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelPendingBundle();
        return;
      }
      if (e.code === 'KeyR') {
        e.preventDefault();
        rotatePendingBundle();
        return;
      }
      if (e.key === 'ArrowLeft') { e.preventDefault(); nudgePendingBundle(-1, 0); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); nudgePendingBundle(1, 0); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); nudgePendingBundle(0, -1); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); nudgePendingBundle(0, 1); return; }
    }

    // Arrow keys: smooth camera panning (no conflict with letter tool shortcuts)
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const step = 0.85 / Math.max(state.camZoom, 0.4);
      const rightDir = new THREE.Vector3(1, 0, -1).normalize();
      const upDir = new THREE.Vector3(-1, 0, -1).normalize();
      if (e.key === 'ArrowLeft') state.camTarget.addScaledVector(rightDir, -step);
      if (e.key === 'ArrowRight') state.camTarget.addScaledVector(rightDir, step);
      if (e.key === 'ArrowUp') state.camTarget.addScaledVector(upDir, step);
      if (e.key === 'ArrowDown') state.camTarget.addScaledVector(upDir, -step);
      updateCameraTransform();
      return;
    }

    // Modal tool switching: [A] Grid, [F] Free, [V] Inspect, [X] Delete/Eraser
    if (e.code === 'KeyA') {
      emit('tool:set', 'place');
      return;
    }
    if (e.code === 'KeyF') {
      activateTabUI('free');
      emit('tool:set', 'free');
      emit('palette:refresh');
      return;
    }
    if (e.code === 'KeyV') {
      emit('tool:set', 'select');
      return;
    }
    if (e.code === 'KeyX') {
      emit('tool:set', 'erase');
      return;
    }

    if (e.code === 'KeyR') {
      rotateSelection();
    } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
      const delta = e.code === 'KeyQ' ? -15 : 15;
      if (state.selectedObj?.kind === 'free') {
        const fp = freeInstances.get(state.selectedObj.uid);
        if (fp) {
          fp.rotDeg = (fp.rotDeg + delta + 360) % 360;
          fp.mesh.rotation.y = (fp.rotDeg * Math.PI) / 180;
          selectMapObject('free', fp.uid);
        }
      } else if (state.tool === 'free') {
        state.freeRotDeg = (state.freeRotDeg + delta + 360) % 360;
        rebuildGhost();
      }
    } else if (isBackspaceOrDel) {
      e.preventDefault();
      if (state.selectedObj?.kind === 'free') {
        removeFreeInstance(state.selectedObj.uid, true);
      } else if (state.selectedObj?.kind === 'grid') {
        removePropInstance(state.selectedObj.uid, true);
      }
    } else if (e.code === 'KeyG') {
      state.showGrid = !state.showGrid;
      gridLinesGroup.visible = state.showGrid;
      document.getElementById('toggle-grid').checked = state.showGrid;
    }
  });

  window.addEventListener('keyup', e => {
    if (e.code === 'Space') state.spacePressed = false;
  });
}
