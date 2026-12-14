import { state, customPrefabs, importedModels } from '../state.js';
import { captureViewportThumbnail } from '../engine/scene.js';
import { serializeProject, loadProjectFromData, rebuildGhost } from '../engine/mapManager.js';
import { loadModelFromCachedEntry } from '../engine/importer.js';
import { showToast } from '../ui/toast.js';
import { on, emit } from '../events.js';

const TOKEN_STORAGE_KEY = 'studio_auth_token';
const SERVER_AUTOSAVE_DEBOUNCE_MS = 6000;

let serverAutoSaveTimer = null;

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function blobToDataURL(blob) {
  return new Promise(resolve => {
    if (!blob) return resolve(null);
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result || null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export function slugifyName(name) {
  return (
    String(name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || `project-${Date.now()}`
  );
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function authFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    emit('auth:required');
  }
  return res;
}

export function formatTimeHHMM(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function setSyncStatusUI(text, tone = 'muted') {
  const nameEl = document.getElementById('active-file-name');
  const statusEl = document.getElementById('server-sync-status');
  if (nameEl) nameEl.textContent = state.activeProjectName || 'Unsaved Draft';
  if (statusEl) {
    statusEl.textContent = text;
    statusEl.className =
      tone === 'ok'
        ? 'text-[10px] text-emerald-400 font-mono whitespace-nowrap'
        : tone === 'saving'
          ? 'text-[10px] text-amber-300 font-mono whitespace-nowrap'
          : tone === 'error'
            ? 'text-[10px] text-rose-400 font-mono whitespace-nowrap'
            : 'text-[10px] text-zinc-400 font-mono whitespace-nowrap';
  }
}

function encodeModelEntry(entry) {
  return {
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
  };
}

function encodeReferencedModels(assetIds) {
  const models = [];
  for (const id of assetIds) {
    const entry = state.importedFiles.get(id);
    if (entry) models.push(encodeModelEntry(entry));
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

// =========================================================================
// AUTH CHECK & LOGIN
// =========================================================================
export async function checkAuthStatus() {
  try {
    const healthRes = await fetch('/api/health', { cache: 'no-store' });
    if (!healthRes.ok) {
      state.serverOnline = false;
      return { serverOnline: false, authenticated: true, username: null };
    }
    const health = await healthRes.json();
    if (!health?.ok) {
      state.serverOnline = false;
      return { serverOnline: false, authenticated: true, username: null };
    }
    state.serverOnline = true;

    const checkRes = await authFetch('/api/auth/check', { cache: 'no-store' });
    if (!checkRes.ok) {
      state.authUser = null;
      return { serverOnline: true, authenticated: false, username: null };
    }
    const data = await checkRes.json();
    state.authUser = data.username || 'admin';
    return { serverOnline: true, authenticated: true, username: state.authUser };
  } catch {
    state.serverOnline = false;
    return { serverOnline: false, authenticated: true, username: null };
  }
}

export async function loginToServer(username, password) {
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Invalid credentials');
  }
  setAuthToken(data.token);
  state.authUser = data.username || username;
  state.serverOnline = true;
  return data;
}

// =========================================================================
// MODELS & PREFABS SYNC
// =========================================================================
export async function uploadModelToServer(entry) {
  if (!state.serverOnline || !entry) return false;
  try {
    const res = await authFetch('/api/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: encodeModelEntry(entry) }),
    });
    return res.ok;
  } catch (err) {
    console.warn('Could not upload model to server:', err);
    return false;
  }
}

export async function deleteModelFromServer(id) {
  importedModels.delete(id);
  state.importedFiles.delete(id);
  if (state.serverOnline) {
    try {
      await authFetch(`/api/models/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      console.warn('Failed to delete model on server:', err);
    }
  }
  emit('palette:refresh');
  if (state.editorOpen) emit('editor:refreshLibrary');
  emit('project:dirty');
}

export async function syncModelsAndPrefabsFromServer() {
  if (!state.serverOnline) return false;
  try {
    const [modelsRes, prefabsRes] = await Promise.all([
      authFetch('/api/models', { cache: 'no-store' }),
      authFetch('/api/prefabs', { cache: 'no-store' }),
    ]);

    if (modelsRes.ok) {
      const { models = [] } = await modelsRes.json();
      await hydrateServerModels(models);
    }

    if (prefabsRes.ok) {
      const { prefabs = [] } = await prefabsRes.json();
      for (const p of prefabs) {
        if (Array.isArray(p.serverModels) && p.serverModels.length) {
          await hydrateServerModels(p.serverModels);
        }
        customPrefabs.set(p.id, { ...p, fromServer: true });
      }
    }

    emit('palette:refresh');
    if (state.editorOpen) emit('editor:refreshLibrary');
    return true;
  } catch (err) {
    console.warn('Could not sync models/prefabs from server:', err);
    return false;
  }
}

export async function savePrefabToServer(prefab) {
  if (!prefab || !prefab.parts?.length) {
    showToast('Add at least one model first');
    return false;
  }
  if (!state.serverOnline) {
    showToast('Server offline — saved to local Custom palette');
    return false;
  }
  try {
    showToast(`Saving "${prefab.name}" to server...`);
    const refIds = new Set();
    prefab.parts.forEach(part => {
      if (state.importedFiles.has(part.assetId)) refIds.add(part.assetId);
    });
    const models = encodeReferencedModels(refIds);

    const res = await authFetch('/api/prefabs', {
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
    console.error(err);
    showToast('Failed to save prefab to server');
    return false;
  }
}

export async function deletePrefabFromServer(id) {
  if (!state.serverOnline) return false;
  try {
    const res = await authFetch(`/api/prefabs/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return res.ok;
  } catch (err) {
    console.error(err);
    return false;
  }
}

// =========================================================================
// NAMED SERVER PROJECT FILES + AUTO-SAVE
// =========================================================================
export async function listServerProjects() {
  if (!state.serverOnline) return [];
  const res = await authFetch('/api/projects', { cache: 'no-store' });
  if (!res.ok) return [];
  const { projects = [] } = await res.json();
  return projects;
}

export async function saveActiveProjectToServer({ slug, name, silent = false } = {}) {
  if (!state.serverOnline) {
    if (!silent) showToast('Server offline — use Export .cal3d.zip or start `npm start`');
    return false;
  }
  const targetName = (name || state.activeProjectName || '').trim();
  const targetSlug = slug || state.activeProjectSlug || slugifyName(targetName);
  if (!targetSlug) return false;

  try {
    setSyncStatusUI('Saving...', 'saving');
    if (!silent) showToast(`Saving "${targetName || targetSlug}" to server...`);

    const project = JSON.parse(serializeProject());
    const refIds = collectAllProjectModelIds(project);
    const models = encodeReferencedModels(refIds);
    const thumbBlob = await captureViewportThumbnail(240);
    const thumbnail = await blobToDataURL(thumbBlob);

    const res = await authFetch(`/api/projects/${encodeURIComponent(targetSlug)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: targetName || targetSlug, project, thumbnail, models }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setSyncStatusUI('Save failed', 'error');
      if (!silent) showToast(err.error || 'Failed to save project to server');
      return false;
    }

    const data = await res.json();
    state.activeProjectSlug = data.slug || targetSlug;
    state.activeProjectName = data.name || targetName || targetSlug;
    setSyncStatusUI(`Saved to server • ${formatTimeHHMM()}`, 'ok');
    if (!silent) showToast(`Saved "${state.activeProjectName}" to server`);
    return true;
  } catch (err) {
    console.error(err);
    setSyncStatusUI('Save failed', 'error');
    if (!silent) showToast('Failed to save project to server');
    return false;
  }
}

export async function loadServerProjectBySlug(slug) {
  if (!state.serverOnline) {
    showToast('Server offline');
    return false;
  }
  try {
    setSyncStatusUI('Loading...', 'saving');
    const res = await authFetch(`/api/projects/${encodeURIComponent(slug)}`, { cache: 'no-store' });
    if (!res.ok) {
      setSyncStatusUI('Load failed', 'error');
      showToast(`Project "${slug}" not found`);
      return false;
    }
    const record = await res.json();
    if (Array.isArray(record.serverModels) && record.serverModels.length) {
      await hydrateServerModels(record.serverModels);
    }
    loadProjectFromData(record.project);
    rebuildGhost();
    state.activeProjectSlug = record.slug || slug;
    state.activeProjectName = record.name || slug;
    setSyncStatusUI(`Saved to server • ${formatTimeHHMM(new Date(record.updatedAt || Date.now()))}`, 'ok');
    showToast(`Opened "${state.activeProjectName}"`);
    return true;
  } catch (err) {
    console.error(err);
    setSyncStatusUI('Load failed', 'error');
    showToast('Failed to load project from server');
    return false;
  }
}

export async function deleteServerProjectBySlug(slug) {
  if (!state.serverOnline) return false;
  const res = await authFetch(`/api/projects/${encodeURIComponent(slug)}`, { method: 'DELETE' });
  if (res.ok && state.activeProjectSlug === slug) {
    state.activeProjectSlug = null;
    state.activeProjectName = 'Unsaved Draft';
    setSyncStatusUI('Local Draft', 'muted');
  }
  return res.ok;
}

export function initServerAutoSave() {
  on('project:dirty', () => {
    if (!state.serverOnline || !state.serverAutoSave || !state.activeProjectSlug) return;
    setSyncStatusUI('Unsaved changes…', 'saving');
    clearTimeout(serverAutoSaveTimer);
    serverAutoSaveTimer = setTimeout(() => {
      serverAutoSaveTimer = null;
      saveActiveProjectToServer({ silent: true });
    }, SERVER_AUTOSAVE_DEBOUNCE_MS);
  });
}
