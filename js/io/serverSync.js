import { state, customPrefabs } from '../state.js';
import { serializeProject, loadProjectFromData, rebuildGhost } from '../engine/mapManager.js';
import { loadModelFromCachedEntry } from '../engine/importer.js';
import { showToast } from '../ui/toast.js';
import { emit } from '../events.js';

const PIN_STORAGE_KEY = 'studio_pin';

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function getStoredPin() {
  try {
    return sessionStorage.getItem(PIN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function setStoredPin(pin) {
  try {
    sessionStorage.setItem(PIN_STORAGE_KEY, pin);
  } catch {
    // ignore storage restrictions
  }
}

async function apiFetch(url, options = {}, allowPinRetry = true) {
  const headers = { ...(options.headers || {}) };
  const pin = getStoredPin();
  if (pin) headers['x-studio-pin'] = pin;

  const res = await fetch(url, { ...options, headers });
  if (res.status === 401 && allowPinRetry) {
    const entered = window.prompt('Enter Studio PIN to save/delete on server:');
    if (entered === null) throw new Error('PIN entry cancelled');
    setStoredPin(entered.trim());
    return apiFetch(url, options, false);
  }
  return res;
}

function encodeReferencedModels(assetIds) {
  const models = [];
  for (const id of assetIds) {
    const entry = state.importedFiles.get(id);
    if (!entry) continue;
    models.push({
      id: entry.id,
      name: entry.name,
      mainFileName: entry.mainFileName,
      format: entry.format,
      mimeType: entry.mimeType,
      transform: entry.transform,
      files: entry.files.map(f => ({
        name: f.name,
        mimeType: f.mimeType,
        base64: arrayBufferToBase64(f.buffer),
      })),
    });
  }
  return models;
}

async function hydrateServerModels(serverModels = []) {
  for (const m of serverModels) {
    if (!m || !m.id || state.importedFiles.has(m.id)) continue;
    const files = [];
    for (const f of m.files || []) {
      if (!f.url) continue;
      const res = await fetch(f.url);
      if (!res.ok) continue;
      const buffer = await res.arrayBuffer();
      files.push({ name: f.name, mimeType: f.mimeType, buffer });
    }
    if (!files.length) continue;
    await loadModelFromCachedEntry(
      {
        id: m.id,
        name: m.name,
        mainFileName: m.mainFileName,
        format: m.format,
        mimeType: m.mimeType,
        transform: m.transform || null,
        files,
      },
      { select: false, silent: true }
    );
  }
}

function collectAllProjectModelIds(projectData) {
  const ids = new Set();
  const scanSheet = sheet => {
    if (!sheet) return;
    (sheet.grounds || []).forEach(g => { if (state.importedFiles.has(g.id)) ids.add(g.id); });
    (sheet.props || []).forEach(p => { if (state.importedFiles.has(p.id)) ids.add(p.id); });
    (sheet.freeProps || []).forEach(f => { if (state.importedFiles.has(f.id)) ids.add(f.id); });
  };
  scanSheet(projectData);
  if (projectData.sheets) Object.values(projectData.sheets).forEach(scanSheet);
  (projectData.prefabs || []).forEach(prefab => {
    (prefab.parts || []).forEach(part => {
      if (state.importedFiles.has(part.assetId)) ids.add(part.assetId);
    });
  });
  return ids;
}

export async function checkServerAvailable() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) {
      state.serverOnline = false;
      return false;
    }
    const data = await res.json();
    state.serverOnline = Boolean(data?.ok);
    return state.serverOnline;
  } catch {
    state.serverOnline = false;
    return false;
  }
}

export async function syncPrefabsFromServer() {
  const online = await checkServerAvailable();
  if (!online) return false;
  try {
    const res = await fetch('/api/prefabs', { cache: 'no-store' });
    if (!res.ok) return false;
    const { prefabs = [] } = await res.json();
    for (const p of prefabs) {
      if (Array.isArray(p.serverModels) && p.serverModels.length) {
        await hydrateServerModels(p.serverModels);
      }
      customPrefabs.set(p.id, { ...p, fromServer: true });
    }
    emit('palette:refresh');
    if (state.editorOpen) emit('editor:refreshLibrary');
    return true;
  } catch (err) {
    console.warn('Could not sync prefabs from server:', err);
    return false;
  }
}

export async function savePrefabToServer(prefab) {
  if (!prefab || !prefab.parts?.length) {
    showToast('Add at least one model first');
    return false;
  }
  const online = await checkServerAvailable();
  if (!online) {
    showToast('Server offline — saved locally only (run `npm start` for server sync)');
    return false;
  }
  try {
    showToast(`Saving "${prefab.name}" to server...`);
    const refIds = new Set();
    prefab.parts.forEach(part => {
      if (state.importedFiles.has(part.assetId)) refIds.add(part.assetId);
    });
    const models = encodeReferencedModels(refIds);

    const res = await apiFetch('/api/prefabs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefab, models }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Failed to save prefab to server');
      return false;
    }
    const data = await res.json();
    customPrefabs.set(data.id, { ...data.prefab, fromServer: true });
    emit('palette:refresh');
    showToast(`Saved "${prefab.name}" to server!`);
    return true;
  } catch (err) {
    if (err.message !== 'PIN entry cancelled') {
      console.error(err);
      showToast('Failed to save prefab to server');
    }
    return false;
  }
}

export async function deletePrefabFromServer(id) {
  const online = await checkServerAvailable();
  if (!online) return false;
  try {
    const res = await apiFetch(`/api/prefabs/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Failed to delete prefab from server');
      return false;
    }
    return true;
  } catch (err) {
    if (err.message !== 'PIN entry cancelled') {
      console.error(err);
      showToast('Failed to delete prefab from server');
    }
    return false;
  }
}

export async function saveProjectToServer(projectName) {
  const online = await checkServerAvailable();
  if (!online) {
    showToast('Server offline — use Export .cal3d.zip or run `npm start`');
    return false;
  }
  try {
    showToast(`Saving "${projectName}" to server...`);
    const project = JSON.parse(serializeProject());
    const refIds = collectAllProjectModelIds(project);
    const models = encodeReferencedModels(refIds);

    const res = await apiFetch(`/api/projects/${encodeURIComponent(projectName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project, models }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err.error || 'Failed to save project to server');
      return false;
    }
    showToast(`Saved project "${projectName}" to server!`);
    return true;
  } catch (err) {
    if (err.message !== 'PIN entry cancelled') {
      console.error(err);
      showToast('Failed to save project to server');
    }
    return false;
  }
}

export async function loadProjectFromServerFlow() {
  const online = await checkServerAvailable();
  if (!online) {
    showToast('Server offline — use Import Bundle or local IndexedDB mode');
    return false;
  }
  try {
    const listRes = await fetch('/api/projects', { cache: 'no-store' });
    if (!listRes.ok) throw new Error('Failed to list projects');
    const { projects = [] } = await listRes.json();
    if (!projects.length) {
      showToast('No projects saved on server yet');
      return false;
    }
    const listText = projects.map((p, i) => `${i + 1}. ${p.name}`).join('\n');
    const chosen = window.prompt(`Available server projects:\n${listText}\n\nEnter project name to load:`, projects[0].name);
    if (!chosen || !chosen.trim()) return false;

    const name = chosen.trim();
    showToast(`Loading "${name}" from server...`);
    const res = await fetch(`/api/projects/${encodeURIComponent(name)}`, { cache: 'no-store' });
    if (!res.ok) {
      showToast(`Project "${name}" not found on server`);
      return false;
    }
    const record = await res.json();
    if (Array.isArray(record.serverModels) && record.serverModels.length) {
      await hydrateServerModels(record.serverModels);
    }
    loadProjectFromData(record.project);
    rebuildGhost();
    emit('project:dirty');
    showToast(`Loaded "${name}" from server!`);
    return true;
  } catch (err) {
    console.error(err);
    showToast('Failed to load project from server');
    return false;
  }
}
