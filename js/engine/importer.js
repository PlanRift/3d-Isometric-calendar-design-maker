import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { state, importedModels } from '../state.js';
import { rebuildGhost } from './mapManager.js';
import { showToast } from '../ui/toast.js';
import { emit } from '../events.js';

function guessMimeType(fileName) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.bin')) return 'application/octet-stream';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.obj') || lower.endsWith('.mtl')) return 'text/plain';
  if (lower.endsWith('.fbx')) return 'application/octet-stream';
  return 'application/octet-stream';
}

function normalizeImportedRoot(root, savedTransform = null) {
  let transform = savedTransform;
  if (!transform) {
    const box3 = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box3.getSize(size);
    box3.getCenter(center);
    const normScale = 0.88 / Math.max(size.x, size.z, 0.001);
    transform = {
      normScale,
      offsetX: -center.x * normScale,
      offsetY: -box3.min.y * normScale,
      offsetZ: -center.z * normScale,
    };
  }
  root.scale.multiplyScalar(transform.normScale);
  root.position.set(transform.offsetX, transform.offsetY, transform.offsetZ);
  root.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  const container = new THREE.Group();
  container.add(root);
  return { container, transform };
}

function loadThreeObjectFromBuffers(mainFileName, format, cachedFiles) {
  return new Promise((resolve, reject) => {
    const urlMap = new Map();
    const createdUrls = [];

    for (const f of cachedFiles) {
      const blob = new Blob([f.buffer], { type: f.mimeType || guessMimeType(f.name) });
      const url = URL.createObjectURL(blob);
      urlMap.set(f.name.toLowerCase(), url);
      createdUrls.push(url);
    }

    const cleanup = () => {
      createdUrls.forEach(u => URL.revokeObjectURL(u));
    };

    const manager = new THREE.LoadingManager();
    manager.setURLModifier(url => {
      const base = decodeURIComponent(url.split('/').pop().split('?')[0]).toLowerCase();
      return urlMap.get(base) || url;
    });

    const mainLower = mainFileName.toLowerCase();
    const mainUrl = urlMap.get(mainLower);
    if (!mainUrl) {
      cleanup();
      reject(new Error(`Missing main model buffer: ${mainFileName}`));
      return;
    }

    const finishOk = obj => {
      cleanup();
      resolve(obj);
    };
    const finishErr = err => {
      cleanup();
      reject(err);
    };

    if (format === 'glb' || format === 'gltf') {
      new GLTFLoader(manager).load(mainUrl, g => finishOk(g.scene), undefined, finishErr);
    } else if (format === 'obj') {
      const mtlUrl = urlMap.get(mainLower.replace(/\.obj$/, '.mtl'));
      if (mtlUrl) {
        new MTLLoader(manager).load(
          mtlUrl,
          mats => {
            mats.preload();
            const ol = new OBJLoader(manager);
            ol.setMaterials(mats);
            ol.load(mainUrl, finishOk, undefined, finishErr);
          },
          undefined,
          () => new OBJLoader(manager).load(mainUrl, finishOk, undefined, finishErr)
        );
      } else {
        new OBJLoader(manager).load(mainUrl, finishOk, undefined, finishErr);
      }
    } else if (format === 'fbx') {
      new FBXLoader(manager).load(mainUrl, finishOk, undefined, finishErr);
    } else {
      finishErr(new Error(`Unsupported 3D format: ${format}`));
    }
  });
}

/**
 * Reconstructs a 3D model mesh from raw cached ArrayBuffers under a persistent asset ID.
 */
export async function loadModelFromCachedEntry(entry, { select = false, silent = true } = {}) {
  const root = await loadThreeObjectFromBuffers(entry.mainFileName, entry.format, entry.files);
  const { container, transform } = normalizeImportedRoot(root, entry.transform || null);

  const storedEntry = {
    id: entry.id,
    name: entry.name,
    mainFileName: entry.mainFileName,
    format: entry.format,
    mimeType: entry.mimeType || guessMimeType(entry.mainFileName),
    files: entry.files,
    transform,
  };

  state.importedFiles.set(entry.id, storedEntry);
  importedModels.set(entry.id, { name: entry.name, template: container });

  if (select) {
    state.activeTab = 'imported';
    state.selectedAssetId = entry.id;
    emit('tool:set', 'place');
    emit('palette:refresh');
    rebuildGhost();
  }
  if (state.editorOpen) emit('editor:refreshLibrary');
  if (!silent) showToast(`Imported 3D: ${entry.name}`);
  return entry.id;
}

export async function handle3DFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length) return;

  // Read all raw ArrayBuffers upfront so no ephemeral blob URLs are kept long-term
  const rawFiles = await Promise.all(
    files.map(async file => ({
      name: file.name,
      mimeType: file.type || guessMimeType(file.name),
      buffer: await file.arrayBuffer(),
    }))
  );

  const companionFiles = rawFiles.filter(f => {
    const l = f.name.toLowerCase();
    return l.endsWith('.bin') || l.endsWith('.mtl') || l.endsWith('.png') || l.endsWith('.jpg') || l.endsWith('.jpeg') || l.endsWith('.webp');
  });

  const modelFiles = rawFiles.filter(f => /\.(glb|gltf|obj|fbx)$/i.test(f.name));
  if (!modelFiles.length) {
    showToast('Drop .glb, .gltf (+ .bin/.png), .obj (+ .mtl), or .fbx');
    return;
  }

  for (const mf of modelFiles) {
    const lower = mf.name.toLowerCase();
    const format = lower.endsWith('.glb')
      ? 'glb'
      : lower.endsWith('.gltf')
        ? 'gltf'
        : lower.endsWith('.obj')
          ? 'obj'
          : 'fbx';

    // Attach relevant companion buffers (.bin/textures for gltf, .mtl/textures for obj)
    let bundleFiles = [mf];
    if (format === 'gltf' || format === 'obj' || format === 'fbx') {
      bundleFiles = [mf, ...companionFiles];
    }

    const id = 'imp_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    const cleanName = mf.name.replace(/\.(glb|gltf|obj|fbx)$/i, '').slice(0, 22);

    try {
      await loadModelFromCachedEntry(
        {
          id,
          name: cleanName,
          mainFileName: mf.name,
          format,
          mimeType: mf.mimeType,
          files: bundleFiles,
          transform: null,
        },
        { select: false, silent: true }
      );
      const storedEntry = state.importedFiles.get(id);
      emit('model:uploaded', storedEntry);
      emit('palette:refresh');
      emit('project:dirty');
      emit('editor:openWithModel', id);
      showToast(`Uploaded "${cleanName}" — calibrate footprint & scale in Building Editor`);
    } catch (err) {
      console.error(err);
      showToast(`Failed to import: ${mf.name}`);
    }
  }
}
