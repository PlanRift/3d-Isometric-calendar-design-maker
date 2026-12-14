import * as THREE from 'three';

const matCache = new Map();

export function getMat(hex, roughness = 0.85, metalness = 0.05, opacity = 1.0) {
  const key = `${hex}_${roughness}_${metalness}_${opacity}`;
  if (!matCache.has(key)) {
    matCache.set(
      key,
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness,
        metalness,
        transparent: opacity < 1.0,
        opacity,
      })
    );
  }
  return matCache.get(key);
}

export function box(w, h, d, hex, x = 0, y = 0, z = 0, rough = 0.85, opacity = 1.0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getMat(hex, rough, 0.05, opacity));
  m.position.set(x, y, z);
  m.castShadow = opacity > 0.7;
  m.receiveShadow = true;
  return m;
}

export function cyl(rt, rb, h, seg, hex, x = 0, y = 0, z = 0, rough = 0.85) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), getMat(hex, rough));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function cone(r, h, seg, hex, x = 0, y = 0, z = 0, rotY = Math.PI / 4) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), getMat(hex, 0.85));
  m.rotation.y = rotY;
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function sph(r, hex, x = 0, y = 0, z = 0, rough = 0.88) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), getMat(hex, rough));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function applyTintToObject(obj, tintHex) {
  if (!tintHex || tintHex.toLowerCase() === '#ffffff') return;
  const tintColor = new THREE.Color(tintHex);
  obj.traverse(c => {
    if (c.isMesh && c.material) {
      c.material = c.material.clone();
      if (c.material.color) c.material.color.multiply(tintColor);
    }
  });
}
