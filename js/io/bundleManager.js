import JSZip from 'jszip';
import { CALENDAR_SHEETS } from '../config/catalog.js';
import { state, customPrefabs } from '../state.js';
import { captureViewportThumbnail } from '../engine/scene.js';
import { serializeProject, loadProjectFromData, rebuildGhost } from '../engine/mapManager.js';
import { loadModelFromCachedEntry } from '../engine/importer.js';
import { showToast } from '../ui/toast.js';
import { emit } from '../events.js';

function collectReferencedModelIds(projectData) {
  const ids = new Set();
  const scanSheet = sheet => {
    if (!sheet) return;
    (sheet.grounds || []).forEach(g => {
      if (state.importedFiles.has(g.id)) ids.add(g.id);
    });
    (sheet.props || []).forEach(p => {
      if (state.importedFiles.has(p.id)) ids.add(p.id);
    });
    (sheet.freeProps || []).forEach(f => {
      if (state.importedFiles.has(f.id)) ids.add(f.id);
    });
  };
  scanSheet(projectData);
  if (projectData.sheets && typeof projectData.sheets === 'object') {
    Object.values(projectData.sheets).forEach(scanSheet);
  }
  (projectData.prefabs || []).forEach(prefab => {
    (prefab.parts || []).forEach(part => {
      if (state.importedFiles.has(part.assetId)) ids.add(part.assetId);
    });
  });
  return ids;
}

function packImportedModelsIntoZip(zip, assetIds) {
  const manifest = [];
  for (const id of assetIds) {
    const entry = state.importedFiles.get(id);
    if (!entry) continue;
    const filesMeta = [];
    for (const f of entry.files) {
      const zipPath = `models/${id}/${f.name}`;
      zip.file(zipPath, f.buffer);
      filesMeta.push({ name: f.name, mimeType: f.mimeType, zipPath });
    }
    manifest.push({
      id: entry.id,
      name: entry.name,
      mainFileName: entry.mainFileName,
      format: entry.format,
      mimeType: entry.mimeType,
      transform: entry.transform,
      files: filesMeta,
    });
  }
  return manifest;
}

async function restoreManifestFromZip(zip, manifest = []) {
  for (const item of manifest) {
    const files = [];
    for (const f of item.files || []) {
      const zipEntry = zip.file(f.zipPath);
      if (!zipEntry) continue;
      const buffer = await zipEntry.async('arraybuffer');
      files.push({ name: f.name, mimeType: f.mimeType, buffer });
    }
    if (!files.length) continue;
    const entry = {
      id: item.id,
      name: item.name,
      mainFileName: item.mainFileName,
      format: item.format,
      mimeType: item.mimeType,
      transform: item.transform || null,
      files,
    };
    await loadModelFromCachedEntry(entry, { select: false, silent: true });
    if (state.serverOnline) {
      emit('model:uploaded', entry);
    }
  }
}

function isSheetNonEmpty(sheet) {
  if (!sheet || typeof sheet !== 'object') return false;
  return (
    (sheet.grounds?.length || 0) > 0 ||
    (sheet.props?.length || 0) > 0 ||
    (sheet.freeProps?.length || 0) > 0 ||
    (sheet.elevations?.length || 0) > 0 ||
    (sheet.pins?.length || 0) > 0
  );
}

function getNonEmptyBundleSheets(data) {
  if (!data || !data.sheets || typeof data.sheets !== 'object') {
    return isSheetNonEmpty(data)
      ? [{ id: 'legacy', label: 'Bundled Map', sheetData: data }]
      : [];
  }
  const result = [];
  for (const meta of CALENDAR_SHEETS) {
    const s = data.sheets[meta.id];
    if (isSheetNonEmpty(s)) {
      const count = (s.grounds?.length || 0) + (s.props?.length || 0) + (s.freeProps?.length || 0);
      result.push({ id: meta.id, label: `${meta.label} (${count} objs)`, sheetData: s });
    }
  }
  // Include any custom sheet keys not in CALENDAR_SHEETS
  for (const [key, s] of Object.entries(data.sheets)) {
    if (CALENDAR_SHEETS.some(m => m.id === key)) continue;
    if (isSheetNonEmpty(s)) {
      const count = (s.grounds?.length || 0) + (s.props?.length || 0) + (s.freeProps?.length || 0);
      result.push({ id: key, label: `${key} (${count} objs)`, sheetData: s });
    }
  }
  return result;
}

async function registerBundledAssets(zip, data) {
  if (Array.isArray(data.importedManifest) && data.importedManifest.length) {
    await restoreManifestFromZip(zip, data.importedManifest);
  }
  if (Array.isArray(data.prefabs) && data.prefabs.length) {
    data.prefabs.forEach(p => {
      if (p && p.id) customPrefabs.set(p.id, p);
    });
    emit('palette:refresh');
  }
}

export function startPendingBundlePlacement(sheetData, label = '') {
  if (!sheetData) return;
  state.pendingBundle = {
    sheetData: JSON.parse(JSON.stringify(sheetData)),
    offsetX: 0,
    offsetZ: 0,
    rotation: 0,
    mode: 'merge',
  };
  emit('bundle:placementStart', state.pendingBundle);
  const activeMeta = CALENDAR_SHEETS[state.activeSheetIndex] || CALENDAR_SHEETS.find(s => s.id === state.activeSheetId);
  showToast(`Ready to place ${label || 'bundle'} onto ${activeMeta?.label || state.activeSheetId}`);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function exportProjectBundle() {
  try {
    showToast('Packing .cal3d.zip bundle...');
    const zip = new JSZip();
    const projectData = JSON.parse(serializeProject());

    const referencedIds = collectReferencedModelIds(projectData);
    projectData.importedManifest = packImportedModelsIntoZip(zip, referencedIds);

    zip.file('project.json', JSON.stringify(projectData, null, 2));

    const thumbBlob = await captureViewportThumbnail(512);
    if (thumbBlob) {
      zip.file('preview.png', thumbBlob);
    }

    const blob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const filename = `isometric-studio-${state.islandW}x${state.islandD}.cal3d.zip`;
    triggerDownload(blob, filename);
    showToast(`Exported ${filename}`);
  } catch (err) {
    console.error(err);
    showToast('Failed to export .cal3d.zip bundle');
  }
}

export async function importProjectFile(file) {
  if (!file) return;
  const lower = file.name.toLowerCase();

  try {
    if (lower.endsWith('.json')) {
      const text = await file.text();
      loadProjectFromData(text);
      emit('project:dirty');
      showToast(`Loaded ${file.name}`);
      return;
    }

    if (lower.endsWith('.zip') || lower.endsWith('.cal3d.zip')) {
      showToast(`Loading ${file.name}...`);
      const zip = await JSZip.loadAsync(file);
      const projectEntry = zip.file('project.json');
      if (!projectEntry) {
        // Check if user dropped a .prefab.zip onto the main viewport
        if (zip.file('prefab.json')) {
          await importPrefabBundle(file);
          return;
        }
        showToast('Invalid bundle — missing project.json');
        return;
      }

      const data = JSON.parse(await projectEntry.async('text'));
      // Register bundled raw 3D models (models/*) and custom prefabs first so meshes are ready
      await registerBundledAssets(zip, data);

      const nonEmptySheets = getNonEmptyBundleSheets(data);
      if (nonEmptySheets.length > 1) {
        emit('bundle:promptImport', {
          fileName: file.name,
          nonEmptySheets,
          onSelectSheet: selectedId => {
            const chosen = nonEmptySheets.find(s => s.id === selectedId) || nonEmptySheets[0];
            if (chosen) startPendingBundlePlacement(chosen.sheetData, chosen.label);
          },
          onLoadFullProject: () => {
            loadProjectFromData(data);
            emit('project:dirty');
            showToast(`Loaded full 6-sheet project: ${file.name}`);
          },
        });
        return;
      }

      if (nonEmptySheets.length === 1) {
        startPendingBundlePlacement(nonEmptySheets[0].sheetData, file.name);
        return;
      }

      showToast(`Imported ${file.name} (no placed objects found in bundle)`);
      return;
    }

    showToast('Unsupported file — drop .cal3d.zip or .json');
  } catch (err) {
    console.error(err);
    showToast(`Failed to import ${file.name}`);
  }
}

export async function exportPrefabBundle(prefab) {
  if (!prefab || !prefab.parts?.length) {
    showToast('Add at least one model before exporting prefab');
    return;
  }
  try {
    const zip = new JSZip();
    const referencedIds = new Set();
    prefab.parts.forEach(part => {
      if (state.importedFiles.has(part.assetId)) referencedIds.add(part.assetId);
    });

    const importedManifest = packImportedModelsIntoZip(zip, referencedIds);
    zip.file(
      'prefab.json',
      JSON.stringify({ version: 1, prefab, importedManifest }, null, 2)
    );

    const blob = await zip.generateAsync({
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const slug = (prefab.name || 'custom-building')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'custom-building';
    const filename = `${slug}.prefab.zip`;
    triggerDownload(blob, filename);
    showToast(`Exported ${filename}`);
  } catch (err) {
    console.error(err);
    showToast('Failed to export .prefab.zip');
  }
}

export async function importPrefabBundle(file) {
  if (!file) return null;
  try {
    const zip = await JSZip.loadAsync(file);
    const prefabEntry = zip.file('prefab.json');
    if (!prefabEntry) {
      showToast('Invalid prefab bundle — missing prefab.json');
      return null;
    }
    const payload = JSON.parse(await prefabEntry.async('text'));
    if (!payload?.prefab?.parts) {
      showToast('Invalid prefab.json structure');
      return null;
    }

    if (Array.isArray(payload.importedManifest) && payload.importedManifest.length) {
      await restoreManifestFromZip(zip, payload.importedManifest);
    }

    const prefab = {
      ...payload.prefab,
      id: payload.prefab.id || 'prefab_' + Date.now(),
    };
    customPrefabs.set(prefab.id, prefab);

    state.activeTab = 'prefabs';
    state.selectedAssetId = prefab.id;
    emit('tool:set', 'place');
    emit('palette:refresh');
    if (state.editorOpen) emit('editor:refreshLibrary');
    rebuildGhost();
    emit('project:dirty');
    showToast(`Imported prefab: "${prefab.name}" (${prefab.w}×${prefab.d})`);
    return prefab;
  } catch (err) {
    console.error(err);
    showToast(`Failed to import prefab: ${file.name}`);
    return null;
  }
}
