import * as THREE from 'three';
import { ASSETS } from './config/catalog.js';

export const ELEVATION_STEP = 0.45;
export const MIN_ELEVATION = -3;
export const MAX_ELEVATION = 5;

export const state = {
  activeSheetId: 'sheet_01',
  activeSheetIndex: 0,
  sheets: {}, // sheetId -> serialized sheet snapshot
  pendingBundle: null, // { sheetData, offsetX: 0, offsetZ: 0, rotation: 0, mode: 'merge' }
  islandW: 16,
  islandD: 16,
  tool: 'place', // 'place' | 'free' | 'select' | 'erase' | 'pin' | 'terrain'
  terrainBrush: 'raise', // 'raise' | 'lower' | 'flatten' | 'stamp_peak' | 'stamp_hill' | 'stamp_valley' | 'stamp_gorge'
  flattenTarget: 0,
  activeTab: 'roads',
  selectedAssetId: 'road_straight',
  selectedFreeId: 'free_person',
  rotationStep: 0, // 0, 1, 2, 3 (90 deg for grid)
  freeRotDeg: 0,   // 0..360 for free props
  freeScale: 1.0,
  freeSnap: false,
  personCfg: { role: 'anak_lk', pose: 'standing', item: 'book', color: '#3b82f6' },
  vehicleCfg: { color: '#dc2626', hasRider: true },
  theme: 'tk',
  bgMode: 'solid', // 'solid' | 'gradient' | 'transparent'
  bgColor: '#eef2e6',
  bgGradientTop: '#e8f1f5',
  bgGradientBottom: '#f7f5ee',
  terrainColors: {
    grass: '#a8cf7a',
    soil: '#8c6d4f',
    plaza: '#ded9cc',
  },
  layers: {
    terrain: true,
    buildings: true,
    nature: true,
    vehicles: true,
    people: true,
  },
  pins: [], // { uid, num, label, x, y, z }
  exportPreset: 'a3_portrait_300',
  exportWidth: 3508,
  exportHeight: 4961,
  exportScale: 1,
  showGrid: true,
  showSafeZone: true,
  showPins: true,
  isPanning: false,
  isDraggingFree: false,
  isPainting: false,
  isErasing: false,
  spacePressed: false,
  serverOnline: false,
  authUser: null,
  activeProjectSlug: null,
  activeProjectName: 'Unsaved Draft',
  serverAutoSave: true,
  panStart: { x: 0, y: 0 },
  camTarget: new THREE.Vector3(0, 0, 0),
  camZoom: 0.95,
  undoStack: [],
  redoStack: [],
  selectedObj: null, // { kind: 'grid'|'free', uid }
  editorOpen: false,
  importedFiles: new Map(), // assetId -> { id, name, mainFileName, format, mimeType, files: [{ name, mimeType, buffer }], transform }
};

// Registries
export const importedModels = new Map();
export const customPrefabs = new Map();

// Map Data
export const tileElevations = new Map(); // "gx,gz" -> integer (-3..+5), default 0
export const groundCells = new Map();   // "gx,gz" -> { id, rot, mesh }
export const propInstances = new Map(); // uid -> { uid, id, gx, gz, rot, effW, effD, scale, yOff, mesh, cells }
export const propOccupancy = new Map(); // "gx,gz" -> uid
export const freeInstances = new Map(); // uid -> { uid, id, x, y, z, rotDeg, scale, config, mesh }

let nextUid = 1;
export function allocUid() {
  return nextUid++;
}

export function getBounds() {
  const minX = -Math.floor(state.islandW / 2);
  const maxX = minX + state.islandW - 1;
  const minZ = -Math.floor(state.islandD / 2);
  const maxZ = minZ + state.islandD - 1;
  const centerX = minX + state.islandW / 2 - 0.5;
  const centerZ = minZ + state.islandD / 2 - 0.5;
  return { minX, maxX, minZ, maxZ, centerX, centerZ };
}

export function getAssetMeta(id) {
  for (const key of ['roads', 'water', 'large', 'small', 'nature']) {
    const found = ASSETS[key]?.find(a => a.id === id);
    if (found) return found;
  }
  if (customPrefabs.has(id)) {
    const p = customPrefabs.get(id);
    return {
      id,
      name: p.name,
      layer: 'prop',
      w: p.w || 1,
      d: p.d || 1,
      placementMode: p.placementMode || 'grid',
      isPrefab: true,
    };
  }
  if (importedModels.has(id)) {
    const m = importedModels.get(id);
    return { id, name: m.name, layer: 'prop', w: 1, d: 1, isImported: true };
  }
  return null;
}

export function getFreeMeta(id) {
  const f = ASSETS.free.find(a => a.id === id);
  if (f) return f;
  if (customPrefabs.has(id)) {
    const p = customPrefabs.get(id);
    return { id, name: p.name, icon: '🏗️', type: 'prefab', isPrefab: true };
  }
  if (importedModels.has(id)) {
    return { id, name: importedModels.get(id).name, icon: '🧊', type: 'imported' };
  }
  return null;
}
