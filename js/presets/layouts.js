import { applyTheme } from '../engine/scene.js';
import {
  rebuildIsland,
  clearMap,
  placeAt,
  placeFreeProp,
  setTileElevation,
  rebuildAllTerrainColumns,
  syncAllObjectElevations,
  refreshWaterFX,
} from '../engine/mapManager.js';
import { showToast } from '../ui/toast.js';

function paintElevRect(x0, z0, x1, z1, elev) {
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      setTileElevation(x, z, elev, false);
    }
  }
}

export function loadTemplateSheet01() {
  rebuildIsland(20, 20, false);
  clearMap(false);
  applyTheme('sheet_01');

  // +3 forested hills in the rear feeding a waterfall into a central pond
  paintElevRect(-9, -9, 8, -6, 2);
  paintElevRect(-8, -9, 7, -7, 3);
  paintElevRect(-3, -9, 2, -8, 4);

  // Mountain stream at +3 -> drops into +2 -> drops into central pond at 0
  placeAt(0, -8, 'water_river', 1, false);
  placeAt(0, -7, 'water_river', 1, false);
  placeAt(0, -6, 'water_river', 1, false);

  // Central pond at elevation 0 with wooden bridge
  for (let x = -3; x <= 3; x++) {
    for (let z = -3; z <= -1; z++) {
      placeAt(x, z, x === 0 && z === -2 ? 'bridge_wood' : 'water_ocean', 0, false);
    }
  }

  // Footpaths & plaza
  for (let x = -7; x <= 7; x++) placeAt(x, 2, 'dirt_path', 0, false);
  for (let z = -5; z <= 7; z++) {
    if (z < -3 || z > -1) placeAt(0, z, 'dirt_path', 1, false);
  }

  // Hero Landmarks
  placeAt(-6, -4, 'butterfly_dome', 0, false);
  placeAt(4, -5, 'viewing_tower', 0, false);
  placeAt(5, -4, 'park_musala_wood', 0, false);
  placeAt(-6, 3, 'park_amphitheater', 0, false);
  placeAt(3, 3, 'camping_tent_area', 0, false);
  placeAt(-1, 7, 'park_ticket_gate', 0, false);

  // Forested hills & picnic lawns
  [[-7, -8], [-5, -7], [-2, -7], [3, -7], [6, -8], [7, -6], [-8, -6]].forEach(([tx, tz]) =>
    placeAt(tx, tz, 'tree_cypress', 0, false)
  );
  placeAt(-3, 4, 'flower_patch', 0, false);
  placeAt(-2, 4, 'tree_shade', 0, false);
  placeAt(6, 3, 'tree_shade', 0, false);

  // Picnic blankets & visitors
  placeFreeProp(-2.4, 0.8, 'free_picnic_blanket', 15, 1.0, 0, null, false);
  placeFreeProp(2.6, 0.6, 'free_picnic_blanket', -10, 1.0, 0, null, false);
  placeFreeProp(0.2, 4.5, 'free_person', 180, 1.0, 0, { role: 'anak_lk', pose: 'waving', item: 'backpack', color: '#10b981' }, false);
  placeFreeProp(0.8, 4.5, 'free_person', 180, 1.0, 0, { role: 'ibu', pose: 'walking', item: 'umbrella', color: '#7899a0' }, false);

  rebuildAllTerrainColumns();
  syncAllObjectElevations();
  refreshWaterFX();
  showToast('Loaded: Sheet 01 — Eco-Tourism Park (20×20)');
}

export function loadTemplateSheet02() {
  rebuildIsland(20, 20, false);
  clearMap(false);
  applyTheme('sheet_02');

  // Neighborhood road grid
  for (let x = -8; x <= 7; x++) {
    placeAt(x, 0, x === 0 ? 'road_cross' : 'road_straight', 0, false);
    placeAt(x, 5, x === 0 ? 'road_t' : 'road_straight', 0, false);
  }
  for (let z = -7; z <= 6; z++) {
    if (z !== 0 && z !== 5) placeAt(0, z, 'road_straight', 1, false);
  }

  // Central Mosque & wide plaza
  for (let x = -3; x <= 2; x++) {
    for (let z = -5; z <= -1; z++) {
      if (x !== 0) placeAt(x, z, 'park_plaza', 0, false);
    }
  }
  placeAt(-3, -4, 'masjid_joglo', 0, false);
  placeAt(-1, -4, 'tempat_wudhu', 0, false);
  placeAt(1, -4, 'taman_bermain', 0, false);
  placeAt(1, -2, 'pos_ronda', 0, false);

  // Blocks A–C Tropical Houses
  [[-7, -5], [-5, -5], [-7, -2], [-5, -2], [4, -5], [6, -5], [4, -2], [6, -2], [-6, 2], [-4, 2], [3, 2], [5, 2]].forEach(([hx, hz], i) =>
    placeAt(hx, hz, i % 3 === 0 ? 'house_blue' : 'house_village', hz > 0 ? 2 : 0, false)
  );

  // Corner Warung, Recycling & Trees
  placeAt(-2, 2, 'warung', 2, false);
  placeAt(1, 2, 'recycling_station', 0, false);
  placeAt(-7, 6, 'tree_buah', 0, false);
  placeAt(5, 6, 'tree_shade', 0, false);
  placeAt(-1, 6, 'flower_patch', 0, false);

  // Free props
  placeFreeProp(-2.5, 0.0, 'free_motor', 90, 0.95, 0, { color: '#dc2626', hasRider: true }, false);
  placeFreeProp(3.2, 0.0, 'free_pesepeda', 270, 0.95, 0, { color: '#2563eb', hasRider: true }, false);
  placeFreeProp(-1.8, -1.5, 'free_person', 0, 1.0, 0, { role: 'ayah', pose: 'walking', item: 'none', color: '#f8fafc' }, false);

  rebuildAllTerrainColumns();
  syncAllObjectElevations();
  refreshWaterFX();
  showToast('Loaded: Sheet 02 — Residential Neighborhood (20×20)');
}

export function loadTemplateSheet03() {
  rebuildIsland(20, 20, false);
  clearMap(false);
  applyTheme('sheet_03');

  // Terraced fruit orchards (+1 to +2) in the rear
  paintElevRect(-9, -9, 8, -4, 1);
  paintElevRect(-8, -9, 7, -7, 2);

  // Ramp connecting 0 -> +1
  placeAt(0, -4, 'terrain_ramp', 1, false);

  // Bridged irrigation pond
  for (let x = -2; x <= 2; x++) {
    for (let z = -1; z <= 1; z++) {
      placeAt(x, z, x === 0 && z === 0 ? 'bridge_wood' : 'water_ocean', 0, false);
    }
  }
  for (let x = -7; x <= 7; x++) placeAt(x, 3, 'dirt_path', 0, false);

  // Orchards on +2 and +1
  [[-7, -8], [-5, -8], [-3, -8], [3, -8], [5, -8], [-6, -5], [-4, -5], [4, -5], [6, -5]].forEach(([tx, tz]) =>
    placeAt(tx, tz, 'tree_buah', 0, false)
  );

  // Agrotourism Heroes
  placeAt(-7, -2, 'greenhouse', 0, false);
  placeAt(4, -2, 'saung_pavilion', 0, false);
  placeAt(4, 0, 'saung_pavilion', 0, false);
  placeAt(-6, 4, 'compost_bays', 0, false);
  placeAt(-5, 4, 'kebun_sayur', 0, false);
  placeAt(-4, 4, 'kebun_sayur', 0, false);
  placeAt(2, 4, 'morning_market', 0, false);

  // Harvest stalls & students
  placeFreeProp(0.2, 4.4, 'free_harvest_stall', 0, 1.0, 0, null, false);
  placeFreeProp(-1.4, 4.4, 'free_gerobak', 45, 1.0, 0, null, false);
  placeFreeProp(1.2, 2.5, 'free_person', 180, 1.0, 0, { role: 'anak_pr', pose: 'carrying', item: 'watering_can', color: '#85966e' }, false);

  rebuildAllTerrainColumns();
  syncAllObjectElevations();
  refreshWaterFX();
  showToast('Loaded: Sheet 03 — Farm & Agrotourism (20×20)');
}

export function loadTemplateSheet04() {
  rebuildIsland(20, 20, false);
  clearMap(false);
  applyTheme('sheet_04');

  // Campus main road & front plaza
  for (let x = -8; x <= 7; x++) {
    placeAt(x, 5, x === 0 ? 'road_zebra' : 'road_straight', 0, false);
  }
  for (let x = -7; x <= 6; x++) {
    for (let z = -6; z <= 3; z++) {
      placeAt(x, z, 'park_plaza', 0, false);
    }
  }

  // Front gate + guard post
  placeAt(-1, 3, 'gapura_satpam', 0, false);
  placeAt(3, 3, 'parkir_sepeda', 0, false);
  placeAt(4, 3, 'parkir_sepeda', 0, false);

  // 2-story classroom blocks, science lab, library, sports court, canteen, UKS
  placeAt(-6, -5, 'sekolah_2lt', 0, false);
  placeAt(-1, -5, 'science_lab', 0, false);
  placeAt(2, -5, 'school_library', 0, false);
  placeAt(-1, -2, 'lapangan_basket', 0, false);
  placeAt(-5, -2, 'school_canteen', 0, false);
  placeAt(3, -2, 'school_uks', 0, false);
  placeAt(4, -2, 'handwashing_sinks', 0, false);
  placeAt(-5, 0, 'tiang_bendera', 0, false);

  // School bus & students
  placeFreeProp(-3.0, 5.0, 'free_bus', 90, 0.95, 0, { color: '#f59e0b', hasRider: false }, false);
  placeFreeProp(0.2, 1.5, 'free_person', 0, 1.0, 0, { role: 'guru', pose: 'pointing', item: 'book', color: '#0f766e' }, false);
  placeFreeProp(-0.6, 1.8, 'free_person', 180, 1.0, 0, { role: 'anak_lk', pose: 'walking', item: 'backpack', color: '#ffffff' }, false);

  rebuildAllTerrainColumns();
  syncAllObjectElevations();
  refreshWaterFX();
  showToast('Loaded: Sheet 04 — School Campus (20×20)');
}

export function loadTemplateSheet05() {
  rebuildIsland(20, 20, false);
  clearMap(false);
  applyTheme('sheet_05');

  // +4 mountain backdrop descending into terraced rice paddies (+1 to 0)
  paintElevRect(-9, -9, 8, -7, 3);
  paintElevRect(-7, -9, 6, -8, 4);
  paintElevRect(-9, -6, 8, -4, 1);

  // Mountain trees on backdrop
  [[-8, -8], [-5, -8], [-2, -9], [2, -9], [5, -8], [7, -8]].forEach(([tx, tz]) =>
    placeAt(tx, tz, 'tree_cypress', 0, false)
  );

  // Terraced rice paddies at +1 and 0
  for (let x = -7; x <= -1; x++) {
    placeAt(x, -5, 'water_paddy', 0, false);
    placeAt(x, -4, 'water_paddy', 0, false);
  }
  for (let x = 1; x <= 6; x++) {
    placeAt(x, -5, 'terraced_paddy', 0, false);
  }

  // Bridged irrigation canal at z = -2
  for (let x = -9; x <= 8; x++) {
    placeAt(x, -2, x === 0 ? 'bridge_wood' : 'water_river', 0, false);
  }

  // Village road
  for (let x = -8; x <= 7; x++) placeAt(x, 2, 'dirt_path', 0, false);

  // Livestock pens, rice granaries, village hall & village mosque
  placeAt(-7, 0, 'cattle_barn', 0, false);
  placeAt(-4, 0, 'goat_chicken_coop', 0, false);
  placeAt(-1, 0, 'lumbung_padi', 0, false);
  placeAt(1, 0, 'lumbung_padi', 0, false);
  placeAt(3, 0, 'village_hall', 0, false);
  placeAt(-5, 4, 'masjid_joglo', 0, false);
  placeAt(1, 4, 'house_village', 0, false);
  placeAt(3, 4, 'house_village', 0, false);
  placeAt(5, 4, 'warung', 0, false);

  rebuildAllTerrainColumns();
  syncAllObjectElevations();
  refreshWaterFX();
  showToast('Loaded: Sheet 05 — Farm & Village (20×20)');
}

export function loadTemplateSheet06() {
  rebuildIsland(20, 20, false);
  clearMap(false);
  applyTheme('sheet_06');

  // Urban road grid
  for (let x = -8; x <= 7; x++) {
    placeAt(x, 2, x === 0 ? 'road_cross' : (x === -3 ? 'road_zebra' : 'road_straight'), 0, false);
  }
  for (let z = -4; z <= 6; z++) {
    if (z !== 2) placeAt(0, z, 'road_straight', 1, false);
  }

  // Blue urban canal with pedestrian bridges at z = -4
  for (let x = -9; x <= 8; x++) {
    placeAt(x, -4, (x === -3 || x === 3) ? 'bridge_stone' : 'water_river', 0, false);
  }

  // Commuter train station at rear
  placeAt(-6, -7, 'stasiun_krl', 0, false);
  placeAt(2, -7, 'grand_city_mosque', 0, false);

  // Fountain town square
  placeAt(-2, -2, 'fountain_plaza', 0, false);

  // Shophouse rows, clinic, post office, bus shelter, morning market
  placeAt(-7, -2, 'ruko_2lt', 0, false);
  placeAt(-5, -2, 'ruko_2lt', 0, false);
  placeAt(2, -2, 'puskesmas_2x1', 0, false);
  placeAt(5, -2, 'post_office', 0, false);
  placeAt(-5, 3, 'morning_market', 2, false);
  placeAt(2, 3, 'halte_bus', 0, false);
  placeAt(4, 3, 'ruko_2lt', 2, false);

  // Mini commuter train & city vehicles
  placeFreeProp(-5.0, -8.2, 'free_commuter_train', 90, 1.0, 0, { color: '#dc2626', hasRider: false }, false);
  placeFreeProp(-2.4, 2.0, 'free_mobil', 90, 0.95, 0, { color: '#3b82f6', hasRider: false }, false);
  placeFreeProp(3.5, 2.0, 'free_angkot', 270, 0.95, 0, { color: '#0ea5e9', hasRider: false }, false);

  rebuildAllTerrainColumns();
  syncAllObjectElevations();
  refreshWaterFX();
  showToast('Loaded: Sheet 06 — Town Center (20×20)');
}

export function loadSheetTemplate(templateId) {
  const map = {
    sheet_01: loadTemplateSheet01,
    sheet_02: loadTemplateSheet02,
    sheet_03: loadTemplateSheet03,
    sheet_04: loadTemplateSheet04,
    sheet_05: loadTemplateSheet05,
    sheet_06: loadTemplateSheet06,
  };
  const fn = map[templateId];
  if (fn) fn();
}

export const loadPresetTK = loadTemplateSheet02;
export const loadPresetSD = loadTemplateSheet04;
