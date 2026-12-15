import * as THREE from 'three';
import { box, cyl, sph, cone } from '../engine/geometry.js';
import { ELEVATION_STEP, MIN_ELEVATION } from '../state.js';

export const TERRAIN_MATS = {
  grass: new THREE.MeshStandardMaterial({ color: '#a8cf7a', roughness: 0.95, metalness: 0.02 }),
  soil: new THREE.MeshStandardMaterial({ color: '#8c6d4f', roughness: 0.95, metalness: 0.02 }),
  plaza: new THREE.MeshStandardMaterial({ color: '#ded9cc', roughness: 0.85, metalness: 0.05 }),
  plazaLight: new THREE.MeshStandardMaterial({ color: '#ece8dc', roughness: 0.85, metalness: 0.05 }),
  plazaDark: new THREE.MeshStandardMaterial({ color: '#d0c9ba', roughness: 0.85, metalness: 0.05 }),
  rockLight: new THREE.MeshStandardMaterial({ color: '#948e85', roughness: 0.92, metalness: 0.04 }),
  rockDark: new THREE.MeshStandardMaterial({ color: '#706b63', roughness: 0.95, metalness: 0.04 }),
  gorgeWall: new THREE.MeshStandardMaterial({ color: '#45423e', roughness: 0.96, metalness: 0.05 }),
  gorgeFloor: new THREE.MeshStandardMaterial({ color: '#33312e', roughness: 0.97, metalness: 0.04 }),
  snow: new THREE.MeshStandardMaterial({ color: '#f0f5f9', roughness: 0.78, metalness: 0.02 }),
  sand: new THREE.MeshStandardMaterial({ color: '#F2DFA8', roughness: 0.9, metalness: 0.02 }),
  ocean: new THREE.MeshStandardMaterial({ color: '#1E6B9B', roughness: 0.22, metalness: 0.12, transparent: true, opacity: 0.92 }),
  river: new THREE.MeshStandardMaterial({ color: '#3ea4c8', roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.9 }),
  foam: new THREE.MeshStandardMaterial({ color: '#f2fbff', roughness: 0.5, metalness: 0.02, transparent: true, opacity: 0.88 }),
  waterfall: new THREE.MeshStandardMaterial({ color: '#6bc9e8', roughness: 0.2, metalness: 0.08, transparent: true, opacity: 0.78 }),
};

function tbox(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function buildTerrainColumn(gx, gz, elev, neighborElevs = {}) {
  const group = new THREE.Group();
  group.position.set(gx, 0, gz);
  group.userData.terrainCell = { gx, gz, elev };

  const topY = elev * ELEVATION_STEP;
  const baseFloorY = MIN_ELEVATION * ELEVATION_STEP - 0.55; // -1.90
  const totalH = Math.max(0.25, topY - baseFloorY);

  if (elev <= MIN_ELEVATION) {
    // Deep Gorge / Canyon floor
    const floorMesh = tbox(1.0, totalH, 1.0, TERRAIN_MATS.gorgeFloor, 0, baseFloorY + totalH / 2, 0);
    floorMesh.userData.terrainCell = { gx, gz, elev };
    group.add(floorMesh);

    // Steep dark rock walls along any edge adjacent to a higher tile
    const dirs = [
      { key: 'px', dx: 1, dz: 0, w: 0.1, d: 1.0, x: 0.45, z: 0 },
      { key: 'nx', dx: -1, dz: 0, w: 0.1, d: 1.0, x: -0.45, z: 0 },
      { key: 'pz', dx: 0, dz: 1, w: 1.0, d: 0.1, x: 0, z: 0.45 },
      { key: 'nz', dx: 0, dz: -1, w: 1.0, d: 0.1, x: 0, z: -0.45 },
    ];
    dirs.forEach(dir => {
      const nElev = neighborElevs[dir.key];
      if (nElev !== undefined && nElev > elev) {
        const wallH = (nElev - elev) * ELEVATION_STEP;
        const wall = tbox(dir.w, wallH, dir.d, TERRAIN_MATS.gorgeWall, dir.x, topY + wallH / 2, dir.z);
        wall.userData.terrainCell = { gx, gz, elev };
        group.add(wall);
      }
    });
    return group;
  }

  if (elev >= 3) {
    // Mountain cliff strata (warm grey rock)
    const lowerH = Math.max(0.2, totalH - 0.45);
    const lower = tbox(1.0, lowerH, 1.0, TERRAIN_MATS.rockDark, 0, baseFloorY + lowerH / 2, 0);
    lower.userData.terrainCell = { gx, gz, elev };
    group.add(lower);

    const upper = tbox(1.0, 0.45, 1.0, TERRAIN_MATS.rockLight, 0, topY - 0.225, 0);
    upper.userData.terrainCell = { gx, gz, elev };
    group.add(upper);

    // Subtle rock strata band
    const band = tbox(1.01, 0.08, 1.01, TERRAIN_MATS.rockDark, 0, topY - 0.32, 0);
    band.userData.terrainCell = { gx, gz, elev };
    group.add(band);

    if (elev >= 4) {
      // Snow-dusted peak cap
      const snowCap = tbox(0.96, 0.06, 0.96, TERRAIN_MATS.snow, 0, topY + 0.01, 0);
      snowCap.userData.terrainCell = { gx, gz, elev };
      group.add(snowCap);
      if (elev >= 5) {
        const peakAccent = tbox(0.58, 0.08, 0.58, TERRAIN_MATS.snow, 0.05, topY + 0.05, -0.04);
        peakAccent.userData.terrainCell = { gx, gz, elev };
        group.add(peakAccent);
      }
    }
    return group;
  }

  // Standard grass/hill/valley column (-2..+2)
  const capH = 0.16;
  const bodyH = Math.max(0.15, totalH - capH);
  const bodyMat = elev < 0 ? TERRAIN_MATS.rockDark : TERRAIN_MATS.soil;
  const body = tbox(1.0, bodyH, 1.0, bodyMat, 0, baseFloorY + bodyH / 2, 0);
  body.userData.terrainCell = { gx, gz, elev };
  group.add(body);

  const cap = tbox(1.0, capH, 1.0, TERRAIN_MATS.grass, 0, topY - capH / 2, 0);
  cap.userData.terrainCell = { gx, gz, elev };
  group.add(cap);

  return group;
}

export function buildBeachFoamEdge(dx, dz) {
  const g = new THREE.Group();
  const isX = dx !== 0;
  const w = isX ? 0.14 : 0.98;
  const d = isX ? 0.98 : 0.14;
  const x = dx * 0.44;
  const z = dz * 0.44;
  const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, d), TERRAIN_MATS.foam);
  strip.position.set(x, 0.035, z);
  strip.userData.animType = 'surfFoam';
  strip.userData.animBase = { x, y: 0.035, z, dx, dz };
  g.add(strip);
  return g;
}

export function buildWaterfallCurtain(dx, dz, dropHeight) {
  const g = new THREE.Group();
  const isX = dx !== 0;
  const w = isX ? 0.1 : 0.72;
  const d = isX ? 0.72 : 0.1;
  const x = dx * 0.52;
  const z = dz * 0.52;

  const curtain = new THREE.Mesh(new THREE.BoxGeometry(w, dropHeight + 0.06, d), TERRAIN_MATS.waterfall);
  curtain.position.set(x, -dropHeight / 2, z);
  curtain.userData.animType = 'waterfall';
  curtain.userData.animBaseY = -dropHeight / 2;
  g.add(curtain);

  // White streak highlights
  const streak = new THREE.Mesh(
    new THREE.BoxGeometry(isX ? 0.12 : 0.22, dropHeight, isX ? 0.22 : 0.12),
    TERRAIN_MATS.foam
  );
  streak.position.set(x, -dropHeight / 2, z);
  streak.userData.animType = 'waterfallStreak';
  streak.userData.animBaseY = -dropHeight / 2;
  g.add(streak);

  // Splash foam puffs at base
  for (let i = -1; i <= 1; i++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), TERRAIN_MATS.foam);
    puff.position.set(
      x + (isX ? dx * 0.04 : i * 0.22),
      -dropHeight + 0.05,
      z + (isX ? i * 0.22 : dz * 0.04)
    );
    puff.userData.animType = 'splashFoam';
    puff.userData.animPhase = i * 1.4;
    g.add(puff);
  }
  return g;
}

function buildWoodenGorgeBridge(g, span) {
  const half = span / 2;
  // Longitudinal timber beams
  g.add(box(span, 0.08, 0.09, '#6e4726', 0, 0.04, -0.26));
  g.add(box(span, 0.08, 0.09, '#6e4726', 0, 0.04, 0.26));
  // Deck planks
  const plankCount = span * 5;
  for (let i = 0; i < plankCount; i++) {
    const px = -half + (i + 0.5) * (span / plankCount);
    g.add(box(span / plankCount - 0.025, 0.045, 0.68, i % 2 === 0 ? '#b88655' : '#a87849', px, 0.095, 0));
  }
  // Posts & side railings
  for (let i = 0; i <= span; i++) {
    const px = -half + 0.08 + i * ((span - 0.16) / span);
    g.add(box(0.06, 0.28, 0.06, '#7a512e', px, 0.22, -0.32));
    g.add(box(0.06, 0.28, 0.06, '#7a512e', px, 0.22, 0.32));
  }
  g.add(box(span, 0.045, 0.05, '#8c5e38', 0, 0.34, -0.32));
  g.add(box(span, 0.045, 0.05, '#8c5e38', 0, 0.34, 0.32));
}

function buildRopeSuspensionBridge(g, span) {
  const half = span / 2;
  // End wooden anchor posts
  [-half + 0.08, half - 0.08].forEach(px => {
    g.add(cyl(0.045, 0.055, 0.52, 8, '#6e4726', px, 0.26, -0.34));
    g.add(cyl(0.045, 0.055, 0.52, 8, '#6e4726', px, 0.26, 0.34));
  });
  // Sagging planks & rope segments
  const segs = span * 5;
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs;
    const sag = Math.sin(t * Math.PI) * 0.14;
    const px = -half + t * span;
    g.add(box(span / segs - 0.03, 0.035, 0.58, '#c2925e', px, 0.08 - sag * 0.45, 0));
    // Rope handrails
    g.add(box(span / segs + 0.02, 0.025, 0.025, '#d4b483', px, 0.42 - sag, -0.34));
    g.add(box(span / segs + 0.02, 0.025, 0.025, '#d4b483', px, 0.42 - sag, 0.34));
    if (i % 2 === 0) {
      const h = 0.34 - sag * 0.55;
      g.add(box(0.018, h, 0.018, '#cbb082', px, 0.08 - sag * 0.45 + h / 2, -0.32));
      g.add(box(0.018, h, 0.018, '#cbb082', px, 0.08 - sag * 0.45 + h / 2, 0.32));
    }
  }
}

export function buildCoconutPalm(g) {
  // Curved segmented trunk
  const segs = [
    { x: 0, y: 0.12, z: 0, r: 0.075 },
    { x: 0.03, y: 0.34, z: 0.01, r: 0.068 },
    { x: 0.08, y: 0.56, z: 0.02, r: 0.06 },
    { x: 0.14, y: 0.78, z: 0.03, r: 0.052 },
    { x: 0.19, y: 0.98, z: 0.03, r: 0.045 },
  ];
  segs.forEach(s => {
    const seg = cyl(s.r * 0.92, s.r, 0.24, 7, '#8d6543', s.x, s.y, s.z);
    seg.rotation.z = -0.18;
    g.add(seg);
  });
  // Coconuts
  g.add(sph(0.055, '#6b4423', 0.17, 1.03, 0.08));
  g.add(sph(0.055, '#5c3a1e', 0.23, 1.02, -0.02));
  g.add(sph(0.05, '#784c28', 0.15, 1.01, -0.03));
  // Arching palm fronds
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI * 2) / 6;
    const frondGroup = new THREE.Group();
    frondGroup.position.set(0.2, 1.08, 0.03);
    frondGroup.rotation.y = ang;
    const f1 = box(0.36, 0.035, 0.14, '#3e8e41', 0.18, 0.03, 0);
    f1.rotation.z = 0.22;
    const f2 = box(0.32, 0.03, 0.12, '#4ea84f', 0.44, -0.04, 0);
    f2.rotation.z = -0.35;
    frondGroup.add(f1, f2);
    g.add(frondGroup);
  }
}

export function buildCoastalRocks(g) {
  g.add(sph(0.24, '#7d7a74', -0.12, 0.12, 0.06));
  g.add(sph(0.18, '#66635e', 0.18, 0.09, -0.08));
  g.add(sph(0.13, '#8f8b84', 0.06, 0.07, 0.18));
  g.add(sph(0.11, '#57544f', -0.22, 0.06, -0.18));
}

export function buildFishingBoat(g) {
  // Hull
  g.add(box(0.34, 0.12, 0.72, '#9c663b', 0, 0.08, 0));
  g.add(box(0.28, 0.06, 0.64, '#7a4d2b', 0, 0.13, 0));
  // Bow & stern tips
  const bow = cone(0.18, 0.24, 4, '#b57b4a', 0, 0.1, 0.42, Math.PI / 4);
  bow.rotation.x = Math.PI / 2;
  g.add(bow);
  // Bench
  g.add(box(0.3, 0.03, 0.12, '#c99766', 0, 0.16, -0.05));
  // Mast & sail
  g.add(cyl(0.018, 0.022, 0.68, 6, '#6e4726', 0, 0.42, 0.06));
  g.add(box(0.02, 0.42, 0.28, '#f8fafc', 0.02, 0.48, -0.06));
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

  terrain_ramp(g) {
    const steps = 6;
    const stepW = 1.0 / steps;
    for (let i = 0; i < steps; i++) {
      const h = ((i + 1) / steps) * ELEVATION_STEP;
      const x = -0.5 + (i + 0.5) * stepW;
      g.add(box(stepW + 0.01, h, 0.86, i % 2 === 0 ? '#c4beb2' : '#b8b1a4', x, h / 2, 0));
    }
    // Side stone curbs
    const slopeAngle = Math.atan2(ELEVATION_STEP, 1.0);
    const slopeLen = Math.hypot(1.0, ELEVATION_STEP);
    [-0.45, 0.45].forEach(z => {
      const curb = box(slopeLen, 0.12, 0.1, '#9c968b', 0, ELEVATION_STEP / 2 + 0.04, z);
      curb.rotation.z = slopeAngle;
      g.add(curb);
    });
  },

  road_ramp(g) {
    const slopeAngle = Math.atan2(ELEVATION_STEP, 1.0);
    const slopeLen = Math.hypot(1.0, ELEVATION_STEP);
    // Support wedge (stepped base)
    for (let i = 0; i < 4; i++) {
      const h = ((i + 0.5) / 4) * ELEVATION_STEP;
      g.add(box(0.26, h, 0.96, '#8c867c', -0.375 + i * 0.25, h / 2, 0));
    }
    // Sloped sidewalk & asphalt deck
    const deck = box(slopeLen, 0.06, 1.0, '#ded9cc', 0, ELEVATION_STEP / 2, 0);
    deck.rotation.z = slopeAngle;
    g.add(deck);

    const asphalt = box(slopeLen, 0.07, 0.68, '#5b616a', 0, ELEVATION_STEP / 2 + 0.008, 0);
    asphalt.rotation.z = slopeAngle;
    g.add(asphalt);

    // Dashed road markings
    [-0.22, 0.22].forEach(off => {
      const dash = box(0.24, 0.075, 0.05, '#f4f1e6', off, ELEVATION_STEP / 2 + off * ELEVATION_STEP + 0.012, 0);
      dash.rotation.z = slopeAngle;
      g.add(dash);
    });
  },

  cliff_bridge_wood(g) {
    buildWoodenGorgeBridge(g, 2);
  },

  cliff_bridge_wood_3(g) {
    buildWoodenGorgeBridge(g, 3);
  },

  cliff_bridge_rope(g) {
    buildRopeSuspensionBridge(g, 2);
  },

  cliff_bridge_rope_3(g) {
    buildRopeSuspensionBridge(g, 3);
  },

  water_ocean(g) {
    const surf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 1.0), TERRAIN_MATS.ocean);
    surf.position.set(0, 0.025, 0);
    surf.receiveShadow = true;
    surf.userData.animType = 'oceanRipple';
    surf.userData.animBaseY = 0.025;
    g.add(surf);

    // Subtle ripple highlight bars
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.015, 0.06), TERRAIN_MATS.foam);
    r1.position.set(-0.18, 0.055, -0.2);
    r1.userData.animType = 'oceanRipple';
    r1.userData.animBaseY = 0.055;
    g.add(r1);

    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.05), TERRAIN_MATS.foam);
    r2.position.set(0.2, 0.055, 0.22);
    r2.userData.animType = 'oceanRipple';
    r2.userData.animBaseY = 0.055;
    g.add(r2);
  },

  terrain_beach(g) {
    g.add(tbox(1.0, 0.045, 1.0, TERRAIN_MATS.sand, 0, 0.0225, 0));
    g.add(box(0.22, 0.05, 0.16, '#e6cf92', -0.22, 0.025, 0.18));
    g.add(box(0.18, 0.05, 0.14, '#e6cf92', 0.25, 0.025, -0.2));
  },

  water_river(g) {
    g.add(box(1.0, 0.06, 0.14, '#a69472', 0, 0.03, -0.43));
    g.add(box(1.0, 0.06, 0.14, '#a69472', 0, 0.03, 0.43));
    const surf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.74), TERRAIN_MATS.river);
    surf.position.set(0, 0.02, 0);
    surf.receiveShadow = true;
    surf.userData.animType = 'oceanRipple';
    surf.userData.animBaseY = 0.02;
    g.add(surf);
  },

  water_paddy(g) {
    g.add(box(1.0, 0.06, 1.0, '#8f7b56', 0, 0.03, 0));
    const water = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.86), TERRAIN_MATS.river);
    water.position.set(0, 0.04, 0);
    water.userData.animType = 'oceanRipple';
    water.userData.animBaseY = 0.04;
    g.add(water);
    for (let rx = -2; rx <= 2; rx++) {
      for (let rz = -2; rz <= 2; rz++) {
        g.add(box(0.045, 0.12, 0.045, '#5fa343', rx * 0.16, 0.09, rz * 0.16));
      }
    }
  },

  fountain_plaza(g) {
    // 2x2 Plaza stone base & wide basin
    g.add(box(1.9, 0.08, 1.9, '#d6d1c4', 0, 0.04, 0));
    g.add(cyl(0.76, 0.82, 0.22, 12, '#c8c2b4', 0, 0.16, 0));
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.06, 12), TERRAIN_MATS.river);
    water.position.set(0, 0.24, 0);
    g.add(water);
    // Multi-tier pedestal
    g.add(cyl(0.18, 0.24, 0.42, 10, '#bab3a4', 0, 0.42, 0));
    g.add(cyl(0.42, 0.22, 0.12, 12, '#d1cbc0', 0, 0.62, 0));
    g.add(cyl(0.1, 0.14, 0.34, 8, '#bab3a4', 0, 0.82, 0));
    g.add(cyl(0.24, 0.12, 0.08, 10, '#d1cbc0', 0, 0.98, 0));
    // Animated water jets
    const jetTop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.32, 8), TERRAIN_MATS.waterfall);
    jetTop.position.set(0, 1.15, 0);
    jetTop.userData.animType = 'fountainJet';
    jetTop.userData.animBaseY = 1.15;
    g.add(jetTop);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      const spray = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), TERRAIN_MATS.foam);
      spray.position.set(Math.cos(ang) * 0.34, 0.46, Math.sin(ang) * 0.34);
      spray.userData.animType = 'fountainJet';
      spray.userData.animBaseY = 0.46;
      spray.userData.animPhase = i * 1.1;
      g.add(spray);
    }
  },

  fountain_round(g) {
    g.add(cyl(0.42, 0.46, 0.2, 12, '#c8c2b4', 0, 0.1, 0));
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 12), TERRAIN_MATS.river);
    water.position.set(0, 0.18, 0);
    g.add(water);
    g.add(cyl(0.1, 0.14, 0.34, 8, '#b5aea0', 0, 0.32, 0));
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.28, 8), TERRAIN_MATS.waterfall);
    jet.position.set(0, 0.56, 0);
    jet.userData.animType = 'fountainJet';
    jet.userData.animBaseY = 0.56;
    g.add(jet);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), TERRAIN_MATS.foam);
    cap.position.set(0, 0.72, 0);
    cap.userData.animType = 'fountainJet';
    cap.userData.animBaseY = 0.72;
    g.add(cap);
  },

  fountain_bamboo(g) {
    // Stone zen basin
    g.add(cyl(0.36, 0.32, 0.18, 10, '#78756e', 0, 0.09, 0));
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 10), TERRAIN_MATS.river);
    water.position.set(0, 0.16, 0);
    g.add(water);
    // Bamboo upright & spout
    g.add(cyl(0.04, 0.045, 0.56, 8, '#658f48', -0.22, 0.28, 0));
    const spout = cyl(0.03, 0.032, 0.34, 8, '#7ca859', -0.08, 0.44, 0);
    spout.rotation.z = Math.PI / 2.4;
    g.add(spout);
    // Pouring water stream
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.28, 6), TERRAIN_MATS.waterfall);
    stream.position.set(0.06, 0.28, 0);
    stream.userData.animType = 'fountainJet';
    stream.userData.animBaseY = 0.28;
    g.add(stream);
  },

  coastal_pier(g) {
    // 2x1 Wooden Pier with pilings extending downward
    [-0.82, 0, 0.82].forEach(px => {
      g.add(cyl(0.055, 0.06, 0.75, 8, '#5e3d21', px, -0.15, -0.34));
      g.add(cyl(0.055, 0.06, 0.75, 8, '#5e3d21', px, -0.15, 0.34));
    });
    // Deck planks
    for (let i = 0; i < 10; i++) {
      const px = -0.9 + i * 0.2;
      g.add(box(0.17, 0.05, 0.82, i % 2 === 0 ? '#b58454' : '#a67647', px, 0.22, 0));
    }
    // Mooring bollards
    g.add(cyl(0.05, 0.055, 0.18, 8, '#4a311c', 0.82, 0.32, -0.32));
    g.add(cyl(0.05, 0.055, 0.18, 8, '#4a311c', 0.82, 0.32, 0.32));
  },

  coastal_palm(g) {
    buildCoconutPalm(g);
  },

  coastal_rocks(g) {
    buildCoastalRocks(g);
  },

  coastal_boat(g) {
    buildFishingBoat(g);
  },
};
