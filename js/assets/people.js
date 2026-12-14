import * as THREE from 'three';
import { box, cyl, cone, sph } from '../engine/geometry.js';

export function createPosablePerson(cfg = {}) {
  const role = cfg.role || 'anak_lk';
  const pose = cfg.pose || 'standing';
  const item = cfg.item || 'none';
  const shirtHex = cfg.color || '#3b82f6';

  const isChild = role === 'anak_lk' || role === 'anak_pr';
  const isHijab = role === 'anak_pr' || role === 'ibu';
  const isPeci = role === 'ayah' || role === 'guru';
  const isSatpam = role === 'satpam';

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skin = '#f2c29b';
  const pantsHex = isSatpam ? '#1e293b' : (role === 'anak_lk' ? '#991b1b' : '#334155');
  const finalShirt = isSatpam ? '#f8fafc' : shirtHex;

  // Legs
  const legL = new THREE.Group();
  legL.position.set(-0.055, 0.2, 0);
  legL.add(box(0.075, 0.2, 0.08, pantsHex, 0, -0.1, 0));
  const legR = new THREE.Group();
  legR.position.set(0.055, 0.2, 0);
  legR.add(box(0.075, 0.2, 0.08, pantsHex, 0, -0.1, 0));
  body.add(legL, legR);

  // Torso
  body.add(box(0.2, 0.24, 0.12, finalShirt, 0, 0.32, 0));

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.51, 0);
  headGroup.add(box(0.16, 0.16, 0.16, skin, 0, 0, 0));
  if (isHijab) {
    headGroup.add(box(0.185, 0.18, 0.185, finalShirt, 0, 0.01, -0.015));
    headGroup.add(box(0.18, 0.12, 0.16, finalShirt, 0, -0.09, -0.01));
  } else if (isPeci) {
    headGroup.add(box(0.17, 0.08, 0.17, '#18181b', 0, 0.1, 0));
  } else if (isSatpam) {
    headGroup.add(box(0.17, 0.06, 0.19, '#1e3a8a', 0, 0.1, 0.01));
  } else {
    headGroup.add(box(0.17, 0.06, 0.17, '#27272a', 0, 0.09, -0.01));
  }
  body.add(headGroup);

  // Arms
  const armL = new THREE.Group();
  armL.position.set(-0.135, 0.41, 0);
  armL.add(box(0.065, 0.2, 0.065, finalShirt, 0, -0.09, 0));
  const armR = new THREE.Group();
  armR.position.set(0.135, 0.41, 0);
  armR.add(box(0.065, 0.2, 0.065, finalShirt, 0, -0.09, 0));
  body.add(armL, armR);

  // Pose
  if (pose === 'walking') {
    legL.rotation.x = 0.55;
    legR.rotation.x = -0.55;
    armL.rotation.x = -0.45;
    armR.rotation.x = 0.45;
  } else if (pose === 'waving') {
    armR.rotation.z = 2.6;
    armR.rotation.x = 0.2;
  } else if (pose === 'sitting') {
    legL.rotation.x = -1.45;
    legR.rotation.x = -1.45;
    body.position.y = -0.12;
  } else if (pose === 'sujud') {
    body.rotation.x = 1.25;
    body.position.y = -0.06;
    armL.rotation.x = -1.1;
    armR.rotation.x = -1.1;
  } else if (pose === 'carrying') {
    armL.rotation.x = -1.1;
    armR.rotation.x = -1.1;
  } else if (pose === 'pointing') {
    armR.rotation.x = -1.35;
  }

  // Held Item
  if (item === 'book') {
    armR.add(box(0.12, 0.14, 0.04, '#f59e0b', 0, -0.2, 0.06));
  } else if (item === 'watering_can') {
    armR.add(box(0.12, 0.11, 0.14, '#10b981', 0, -0.22, 0.06));
  } else if (item === 'magnifier') {
    armR.add(cyl(0.015, 0.015, 0.12, 6, '#334155', 0, -0.2, 0.08));
    armR.add(cyl(0.055, 0.055, 0.02, 10, '#7dd3fc', 0, -0.2, 0.16, 0.2));
  } else if (item === 'backpack') {
    body.add(box(0.16, 0.2, 0.09, '#ef4444', 0, 0.33, -0.1));
  } else if (item === 'plant_pot') {
    const pot = new THREE.Group();
    pot.add(cyl(0.06, 0.045, 0.09, 7, '#c2410c', 0, 0, 0));
    pot.add(sph(0.07, '#22c55e', 0, 0.08, 0));
    pot.position.set(0, 0.28, 0.18);
    body.add(pot);
  } else if (item === 'shopping_bag') {
    armR.add(box(0.11, 0.14, 0.08, '#ec4899', 0, -0.25, 0));
  } else if (item === 'umbrella') {
    armR.add(cyl(0.01, 0.01, 0.52, 6, '#334155', 0, 0.04, 0.06));
    armR.add(cone(0.28, 0.14, 8, '#0ea5e9', 0, 0.32, 0.06, 0));
  } else if (item === 'racket') {
    armR.add(cyl(0.01, 0.01, 0.22, 6, '#475569', 0, -0.22, 0.12));
    armR.add(box(0.12, 0.16, 0.02, '#facc15', 0, -0.22, 0.24));
  }

  if (isChild) root.scale.setScalar(0.76);
  return root;
}
