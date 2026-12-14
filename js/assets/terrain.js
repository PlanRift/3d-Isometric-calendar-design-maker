import * as THREE from 'three';
import { box } from '../engine/geometry.js';

export const TERRAIN_MATS = {
  grass: new THREE.MeshStandardMaterial({ color: '#a8cf7a', roughness: 0.95, metalness: 0.02 }),
  plaza: new THREE.MeshStandardMaterial({ color: '#ded9cc', roughness: 0.85, metalness: 0.05 }),
  plazaLight: new THREE.MeshStandardMaterial({ color: '#ece8dc', roughness: 0.85, metalness: 0.05 }),
  plazaDark: new THREE.MeshStandardMaterial({ color: '#d0c9ba', roughness: 0.85, metalness: 0.05 }),
};

function tbox(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export const TERRAIN_BUILDERS = {
  grass_tile(g) {
    g.add(tbox(1.0, 0.03, 1.0, TERRAIN_MATS.grass, 0, 0.015, 0));
  },

  park_plaza(g) {
    g.add(tbox(1.0, 0.04, 1.0, TERRAIN_MATS.plaza, 0, 0.02, 0));
    g.add(tbox(0.84, 0.045, 0.84, TERRAIN_MATS.plazaLight, 0, 0.022, 0));
    g.add(tbox(0.36, 0.05, 0.36, TERRAIN_MATS.plazaDark, 0, 0.025, 0));
  },

  road_straight(g) {
    g.add(tbox(1.0, 0.04, 1.0, TERRAIN_MATS.plaza, 0, 0.02, 0));
    g.add(box(1.0, 0.05, 0.68, '#5b616a', 0, 0.025, 0));
    g.add(box(0.28, 0.055, 0.05, '#f4f1e6', -0.22, 0.028, 0));
    g.add(box(0.28, 0.055, 0.05, '#f4f1e6', 0.22, 0.028, 0));
  },

  road_corner(g) {
    g.add(tbox(1.0, 0.04, 1.0, TERRAIN_MATS.plaza, 0, 0.02, 0));
    g.add(box(0.84, 0.05, 0.68, '#5b616a', 0.08, 0.025, 0));
    g.add(box(0.68, 0.05, 0.84, '#5b616a', 0, 0.025, 0.08));
    g.add(box(0.2, 0.055, 0.05, '#f4f1e6', 0.28, 0.028, 0));
    g.add(box(0.05, 0.055, 0.2, '#f4f1e6', 0, 0.028, 0.28));
  },

  road_t(g) {
    g.add(tbox(1.0, 0.04, 1.0, TERRAIN_MATS.plaza, 0, 0.02, 0));
    g.add(box(1.0, 0.05, 0.68, '#5b616a', 0, 0.025, 0));
    g.add(box(0.68, 0.05, 0.5, '#5b616a', 0, 0.025, 0.25));
    g.add(box(0.25, 0.055, 0.05, '#f4f1e6', -0.28, 0.028, 0));
    g.add(box(0.25, 0.055, 0.05, '#f4f1e6', 0.28, 0.028, 0));
  },

  road_cross(g) {
    g.add(tbox(1.0, 0.04, 1.0, TERRAIN_MATS.plaza, 0, 0.02, 0));
    g.add(box(1.0, 0.05, 0.68, '#5b616a', 0, 0.025, 0));
    g.add(box(0.68, 0.05, 1.0, '#5b616a', 0, 0.025, 0));
    for (let i = -2; i <= 2; i++) {
      g.add(box(0.08, 0.055, 0.05, '#f4f1e6', -0.4, 0.028, i * 0.12));
      g.add(box(0.08, 0.055, 0.05, '#f4f1e6', 0.4, 0.028, i * 0.12));
    }
  },

  road_zebra(g) {
    g.add(tbox(1.0, 0.04, 1.0, TERRAIN_MATS.plaza, 0, 0.02, 0));
    g.add(box(1.0, 0.05, 0.68, '#5b616a', 0, 0.025, 0));
    for (let i = -2; i <= 2; i++) {
      g.add(box(0.32, 0.056, 0.06, '#ffffff', 0, 0.028, i * 0.12));
    }
  },

  dirt_path(g) {
    g.add(tbox(1.0, 0.035, 0.56, TERRAIN_MATS.plazaDark, 0, 0.0175, 0));
    g.add(tbox(0.18, 0.04, 0.12, TERRAIN_MATS.plaza, -0.2, 0.02, 0.1));
    g.add(tbox(0.14, 0.04, 0.1, TERRAIN_MATS.plaza, 0.25, 0.02, -0.08));
  },

  river_straight(g) {
    g.add(box(1.0, 0.06, 0.18, '#b5a37e', 0, 0.03, -0.41));
    g.add(box(1.0, 0.06, 0.18, '#b5a37e', 0, 0.03, 0.41));
    g.add(box(1.0, 0.03, 0.68, '#6bb8d4', 0, 0.015, 0, 0.35));
  },

  river_corner(g) {
    g.add(box(1.0, 0.06, 1.0, '#b5a37e', 0, 0.03, 0));
    g.add(box(0.84, 0.065, 0.64, '#6bb8d4', 0.08, 0.032, 0, 0.35));
    g.add(box(0.64, 0.065, 0.84, '#6bb8d4', 0, 0.032, 0.08, 0.35));
  },

  bridge_wood(g) {
    g.add(box(1.0, 0.03, 0.72, '#6bb8d4', 0, 0.015, 0, 0.35));
    g.add(box(0.56, 0.07, 1.0, '#b88655', 0, 0.1, 0));
    g.add(box(0.05, 0.14, 1.0, '#8a5d36', -0.26, 0.17, 0));
    g.add(box(0.05, 0.14, 1.0, '#8a5d36', 0.26, 0.17, 0));
  },

  bridge_stone(g) {
    g.add(box(1.0, 0.03, 0.72, '#6bb8d4', 0, 0.015, 0, 0.35));
    g.add(box(0.7, 0.09, 1.0, '#c8c3b8', 0, 0.1, 0));
    g.add(box(0.07, 0.16, 1.0, '#9e998e', -0.32, 0.18, 0));
    g.add(box(0.07, 0.16, 1.0, '#9e998e', 0.32, 0.18, 0));
  },

  sawah(g) {
    g.add(box(1.0, 0.05, 1.0, '#96825b', 0, 0.025, 0));
    g.add(box(0.86, 0.055, 0.36, '#7cb553', 0, 0.028, -0.24));
    g.add(box(0.86, 0.055, 0.36, '#8cc45e', 0, 0.028, 0.24));
    for (let r = -3; r <= 3; r++) {
      g.add(box(0.04, 0.08, 0.3, '#5d943c', r * 0.11, 0.06, -0.24));
      g.add(box(0.04, 0.08, 0.3, '#69a344', r * 0.11, 0.06, 0.24));
    }
  },
};
