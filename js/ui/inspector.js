import { PERSON_ROLES, PERSON_POSES, PERSON_ITEMS } from '../config/catalog.js';
import {
  state,
  propInstances,
  propOccupancy,
  freeInstances,
  getAssetMeta,
  getFreeMeta,
} from '../state.js';
import { selectionRing, selectionBox } from '../engine/scene.js';
import {
  cellKey,
  getEffectiveFootprint,
  getCoveredCells,
  canPlaceProp,
  pushUndo,
  rebuildFreePropMesh,
  removePropInstance,
  removeFreeInstance,
  getTileBaseY,
  getFootprintBaseY,
} from '../engine/mapManager.js';
import { showToast, populateSelect } from './toast.js';
import { on, emit } from '../events.js';

export function selectMapObject(kind, uid) {
  state.selectedObj = { kind, uid };
  const insp = document.getElementById('map-inspector');
  const pFields = document.getElementById('insp-person-fields');
  const vFields = document.getElementById('insp-vehicle-fields');
  const freeRotWrap = document.getElementById('insp-free-rot-wrap');
  const hint = document.getElementById('insp-hint');

  pFields.classList.add('hidden');
  vFields.classList.add('hidden');
  freeRotWrap.classList.add('hidden');
  hint.classList.add('hidden');
  selectionRing.visible = false;
  selectionBox.visible = false;

  if (kind === 'grid') {
    const inst = propInstances.get(uid);
    if (!inst) return deselectMapObject();
    const meta = getAssetMeta(inst.id);
    insp.classList.remove('hidden');
    document.getElementById('insp-badge').textContent = 'Grid Building';
    document.getElementById('insp-name').textContent = `${meta ? meta.name : inst.id} (${inst.effW}×${inst.effD})`;
    document.getElementById('insp-scale').value = inst.scale;
    document.getElementById('insp-scale-val').textContent = `${inst.scale.toFixed(2)}x`;
    document.getElementById('insp-y').value = inst.yOff;
    document.getElementById('insp-y-val').textContent = inst.yOff.toFixed(2);
    selectionBox.scale.set(inst.effW, 1, inst.effD);
    const baseY = getFootprintBaseY(inst.gx, inst.gz, inst.effW, inst.effD);
    selectionBox.position.set(inst.gx + (inst.effW - 1) / 2, baseY + 0.04, inst.gz + (inst.effD - 1) / 2);
    selectionBox.visible = true;
  } else {
    const fp = freeInstances.get(uid);
    if (!fp) return deselectMapObject();
    const meta = getFreeMeta(fp.id);
    insp.classList.remove('hidden');
    hint.classList.remove('hidden');
    freeRotWrap.classList.remove('hidden');
    document.getElementById('insp-badge').textContent = 'Free Prop';
    document.getElementById('insp-name').textContent = meta ? meta.name : fp.id;
    document.getElementById('insp-rot').value = fp.rotDeg;
    document.getElementById('insp-rot-val').textContent = `${Math.round(fp.rotDeg)}°`;
    document.getElementById('insp-scale').value = fp.scale;
    document.getElementById('insp-scale-val').textContent = `${fp.scale.toFixed(2)}x`;
    document.getElementById('insp-y').value = fp.y;
    document.getElementById('insp-y-val').textContent = fp.y.toFixed(2);

    if (meta?.type === 'person') {
      pFields.classList.remove('hidden');
      document.getElementById('insp-p-role').value = fp.config.role || 'anak_lk';
      document.getElementById('insp-p-pose').value = fp.config.pose || 'standing';
      document.getElementById('insp-p-item').value = fp.config.item || 'none';
      document.getElementById('insp-p-color').value = fp.config.color || '#3b82f6';
    } else if (meta?.type === 'vehicle') {
      vFields.classList.remove('hidden');
      document.getElementById('insp-v-color').value = fp.config.color || '#dc2626';
      document.getElementById('insp-v-rider-wrap').classList.toggle('hidden', !meta.hasRider);
      document.getElementById('insp-v-rider').checked = fp.config.hasRider !== false;
    }

    const baseY = getTileBaseY(Math.round(fp.x), Math.round(fp.z));
    selectionRing.position.set(fp.x, baseY + fp.y + 0.04, fp.z);
    selectionRing.visible = true;
  }
}

export function deselectMapObject() {
  state.selectedObj = null;
  document.getElementById('map-inspector').classList.add('hidden');
  selectionRing.visible = false;
  selectionBox.visible = false;
}

function updateSelectedFreeConfig(key, val) {
  if (state.selectedObj?.kind !== 'free') return;
  const fp = freeInstances.get(state.selectedObj.uid);
  if (!fp) return;
  fp.config[key] = val;
  rebuildFreePropMesh(fp);
  emit('project:dirty');
}

export function initInspector() {
  on('deselect', deselectMapObject);

  populateSelect(document.getElementById('insp-p-role'), PERSON_ROLES);
  populateSelect(document.getElementById('insp-p-pose'), PERSON_POSES);
  populateSelect(document.getElementById('insp-p-item'), PERSON_ITEMS);

  document.getElementById('insp-close').addEventListener('click', deselectMapObject);

  document.getElementById('insp-scale').addEventListener('input', e => {
    const val = parseFloat(e.target.value);
    document.getElementById('insp-scale-val').textContent = `${val.toFixed(2)}x`;
    if (state.selectedObj?.kind === 'grid') {
      const inst = propInstances.get(state.selectedObj.uid);
      if (inst) {
        inst.scale = val;
        inst.mesh.scale.setScalar(val);
        emit('project:dirty');
      }
    } else if (state.selectedObj?.kind === 'free') {
      const fp = freeInstances.get(state.selectedObj.uid);
      if (fp) {
        fp.scale = val;
        fp.mesh.scale.setScalar(val);
        emit('project:dirty');
      }
    }
  });

  document.getElementById('insp-y').addEventListener('input', e => {
    const val = parseFloat(e.target.value);
    document.getElementById('insp-y-val').textContent = val.toFixed(2);
    if (state.selectedObj?.kind === 'grid') {
      const inst = propInstances.get(state.selectedObj.uid);
      if (inst) {
        inst.yOff = val;
        inst.mesh.position.y = getFootprintBaseY(inst.gx, inst.gz, inst.effW, inst.effD) + val;
        emit('project:dirty');
      }
    } else if (state.selectedObj?.kind === 'free') {
      const fp = freeInstances.get(state.selectedObj.uid);
      if (fp) {
        fp.y = val;
        const baseY = getTileBaseY(Math.round(fp.x), Math.round(fp.z));
        fp.mesh.position.y = baseY + val;
        selectionRing.position.y = baseY + val + 0.04;
        emit('project:dirty');
      }
    }
  });

  document.getElementById('insp-rot').addEventListener('input', e => {
    if (state.selectedObj?.kind !== 'free') return;
    const fp = freeInstances.get(state.selectedObj.uid);
    if (!fp) return;
    fp.rotDeg = parseFloat(e.target.value);
    fp.mesh.rotation.y = (fp.rotDeg * Math.PI) / 180;
    document.getElementById('insp-rot-val').textContent = `${Math.round(fp.rotDeg)}°`;
    emit('project:dirty');
  });

  document.getElementById('insp-p-role').addEventListener('change', e => updateSelectedFreeConfig('role', e.target.value));
  document.getElementById('insp-p-pose').addEventListener('change', e => updateSelectedFreeConfig('pose', e.target.value));
  document.getElementById('insp-p-item').addEventListener('change', e => updateSelectedFreeConfig('item', e.target.value));
  document.getElementById('insp-p-color').addEventListener('input', e => updateSelectedFreeConfig('color', e.target.value));
  document.getElementById('insp-v-color').addEventListener('input', e => updateSelectedFreeConfig('color', e.target.value));
  document.getElementById('insp-v-rider').addEventListener('change', e => updateSelectedFreeConfig('hasRider', e.target.checked));

  document.getElementById('insp-rotate').addEventListener('click', () => {
    if (!state.selectedObj) return;
    if (state.selectedObj.kind === 'free') {
      const fp = freeInstances.get(state.selectedObj.uid);
      if (!fp) return;
      fp.rotDeg = (fp.rotDeg + 90) % 360;
      fp.mesh.rotation.y = (fp.rotDeg * Math.PI) / 180;
      selectMapObject('free', fp.uid);
    } else {
      const inst = propInstances.get(state.selectedObj.uid);
      if (!inst) return;
      const meta = getAssetMeta(inst.id);
      const nextRot = (inst.rot + 1) % 4;
      const { effW, effD } = getEffectiveFootprint(meta, nextRot);
      if (!canPlaceProp(inst.gx, inst.gz, effW, effD, inst.uid)) {
        return showToast('Not enough space to rotate');
      }
      pushUndo();
      inst.cells.forEach(k => propOccupancy.delete(k));
      inst.rot = nextRot;
      inst.effW = effW;
      inst.effD = effD;
      inst.cells = getCoveredCells(inst.gx, inst.gz, effW, effD).map(c => cellKey(c.x, c.z));
      inst.cells.forEach(k => propOccupancy.set(k, inst.uid));
      const baseY = getFootprintBaseY(inst.gx, inst.gz, effW, effD);
      inst.mesh.position.set(inst.gx + (effW - 1) / 2, baseY + inst.yOff, inst.gz + (effD - 1) / 2);
      inst.mesh.rotation.y = (nextRot * Math.PI) / 2;
      selectMapObject('grid', inst.uid);
    }
  });

  document.getElementById('insp-delete').addEventListener('click', () => {
    if (!state.selectedObj) return;
    if (state.selectedObj.kind === 'free') removeFreeInstance(state.selectedObj.uid, true);
    else removePropInstance(state.selectedObj.uid, true);
  });
}
