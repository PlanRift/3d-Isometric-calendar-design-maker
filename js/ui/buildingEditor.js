import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ASSETS } from '../config/catalog.js';
import { state, importedModels, customPrefabs, getAssetMeta } from '../state.js';
import { applyTintToObject } from '../engine/geometry.js';
import { instantiateSingleModel } from '../assets/index.js';
import { rebuildGhost } from '../engine/mapManager.js';
import { exportPrefabBundle, importPrefabBundle } from '../io/bundleManager.js';
import { savePrefabToServer, deleteModelFromServer } from '../io/serverSync.js';
import { showToast } from './toast.js';
import { on, emit } from '../events.js';

const edState = {
  editingId: null,
  name: 'Custom Building 1',
  placementMode: 'grid', // 'grid' | 'free'
  w: 1,
  d: 1,
  parts: [],
  selectedPartUid: null,
  snap: true,
  lockScale: true,
};
let edPartUidCounter = 1;

const edModal = document.getElementById('building-editor-modal');
const edCanvas = document.getElementById('ed-canvas');
const edViewportWrap = document.getElementById('ed-viewport-wrap');

const edScene = new THREE.Scene();
edScene.background = new THREE.Color('#18191e');
const edCamera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
edCamera.position.set(4.5, 4.2, 4.5);

const edRenderer = new THREE.WebGLRenderer({ canvas: edCanvas, antialias: true });
edRenderer.shadowMap.enabled = true;
edRenderer.outputColorSpace = THREE.SRGBColorSpace;

const edControls = new OrbitControls(edCamera, edCanvas);
edControls.enableDamping = true;
edControls.target.set(0, 0.4, 0);

edScene.add(new THREE.HemisphereLight('#ffffff', '#4b5563', 0.95));
const edSun = new THREE.DirectionalLight('#fff8eb', 1.45);
edSun.position.set(6, 10, 6);
edSun.castShadow = true;
edScene.add(edSun);

const edFootprintGroup = new THREE.Group();
edScene.add(edFootprintGroup);
const edPartsGroup = new THREE.Group();
edScene.add(edPartsGroup);

const edHighlightBox = new THREE.BoxHelper(new THREE.Mesh(), 0x10b981);
edHighlightBox.visible = false;
edScene.add(edHighlightBox);

function getSelectedEdPart() {
  return edState.parts.find(p => p.uid === edState.selectedPartUid) || null;
}

function rebuildEditorFootprint() {
  while (edFootprintGroup.children.length) edFootprintGroup.remove(edFootprintGroup.children[0]);
  const { w, d } = edState;

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.12, d),
    new THREE.MeshStandardMaterial({ color: '#8ab863', roughness: 0.9 })
  );
  base.position.set(0, -0.06, 0);
  base.receiveShadow = true;
  edFootprintGroup.add(base);

  const line = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.13, d)),
    new THREE.LineBasicMaterial({ color: '#10b981' })
  );
  line.position.set(0, -0.06, 0);
  edFootprintGroup.add(line);

  const lMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 });
  for (let i = 0; i <= w; i++) {
    edFootprintGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-w / 2 + i, 0.008, -d / 2),
          new THREE.Vector3(-w / 2 + i, 0.008, d / 2),
        ]),
        lMat
      )
    );
  }
  for (let j = 0; j <= d; j++) {
    edFootprintGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-w / 2, 0.008, -d / 2 + j),
          new THREE.Vector3(w / 2, 0.008, -d / 2 + j),
        ]),
        lMat
      )
    );
  }
  document.getElementById('ed-badge-size').textContent =
    edState.placementMode === 'free' ? 'Free Prop' : `${w}×${d} Tiles`;
}

function buildEditorPartMesh(part) {
  if (part.mesh) edPartsGroup.remove(part.mesh);
  const m = instantiateSingleModel(part.assetId);
  m.position.set(part.px, part.py, part.pz);
  m.scale.set(part.sx, part.sy, part.sz);
  m.rotation.y = (part.ry * Math.PI) / 180;
  m.visible = part.visible;
  applyTintToObject(m, part.tint);
  part.mesh = m;
  edPartsGroup.add(m);
}

function addEditorPart(assetId, overrides = {}, selectIt = true) {
  const uid = edPartUidCounter++;
  const part = {
    uid,
    assetId,
    px: overrides.px ?? 0,
    py: overrides.py ?? 0,
    pz: overrides.pz ?? 0,
    sx: overrides.sx ?? 1,
    sy: overrides.sy ?? 1,
    sz: overrides.sz ?? 1,
    ry: overrides.ry ?? 0,
    tint: overrides.tint ?? '#ffffff',
    visible: overrides.visible ?? true,
    mesh: null,
  };
  buildEditorPartMesh(part);
  edState.parts.push(part);
  if (selectIt) edState.selectedPartUid = uid;
  renderEditorPartsList();
  updateEditorTransformUI();
}

export function renderEditorAddLibrary() {
  const container = document.getElementById('ed-add-library');
  container.innerHTML = '';

  // Uploaded 3D Models section (with Delete -> DELETE /api/models/:id)
  if (importedModels.size > 0) {
    const sec = document.createElement('div');
    sec.innerHTML = `<div class="text-[10px] font-display font-semibold uppercase tracking-wider text-emerald-400 mb-1.5">Uploaded 3D Models</div>`;
    const list = document.createElement('div');
    list.className = 'space-y-1';
    for (const [id, m] of importedModels.entries()) {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-1';
      row.innerHTML = `
        <button class="btn-add-model flex-1 flex items-center gap-1.5 p-1.5 rounded bg-studio-card hover:bg-studio-hover border border-studio-border text-left text-[10px] text-zinc-200 transition min-w-0">
          <span>🧊</span><span class="truncate">${m.name}</span>
        </button>
        <button class="btn-del-model text-[10px] px-1.5 py-1.5 rounded bg-studio-card hover:bg-rose-900/70 border border-studio-border text-zinc-400 hover:text-rose-200 transition" title="Delete uploaded 3D model from server">✕</button>
      `;
      row.querySelector('.btn-add-model').addEventListener('click', () => addEditorPart(id));
      row.querySelector('.btn-del-model').addEventListener('click', async () => {
        if (!window.confirm(`Delete uploaded 3D model "${m.name}" from server?`)) return;
        await deleteModelFromServer(id);
        showToast(`Deleted 3D model "${m.name}"`);
      });
      list.appendChild(row);
    }
    sec.appendChild(list);
    container.appendChild(sec);
  }

  const groups = [
    { title: 'Small Buildings', items: ASSETS.small },
    { title: 'Large Buildings', items: ASSETS.large },
    { title: 'Nature & Props', items: ASSETS.nature },
    { title: 'Terrain & Paths', items: ASSETS.roads },
  ];
  groups.forEach(grp => {
    const sec = document.createElement('div');
    sec.innerHTML = `<div class="text-[10px] font-display font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">${grp.title}</div>`;
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-2 gap-1';
    grp.items.forEach(item => {
      const btn = document.createElement('button');
      btn.className =
        'flex items-center gap-1.5 p-1.5 rounded bg-studio-card hover:bg-studio-hover border border-studio-border text-left text-[10px] text-zinc-200 transition';
      btn.innerHTML = `<span>${item.icon || '📦'}</span><span class="truncate">${item.name}</span>`;
      btn.addEventListener('click', () => addEditorPart(item.id));
      grid.appendChild(btn);
    });
    sec.appendChild(grid);
    container.appendChild(sec);
  });
}

function renderEditorPartsList() {
  const list = document.getElementById('ed-parts-list');
  document.getElementById('ed-part-count').textContent = edState.parts.length;
  list.innerHTML = '';
  if (!edState.parts.length) {
    list.innerHTML = `<p class="text-[11px] text-zinc-500 py-2 text-center">Click models on the left to add.</p>`;
    edHighlightBox.visible = false;
    return;
  }
  edState.parts.forEach((part, idx) => {
    const meta = getAssetMeta(part.assetId);
    const row = document.createElement('div');
    row.className = `part-row flex items-center justify-between px-2 py-1.5 rounded bg-studio-card border border-studio-border text-xs cursor-pointer transition ${part.uid === edState.selectedPartUid ? 'active' : ''}`;
    row.innerHTML = `<span class="truncate text-[11px] font-medium ${part.visible ? 'text-zinc-200' : 'text-zinc-500 line-through'}">${idx + 1}. ${meta ? meta.name : part.assetId}</span>
      <div class="flex items-center gap-1 shrink-0">
        <button class="btn-vis text-[10px] px-1 text-zinc-400 hover:text-white">${part.visible ? '👁' : '🚫'}</button>
        <button class="btn-dup text-[10px] px-1 text-zinc-400 hover:text-emerald-400">⧉</button>
        <button class="btn-del text-[10px] px-1 text-zinc-400 hover:text-rose-400">✕</button>
      </div>`;
    row.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      edState.selectedPartUid = part.uid;
      renderEditorPartsList();
      updateEditorTransformUI();
    });
    row.querySelector('.btn-vis').addEventListener('click', () => {
      part.visible = !part.visible;
      part.mesh.visible = part.visible;
      renderEditorPartsList();
    });
    row.querySelector('.btn-dup').addEventListener('click', () =>
      addEditorPart(part.assetId, { ...part, px: Math.min(2, part.px + 0.25), pz: Math.min(2, part.pz + 0.25) }, true)
    );
    row.querySelector('.btn-del').addEventListener('click', () => {
      edPartsGroup.remove(part.mesh);
      edState.parts = edState.parts.filter(p => p.uid !== part.uid);
      if (edState.selectedPartUid === part.uid) edState.selectedPartUid = edState.parts[0]?.uid || null;
      renderEditorPartsList();
      updateEditorTransformUI();
    });
    list.appendChild(row);
  });
}

function updateEditorTransformUI() {
  const panel = document.getElementById('ed-transform-panel');
  const part = getSelectedEdPart();
  if (!part) {
    panel.classList.add('opacity-40', 'pointer-events-none');
    edHighlightBox.visible = false;
    return;
  }
  panel.classList.remove('opacity-40', 'pointer-events-none');
  const setPair = (id, val) => {
    document.getElementById(id).value = val;
    document.getElementById(id + '-num').value = Number(val).toFixed(2).replace(/\.00$/, '');
  };
  setPair('ed-px', part.px);
  setPair('ed-py', part.py);
  setPair('ed-pz', part.pz);
  setPair('ed-sx', part.sx);
  setPair('ed-sy', part.sy);
  setPair('ed-sz', part.sz);
  setPair('ed-su', ((part.sx + part.sy + part.sz) / 3).toFixed(2));
  setPair('ed-ry', part.ry);
  document.getElementById('ed-tint').value = part.tint || '#ffffff';
  edHighlightBox.setFromObject(part.mesh);
  edHighlightBox.visible = part.visible;
}

function syncPartTransformFromUI(changedAxis = null) {
  const part = getSelectedEdPart();
  if (!part) return;
  const snap = v => (edState.snap ? Math.round(v * 10) / 10 : v);
  part.px = snap(parseFloat(document.getElementById('ed-px').value) || 0);
  part.py = snap(parseFloat(document.getElementById('ed-py').value) || 0);
  part.pz = snap(parseFloat(document.getElementById('ed-pz').value) || 0);
  part.ry = parseFloat(document.getElementById('ed-ry').value) || 0;

  if (changedAxis === 'u') {
    const u = parseFloat(document.getElementById('ed-su').value) || 1;
    part.sx = u;
    part.sy = u;
    part.sz = u;
  } else if (edState.lockScale && (changedAxis === 'x' || changedAxis === 'y' || changedAxis === 'z')) {
    const v = parseFloat(document.getElementById(`ed-s${changedAxis}`).value) || 1;
    part.sx = v;
    part.sy = v;
    part.sz = v;
  } else {
    part.sx = parseFloat(document.getElementById('ed-sx').value) || 1;
    part.sy = parseFloat(document.getElementById('ed-sy').value) || 1;
    part.sz = parseFloat(document.getElementById('ed-sz').value) || 1;
  }

  part.mesh.position.set(part.px, part.py, part.pz);
  part.mesh.scale.set(part.sx, part.sy, part.sz);
  part.mesh.rotation.y = (part.ry * Math.PI) / 180;
  updateEditorTransformUI();
}

function syncPlacementModeUI() {
  const modeEl = document.getElementById('ed-placement-mode');
  const gridWrap = document.getElementById('ed-grid-dims-wrap');
  if (modeEl) modeEl.value = edState.placementMode;
  if (gridWrap) {
    const isFree = edState.placementMode === 'free';
    gridWrap.classList.toggle('opacity-40', isFree);
    gridWrap.classList.toggle('pointer-events-none', isFree);
  }
}

export function openBuildingEditor(prefabId = null) {
  state.editorOpen = true;
  edModal.classList.remove('hidden');
  edModal.classList.add('flex');
  while (edPartsGroup.children.length) edPartsGroup.remove(edPartsGroup.children[0]);
  edState.parts = [];
  edState.selectedPartUid = null;

  if (prefabId && customPrefabs.has(prefabId)) {
    const p = customPrefabs.get(prefabId);
    edState.editingId = p.id;
    edState.name = p.name;
    edState.placementMode = p.placementMode || 'grid';
    edState.w = p.w || 1;
    edState.d = p.d || 1;
    p.parts.forEach(pt => addEditorPart(pt.assetId, pt, false));
  } else {
    edState.editingId = null;
    edState.name = `Custom Building ${customPrefabs.size + 1}`;
    edState.placementMode = 'grid';
    edState.w = 1;
    edState.d = 1;
  }

  document.getElementById('ed-prefab-name').value = edState.name;
  document.getElementById('ed-foot-w').value = String(edState.w);
  document.getElementById('ed-foot-d').value = String(edState.d);
  syncPlacementModeUI();
  rebuildEditorFootprint();
  renderEditorAddLibrary();
  renderEditorPartsList();
  updateEditorTransformUI();
  resizeEditorViewport();
}

export function openBuildingEditorWithModel(modelId) {
  const m = importedModels.get(modelId);
  openBuildingEditor(null);
  edState.name = m ? m.name : `Custom Building ${customPrefabs.size + 1}`;
  document.getElementById('ed-prefab-name').value = edState.name;
  addEditorPart(modelId, { px: 0, py: 0, pz: 0, sx: 1, sy: 1, sz: 1, ry: 0 }, true);
  // Snap to floor & center automatically
  const part = getSelectedEdPart();
  if (part && part.mesh) {
    const b = new THREE.Box3().setFromObject(part.mesh);
    const c = new THREE.Vector3();
    b.getCenter(c);
    part.px = Number((part.px - c.x).toFixed(2));
    part.py = Number((part.py - b.min.y).toFixed(2));
    part.pz = Number((part.pz - c.z).toFixed(2));
    part.mesh.position.set(part.px, part.py, part.pz);
    updateEditorTransformUI();
  }
}

export function closeBuildingEditor() {
  state.editorOpen = false;
  edModal.classList.add('hidden');
  edModal.classList.remove('flex');
}

export function deleteSelectedEditorPart() {
  const part = getSelectedEdPart();
  if (!part) return false;
  edPartsGroup.remove(part.mesh);
  edState.parts = edState.parts.filter(p => p.uid !== part.uid);
  edState.selectedPartUid = edState.parts[0]?.uid || null;
  renderEditorPartsList();
  updateEditorTransformUI();
  showToast('Deleted part');
  return true;
}

export function resizeEditorViewport() {
  if (!state.editorOpen) return;
  const w = edViewportWrap.clientWidth;
  const h = edViewportWrap.clientHeight;
  edCamera.aspect = w / Math.max(h, 1);
  edCamera.updateProjectionMatrix();
  edRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  edRenderer.setSize(w, h, false);
}

export function renderEditorFrame() {
  edControls.update();
  edRenderer.render(edScene, edCamera);
}

export function initBuildingEditor() {
  on('editor:open', openBuildingEditor);
  on('editor:openWithModel', openBuildingEditorWithModel);
  on('editor:refreshLibrary', renderEditorAddLibrary);

  ['px', 'py', 'pz', 'ry'].forEach(k => {
    const r = document.getElementById(`ed-${k}`);
    const n = document.getElementById(`ed-${k}-num`);
    r.addEventListener('input', () => { n.value = r.value; syncPartTransformFromUI(); });
    n.addEventListener('input', () => { r.value = n.value; syncPartTransformFromUI(); });
  });

  ['u', 'x', 'y', 'z'].forEach(axis => {
    const r = document.getElementById(`ed-s${axis}`);
    const n = document.getElementById(`ed-s${axis}-num`);
    r.addEventListener('input', () => { n.value = r.value; syncPartTransformFromUI(axis); });
    n.addEventListener('input', () => { r.value = n.value; syncPartTransformFromUI(axis); });
  });

  document.getElementById('ed-snap').addEventListener('change', e => { edState.snap = e.target.checked; });
  document.getElementById('ed-lock-scale').addEventListener('change', e => { edState.lockScale = e.target.checked; });

  document.getElementById('ed-rot-90').addEventListener('click', () => {
    const p = getSelectedEdPart();
    if (!p) return;
    p.ry = (p.ry + 90) % 360;
    p.mesh.rotation.y = (p.ry * Math.PI) / 180;
    updateEditorTransformUI();
  });

  document.getElementById('ed-drop-floor').addEventListener('click', () => {
    const p = getSelectedEdPart();
    if (!p) return;
    const b = new THREE.Box3().setFromObject(p.mesh);
    const c = new THREE.Vector3();
    b.getCenter(c);
    p.px = Number((p.px - c.x).toFixed(2));
    p.py = Number((p.py - b.min.y).toFixed(2));
    p.pz = Number((p.pz - c.z).toFixed(2));
    p.mesh.position.set(p.px, p.py, p.pz);
    updateEditorTransformUI();
    showToast('Snapped to floor & centered on footprint');
  });

  document.getElementById('ed-tint').addEventListener('input', e => {
    const p = getSelectedEdPart();
    if (!p) return;
    p.tint = e.target.value;
    buildEditorPartMesh(p);
    updateEditorTransformUI();
  });

  document.getElementById('ed-tint-reset').addEventListener('click', () => {
    const p = getSelectedEdPart();
    if (!p) return;
    p.tint = '#ffffff';
    buildEditorPartMesh(p);
    updateEditorTransformUI();
  });

  document.getElementById('ed-placement-mode').addEventListener('change', e => {
    edState.placementMode = e.target.value === 'free' ? 'free' : 'grid';
    syncPlacementModeUI();
    rebuildEditorFootprint();
  });
  document.getElementById('ed-foot-w').addEventListener('change', e => {
    edState.w = parseInt(e.target.value, 10);
    rebuildEditorFootprint();
  });
  document.getElementById('ed-foot-d').addEventListener('change', e => {
    edState.d = parseInt(e.target.value, 10);
    rebuildEditorFootprint();
  });

  document.getElementById('ed-btn-new').addEventListener('click', () => openBuildingEditor(null));
  document.getElementById('ed-btn-close').addEventListener('click', closeBuildingEditor);

  document.getElementById('ed-btn-export-prefab').addEventListener('click', () => {
    if (!edState.parts.length) return showToast('Add at least one model first');
    const name = document.getElementById('ed-prefab-name').value.trim() || 'Custom Building';
    const id = edState.editingId || 'prefab_' + Date.now();
    exportPrefabBundle({
      id,
      name,
      w: edState.w,
      d: edState.d,
      parts: edState.parts.map(({ assetId, px, py, pz, sx, sy, sz, ry, tint, visible }) => ({
        assetId, px, py, pz, sx, sy, sz, ry, tint, visible,
      })),
    });
  });

  const prefabFileInput = document.getElementById('ed-prefab-file-input');
  document.getElementById('ed-btn-import-prefab').addEventListener('click', () => prefabFileInput.click());
  prefabFileInput.addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    const imported = await importPrefabBundle(f);
    if (imported) openBuildingEditor(imported.id);
    e.target.value = '';
  });

  function buildCurrentPrefabPayload() {
    const name = document.getElementById('ed-prefab-name').value.trim() || 'Custom Building';
    const id = edState.editingId || 'prefab_' + Date.now();
    return {
      id,
      name,
      placementMode: edState.placementMode,
      w: edState.placementMode === 'free' ? 1 : edState.w,
      d: edState.placementMode === 'free' ? 1 : edState.d,
      parts: edState.parts.map(({ assetId, px, py, pz, sx, sy, sz, ry, tint, visible }) => ({
        assetId, px, py, pz, sx, sy, sz, ry, tint, visible,
      })),
    };
  }

  function activateSavedPrefab(payload) {
    customPrefabs.set(payload.id, payload);
    state.activeTab = 'prefabs';
    if (payload.placementMode === 'free') {
      state.selectedFreeId = payload.id;
      emit('tool:set', 'free');
    } else {
      state.selectedAssetId = payload.id;
      emit('tool:set', 'place');
    }
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'prefabs'));
    emit('palette:refresh');
    rebuildGhost();
    emit('project:dirty');
  }

  document.getElementById('ed-btn-save-server').addEventListener('click', async () => {
    if (!edState.parts.length) return showToast('Add at least one model first');
    const payload = buildCurrentPrefabPayload();
    activateSavedPrefab(payload);
    await savePrefabToServer(payload);
    closeBuildingEditor();
  });

  document.getElementById('ed-btn-save').addEventListener('click', () => {
    if (!edState.parts.length) return showToast('Add at least one model first');
    const payload = buildCurrentPrefabPayload();
    activateSavedPrefab(payload);
    closeBuildingEditor();
    showToast(
      `Saved "${payload.name}" (${payload.placementMode === 'free' ? 'Free Prop' : `${payload.w}×${payload.d}`})`
    );
  });
}
