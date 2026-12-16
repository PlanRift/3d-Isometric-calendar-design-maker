import * as THREE from 'three';
import { ASSETS, CALENDAR_SHEETS } from '../config/catalog.js';
import {
  state,
  ELEVATION_STEP,
  MIN_ELEVATION,
  MAX_ELEVATION,
  customPrefabs,
  tileElevations,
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
  bundlePreviewGroup,
  terrainColumnsGroup,
  waterFxGroup,
  baseGrassMat,
  baseSoilMat,
  rebuildIslandGeometry,
  applyTheme,
  applyBackgroundMode,
  updateCameraTransform,
} from './scene.js';
import { instantiateAsset, createFreePropMesh } from '../assets/index.js';
import {
  TERRAIN_MATS,
  buildTerrainColumn,
  buildBeachFoamEdge,
  buildWaterfallCurtain,
} from '../assets/terrain.js';
import { showToast } from '../ui/toast.js';
import { on, emit } from '../events.js';

export function syncTerrainColors() {
  const { grass, soil, plaza } = state.terrainColors;
  baseGrassMat.color.set(grass);
  baseSoilMat.color.set(soil);

  TERRAIN_MATS.grass.color.set(grass).offsetHSL(0, 0.02, -0.02);
  TERRAIN_MATS.soil.color.set(soil);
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

const NATURE_IDS = new Set([
  ...ASSETS.nature.map(a => a.id),
  'coastal_palm',
  'coastal_rocks',
]);
const FREE_NATURE_IDS = new Set(['free_kucing', 'free_ayam', 'free_pot', 'free_coconut_palm', 'free_coastal_rocks']);
const WATER_TILE_IDS = new Set(['water_ocean', 'water_river', 'water_paddy', 'river_straight', 'river_corner']);

const terrainColumnMeshes = new Map(); // "gx,gz" -> THREE.Group

export function getTileElevation(gx, gz) {
  return tileElevations.get(cellKey(gx, gz)) ?? 0;
}

export function getTileBaseY(gx, gz) {
  return getTileElevation(gx, gz) * ELEVATION_STEP;
}

export function getFootprintBaseY(gx, gz, effW = 1, effD = 1) {
  let maxE = MIN_ELEVATION;
  for (const c of getCoveredCells(gx, gz, effW, effD)) {
    const e = getTileElevation(c.x, c.z);
    if (e > maxE) maxE = e;
  }
  return maxE * ELEVATION_STEP;
}

function getNeighborElevs(gx, gz) {
  const { minX, maxX, minZ, maxZ } = getBounds();
  const res = {};
  if (gx + 1 <= maxX) res.px = getTileElevation(gx + 1, gz);
  if (gx - 1 >= minX) res.nx = getTileElevation(gx - 1, gz);
  if (gz + 1 <= maxZ) res.pz = getTileElevation(gx, gz + 1);
  if (gz - 1 >= minZ) res.nz = getTileElevation(gx, gz - 1);
  return res;
}

export function rebuildTerrainColumnAt(gx, gz) {
  const { minX, maxX, minZ, maxZ } = getBounds();
  if (gx < minX || gx > maxX || gz < minZ || gz > maxZ) return;
  const key = cellKey(gx, gz);
  if (terrainColumnMeshes.has(key)) {
    terrainColumnsGroup.remove(terrainColumnMeshes.get(key));
    terrainColumnMeshes.delete(key);
  }
  const elev = getTileElevation(gx, gz);
  const col = buildTerrainColumn(gx, gz, elev, getNeighborElevs(gx, gz));
  terrainColumnsGroup.add(col);
  terrainColumnMeshes.set(key, col);
}

export function rebuildAllTerrainColumns() {
  while (terrainColumnsGroup.children.length) terrainColumnsGroup.remove(terrainColumnsGroup.children[0]);
  terrainColumnMeshes.clear();
  const { minX, maxX, minZ, maxZ } = getBounds();
  for (let gx = minX; gx <= maxX; gx++) {
    for (let gz = minZ; gz <= maxZ; gz++) {
      rebuildTerrainColumnAt(gx, gz);
    }
  }
}

export function refreshWaterFX() {
  while (waterFxGroup.children.length) waterFxGroup.remove(waterFxGroup.children[0]);
  const { minX, maxX, minZ, maxZ } = getBounds();
  const dirs = [
    { dx: 1, dz: 0 },
    { dx: -1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
  ];

  for (const [key, g] of groundCells.entries()) {
    const [gx, gz] = key.split(',').map(Number);
    const elev = getTileElevation(gx, gz);
    const baseY = elev * ELEVATION_STEP;

    if (g.id === 'terrain_beach') {
      dirs.forEach(({ dx, dz }) => {
        const nk = cellKey(gx + dx, gz + dz);
        if (groundCells.get(nk)?.id === 'water_ocean') {
          const foam = buildBeachFoamEdge(dx, dz);
          foam.position.set(gx, baseY, gz);
          waterFxGroup.add(foam);
        }
      });
    }

    if (WATER_TILE_IDS.has(g.id)) {
      dirs.forEach(({ dx, dz }) => {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) return;
        const nElev = getTileElevation(nx, nz);
        if (nElev < elev) {
          const dropH = (elev - nElev) * ELEVATION_STEP;
          const wf = buildWaterfallCurtain(dx, dz, dropH);
          wf.position.set(gx, baseY, gz);
          waterFxGroup.add(wf);
        }
      });
    }
  }
  waterFxGroup.visible = state.layers.terrain;
}

export function syncAllObjectElevations() {
  for (const [key, g] of groundCells.entries()) {
    const [gx, gz] = key.split(',').map(Number);
    g.mesh.position.y = getTileBaseY(gx, gz);
  }
  for (const p of propInstances.values()) {
    p.mesh.position.y = getFootprintBaseY(p.gx, p.gz, p.effW, p.effD) + p.yOff;
  }
  for (const f of freeInstances.values()) {
    const baseY = getTileBaseY(Math.round(f.x), Math.round(f.z));
    f.mesh.position.y = baseY + f.y;
  }
}

export function setTileElevation(gx, gz, newElev, recordHistory = false) {
  const { minX, maxX, minZ, maxZ } = getBounds();
  if (gx < minX || gx > maxX || gz < minZ || gz > maxZ) return false;
  const clamped = Math.max(MIN_ELEVATION, Math.min(MAX_ELEVATION, Math.round(newElev)));
  const cur = getTileElevation(gx, gz);
  if (clamped === cur) return false;

  if (recordHistory) pushUndo();
  const key = cellKey(gx, gz);
  if (clamped === 0) tileElevations.delete(key);
  else tileElevations.set(key, clamped);

  rebuildTerrainColumnAt(gx, gz);
  rebuildTerrainColumnAt(gx + 1, gz);
  rebuildTerrainColumnAt(gx - 1, gz);
  rebuildTerrainColumnAt(gx, gz + 1);
  rebuildTerrainColumnAt(gx, gz - 1);
  syncAllObjectElevations();
  refreshWaterFX();
  if (recordHistory) emit('project:dirty');
  return true;
}

const LANDFORM_STAMPS = {
  stamp_peak: [
    [2, 2, 2, 2],
    [2, 4, 4, 2],
    [2, 4, 5, 2],
    [2, 2, 2, 2],
  ],
  stamp_hill: [
    [1, 1, 1],
    [1, 2, 1],
    [1, 1, 1],
  ],
  stamp_valley: [
    [-1, -1, -1],
    [-1, -2, -1],
    [-1, -1, -1],
  ],
  stamp_gorge: [
    [-2, -3, -3, -2],
    [-2, -3, -3, -2],
    [-2, -3, -3, -2],
    [-2, -3, -3, -2],
  ],
};

export function getTerrainBrushSize(brushType) {
  if (brushType === 'stamp_peak' || brushType === 'stamp_gorge') return 4;
  if (brushType === 'stamp_hill' || brushType === 'stamp_valley') return 3;
  return 1;
}

export function applyTerrainBrushAt(gx, gz, brushType, recordHistory = false) {
  const { minX, maxX, minZ, maxZ } = getBounds();
  if (gx < minX || gx > maxX || gz < minZ || gz > maxZ) return false;

  if (brushType === 'raise') {
    return setTileElevation(gx, gz, getTileElevation(gx, gz) + 1, recordHistory);
  }
  if (brushType === 'lower') {
    return setTileElevation(gx, gz, getTileElevation(gx, gz) - 1, recordHistory);
  }
  if (brushType === 'flatten') {
    return setTileElevation(gx, gz, state.flattenTarget, recordHistory);
  }

  const stamp = LANDFORM_STAMPS[brushType];
  if (!stamp) return false;
  if (recordHistory) pushUndo();

  const size = stamp.length;
  const offset = Math.floor(size / 2);
  let changed = false;
  for (let dz = 0; dz < size; dz++) {
    for (let dx = 0; dx < size; dx++) {
      const tx = gx + dx - offset;
      const tz = gz + dz - offset;
      if (tx < minX || tx > maxX || tz < minZ || tz > maxZ) continue;
      const targetE = Math.max(MIN_ELEVATION, Math.min(MAX_ELEVATION, stamp[dz][dx]));
      const key = cellKey(tx, tz);
      if (targetE === 0) tileElevations.delete(key);
      else tileElevations.set(key, targetE);
      changed = true;
    }
  }
  if (changed) {
    rebuildAllTerrainColumns();
    syncAllObjectElevations();
    refreshWaterFX();
    if (recordHistory) emit('project:dirty');
  }
  return changed;
}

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
  waterFxGroup.visible = state.layers.terrain;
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
    for (const key of Array.from(tileElevations.keys())) {
      const [gx, gz] = key.split(',').map(Number);
      if (gx < minX || gx > maxX || gz < minZ || gz > maxZ) {
        tileElevations.delete(key);
      }
    }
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

  rebuildAllTerrainColumns();
  syncAllObjectElevations();
  refreshWaterFX();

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
    mesh.position.set(gx, getTileBaseY(gx, gz), gz);
    mesh.rotation.y = (rotStep * Math.PI) / 2;
    mesh.visible = state.layers.terrain;
    worldGroup.add(mesh);
    groundCells.set(key, { id: assetId, rot: rotStep, mesh });
    refreshWaterFX();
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
  const baseY = getFootprintBaseY(gx, gz, effW, effD);
  const mesh = instantiateAsset(assetId, scale, 0.0);
  mesh.position.set(cx, baseY + yOff, cz);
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
  const baseY = getTileBaseY(Math.round(x), Math.round(z));
  mesh.position.set(x, baseY + yOff, z);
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
  const baseY = getTileBaseY(Math.round(fp.x), Math.round(fp.z));
  mesh.position.set(fp.x, baseY + fp.y, fp.z);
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
  tileElevations.clear();
  groundCells.clear();
  propInstances.clear();
  propOccupancy.clear();
  freeInstances.clear();
  state.pins = [];
  rebuildAllTerrainColumns();
  refreshWaterFX();
  emit('deselect');
  emit('pins:refresh');
  updateTileCounter();
  if (recordHistory) emit('project:dirty');
}

export function serializeCurrentSheet() {
  const elevations = Array.from(tileElevations.entries())
    .filter(([, e]) => e !== 0)
    .map(([k, e]) => {
      const [gx, gz] = k.split(',').map(Number);
      return { gx, gz, e };
    });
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
    elevations,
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

  (data.elevations || []).forEach(ev => {
    const clamped = Math.max(MIN_ELEVATION, Math.min(MAX_ELEVATION, Math.round(ev.e || 0)));
    if (clamped !== 0) tileElevations.set(cellKey(ev.gx, ev.gz), clamped);
  });
  rebuildAllTerrainColumns();

  (data.grounds || []).forEach(g => placeAt(g.gx, g.gz, g.id, g.rot || 0, false));
  (data.props || []).forEach(p => placeAt(p.gx, p.gz, p.id, p.rot || 0, false, p.scale ?? 1.0, p.yOff ?? 0.0));
  (data.freeProps || []).forEach(f =>
    placeFreeProp(f.x, f.z, f.id, f.rotDeg || 0, f.scale ?? 1.0, f.y ?? 0, f.config, false)
  );
  refreshWaterFX();
  state.pins = Array.isArray(data.pins) ? data.pins.map(p => ({ ...p })) : [];
  applyLayerVisibility();
  emit('pins:refresh');
}

export function switchSheet(targetSheetId) {
  if (!CALENDAR_SHEETS.some(s => s.id === targetSheetId)) return;
  if (targetSheetId === state.activeSheetId) return;

  state.sheets[state.activeSheetId] = serializeCurrentSheet();
  state.activeSheetId = targetSheetId;
  state.activeSheetIndex = Math.max(0, CALENDAR_SHEETS.findIndex(s => s.id === targetSheetId));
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
  state.activeSheetIndex = Math.max(0, CALENDAR_SHEETS.findIndex(s => s.id === targetSheetId));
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
      state.activeSheetIndex = Math.max(0, CALENDAR_SHEETS.findIndex(s => s.id === state.activeSheetId));
      loadSheetData(state.sheets[state.activeSheetId] || null);
    } else {
      // Legacy v1/v2 single-sheet project
      state.sheets = {};
      state.activeSheetId = 'sheet_01';
      state.activeSheetIndex = 0;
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

  if (state.tool === 'terrain') {
    const sz = getTerrainBrushSize(state.terrainBrush);
    const color =
      state.terrainBrush === 'raise' || state.terrainBrush === 'stamp_peak' || state.terrainBrush === 'stamp_hill'
        ? '#10b981'
        : state.terrainBrush === 'lower' || state.terrainBrush === 'stamp_valley' || state.terrainBrush === 'stamp_gorge'
          ? '#f59e0b'
          : '#38bdf8';
    ghostFootprintMesh = new THREE.Mesh(
      new THREE.BoxGeometry(sz - 0.04, 0.08, sz - 0.04),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.42 })
    );
    ghostFootprintMesh.position.y = 0.04;
    ghostGroup.add(ghostFootprintMesh);
    return;
  }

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

// ==========================================
// PENDING BUNDLE PLACEMENT PREVIEW & COMMIT
// ==========================================

function rotateXZ(dx, dz, rotSteps) {
  if (rotSteps === 1) return { x: dz, z: -dx };
  if (rotSteps === 2) return { x: -dx, z: -dz };
  if (rotSteps === 3) return { x: -dz, z: dx };
  return { x: dx, z: dz };
}

function getBundleLocalCenter(sheetData) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const include = (x, z) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  };
  (sheetData.grounds || []).forEach(g => include(g.gx, g.gz));
  (sheetData.elevations || []).forEach(e => include(e.gx, e.gz));
  (sheetData.props || []).forEach(p => {
    const meta = getAssetMeta(p.id);
    const { effW, effD } = meta ? getEffectiveFootprint(meta, p.rot || 0) : { effW: 1, effD: 1 };
    include(p.gx, p.gz);
    include(p.gx + effW - 1, p.gz + effD - 1);
  });
  (sheetData.freeProps || []).forEach(f => include(Math.round(f.x), Math.round(f.z)));
  if (!isFinite(minX)) return { cx: 0, cz: 0 };
  return {
    cx: Math.round((minX + maxX) / 2),
    cz: Math.round((minZ + maxZ) / 2),
  };
}

export function getTransformedPendingBundle() {
  const pb = state.pendingBundle;
  if (!pb || !pb.sheetData) return null;
  const sd = pb.sheetData;
  const rotSteps = (((pb.rotation || 0) / 90) % 4 + 4) % 4;
  const ox = Math.round(pb.offsetX || 0);
  const oz = Math.round(pb.offsetZ || 0);
  const { cx, cz } = getBundleLocalCenter(sd);
  const { centerX, centerZ } = getBounds();
  const baseShiftX = Math.round(centerX) - cx + ox;
  const baseShiftZ = Math.round(centerZ) - cz + oz;

  const xformTile = (gx, gz) => {
    const r = rotateXZ(gx - cx, gz - cz, rotSteps);
    return { gx: Math.round(r.x + cx + baseShiftX), gz: Math.round(r.z + cz + baseShiftZ) };
  };

  const elevations = (sd.elevations || []).map(ev => {
    const t = xformTile(ev.gx, ev.gz);
    return { gx: t.gx, gz: t.gz, e: ev.e };
  });
  const elevLookup = new Map();
  elevations.forEach(ev => elevLookup.set(cellKey(ev.gx, ev.gz), ev.e));

  const grounds = (sd.grounds || []).map(g => {
    const t = xformTile(g.gx, g.gz);
    return { gx: t.gx, gz: t.gz, id: g.id, rot: ((g.rot || 0) + rotSteps) % 4 };
  });

  const props = (sd.props || []).map(p => {
    const meta = getAssetMeta(p.id);
    const { effW: origW, effD: origD } = meta ? getEffectiveFootprint(meta, p.rot || 0) : { effW: 1, effD: 1 };
    const pcx = p.gx + (origW - 1) / 2;
    const pcz = p.gz + (origD - 1) / 2;
    const r = rotateXZ(pcx - cx, pcz - cz, rotSteps);
    const newRot = ((p.rot || 0) + rotSteps) % 4;
    const { effW, effD } = meta ? getEffectiveFootprint(meta, newRot) : { effW: origW, effD: origD };
    const newGx = Math.round(r.x + cx + baseShiftX - (effW - 1) / 2);
    const newGz = Math.round(r.z + cz + baseShiftZ - (effD - 1) / 2);
    return {
      gx: newGx,
      gz: newGz,
      id: p.id,
      rot: newRot,
      effW,
      effD,
      scale: p.scale ?? 1.0,
      yOff: p.yOff ?? 0.0,
    };
  });

  const freeProps = (sd.freeProps || []).map(f => {
    const r = rotateXZ(f.x - cx, f.z - cz, rotSteps);
    return {
      ...f,
      x: r.x + cx + baseShiftX,
      z: r.z + cz + baseShiftZ,
      rotDeg: ((f.rotDeg || 0) + rotSteps * 90) % 360,
    };
  });

  let bMinX = Infinity, bMaxX = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;
  const expand = (x, z) => {
    if (x < bMinX) bMinX = x;
    if (x > bMaxX) bMaxX = x;
    if (z < bMinZ) bMinZ = z;
    if (z > bMaxZ) bMaxZ = z;
  };
  elevations.forEach(e => expand(e.gx, e.gz));
  grounds.forEach(g => expand(g.gx, g.gz));
  props.forEach(p => {
    expand(p.gx, p.gz);
    expand(p.gx + p.effW - 1, p.gz + p.effD - 1);
  });
  freeProps.forEach(f => expand(Math.round(f.x), Math.round(f.z)));
  if (!isFinite(bMinX)) {
    bMinX = bMaxX = bMinZ = bMaxZ = 0;
  }

  return {
    elevations,
    elevLookup,
    grounds,
    props,
    freeProps,
    bounds: { minX: bMinX, maxX: bMaxX, minZ: bMinZ, maxZ: bMaxZ },
  };
}

export function clearPendingBundlePreview() {
  while (bundlePreviewGroup.children.length) {
    bundlePreviewGroup.remove(bundlePreviewGroup.children[0]);
  }
}

function applyPreviewOpacity(obj, isOOB) {
  obj.traverse(c => {
    if (c.isMesh && c.material) {
      c.material = c.material.clone();
      c.material.transparent = true;
      c.material.opacity = isOOB ? 0.65 : 0.78;
      if (isOOB && c.material.color) {
        c.material.color.lerp(new THREE.Color('#ef4444'), 0.65);
      }
      c.castShadow = false;
    }
  });
}

export function rebuildPendingBundlePreview() {
  clearPendingBundlePreview();
  const pb = state.pendingBundle;
  if (!pb || !pb.sheetData) return;

  const tx = getTransformedPendingBundle();
  if (!tx) return;

  const { minX, maxX, minZ, maxZ } = getBounds();
  const isTileOOB = (gx, gz) => gx < minX || gx > maxX || gz < minZ || gz > maxZ;
  const getPreviewElev = (gx, gz) => {
    const k = cellKey(gx, gz);
    if (tx.elevLookup.has(k)) return tx.elevLookup.get(k);
    return pb.mode === 'replace' ? 0 : getTileElevation(gx, gz);
  };

  let oobCount = 0;

  // Ground tiles
  tx.grounds.forEach(g => {
    const oob = isTileOOB(g.gx, g.gz);
    if (oob) oobCount++;
    const mesh = instantiateAsset(g.id, 1.0, 0.0);
    const baseY = getPreviewElev(g.gx, g.gz) * ELEVATION_STEP;
    mesh.position.set(g.gx, baseY + 0.02, g.gz);
    mesh.rotation.y = (g.rot * Math.PI) / 2;
    applyPreviewOpacity(mesh, oob);
    bundlePreviewGroup.add(mesh);
  });

  // Grid props / buildings
  tx.props.forEach(p => {
    const cells = getCoveredCells(p.gx, p.gz, p.effW, p.effD);
    const oob = cells.some(c => isTileOOB(c.x, c.z));
    if (oob) oobCount++;
    let maxE = MIN_ELEVATION;
    cells.forEach(c => {
      const e = getPreviewElev(c.x, c.z);
      if (e > maxE) maxE = e;
    });
    const mesh = instantiateAsset(p.id, p.scale, 0.0);
    mesh.position.set(p.gx + (p.effW - 1) / 2, maxE * ELEVATION_STEP + p.yOff + 0.02, p.gz + (p.effD - 1) / 2);
    mesh.rotation.y = (p.rot * Math.PI) / 2;
    applyPreviewOpacity(mesh, oob);
    bundlePreviewGroup.add(mesh);
  });

  // Free props
  tx.freeProps.forEach(f => {
    const oob = isTileOOB(Math.round(f.x), Math.round(f.z));
    if (oob) oobCount++;
    const mesh = createFreePropMesh(f.id, f.config || {});
    const baseY = getPreviewElev(Math.round(f.x), Math.round(f.z)) * ELEVATION_STEP;
    mesh.position.set(f.x, baseY + (f.y || 0) + 0.02, f.z);
    mesh.rotation.y = (f.rotDeg * Math.PI) / 180;
    mesh.scale.setScalar(f.scale ?? 1.0);
    applyPreviewOpacity(mesh, oob);
    bundlePreviewGroup.add(mesh);
  });

  // Clear bounding-box outline around the bundle footprint
  const bw = tx.bounds.maxX - tx.bounds.minX + 1;
  const bd = tx.bounds.maxZ - tx.bounds.minZ + 1;
  const bcx = (tx.bounds.minX + tx.bounds.maxX) / 2;
  const bcz = (tx.bounds.minZ + tx.bounds.maxZ) / 2;
  const boxGeo = new THREE.BoxGeometry(bw + 0.08, 0.22, bd + 0.08);
  const edges = new THREE.EdgesGeometry(boxGeo);
  const line = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: oobCount > 0 ? '#ef4444' : '#10b981' })
  );
  line.position.set(bcx, 0.14, bcz);
  bundlePreviewGroup.add(line);

  pb.oobCount = oobCount;
  emit('bundle:updated', pb);
}

export function nudgePendingBundle(dx, dz) {
  if (!state.pendingBundle) return;
  state.pendingBundle.offsetX = (state.pendingBundle.offsetX || 0) + dx;
  state.pendingBundle.offsetZ = (state.pendingBundle.offsetZ || 0) + dz;
  rebuildPendingBundlePreview();
}

export function rotatePendingBundle() {
  if (!state.pendingBundle) return;
  state.pendingBundle.rotation = ((state.pendingBundle.rotation || 0) + 90) % 360;
  rebuildPendingBundlePreview();
}

export function centerPendingBundle() {
  if (!state.pendingBundle) return;
  state.pendingBundle.offsetX = 0;
  state.pendingBundle.offsetZ = 0;
  rebuildPendingBundlePreview();
}

export function setPendingBundleMode(mode) {
  if (!state.pendingBundle) return;
  state.pendingBundle.mode = mode === 'replace' ? 'replace' : 'merge';
  rebuildPendingBundlePreview();
}

export function expandIslandToFitPendingBundle() {
  const tx = getTransformedPendingBundle();
  if (!tx) return;
  const { minX, maxX, minZ, maxZ } = getBounds();
  const reqMinX = Math.min(minX, tx.bounds.minX);
  const reqMaxX = Math.max(maxX, tx.bounds.maxX);
  const reqMinZ = Math.min(minZ, tx.bounds.minZ);
  const reqMaxZ = Math.max(maxZ, tx.bounds.maxZ);
  const neededW = Math.min(28, Math.max(state.islandW, reqMaxX - reqMinX + 1, (Math.max(Math.abs(tx.bounds.minX), Math.abs(tx.bounds.maxX)) + 1) * 2));
  const neededD = Math.min(28, Math.max(state.islandD, reqMaxZ - reqMinZ + 1, (Math.max(Math.abs(tx.bounds.minZ), Math.abs(tx.bounds.maxZ)) + 1) * 2));
  pushUndo();
  rebuildIsland(neededW, neededD, false);
  rebuildPendingBundlePreview();
  showToast(`Expanded island to ${state.islandW}×${state.islandD}`);
}

export function cancelPendingBundle() {
  state.pendingBundle = null;
  clearPendingBundlePreview();
  emit('bundle:placementEnd');
  showToast('Bundle placement cancelled');
}

export function commitPendingBundle() {
  const pb = state.pendingBundle;
  if (!pb || !pb.sheetData) return;
  const tx = getTransformedPendingBundle();
  if (!tx) return;

  pushUndo();

  if (pb.mode === 'replace') {
    clearMap(false);
  }

  const { minX, maxX, minZ, maxZ } = getBounds();
  const inBounds = (gx, gz) => gx >= minX && gx <= maxX && gz >= minZ && gz <= maxZ;

  // Apply elevations
  tx.elevations.forEach(ev => {
    if (!inBounds(ev.gx, ev.gz)) return;
    const clamped = Math.max(MIN_ELEVATION, Math.min(MAX_ELEVATION, Math.round(ev.e || 0)));
    const k = cellKey(ev.gx, ev.gz);
    if (clamped === 0) tileElevations.delete(k);
    else tileElevations.set(k, clamped);
  });
  rebuildAllTerrainColumns();

  // Apply ground tiles
  tx.grounds.forEach(g => {
    if (!inBounds(g.gx, g.gz)) return;
    placeAt(g.gx, g.gz, g.id, g.rot, false);
  });

  // Apply grid props (in merge mode, clear colliding props inside bundle footprint first)
  tx.props.forEach(p => {
    const cells = getCoveredCells(p.gx, p.gz, p.effW, p.effD);
    if (cells.some(c => !inBounds(c.x, c.z))) return;
    cells.forEach(c => {
      const occ = propOccupancy.get(cellKey(c.x, c.z));
      if (occ !== undefined) removePropInstance(occ, false);
    });
    placeAt(p.gx, p.gz, p.id, p.rot, false, p.scale, p.yOff);
  });

  // Apply free props
  tx.freeProps.forEach(f => {
    if (!inBounds(Math.round(f.x), Math.round(f.z))) return;
    placeFreeProp(f.x, f.z, f.id, f.rotDeg, f.scale ?? 1.0, f.y ?? 0, f.config || null, false);
  });

  syncAllObjectElevations();
  refreshWaterFX();

  // Save strictly to the active sheet slot
  state.sheets[state.activeSheetId] = serializeCurrentSheet();
  state.pendingBundle = null;
  clearPendingBundlePreview();
  emit('bundle:placementEnd');
  emit('project:dirty');
  showToast('Placed bundle onto active sheet!');
}

on('bundle:placementStart', () => {
  rebuildPendingBundlePreview();
});
