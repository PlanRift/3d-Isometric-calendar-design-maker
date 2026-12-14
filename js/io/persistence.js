import { state } from '../state.js';
import { serializeProject, loadProjectFromData } from '../engine/mapManager.js';
import { loadModelFromCachedEntry } from '../engine/importer.js';
import { on } from '../events.js';

const DB_NAME = 'IsometricCalendarStudioDB';
const DB_VERSION = 1;
const STORE_NAME = 'autosave';
const RECORD_KEY = 'active_project';
const AUTOSAVE_DEBOUNCE_MS = 10000;

let dbPromise = null;
let saveTimer = null;
let isRestoring = false;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export async function saveAutoSaveNow() {
  if (isRestoring) return;
  try {
    const db = await openDB();
    const record = {
      savedAt: Date.now(),
      project: JSON.parse(serializeProject()),
      importedFiles: Array.from(state.importedFiles.values()),
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record, RECORD_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Auto-save skipped:', err);
  }
}

export function scheduleAutoSave() {
  if (isRestoring) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveAutoSaveNow();
  }, AUTOSAVE_DEBOUNCE_MS);
}

export async function restoreAutoSave() {
  try {
    const db = await openDB();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });

    if (!record || !record.project) return false;

    isRestoring = true;
    try {
      if (Array.isArray(record.importedFiles)) {
        for (const entry of record.importedFiles) {
          try {
            await loadModelFromCachedEntry(entry, { select: false, silent: true });
          } catch (err) {
            console.warn('Failed to restore cached model:', entry?.name, err);
          }
        }
      }
      loadProjectFromData(record.project);
      return true;
    } finally {
      isRestoring = false;
    }
  } catch (err) {
    console.warn('Auto-restore skipped:', err);
    return false;
  }
}

export async function clearAutoSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(RECORD_KEY);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('Failed to clear auto-save:', err);
  }
}

export function initPersistence() {
  on('project:dirty', scheduleAutoSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      saveAutoSaveNow();
    }
  });
}
