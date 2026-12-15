import { box, cyl, sph } from '../engine/geometry.js';
import { createPosablePerson } from './people.js';
import { buildCoconutPalm, buildCoastalRocks, buildFishingBoat } from './terrain.js';

export const FREE_PROP_BUILDERS = {
  free_motor(g, col, config) {
    const w1 = cyl(0.1, 0.1, 0.06, 10, '#1e293b', 0, 0.1, 0.22);
    const w2 = cyl(0.1, 0.1, 0.06, 10, '#1e293b', 0, 0.1, -0.22);
    w1.rotation.z = Math.PI / 2;
    w2.rotation.z = Math.PI / 2;
    g.add(w1, w2);
    g.add(box(0.18, 0.16, 0.5, col, 0, 0.2, 0));
    g.add(box(0.26, 0.04, 0.05, '#475569', 0, 0.38, 0.18));
    if (config.hasRider !== false) {
      const rider = createPosablePerson({ role: 'ayah', pose: 'sitting', color: '#334155' });
      rider.position.set(0, 0.22, -0.04);
      rider.scale.setScalar(0.85);
      g.add(rider);
    }
  },

  free_pesepeda(g, col, config) {
    const w1 = cyl(0.12, 0.12, 0.04, 10, '#1e293b', 0, 0.12, 0.24);
    const w2 = cyl(0.12, 0.12, 0.04, 10, '#1e293b', 0, 0.12, -0.24);
    w1.rotation.z = Math.PI / 2;
    w2.rotation.z = Math.PI / 2;
    g.add(w1, w2);
    g.add(box(0.04, 0.14, 0.44, col, 0, 0.2, 0));
    g.add(box(0.24, 0.03, 0.03, '#475569', 0, 0.34, 0.18));
    if (config.hasRider !== false) {
      const rider = createPosablePerson({ role: 'anak_lk', pose: 'sitting', color: '#10b981' });
      rider.position.set(0, 0.22, -0.04);
      g.add(rider);
    }
  },

  free_mobil(g, col) {
    g.add(box(0.46, 0.18, 0.86, col, 0, 0.17, 0));
    g.add(box(0.4, 0.16, 0.46, '#e2e8f0', 0, 0.32, -0.04));
    [[-0.22, 0.26], [0.22, 0.26], [-0.22, -0.26], [0.22, -0.26]].forEach(([wx, wz]) => {
      const wh = cyl(0.09, 0.09, 0.06, 10, '#1e293b', wx, 0.09, wz);
      wh.rotation.z = Math.PI / 2;
      g.add(wh);
    });
  },

  free_bus(g, col) {
    g.add(box(0.54, 0.44, 1.24, col, 0, 0.32, 0));
    g.add(box(0.56, 0.16, 1.06, '#334155', 0, 0.38, 0.04, 0.3));
    [[-0.26, 0.38], [0.26, 0.38], [-0.26, -0.38], [0.26, -0.38]].forEach(([wx, wz]) => {
      const wh = cyl(0.11, 0.11, 0.07, 10, '#1e293b', wx, 0.11, wz);
      wh.rotation.z = Math.PI / 2;
      g.add(wh);
    });
  },

  free_angkot(g, col) {
    g.add(box(0.46, 0.34, 0.84, col, 0, 0.26, 0));
    g.add(box(0.48, 0.12, 0.66, '#cbd5e1', 0, 0.33, 0.04, 0.3));
    [[-0.22, 0.24], [0.22, 0.24], [-0.22, -0.24], [0.22, -0.24]].forEach(([wx, wz]) => {
      const wh = cyl(0.09, 0.09, 0.06, 10, '#1e293b', wx, 0.09, wz);
      wh.rotation.z = Math.PI / 2;
      g.add(wh);
    });
  },

  free_lampu(g) {
    g.add(cyl(0.02, 0.03, 0.78, 6, '#374151', 0, 0.39, 0));
    g.add(sph(0.07, '#fef08a', 0, 0.8, 0, 0.3));
  },

  free_bangku(g) {
    g.add(box(0.48, 0.05, 0.18, '#a66f42', 0, 0.14, 0));
    g.add(box(0.48, 0.14, 0.04, '#8f5d34', 0, 0.22, -0.08));
    g.add(box(0.04, 0.14, 0.16, '#475569', -0.2, 0.07, 0));
    g.add(box(0.04, 0.14, 0.16, '#475569', 0.2, 0.07, 0));
  },

  free_tong(g) {
    g.add(box(0.14, 0.2, 0.14, '#22c55e', -0.16, 0.1, 0));
    g.add(box(0.14, 0.2, 0.14, '#eab308', 0, 0.1, 0));
    g.add(box(0.14, 0.2, 0.14, '#ef4444', 0.16, 0.1, 0));
  },

  free_kucing(g) {
    g.add(box(0.1, 0.09, 0.18, '#f59e0b', 0, 0.07, 0));
    g.add(box(0.1, 0.09, 0.1, '#f59e0b', 0, 0.13, 0.1));
    g.add(box(0.03, 0.12, 0.03, '#d97706', 0, 0.14, -0.1));
  },

  free_ayam(g) {
    g.add(box(0.1, 0.1, 0.14, '#ffffff', 0, 0.09, 0));
    g.add(box(0.06, 0.06, 0.06, '#ef4444', 0, 0.16, 0.06));
  },

  free_pot(g) {
    g.add(cyl(0.11, 0.08, 0.16, 8, '#c2410c', 0, 0.08, 0));
    g.add(sph(0.14, '#22c55e', 0, 0.22, 0));
  },

  free_gerobak(g) {
    g.add(box(0.24, 0.14, 0.34, '#c2410c', 0, 0.16, 0));
    const wh = cyl(0.07, 0.07, 0.05, 8, '#1e293b', 0, 0.07, 0.18);
    wh.rotation.z = Math.PI / 2;
    g.add(wh);
  },

  free_coconut_palm(g) {
    buildCoconutPalm(g);
  },

  free_fishing_boat(g) {
    buildFishingBoat(g);
  },

  free_coastal_rocks(g) {
    buildCoastalRocks(g);
  },

  free_picnic_blanket(g) {
    g.add(box(0.68, 0.02, 0.58, '#ef4444', 0, 0.015, 0));
    g.add(box(0.56, 0.024, 0.46, '#fef2f2', 0, 0.017, 0));
    g.add(box(0.18, 0.12, 0.14, '#b58454', -0.14, 0.08, -0.08));
    g.add(sph(0.05, '#22c55e', 0.14, 0.06, 0.1));
  },

  free_recycling_station(g) {
    g.add(box(0.16, 0.24, 0.16, '#22c55e', -0.18, 0.12, 0));
    g.add(box(0.16, 0.24, 0.16, '#eab308', 0, 0.12, 0));
    g.add(box(0.16, 0.24, 0.16, '#ef4444', 0.18, 0.12, 0));
  },

  free_harvest_stall(g) {
    g.add(box(0.54, 0.18, 0.28, '#a67547', 0, 0.12, 0));
    const awn = box(0.6, 0.04, 0.36, '#eab308', 0, 0.42, 0);
    awn.rotation.x = 0.15;
    g.add(awn);
    g.add(sph(0.06, '#f97316', -0.14, 0.24, 0));
    g.add(sph(0.06, '#22c55e', 0.02, 0.24, 0));
    g.add(sph(0.06, '#ef4444', 0.16, 0.24, 0));
  },

  free_commuter_train(g, col) {
    const bodyCol = col || '#dc2626';
    g.add(box(0.46, 0.38, 1.56, '#f8fafc', 0, 0.26, 0));
    g.add(box(0.48, 0.1, 1.58, bodyCol, 0, 0.18, 0));
    g.add(box(0.48, 0.14, 1.36, '#334155', 0, 0.34, 0, 0.25));
    g.add(box(0.4, 0.06, 1.4, '#cbd5e1', 0, 0.48, 0));
  },
};
