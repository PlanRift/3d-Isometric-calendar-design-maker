import { state } from './state.js';
import { scene, camera, renderer, animateWaterAndEffects } from './engine/scene.js';
import { rebuildGhost } from './engine/mapManager.js';
import { loadPresetTK } from './presets/layouts.js';
import { initPersistence, restoreAutoSave } from './io/persistence.js';
import {
  checkAuthStatus,
  loginToServer,
  uploadModelToServer,
  syncModelsAndPrefabsFromServer,
  initServerAutoSave,
  setSyncStatusUI,
} from './io/serverSync.js';
import { initInspector } from './ui/inspector.js';
import { initPalette, renderPalette } from './ui/palette.js';
import { initControls } from './ui/controls.js';
import { initBuildingEditor, resizeEditorViewport, renderEditorFrame } from './ui/buildingEditor.js';
import { initViewport, updateViewportAspect } from './ui/viewport.js';
import { showToast } from './ui/toast.js';
import { on } from './events.js';

function handleResize() {
  updateViewportAspect();
  if (state.editorOpen) resizeEditorViewport();
}

function animate(now) {
  requestAnimationFrame(animate);
  if (state.editorOpen) {
    renderEditorFrame();
  } else {
    animateWaterAndEffects((now || 0) * 0.001);
    renderer.render(scene, camera);
  }
}

function showLoginModal() {
  const modal = document.getElementById('login-modal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  document.getElementById('login-password')?.focus();
}

function hideLoginModal() {
  const modal = document.getElementById('login-modal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function wireLoginModal(onAuthenticated) {
  const form = document.getElementById('login-form');
  const errEl = document.getElementById('login-error');

  on('auth:required', () => {
    if (state.serverOnline) showLoginModal();
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    errEl.classList.add('hidden');
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    try {
      await loginToServer(username, password);
      hideLoginModal();
      document.getElementById('login-password').value = '';
      showToast(`Signed in as ${username}`);
      if (onAuthenticated) await onAuthenticated();
    } catch (err) {
      errEl.textContent = err.message || 'Invalid username or password';
      errEl.classList.remove('hidden');
    }
  });
}

async function bootstrap() {
  initInspector();
  initPalette();
  initControls();
  initBuildingEditor();
  initViewport();
  initPersistence();
  initServerAutoSave();

  on('model:uploaded', entry => {
    uploadModelToServer(entry);
  });

  window.addEventListener('resize', handleResize);

  updateViewportAspect();
  renderPalette();
  rebuildGhost();

  const finishServerSync = async () => {
    await syncModelsAndPrefabsFromServer();
    setSyncStatusUI(state.activeProjectSlug ? 'Connected' : 'Local Draft', 'muted');
  };

  wireLoginModal(finishServerSync);

  const auth = await checkAuthStatus();
  if (auth.serverOnline && !auth.authenticated) {
    showLoginModal();
  } else if (auth.serverOnline && auth.authenticated) {
    await finishServerSync();
  }

  const restored = await restoreAutoSave();
  if (restored) {
    showToast('Restored auto-saved project');
  } else {
    loadPresetTK();
  }

  animate();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
