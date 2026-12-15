import { ASSETS, PERSON_ROLES, PERSON_POSES, PERSON_ITEMS } from '../config/catalog.js';
import { state, importedModels, customPrefabs, getFreeMeta } from '../state.js';
import { rebuildGhost } from '../engine/mapManager.js';
import { handle3DFiles } from '../engine/importer.js';
import { deletePrefabFromServer, deleteModelFromServer } from '../io/serverSync.js';
import { populateSelect, showToast } from './toast.js';
import { on, emit } from '../events.js';

const paletteContainer = document.getElementById('palette-container');

export function setTool(tool) {
  state.tool = tool;
  document.body.classList.toggle('mode-select', tool === 'select');
  document.body.classList.toggle('mode-pin', tool === 'pin');
  if (tool !== 'select') emit('deselect');

  const cls = (active, color) =>
    active
      ? `py-1.5 px-1 rounded-md text-[10px] font-medium bg-${color}-500/20 border border-${color}-500 text-${color}-300 transition`
      : 'py-1.5 px-1 rounded-md text-[10px] font-medium bg-studio-card hover:bg-studio-hover border border-studio-border text-zinc-300 transition';

  document.getElementById('tool-place').className = cls(tool === 'place', 'emerald');
  document.getElementById('tool-free').className = cls(tool === 'free', 'amber');
  document.getElementById('tool-select').className = cls(tool === 'select', 'sky');
  document.getElementById('tool-erase').className = cls(tool === 'erase', 'rose');
  document.getElementById('tool-pin').className = cls(tool === 'pin', 'violet');
  rebuildGhost();
  emit('tool:changed', tool);
}

export function rotateSelection() {
  if (state.tool === 'free') {
    state.freeRotDeg = (state.freeRotDeg + 90) % 360;
    document.getElementById('rot-label').textContent = `${state.freeRotDeg}°`;
  } else {
    state.rotationStep = (state.rotationStep + 1) % 4;
    document.getElementById('rot-label').textContent = `${state.rotationStep * 90}°`;
  }
  rebuildGhost();
}

function renderFreePropsTab() {
  const cfgBox = document.createElement('div');
  cfgBox.className = 'p-2.5 rounded-lg bg-studio-card border border-studio-border space-y-2 mb-2';
  const selMeta = getFreeMeta(state.selectedFreeId);

  let extraHtml = '';
  if (selMeta?.type === 'person') {
    extraHtml = `
      <div class="grid grid-cols-2 gap-1.5 pt-1 border-t border-studio-border">
        <div><label class="text-[9px] text-zinc-400">Role</label><select id="fp-role" class="w-full text-[10px] bg-studio-panel border border-studio-border rounded px-1 py-1 text-zinc-200"></select></div>
        <div><label class="text-[9px] text-zinc-400">Pose</label><select id="fp-pose" class="w-full text-[10px] bg-studio-panel border border-studio-border rounded px-1 py-1 text-zinc-200"></select></div>
        <div><label class="text-[9px] text-zinc-400">Held Item</label><select id="fp-item" class="w-full text-[10px] bg-studio-panel border border-studio-border rounded px-1 py-1 text-zinc-200"></select></div>
        <div class="flex items-center justify-between bg-studio-panel border border-studio-border rounded px-1.5 py-1 mt-3"><span class="text-[9px] text-zinc-400">Outfit</span><input type="color" id="fp-color" value="${state.personCfg.color}" class="w-4 h-4 bg-transparent border-0 cursor-pointer"/></div>
      </div>`;
  } else if (selMeta?.type === 'vehicle') {
    extraHtml = `
      <div class="flex items-center justify-between pt-1 border-t border-studio-border">
        <span class="text-[10px] text-zinc-300">Color</span>
        <input type="color" id="fv-color" value="${state.vehicleCfg.color}" class="w-5 h-5 bg-transparent border border-studio-border rounded cursor-pointer"/>
        ${selMeta.hasRider ? `<label class="flex items-center gap-1 text-[10px] text-zinc-300 cursor-pointer"><input type="checkbox" id="fv-rider" ${state.vehicleCfg.hasRider ? 'checked' : ''} class="accent-emerald-500"/>Rider</label>` : ''}
      </div>`;
  }

  cfgBox.innerHTML = `
    <div class="flex items-center justify-between text-[10px] text-emerald-400 font-display font-semibold uppercase">
      <span>Free Placement</span>
      <label class="flex items-center gap-1 text-zinc-300 font-sans normal-case cursor-pointer">
        <input type="checkbox" id="fp-snap" ${state.freeSnap ? 'checked' : ''} class="accent-emerald-500"/>Snap 0.25
      </label>
    </div>
    <div class="grid grid-cols-2 gap-2">
      <div><div class="flex justify-between text-[10px] text-zinc-400"><span>Rot</span><span id="fp-rot-v">${state.freeRotDeg}°</span></div><input type="range" id="fp-rot" min="0" max="360" step="15" value="${state.freeRotDeg}"/></div>
      <div><div class="flex justify-between text-[10px] text-zinc-400"><span>Scale</span><span id="fp-scl-v">${state.freeScale.toFixed(1)}x</span></div><input type="range" id="fp-scl" min="0.5" max="2.0" step="0.1" value="${state.freeScale}"/></div>
    </div>
    ${extraHtml}
  `;
  paletteContainer.appendChild(cfgBox);

  cfgBox.querySelector('#fp-snap').addEventListener('change', e => {
    state.freeSnap = e.target.checked;
  });
  cfgBox.querySelector('#fp-rot').addEventListener('input', e => {
    state.freeRotDeg = parseFloat(e.target.value);
    cfgBox.querySelector('#fp-rot-v').textContent = `${state.freeRotDeg}°`;
    rebuildGhost();
  });
  cfgBox.querySelector('#fp-scl').addEventListener('input', e => {
    state.freeScale = parseFloat(e.target.value);
    cfgBox.querySelector('#fp-scl-v').textContent = `${state.freeScale.toFixed(1)}x`;
    rebuildGhost();
  });

  if (selMeta?.type === 'person') {
    const rEl = cfgBox.querySelector('#fp-role');
    const pEl = cfgBox.querySelector('#fp-pose');
    const iEl = cfgBox.querySelector('#fp-item');
    const cEl = cfgBox.querySelector('#fp-color');
    populateSelect(rEl, PERSON_ROLES);
    populateSelect(pEl, PERSON_POSES);
    populateSelect(iEl, PERSON_ITEMS);
    rEl.value = state.personCfg.role;
    pEl.value = state.personCfg.pose;
    iEl.value = state.personCfg.item;
    rEl.addEventListener('change', e => { state.personCfg.role = e.target.value; rebuildGhost(); });
    pEl.addEventListener('change', e => { state.personCfg.pose = e.target.value; rebuildGhost(); });
    iEl.addEventListener('change', e => { state.personCfg.item = e.target.value; rebuildGhost(); });
    cEl.addEventListener('input', e => { state.personCfg.color = e.target.value; rebuildGhost(); });
  } else if (selMeta?.type === 'vehicle') {
    cfgBox.querySelector('#fv-color').addEventListener('input', e => {
      state.vehicleCfg.color = e.target.value;
      rebuildGhost();
    });
    const rChk = cfgBox.querySelector('#fv-rider');
    if (rChk) {
      rChk.addEventListener('change', e => {
        state.vehicleCfg.hasRider = e.target.checked;
        rebuildGhost();
      });
    }
  }

  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-2 gap-1.5';
  const freePrefabs = Array.from(customPrefabs.values())
    .filter(p => p.placementMode === 'free')
    .map(p => ({ id: p.id, name: p.name, icon: '🏗️', type: 'prefab' }));
  const allFree = [...ASSETS.free, ...freePrefabs];
  allFree.forEach(item => {
    const btn = document.createElement('button');
    btn.className = `asset-btn flex flex-col items-center justify-center p-2 rounded-lg bg-studio-card hover:bg-studio-hover border border-studio-border text-center transition ${state.selectedFreeId === item.id && state.tool === 'free' ? 'active' : ''}`;
    btn.innerHTML = `<span class="text-lg mb-0.5">${item.icon}</span><span class="text-[10px] font-medium leading-tight">${item.name}</span>`;
    btn.addEventListener('click', () => {
      state.selectedFreeId = item.id;
      if (item.defaultColor) state.vehicleCfg.color = item.defaultColor;
      setTool('free');
      renderPalette();
      rebuildGhost();
    });
    grid.appendChild(btn);
  });
  paletteContainer.appendChild(grid);
}

function renderPrefabsTab() {
  const newBtn = document.createElement('button');
  newBtn.className =
    'w-full py-2 px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/60 text-emerald-300 text-xs font-display font-semibold transition mb-2';
  newBtn.textContent = '+ Create New Building';
  newBtn.addEventListener('click', () => emit('editor:open', null));
  paletteContainer.appendChild(newBtn);

  if (!customPrefabs.size) {
    const empty = document.createElement('p');
    empty.className = 'text-[11px] text-zinc-500 text-center py-4';
    empty.textContent = 'No custom buildings yet.';
    paletteContainer.appendChild(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'space-y-1.5';
  for (const p of customPrefabs.values()) {
    const isFree = p.placementMode === 'free';
    const isActive = isFree
      ? state.selectedFreeId === p.id && state.tool === 'free'
      : state.selectedAssetId === p.id && state.tool === 'place';
    const sizeBadge = isFree ? 'Free' : `${p.w}×${p.d}`;
    const row = document.createElement('div');
    row.className = `asset-btn flex items-center justify-between p-2 rounded-lg bg-studio-card hover:bg-studio-hover border border-studio-border cursor-pointer transition ${isActive ? 'active' : ''}`;
    row.innerHTML = `<div class="min-w-0"><div class="text-xs font-medium truncate">${p.name}</div><div class="text-[10px] text-zinc-400">${p.parts.length} parts${p.fromServer ? ' • ☁️' : ''}</div></div>
      <div class="flex items-center gap-1 shrink-0"><span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">${sizeBadge}</span>
      <button class="btn-edit-prefab text-[10px] px-1.5 py-0.5 rounded bg-studio-panel hover:bg-zinc-700 border border-studio-border text-zinc-300">Edit</button>
      <button class="btn-del-prefab text-[10px] px-1.5 py-0.5 rounded bg-studio-panel hover:bg-rose-900/70 border border-studio-border text-zinc-400 hover:text-rose-200" title="Delete prefab">✕</button></div>`;
    row.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      if (isFree) {
        state.selectedFreeId = p.id;
        setTool('free');
      } else {
        state.selectedAssetId = p.id;
        setTool('place');
      }
      renderPalette();
      rebuildGhost();
    });
    row.querySelector('.btn-edit-prefab').addEventListener('click', () => emit('editor:open', p.id));
    row.querySelector('.btn-del-prefab').addEventListener('click', async () => {
      if (!window.confirm(`Delete custom building "${p.name}"?`)) return;
      if (p.fromServer || state.serverOnline) {
        await deletePrefabFromServer(p.id);
      }
      customPrefabs.delete(p.id);
      if (state.selectedAssetId === p.id) state.selectedAssetId = 'road_straight';
      renderPalette();
      rebuildGhost();
      emit('project:dirty');
      showToast(`Deleted "${p.name}"`);
    });
    list.appendChild(row);
  }
  paletteContainer.appendChild(list);
}

function renderImportedTab() {
  const dz = document.createElement('div');
  dz.className =
    'drop-zone border-2 border-dashed border-studio-border rounded-lg p-3.5 text-center cursor-pointer hover:border-emerald-500/70 transition bg-studio-card/40';
  dz.innerHTML = `<div class="text-lg mb-1">📦</div><div class="text-xs font-medium text-zinc-200">Drop 3D Files Here</div><div class="text-[10px] text-zinc-400 mt-0.5">.glb, .gltf (+ .bin/.png), .obj (+ .mtl), .fbx</div><input type="file" id="file-3d-input" accept=".glb,.gltf,.bin,.png,.jpg,.jpeg,.obj,.mtl,.fbx" multiple class="hidden" />`;
  const fi = dz.querySelector('#file-3d-input');
  dz.addEventListener('click', () => fi.click());
  fi.addEventListener('change', e => handle3DFiles(e.target.files));
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', e => {
    e.preventDefault();
    dz.classList.remove('dragover');
    handle3DFiles(e.dataTransfer.files);
  });
  paletteContainer.appendChild(dz);

  if (importedModels.size) {
    const note = document.createElement('p');
    note.className = 'text-[10px] text-zinc-400 pt-1.5';
    note.textContent = 'Uploaded 3D meshes open in Building Editor for tile & scale calibration:';
    paletteContainer.appendChild(note);

    const list = document.createElement('div');
    list.className = 'space-y-1.5 pt-1';
    for (const [id, data] of importedModels.entries()) {
      const row = document.createElement('div');
      row.className = 'flex items-center gap-1';
      row.innerHTML = `
        <button class="btn-calibrate flex-1 flex items-center justify-between p-2 rounded-lg bg-studio-card hover:bg-studio-hover border border-studio-border text-left text-xs text-zinc-300 transition min-w-0">
          <span class="truncate">🧊 ${data.name}</span>
          <span class="text-[9px] text-emerald-400 shrink-0 ml-1">Calibrate →</span>
        </button>
        <button class="btn-del-raw text-[10px] px-2 py-2 rounded-lg bg-studio-card hover:bg-rose-900/70 border border-studio-border text-zinc-400 hover:text-rose-200 transition" title="Delete 3D file from server">✕</button>
      `;
      row.querySelector('.btn-calibrate').addEventListener('click', () => emit('editor:openWithModel', id));
      row.querySelector('.btn-del-raw').addEventListener('click', async () => {
        if (!window.confirm(`Delete uploaded 3D file "${data.name}" from server?`)) return;
        await deleteModelFromServer(id);
        showToast(`Deleted 3D model "${data.name}"`);
      });
      list.appendChild(row);
    }
    paletteContainer.appendChild(list);
  }
}

export function renderPalette() {
  paletteContainer.innerHTML = '';

  if (state.activeTab === 'free') return renderFreePropsTab();
  if (state.activeTab === 'prefabs') return renderPrefabsTab();
  if (state.activeTab === 'imported') return renderImportedTab();

  const items = ASSETS[state.activeTab] || [];
  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-2 gap-1.5';
  items.forEach(item => {
    const btn = document.createElement('button');
    const badge =
      item.w > 1 || item.d > 1
        ? `<span class="absolute top-1 right-1 text-[9px] font-mono px-1 rounded bg-emerald-500/20 text-emerald-300">${item.w}×${item.d}</span>`
        : '';
    btn.className = `asset-btn relative flex flex-col items-center justify-center p-2.5 rounded-lg bg-studio-card hover:bg-studio-hover border border-studio-border text-center transition ${state.selectedAssetId === item.id && state.tool === 'place' ? 'active' : ''}`;
    btn.innerHTML = `${badge}<span class="text-lg mb-1">${item.icon}</span><span class="text-[10px] font-medium leading-tight">${item.name}</span>`;
    btn.addEventListener('click', () => {
      state.selectedAssetId = item.id;
      setTool('place');
      renderPalette();
      rebuildGhost();
    });
    grid.appendChild(btn);
  });
  paletteContainer.appendChild(grid);
}

export function initPalette() {
  on('palette:refresh', renderPalette);
  on('tool:set', setTool);

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeTab = btn.dataset.tab;
      if (state.activeTab === 'free') setTool('free');
      renderPalette();
    });
  });

  document.getElementById('tool-place').addEventListener('click', () => setTool('place'));
  document.getElementById('tool-free').addEventListener('click', () => {
    state.activeTab = 'free';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === 'free'));
    setTool('free');
    renderPalette();
  });
  document.getElementById('tool-select').addEventListener('click', () => setTool('select'));
  document.getElementById('tool-erase').addEventListener('click', () => setTool('erase'));
  document.getElementById('tool-pin').addEventListener('click', () => setTool('pin'));
  document.getElementById('tool-rotate').addEventListener('click', rotateSelection);
}
