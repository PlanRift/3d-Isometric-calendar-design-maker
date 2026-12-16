import * as THREE from 'three';
import { A3_ASPECT, FRUSTUM_HEIGHT } from '../config/catalog.js';
import { THEMES } from '../config/themes.js';
import { state, getBounds } from '../state.js';
import { emit } from '../events.js';

export const workspaceEl = document.getElementById('workspace');
export const a3FrameEl = document.getElementById('a3-frame');
export const canvasEl = document.getElementById('three-canvas');

export const scene = new THREE.Scene();
scene.background = new THREE.Color('#eef2e6');

export const renderer = new THREE.WebGLRenderer({
  canvas: canvasEl,
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
});
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

export const camera = new THREE.OrthographicCamera(
  (-FRUSTUM_HEIGHT * A3_ASPECT) / 2,
  (FRUSTUM_HEIGHT * A3_ASPECT) / 2,
  FRUSTUM_HEIGHT / 2,
  -FRUSTUM_HEIGHT / 2,
  0.1,
  250
);
const ISO_OFFSET = new THREE.Vector3(36, 36, 36);

export function updateCameraAspect(aspect) {
  const safeAspect = Math.max(0.2, Math.min(5, aspect || A3_ASPECT));
  camera.left = (-FRUSTUM_HEIGHT * safeAspect) / 2;
  camera.right = (FRUSTUM_HEIGHT * safeAspect) / 2;
  camera.top = FRUSTUM_HEIGHT / 2;
  camera.bottom = -FRUSTUM_HEIGHT / 2;
  camera.updateProjectionMatrix();
}

export function updateCameraTransform() {
  camera.position.copy(state.camTarget).add(ISO_OFFSET);
  camera.lookAt(state.camTarget);
  camera.zoom = state.camZoom;
  camera.updateProjectionMatrix();
  emit('pins:project');
}
updateCameraTransform();

export function projectWorldToScreen(x, y, z, width, height) {
  camera.updateMatrixWorld();
  const v = new THREE.Vector3(x, y, z).project(camera);
  return {
    x: (v.x * 0.5 + 0.5) * width,
    y: (-v.y * 0.5 + 0.5) * height,
    inView: v.x >= -1.05 && v.x <= 1.05 && v.y >= -1.05 && v.y <= 1.05,
  };
}

// Lights
export const hemiLight = new THREE.HemisphereLight('#fffdf5', '#7c9a6e', 0.88);
scene.add(hemiLight);

export const sunLight = new THREE.DirectionalLight('#fff6e0', 1.4);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 90;
const SHADOW_EXTENT = 24;
sunLight.shadow.camera.left = -SHADOW_EXTENT;
sunLight.shadow.camera.right = SHADOW_EXTENT;
sunLight.shadow.camera.top = SHADOW_EXTENT;
sunLight.shadow.camera.bottom = -SHADOW_EXTENT;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

export function updateSunPosition(angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  sunLight.position.set(Math.cos(rad) * 24, 28, Math.sin(rad) * 24);
}
updateSunPosition(45);

// Island Base Materials & Groups
export const baseGrassMat = new THREE.MeshStandardMaterial({ color: '#a8cf7a', roughness: 0.92, metalness: 0.02 });
export const baseSoilMat = new THREE.MeshStandardMaterial({ color: '#8c6d4f', roughness: 0.95, metalness: 0.02 });
const baseStoneMat = new THREE.MeshStandardMaterial({ color: '#6b655d', roughness: 0.96, metalness: 0.02 });
const shadowCatcherMat = new THREE.ShadowMaterial({ opacity: 0.18 });

export const islandGroup = new THREE.Group();
scene.add(islandGroup);

export const terrainColumnsGroup = new THREE.Group();
scene.add(terrainColumnsGroup);

export const waterFxGroup = new THREE.Group();
scene.add(waterFxGroup);

export const gridLinesGroup = new THREE.Group();
scene.add(gridLinesGroup);

export const worldGroup = new THREE.Group();
scene.add(worldGroup);

export const freeGroup = new THREE.Group();
scene.add(freeGroup);

export const ghostGroup = new THREE.Group();
scene.add(ghostGroup);

export const bundlePreviewGroup = new THREE.Group();
scene.add(bundlePreviewGroup);

export const selectionRing = new THREE.Mesh(
  new THREE.RingGeometry(0.42, 0.52, 24),
  new THREE.MeshBasicMaterial({ color: '#10b981', side: THREE.DoubleSide })
);
selectionRing.rotation.x = -Math.PI / 2;
selectionRing.visible = false;
scene.add(selectionRing);

export const selectionBox = new THREE.Mesh(
  new THREE.BoxGeometry(1, 0.06, 1),
  new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.32 })
);
selectionBox.visible = false;
scene.add(selectionBox);

export const eraseHighlightBox = new THREE.BoxHelper(new THREE.Mesh(), 0xef4444);
eraseHighlightBox.visible = false;
scene.add(eraseHighlightBox);

let raycastPlane = null;
export function getRaycastPlane() {
  return raycastPlane;
}

// Soft Gradient Background Texture Cache
let gradientTexture = null;
function buildGradientTexture(topHex, bottomHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, topHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (gradientTexture) gradientTexture.dispose();
  gradientTexture = new THREE.CanvasTexture(canvas);
  gradientTexture.colorSpace = THREE.SRGBColorSpace;
  return gradientTexture;
}

export function applyBackgroundMode() {
  if (state.bgMode === 'transparent') {
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    a3FrameEl.classList.add('bg-transparent-checker');
    a3FrameEl.style.backgroundColor = 'transparent';
  } else if (state.bgMode === 'gradient') {
    scene.background = buildGradientTexture(state.bgGradientTop, state.bgGradientBottom);
    renderer.setClearColor(0x000000, 1);
    a3FrameEl.classList.remove('bg-transparent-checker');
    a3FrameEl.style.backgroundColor = state.bgGradientBottom;
  } else {
    scene.background = new THREE.Color(state.bgColor);
    renderer.setClearColor(state.bgColor, 1);
    a3FrameEl.classList.remove('bg-transparent-checker');
    a3FrameEl.style.backgroundColor = state.bgColor;
  }
}

export function rebuildIslandGeometry() {
  const { minX, maxX, minZ, maxZ, centerX, centerZ } = getBounds();

  while (islandGroup.children.length) islandGroup.remove(islandGroup.children[0]);
  while (gridLinesGroup.children.length) gridLinesGroup.remove(gridLinesGroup.children[0]);
  if (raycastPlane) scene.remove(raycastPlane);

  // Deep bedrock slab beneath the per-tile elevation columns (allows valleys/gorges down to -3)
  const stone = new THREE.Mesh(new THREE.BoxGeometry(state.islandW - 0.12, 0.24, state.islandD - 0.12), baseStoneMat);
  stone.position.set(centerX, -2.02, centerZ);
  stone.castShadow = true;
  stone.receiveShadow = true;
  islandGroup.add(stone);

  // Subtle shadow-catcher plane directly beneath the floating island slab
  const catcherSize = Math.max(state.islandW, state.islandD) * 2.6;
  const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(catcherSize, catcherSize), shadowCatcherMat);
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.set(centerX, -2.18, centerZ);
  shadowCatcher.receiveShadow = true;
  islandGroup.add(shadowCatcher);

  const lineMat = new THREE.LineBasicMaterial({ color: '#4d6b3c', transparent: true, opacity: 0.32 });
  const x0 = minX - 0.5;
  const x1 = maxX + 0.5;
  const z0 = minZ - 0.5;
  const z1 = maxZ + 0.5;

  for (let i = 0; i <= state.islandW; i++) {
    const x = x0 + i;
    gridLinesGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x, 0.015, z0),
          new THREE.Vector3(x, 0.015, z1),
        ]),
        lineMat
      )
    );
  }
  for (let j = 0; j <= state.islandD; j++) {
    const z = z0 + j;
    gridLinesGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(x0, 0.015, z),
          new THREE.Vector3(x1, 0.015, z),
        ]),
        lineMat
      )
    );
  }
  gridLinesGroup.visible = state.showGrid;

  raycastPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(state.islandW, state.islandD),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  raycastPlane.rotation.x = -Math.PI / 2;
  raycastPlane.position.set(centerX, 0, centerZ);
  scene.add(raycastPlane);

  return { minX, maxX, minZ, maxZ, x0, x1, z0, z1 };
}

export function animateWaterAndEffects(timeSec) {
  const animateGroup = grp => {
    grp.traverse(obj => {
      const t = obj.userData?.animType;
      if (!t) return;
      if (t === 'oceanRipple') {
        const p = obj.parent?.position;
        const phase = p ? p.x * 0.65 + p.z * 0.5 : 0;
        obj.position.y = (obj.userData.animBaseY ?? 0.025) + Math.sin(timeSec * 2.4 + phase) * 0.012;
      } else if (t === 'surfFoam') {
        const b = obj.userData.animBase;
        if (b) {
          const wave = Math.sin(timeSec * 2.8) * 0.025;
          obj.position.x = b.x - b.dx * wave;
          obj.position.z = b.z - b.dz * wave;
        }
      } else if (t === 'waterfall' || t === 'waterfallStreak') {
        const base = obj.userData.animBaseY ?? 0;
        obj.position.y = base + Math.sin(timeSec * 7.5 + (t === 'waterfallStreak' ? 1.2 : 0)) * 0.015;
      } else if (t === 'splashFoam') {
        const phase = obj.userData.animPhase ?? 0;
        const s = 0.85 + Math.sin(timeSec * 5.2 + phase) * 0.22;
        obj.scale.setScalar(s);
      } else if (t === 'fountainJet') {
        const phase = obj.userData.animPhase ?? 0;
        const base = obj.userData.animBaseY ?? obj.position.y;
        const pulse = Math.sin(timeSec * 6.0 + phase);
        obj.scale.y = 0.88 + pulse * 0.16;
        obj.position.y = base + pulse * 0.018;
      }
    });
  };
  animateGroup(worldGroup);
  animateGroup(waterFxGroup);
}

export function applyTheme(themeKey) {
  const t = THEMES[themeKey] || THEMES.tk;
  state.theme = THEMES[themeKey] ? themeKey : 'tk';

  state.bgColor = t.background;
  state.bgGradientTop = t.gradientTop;
  state.bgGradientBottom = t.gradientBottom;
  state.terrainColors = {
    grass: t.grass,
    soil: t.soil,
    plaza: t.plaza,
  };

  hemiLight.color.set(t.hemiColor);
  hemiLight.intensity = t.hemiIntensity;
  sunLight.color.set(t.sunColor);
  sunLight.intensity = t.sunIntensity;

  applyBackgroundMode();
  emit('terrain:sync');

  const bgColorEl = document.getElementById('bg-color');
  const bgHexEl = document.getElementById('bg-color-hex');
  if (bgColorEl) bgColorEl.value = state.bgColor;
  if (bgHexEl) bgHexEl.textContent = state.bgColor;

  const gradTopEl = document.getElementById('bg-grad-top');
  const gradBotEl = document.getElementById('bg-grad-bottom');
  if (gradTopEl) gradTopEl.value = state.bgGradientTop;
  if (gradBotEl) gradBotEl.value = state.bgGradientBottom;

  document.getElementById('shadow-int').value = sunLight.intensity.toFixed(1);
  document.getElementById('shadow-int-val').textContent = sunLight.intensity.toFixed(1);

  document.querySelectorAll('.theme-preset-btn').forEach(btn => {
    const active = btn.dataset.theme === state.theme;
    btn.classList.toggle('border-emerald-500/70', active);
    btn.classList.toggle('bg-emerald-500/10', active);
    btn.classList.toggle('border-studio-border', !active);
  });
}

export function resizeA3Viewport() {
  const aspect = (state.exportWidth || 3508) / Math.max(state.exportHeight || 4961, 1);
  const availW = workspaceEl.clientWidth - 32;
  const availH = workspaceEl.clientHeight - 32;
  let frameW = availW;
  let frameH = frameW / aspect;
  if (frameH > availH) {
    frameH = availH;
    frameW = frameH * aspect;
  }
  const w = Math.max(120, Math.floor(frameW));
  const h = Math.max(120, Math.floor(frameH));
  a3FrameEl.style.width = `${w}px`;
  a3FrameEl.style.height = `${h}px`;
  updateCameraAspect(aspect);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  emit('pins:project');
}

export function exportHighResPNG({ width, height, filename }) {
  const prevGrid = gridLinesGroup.visible;
  const prevGhost = ghostGroup.visible;
  const prevRing = selectionRing.visible;
  const prevBox = selectionBox.visible;
  const prevErase = eraseHighlightBox.visible;
  const prevPR = renderer.getPixelRatio();
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);

  gridLinesGroup.visible = false;
  ghostGroup.visible = false;
  selectionRing.visible = false;
  selectionBox.visible = false;
  eraseHighlightBox.visible = false;

  try {
    // Force pixelRatio to 1 before resizing so 300 DPI renders stay within WebGL drawingBuffer limits
    renderer.setPixelRatio(1);
    updateCameraAspect(width / Math.max(height, 1));
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);

    const link = document.createElement('a');
    link.download = filename;
    link.href = canvasEl.toDataURL('image/png');
    link.click();
  } finally {
    renderer.setPixelRatio(prevPR);
    renderer.setSize(prevSize.x, prevSize.y, false);
    updateCameraAspect((state.exportWidth || 3508) / Math.max(state.exportHeight || 4961, 1));
    gridLinesGroup.visible = prevGrid;
    ghostGroup.visible = prevGhost;
    selectionRing.visible = prevRing;
    selectionBox.visible = prevBox;
    eraseHighlightBox.visible = prevErase;
    renderer.render(scene, camera);
  }
}

export function exportPinGuidePNG({ width, height, filename, pins = [] }) {
  const prevGrid = gridLinesGroup.visible;
  const prevGhost = ghostGroup.visible;
  const prevRing = selectionRing.visible;
  const prevBox = selectionBox.visible;
  const prevErase = eraseHighlightBox.visible;
  const prevPR = renderer.getPixelRatio();
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);

  gridLinesGroup.visible = false;
  ghostGroup.visible = false;
  selectionRing.visible = false;
  selectionBox.visible = false;
  eraseHighlightBox.visible = false;

  try {
    renderer.setPixelRatio(1);
    updateCameraAspect(width / Math.max(height, 1));
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = width;
    outCanvas.height = height;
    const ctx = outCanvas.getContext('2d');
    ctx.drawImage(canvasEl, 0, 0, width, height);

    const s = Math.max(1, Math.min(width, height) / 1000);
    const radius = Math.round(18 * s);
    const cross = Math.round(12 * s);

    pins.forEach(pin => {
      const pt = projectWorldToScreen(pin.x, pin.y, pin.z, width, height);
      const px = Math.round(pt.x);
      const py = Math.round(pt.y);

      // Anchor crosshair + dot at exact projected pixel
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(2, Math.round(2.5 * s));
      ctx.beginPath();
      ctx.moveTo(px - cross, py);
      ctx.lineTo(px + cross, py);
      ctx.moveTo(px, py - cross);
      ctx.lineTo(px, py + cross);
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(4, Math.round(4.5 * s)), 0, Math.PI * 2);
      ctx.fill();

      // Leader stem up-right to numbered badge
      const bx = px + Math.round(24 * s);
      const by = py - Math.round(28 * s);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(2, Math.round(2 * s));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Numbered circle badge
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(bx, by, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, Math.round(3 * s));
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(18 * s)}px "Space Grotesk", Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(pin.num), bx, by + s * 0.5);

      // Label + exact pixel coordinates pill
      const text = `${pin.label || 'Anchor'} (${px}, ${py})`;
      ctx.font = `600 ${Math.round(13 * s)}px Inter, sans-serif`;
      const tw = ctx.measureText(text).width;
      const padX = Math.round(10 * s);
      const pillH = Math.round(26 * s);
      const pillX = bx + radius + Math.round(6 * s);
      const pillY = by - pillH / 2;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, tw + padX * 2, pillH, Math.round(6 * s));
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, pillX + padX, by);
      ctx.restore();
    });

    const link = document.createElement('a');
    link.download = filename;
    link.href = outCanvas.toDataURL('image/png');
    link.click();
  } finally {
    renderer.setPixelRatio(prevPR);
    renderer.setSize(prevSize.x, prevSize.y, false);
    updateCameraAspect((state.exportWidth || 3508) / Math.max(state.exportHeight || 4961, 1));
    gridLinesGroup.visible = prevGrid;
    ghostGroup.visible = prevGhost;
    selectionRing.visible = prevRing;
    selectionBox.visible = prevBox;
    renderer.render(scene, camera);
  }
}

export function captureViewportThumbnail(maxDim = 512) {
  return new Promise(resolve => {
    const aspect = (state.exportWidth || 3508) / Math.max(state.exportHeight || 4961, 1);
    const width = aspect >= 1 ? maxDim : Math.max(128, Math.round(maxDim * aspect));
    const height = aspect >= 1 ? Math.max(128, Math.round(maxDim / aspect)) : maxDim;

    const prevGrid = gridLinesGroup.visible;
    const prevGhost = ghostGroup.visible;
    const prevRing = selectionRing.visible;
    const prevBox = selectionBox.visible;
    const prevPR = renderer.getPixelRatio();
    const prevSize = new THREE.Vector2();
    renderer.getSize(prevSize);

    gridLinesGroup.visible = false;
    ghostGroup.visible = false;
    selectionRing.visible = false;
    selectionBox.visible = false;

    try {
      renderer.setPixelRatio(1);
      updateCameraAspect(aspect);
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);

      canvasEl.toBlob(blob => {
        renderer.setPixelRatio(prevPR);
        renderer.setSize(prevSize.x, prevSize.y, false);
        updateCameraAspect(aspect);
        gridLinesGroup.visible = prevGrid;
        ghostGroup.visible = prevGhost;
        selectionRing.visible = prevRing;
        selectionBox.visible = prevBox;
        renderer.render(scene, camera);
        resolve(blob);
      }, 'image/png');
    } catch (err) {
      renderer.setPixelRatio(prevPR);
      renderer.setSize(prevSize.x, prevSize.y, false);
      updateCameraAspect(aspect);
      gridLinesGroup.visible = prevGrid;
      ghostGroup.visible = prevGhost;
      selectionRing.visible = prevRing;
      selectionBox.visible = prevBox;
      renderer.render(scene, camera);
      resolve(null);
    }
  });
}
