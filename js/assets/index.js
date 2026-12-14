import * as THREE from 'three';
import { importedModels, customPrefabs } from '../state.js';
import { applyTintToObject } from '../engine/geometry.js';
import { TERRAIN_BUILDERS } from './terrain.js';
import { LARGE_BUILDING_BUILDERS } from './buildingsLarge.js';
import { SMALL_BUILDING_BUILDERS } from './buildingsSmall.js';
import { createPosablePerson } from './people.js';
import { FREE_PROP_BUILDERS } from './freeProps.js';

const PROCEDURAL_BUILDERS = {
  ...TERRAIN_BUILDERS,
  ...LARGE_BUILDING_BUILDERS,
  ...SMALL_BUILDING_BUILDERS,
};

export function createProceduralAsset(id) {
  const g = new THREE.Group();
  const builder = PROCEDURAL_BUILDERS[id];
  if (builder) builder(g);
  return g;
}

export function createFreePropMesh(id, config = {}) {
  if (id === 'free_person') return createPosablePerson(config);
  if (customPrefabs.has(id)) return instantiateAsset(id, 1.0, 0.0);
  if (importedModels.has(id)) return importedModels.get(id).template.clone(true);

  const g = new THREE.Group();
  const col = config.color || '#dc2626';
  const builder = FREE_PROP_BUILDERS[id];
  if (builder) builder(g, col, config);
  return g;
}

export function instantiateSingleModel(id) {
  if (importedModels.has(id)) return importedModels.get(id).template.clone(true);
  return createProceduralAsset(id);
}

export function instantiateAsset(id, scale = 1.0, yOff = 0.0) {
  const wrapper = new THREE.Group();
  if (customPrefabs.has(id)) {
    const prefab = customPrefabs.get(id);
    prefab.parts.forEach(part => {
      if (part.visible === false) return;
      const m = instantiateSingleModel(part.assetId);
      m.position.set(part.px, part.py, part.pz);
      m.scale.set(part.sx, part.sy, part.sz);
      m.rotation.y = (part.ry * Math.PI) / 180;
      applyTintToObject(m, part.tint);
      wrapper.add(m);
    });
  } else {
    wrapper.add(instantiateSingleModel(id));
  }
  if (scale !== 1.0) wrapper.scale.setScalar(scale);
  if (yOff !== 0.0) wrapper.position.y += yOff;
  return wrapper;
}
