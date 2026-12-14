import JSZip from 'jszip';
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
    await loadModelFromCachedEntry(
      {
        id: item.id,
        name: item.name,
        mainFileName: item.mainFileName,
        format: item.format,
        mimeType: item.mimeType,
        transform: item.transform || null,
        files,
      },
      { select: false, silent: true }
    );
  }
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
      if (Array.isArray(data.importedManifest) && data.importedManifest.length) {
        await restoreManifestFromZip(zip, data.importedManifest);
      }

      loadProjectFromData(data);
      emit('project:dirty');
      showToast(`Imported bundle: ${file.name}`);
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
