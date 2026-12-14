import { state } from './state.js';
import { scene, camera, renderer } from './engine/scene.js';
import { rebuildGhost } from './engine/mapManager.js';
import { loadPresetTK } from './presets/layouts.js';
import { initPersistence, restoreAutoSave } from './io/persistence.js';
import { syncPrefabsFromServer } from './io/serverSync.js';
import { initInspector } from './ui/inspector.js';
import { initPalette, renderPalette } from './ui/palette.js';
import { initControls } from './ui/controls.js';
import { initBuildingEditor, resizeEditorViewport, renderEditorFrame } from './ui/buildingEditor.js';
import { initViewport, updateViewportAspect } from './ui/viewport.js';
import { showToast } from './ui/toast.js';

function handleResize() {
  updateViewportAspect();
  if (state.editorOpen) resizeEditorViewport();
}

function animate() {
  requestAnimationFrame(animate);
  if (state.editorOpen) {
    renderEditorFrame();
  } else {
    renderer.render(scene, camera);
  }
}

async function bootstrap() {
  initInspector();
  initPalette();
  initControls();
  initBuildingEditor();
  initViewport();
  initPersistence();

  window.addEventListener('resize', handleResize);

  updateViewportAspect();
  renderPalette();
  rebuildGhost();

  const restored = await restoreAutoSave();
  if (restored) {
    showToast('Restored auto-saved project');
  } else {
    loadPresetTK();
  }

  // Silently sync shared custom prefabs if Express server.js is running
  syncPrefabsFromServer();

  animate();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
