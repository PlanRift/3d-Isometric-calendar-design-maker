import { applyTheme } from '../engine/scene.js';
import { rebuildIsland, clearMap, placeAt, placeFreeProp } from '../engine/mapManager.js';
import { showToast } from '../ui/toast.js';

export function loadPresetTK() {
  rebuildIsland(16, 16, false);
  clearMap(false);
  applyTheme('tk');

  // River across top
  for (let x = -7; x <= 6; x++) {
    placeAt(x, -6, x === 0 ? 'bridge_wood' : 'river_straight', 0, false);
  }
  // Roads
  for (let x = -5; x <= 5; x++) {
    placeAt(x, -1, x === 0 ? 'road_cross' : 'road_straight', 0, false);
  }
  for (let z = -5; z <= 4; z++) {
    if (z !== -1 && z !== -6) placeAt(0, z, 'road_straight', 1, false);
  }

  // Multi-tile Heroes
  placeAt(1, -4, 'masjid_joglo', 0, false);
  placeAt(-4, -4, 'taman_bermain', 0, false);
  placeAt(-4, -3, 'lapangan_badminton', 0, false);
  placeAt(4, -3, 'saung_belajar', 0, false);
  placeAt(-2, 1, 'gapura_satpam', 0, false);

  // Single-tile Village Homes & Garden
  placeAt(-6, -4, 'house_village', 0, false);
  placeAt(-6, -3, 'house_blue', 0, false);
  placeAt(4, -5, 'kolam_koi', 0, false);
  placeAt(5, -5, 'tree_buah', 0, false);
  placeAt(-2, -5, 'kebun_sayur', 0, false);
  placeAt(-1, -5, 'tree_pisang', 0, false);
  placeAt(2, 1, 'warung', 2, false);
  placeAt(3, 1, 'tong_sampah', 0, false);

  // Bottom strip
  placeAt(-3, 5, 'house_village', 0, false);
  placeAt(-1, 5, 'flower_patch', 0, false);
  placeAt(1, 5, 'park_bench', 0, false);
  placeAt(2, 5, 'tree_shade', 0, false);

  // Free Props: People & Vehicles
  placeFreeProp(0.4, -1.6, 'free_person', 180, 1.0, 0, { role: 'ayah', pose: 'walking', item: 'none', color: '#f8fafc' }, false);
  placeFreeProp(0.8, -1.6, 'free_person', 180, 1.0, 0, { role: 'anak_lk', pose: 'walking', item: 'none', color: '#10b981' }, false);
  placeFreeProp(-2.5, -1.0, 'free_motor', 90, 0.9, 0, { color: '#dc2626', hasRider: true }, false);
  placeFreeProp(3.2, -1.0, 'free_pesepeda', 270, 0.95, 0, { color: '#2563eb', hasRider: true }, false);
  placeFreeProp(1.9, -2.5, 'free_person', 0, 0.95, 0, { role: 'anak_pr', pose: 'waving', item: 'book', color: '#ec4899' }, false);

  showToast('Loaded: TK Kampung & Masjid');
}

export function loadPresetSD() {
  rebuildIsland(18, 18, false);
  clearMap(false);
  applyTheme('sd');

  for (let x = -7; x <= 7; x++) {
    placeAt(x, 0, x === 0 ? 'road_cross' : (x === -3 ? 'road_zebra' : 'road_straight'), 0, false);
  }
  for (let z = -6; z <= 5; z++) {
    if (z !== 0) placeAt(0, z, 'road_straight', 1, false);
  }

  // Multi-tile Heroes
  placeAt(-5, -4, 'sekolah_2lt', 0, false);
  placeAt(-1, -4, 'lapangan_basket', 0, false);
  placeAt(2, -4, 'greenhouse', 0, false);
  placeAt(4, -3, 'alun_beringin', 0, false);
  placeAt(-5, -6, 'stasiun_krl', 0, false);
  placeAt(-4, 1, 'ruko_2lt', 2, false);
  placeAt(1, 1, 'gapura_satpam', 0, false);

  // Single-tile Props
  placeAt(4, -5, 'compost', 0, false);
  placeAt(5, -5, 'kebun_sayur', 0, false);
  placeAt(-6, -3, 'parkir_sepeda', 0, false);
  placeAt(-2, -1, 'halte_bus', 0, false);
  placeAt(4, 1, 'klinik', 2, false);
  placeAt(5, 1, 'lapak_pasar', 2, false);

  // Bottom strip
  placeAt(-3, 6, 'warung', 0, false);
  placeAt(1, 6, 'kolam_koi', 0, false);
  placeAt(2, 6, 'tree_buah', 0, false);

  // Free Props: School Bus, Students, Bikes
  placeFreeProp(-2.2, 0.0, 'free_bus', 90, 0.95, 0, { color: '#f59e0b', hasRider: false }, false);
  placeFreeProp(3.5, 0.0, 'free_mobil', 270, 0.95, 0, { color: '#3b82f6', hasRider: false }, false);
  placeFreeProp(-3.5, -1.6, 'free_person', 0, 1.0, 0, { role: 'anak_lk', pose: 'walking', item: 'backpack', color: '#ffffff' }, false);
  placeFreeProp(-3.0, -1.6, 'free_person', 0, 1.0, 0, { role: 'anak_pr', pose: 'waving', item: 'book', color: '#ffffff' }, false);
  placeFreeProp(2.8, -1.7, 'free_person', 180, 1.0, 0, { role: 'guru', pose: 'pointing', item: 'magnifier', color: '#0f766e' }, false);

  showToast('Loaded: SD Kompleks Sekolah & Desa');
}
