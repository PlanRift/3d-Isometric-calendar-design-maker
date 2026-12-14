import * as THREE from 'three';
import { ASSETS, CALENDAR_SHEETS } from '../config/catalog.js';
import {
  state,
  customPrefabs,
  groundCells,
  propInstances,
  propOccupancy,
  freeInstances,
  allocUid,
  getBounds,
  getAssetMeta,
  getFreeMeta,
} from '../state.js';
import { THEMES } from '../config/themes.js';
import {
  worldGroup,
  freeGroup,
  ghostGroup,
  baseGrassMat,
  baseSoilMat,
  rebuildIslandGeometry,
  applyTheme,
  applyBackgroundMode,
  updateCameraTransform,
} from './scene.js';
import { instantiateAsset, createFreePropMesh } from '../assets/index.js';
import { TERRAIN_MATS } from '../assets/terrain.js';
import { showToast } from '../ui/toast.js';
import { on, emit } from '../events.js';

export function syncTerrainColors() {
  const { grass, soil, plaza } = state.terrainColors;
  baseGrassMat.color.set(grass);
  baseSoilMat.color.set(soil);

  TERRAIN_MATS.grass.color.set(grass).offsetHSL(0, 0.02, -0.02);
  TERRAIN_MATS.plaza.color.set(plaza);
  TERRAIN_MATS.plazaLight.color.set(plaza).lerp(new THREE.Color('#ffffff'), 0.28);
  TERRAIN_MATS.plazaDark.color.set(plaza).lerp(new THREE.Color('#000000'), 0.1);

  const gEl = document.getElementById('terrain-grass-color');
  const sEl = document.getElementById('terrain-soil-color');
  const pEl = document.getElementById('terrain-plaza-color');
  if (gEl) gEl.value = grass;
  if (sEl) sEl.value = soil;
  if (pEl) pEl.value = plaza;
}

export function updateTerrainColors(partial) {
  state.terrainColors = { ...state.terrainColors, ...partial };
  syncTerrainColors();
  emit('project:dirty');
}

export function resetTerrainColorsToTheme() {
  const t = THEMES[state.theme] || THEMES.tk;
  updateTerrainColors({ grass: t.grass, soil: t.soil, plaza: t.plaza });
  showToast(`Restored ${state.theme.toUpperCase()} terrain colors`);
}

on('terrain:sync', syncTerrainColors);

const NATURE_IDS = new Set(ASSETS.nature.map(a => a.id));
const FREE_NATURE_IDS = new Set(['free_kucing', 'free_ayam', 'free_pot']);

export function getPropLayer(assetId) {
  return NATURE_IDS.has(assetId) ? 'nature' : 'buildings';
}

export function getFreeLayer(freeId) {
  const meta = getFreeMeta(freeId);
  if (meta?.type === 'person') return 'people';
  if (meta?.type === 'vehicle') return 'vehicles';
  if (FREE_NATURE_IDS.has(freeId)) return 'nature';
  return 'buildings';
}

export function applyLayerVisibility() {
  for (const g of groundCells.values()) {
    g.mesh.visible = state.layers.terrain;
  }
  for (const p of propInstances.values()) {
    p.mesh.visible = state.layers[getPropLayer(p.id)];
  }
  for (const f of freeInstances.values()) {
    f.mesh.visible = state.layers[getFreeLayer(f.id)];
  }
}

export function cellKey(gx, gz) {
  return `${gx},${gz}`;
}

export function getEffectiveFootprint(meta, rotStep) {
  const bw = meta.w || 1;
  const bd = meta.d || 1;
  return rotStep % 2 === 0 ? { effW: bw, effD: bd } : { effW: bd, effD: bw };
}

export function getCoveredCells(gx, gz, effW, effD) {
  const cells = [];
  for (let dx = 0; dx < effW; dx++) {
    for (let dz = 0; dz < effD; dz++) {
      cells.push({ x: gx + dx, z: gz + dz });
    }
  }
  return cells;
}

export function canPlaceProp(gx, gz, effW, effD, ignoreUid = null) {
  const { minX, maxX, minZ, maxZ } = getBounds();
  for (const c of getCoveredCells(gx, gz, effW, effD)) {
    if (c.x < minX || c.x > maxX || c.z < minZ || c.z > maxZ) return false;
    const occ = propOccupancy.get(cellKey(c.x, c.z));
    if (occ !== undefined && occ !== ignoreUid) return false;
  }
  return true;
}

export function updateTileCounter() {
  const total = groundCells.size + propInstances.size + freeInstances.size;
  const el = document.getElementById('tile-count');
  if (el) el.textContent = `${total} objects (${freeInstances.size} free)`;
}

export function pushUndo() {
  state.undoStack.push(serializeProject());
  if (state.undoStack.length > 40) state.undoStack.shift();
  state.redoStack.length = 0;
}

export function rebuildIsland(newW, newD, pruneOutOfBounds = true) {
  state.islandW = Math.min(28, Math.max(8, Math.round(newW)));
  state.islandD = Math.min(28, Math.max(8, Math.round(newD)));

  const { minX, maxX, minZ, maxZ, x0, x1, z0, z1 } = rebuildIslandGeometry();

  if (pruneOutOfBounds) {
    for (const [key, g] of Array.from(groundCells.entries())) {
      const [gx, gz] = key.split(',').map(Number);
      if (gx < minX || gx > maxX || gz < minZ || gz > maxZ) {
        worldGroup.remove(g.mesh);
        groundCells.delete(key);
      }
    }
    for (const [uid, p] of Array.from(propInstances.entries())) {
      const out = p.cells.some(k => {
        const [cx, cz] = k.split(',').map(Number);
        return cx < minX || cx > maxX || cz < minZ || cz > maxZ;
      });
      if (out) removePropInstance(uid, false);
    }
    for (const [uid, fp] of Array.from(freeInstances.entries())) {
      if (fp.x < x0 || fp.x > x1 || fp.z < z0 || fp.z > z1) {
        removeFreeInstance(uid, false);
      }
    }
  }

  document.getElementById('island-w-input').value = state.islandW;
  document.getElementById('island-d-input').value = state.islandD;
  emit('viewport:updateBadge');
  updateTileCounter();
}

export function placeAt(gx, gz, assetId, rotStep, recordHistory = true, scale = 1.0, yOff = 0.0) {
  const meta = getAssetMeta(assetId);
  if (!meta) return false;
  const { minX, maxX, minZ, maxZ } = getBounds();

  if (meta.layer === 'ground') {
    if (gx < minX || gx > maxX || gz < minZ || gz > maxZ) return false;
    if (recordHistory) pushUndo();
    const key = cellKey(gx, gz);
    if (groundCells.has(key)) {
      worldGroup.remove(groundCells.get(key).mesh);
      groundCells.delete(key);
    }
    const mesh = instantiateAsset(assetId, 1.0, 0.0);
    mesh.position.set(gx, 0, gz);
    mesh.rotation.y = (rotStep * Math.PI) / 2;
    mesh.visible = state.layers.terrain;
    worldGroup.add(mesh);
    groundCells.set(key, { id: assetId, rot: rotStep, mesh });
    updateTileCounter();
    if (recordHistory) emit('project:dirty');
    return true;
  }

  const { effW, effD } = getEffectiveFootprint(meta, rotStep);
  if (!canPlaceProp(gx, gz, effW, effD)) {
    if (recordHistory) showToast('Blocked — tiles occupied or out of bounds');
    return false;
  }
  if (recordHistory) pushUndo();

  const uid = allocUid();
  const cx = gx + (effW - 1) / 2;
  const cz = gz + (effD - 1) / 2;
  const mesh = instantiateAsset(assetId, scale, yOff);
  mesh.position.set(cx, yOff, cz);
  mesh.rotation.y = (rotStep * Math.PI) / 2;
  mesh.visible = state.layers[getPropLayer(assetId)];
  worldGroup.add(mesh);

  const covered = getCoveredCells(gx, gz, effW, effD).map(c => cellKey(c.x, c.z));
  covered.forEach(k => propOccupancy.set(k, uid));

  propInstances.set(uid, { uid, id: assetId, gx, gz, rot: rotStep, effW, effD, scale, yOff, mesh, cells: covered });
  updateTileCounter();
  if (recordHistory) emit('project:dirty');
  return true;
}

export function placeFreeProp(x, z, freeId, rotDeg = 0, scale = 1.0, yOff = 0.0, config = null, recordHistory = true) {
  if (recordHistory) pushUndo();
  const uid = allocUid();
  const meta = getFreeMeta(freeId);
  let cfg = config ? { ...config } : {};
  if (!config && meta?.type === 'person') cfg = { ...state.personCfg };
  if (!config && meta?.type === 'vehicle') {
    cfg = { color: state.vehicleCfg.color, hasRider: state.vehicleCfg.hasRider };
  }

  const mesh = createFreePropMesh(freeId, cfg);
  mesh.position.set(x, yOff, z);
  mesh.rotation.y = (rotDeg * Math.PI) / 180;
  mesh.scale.setScalar(scale);
  mesh.visible = state.layers[getFreeLayer(freeId)];
  mesh.userData.freeUid = uid;
  mesh.traverse(c => {
    c.userData.freeUid = uid;
  });
  freeGroup.add(mesh);

  freeInstances.set(uid, { uid, id: freeId, x, y: yOff, z, rotDeg, scale, config: cfg, mesh });
  updateTileCounter();
  if (recordHistory) emit('project:dirty');
  return uid;
}

export function rebuildFreePropMesh(fp) {
  freeGroup.remove(fp.mesh);
  const mesh = createFreePropMesh(fp.id, fp.config);
  mesh.position.set(fp.x, fp.y, fp.z);
  mesh.rotation.y = (fp.rotDeg * Math.PI) / 180;
  mesh.scale.setScalar(fp.scale);
  mesh.visible = state.layers[getFreeLayer(fp.id)];
  mesh.userData.freeUid = fp.uid;
  mesh.traverse(c => {
    c.userData.freeUid = fp.uid;
  });
  fp.mesh = mesh;
  freeGroup.add(mesh);
}

export function removePropInstance(uid, recordHistory = true) {
  const inst = propInstances.get(uid);
  if (!inst) return;
  if (recordHistory) pushUndo();
  worldGroup.remove(inst.mesh);
  inst.cells.forEach(k => propOccupancy.delete(k));
  propInstances.delete(uid);
  if (state.selectedObj?.kind === 'grid' && state.selectedObj.uid === uid) emit('deselect');
  updateTileCounter();
  if (recordHistory) emit('project:dirty');
}

export function removeFreeInstance(uid, recordHistory = true) {
  const fp = freeInstances.get(uid);
  if (!fp) return;
  if (recordHistory) pushUndo();
  freeGroup.remove(fp.mesh);
  freeInstances.delete(uid);
  if (state.selectedObj?.kind === 'free' && state.selectedObj.uid === uid) emit('deselect');
  updateTileCounter();
  if (recordHistory) emit('project:dirty');
}

export function clearMap(recordHistory = true) {
  if (recordHistory) pushUndo();
  for (const g of groundCells.values()) worldGroup.remove(g.mesh);
  for (const p of propInstances.values()) worldGroup.remove(p.mesh);
  for (const f of freeInstances.values()) freeGroup.remove(f.mesh);
  groundCells.clear();
  propInstances.clear();
  propOccupancy.clear();
  freeInstances.clear();
  state.pins = [];
  emit('deselect');
  emit('pins:refresh');
  updateTileCounter();
  if (recordHistory) emit('project:dirty');
}

export function serializeCurrentSheet() {
  const grounds = Array.from(groundCells.entries()).map(([k, g]) => {
    const [gx, gz] = k.split(',').map(Number);
    return { gx, gz, id: g.id, rot: g.rot };
  });
  const props = Array.from(propInstances.values()).map(p => ({
    gx: p.gx,
    gz: p.gz,
    id: p.id,
    rot: p.rot,
    scale: p.scale,
    yOff: p.yOff,
  }));
  const freeProps = Array.from(freeInstances.values()).map(f => ({
    id: f.id,
    x: f.x,
    y: f.y,
    z: f.z,
    rotDeg: f.rotDeg,
    scale: f.scale,
    config: f.config ? { ...f.config } : {},
  }));
  return {
    islandW: state.islandW,
    islandD: state.islandD,
    theme: state.theme,
    bgMode: state.bgMode,
    bgColor: state.bgColor,
    bgGradientTop: state.bgGradientTop,
    bgGradientBottom: state.bgGradientBottom,
    terrainColors: { ...state.terrainColors },
    camera: {
      target: [state.camTarget.x, state.camTarget.y, state.camTarget.z],
      zoom: state.camZoom,
    },
    grounds,
    props,
    freeProps,
    pins: state.pins.map(p => ({ ...p })),
  };
}

export function loadSheetData(data) {
  if (!data) {
    rebuildIsland(16, 16, false);
    clearMap(false);
    applyTheme(state.theme || 'tk');
    emit('pins:refresh');
    return;
  }
  if (data.islandW && data.islandD) rebuildIsland(data.islandW, data.islandD, false);
  clearMap(false);
  if (data.theme) applyTheme(data.theme);
  if (data.terrainColors) {
    state.terrainColors = { ...state.terrainColors, ...data.terrainColors };
    syncTerrainColors();
  }
  if (data.bgMode) state.bgMode = data.bgMode;
  if (data.bgColor) state.bgColor = data.bgColor;
  if (data.bgGradientTop) state.bgGradientTop = data.bgGradientTop;
  if (data.bgGradientBottom) state.bgGradientBottom = data.bgGradientBottom;
  applyBackgroundMode();

  if (data.camera) {
    if (Array.isArray(data.camera.target) && data.camera.target.length === 3) {
      state.camTarget.set(data.camera.target[0], data.camera.target[1], data.camera.target[2]);
    }
    if (typeof data.camera.zoom === 'number') state.camZoom = data.camera.zoom;
    updateCameraTransform();
  }

  (data.grounds || []).forEach(g => placeAt(g.gx, g.gz, g.id, g.rot || 0, false));
  (data.props || []).forEach(p => placeAt(p.gx, p.gz, p.id, p.rot || 0, false, p.scale ?? 1.0, p.yOff ?? 0.0));
  (data.freeProps || []).forEach(f =>
    placeFreeProp(f.x, f.z, f.id, f.rotDeg || 0, f.scale ?? 1.0, f.y ?? 0, f.config, false)
  );
  state.pins = Array.isArray(data.pins) ? data.pins.map(p => ({ ...p })) : [];
  applyLayerVisibility();
  emit('pins:refresh');
}

export function switchSheet(targetSheetId) {
  if (!CALENDAR_SHEETS.some(s => s.id === targetSheetId)) return;
  if (targetSheetId === state.activeSheetId) return;

  state.sheets[state.activeSheetId] = serializeCurrentSheet();
  state.activeSheetId = targetSheetId;
  loadSheetData(state.sheets[targetSheetId] || null);
  emit('sheets:sync');
  emit('controls:sync');
  emit('viewport:aspect');
  emit('project:dirty');
}

export function cloneCurrentSheetTo(targetSheetId) {
  if (!CALENDAR_SHEETS.some(s => s.id === targetSheetId)) return;
  const fromMeta = CALENDAR_SHEETS.find(s => s.id === state.activeSheetId);
  const toMeta = CALENDAR_SHEETS.find(s => s.id === targetSheetId);
  const snapshot = serializeCurrentSheet();
  state.sheets[state.activeSheetId] = snapshot;
  state.sheets[targetSheetId] = JSON.parse(JSON.stringify(snapshot));
  state.activeSheetId = targetSheetId;
  loadSheetData(state.sheets[targetSheetId]);
  emit('sheets:sync');
  emit('controls:sync');
  emit('viewport:aspect');
  emit('project:dirty');
  showToast(`Cloned ${fromMeta?.label || ''} → ${toMeta?.label || targetSheetId}`);
}

export function serializeProject() {
  state.sheets[state.activeSheetId] = serializeCurrentSheet();
  return JSON.stringify({
    version: 3,
    activeSheetId: state.activeSheetId,
    exportPreset: state.exportPreset,
    exportWidth: state.exportWidth,
    exportHeight: state.exportHeight,
    exportScale: state.exportScale,
    prefabs: Array.from(customPrefabs.values()),
    sheets: state.sheets,
  });
}

export function loadProjectFromData(jsonStr) {
  try {
    const data = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (Array.isArray(data.prefabs)) {
      customPrefabs.clear();
      data.prefabs.forEach(p => customPrefabs.set(p.id, p));
    }

    if (data.exportPreset) state.exportPreset = data.exportPreset;
    if (data.exportWidth) state.exportWidth = data.exportWidth;
    if (data.exportHeight) state.exportHeight = data.exportHeight;
    if (data.exportScale) state.exportScale = data.exportScale;

    if (data.sheets && typeof data.sheets === 'object') {
      state.sheets = data.sheets;
      state.activeSheetId =
        data.activeSheetId && CALENDAR_SHEETS.some(s => s.id === data.activeSheetId)
          ? data.activeSheetId
          : 'sheet_01';
      loadSheetData(state.sheets[state.activeSheetId] || null);
    } else {
      // Legacy v1/v2 single-sheet project
      state.sheets = {};
      state.activeSheetId = 'sheet_01';
      loadSheetData(data);
      state.sheets.sheet_01 = serializeCurrentSheet();
    }

    emit('sheets:sync');
    emit('controls:sync');
    emit('viewport:aspect');
    emit('palette:refresh');
  } catch (e) {
    console.error(e);
    showToast('Invalid project JSON');
  }
}

export function undo() {
  if (!state.undoStack.length) return showToast('Nothing to undo');
  state.redoStack.push(serializeProject());
  loadProjectFromData(state.undoStack.pop());
  showToast('Undo');
}

export function redo() {
  if (!state.redoStack.length) return showToast('Nothing to redo');
  state.undoStack.push(serializeProject());
  loadProjectFromData(state.redoStack.pop());
  showToast('Redo');
}

// Ghost Hover Preview
let ghostMesh = null;
let ghostFootprintMesh = null;

export function getGhostFootprintMesh() {
  return ghostFootprintMesh;
}

export function rebuildGhost() {
  while (ghostGroup.children.length) ghostGroup.remove(ghostGroup.children[0]);
  ghostMesh = null;
  ghostFootprintMesh = null;

  if (state.tool === 'select' || state.tool === 'pin') return;

  if (state.tool === 'erase') {
    ghostFootprintMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.12, 0.96),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.45 })
    );
    ghostFootprintMesh.position.y = 0.06;
    ghostGroup.add(ghostFootprintMesh);
    return;
  }

  if (state.tool === 'free') {
    const meta = getFreeMeta(state.selectedFreeId);
    if (!meta) return;
    const cfg = meta.type === 'person' ? state.personCfg : (meta.type === 'vehicle' ? state.vehicleCfg : {});
    ghostMesh = createFreePropMesh(state.selectedFreeId, cfg);
    ghostMesh.rotation.y = (state.freeRotDeg * Math.PI) / 180;
    ghostMesh.scale.setScalar(state.freeScale);
    ghostMesh.traverse(c => {
      if (c.isMesh) {
        c.material = c.material.clone();
        c.material.transparent = true;
        c.material.opacity = 0.6;
        c.castShadow = false;
      }
    });
    ghostGroup.add(ghostMesh);
    return;
  }

  const meta = getAssetMeta(state.selectedAssetId);
  if (!meta) return;
  const { effW, effD } = getEffectiveFootprint(meta, state.rotationStep);

  ghostFootprintMesh = new THREE.Mesh(
    new THREE.BoxGeometry(effW - 0.04, 0.05, effD - 0.04),
    new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.35 })
  );
  ghostFootprintMesh.position.y = 0.025;
  ghostGroup.add(ghostFootprintMesh);

  ghostMesh = instantiateAsset(state.selectedAssetId, 1.0, 0.0);
  ghostMesh.rotation.y = (state.rotationStep * Math.PI) / 2;
  ghostMesh.traverse(c => {
    if (c.isMesh) {
      c.material = c.material.clone();
      c.material.transparent = true;
      c.material.opacity = 0.55;
      c.castShadow = false;
    }
  });
  ghostGroup.add(ghostMesh);
}
