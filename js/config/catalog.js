export const A3_ASPECT = 297 / 420;
export const FRUSTUM_HEIGHT = 18.5;

export const CALENDAR_SHEETS = [
  { id: 'sheet_01', code: '01', label: '01 Jan–Feb' },
  { id: 'sheet_02', code: '02', label: '02 Mar–Apr' },
  { id: 'sheet_03', code: '03', label: '03 Mei–Jun' },
  { id: 'sheet_04', code: '04', label: '04 Jul–Agu' },
  { id: 'sheet_05', code: '05', label: '05 Sep–Okt' },
  { id: 'sheet_06', code: '06', label: '06 Nov–Des' },
];

export const EXPORT_PRESETS = [
  { id: 'a3_portrait_300',  label: 'A3 Portrait 300 DPI',        short: 'A3 Portrait',  width: 3508, height: 4961 },
  { id: 'a3_portrait_150',  label: 'A3 Portrait Draft 150 DPI',  short: 'A3 Draft',     width: 1754, height: 2480 },
  { id: 'a4_portrait_300',  label: 'A4 Portrait 300 DPI',        short: 'A4 Portrait',  width: 2480, height: 3508 },
  { id: 'a3_landscape_300', label: 'A3 Landscape 300 DPI',       short: 'A3 Landscape', width: 4961, height: 3508 },
  { id: 'square_1x1',       label: 'Square 1:1',                 short: '1:1 Square',   width: 2048, height: 2048 },
  { id: 'social_4x5',       label: 'Social 4:5',                 short: '4:5 Social',   width: 2160, height: 2700 },
];

export const BG_SWATCHES = [
  { hex: '#F7F5EE', name: 'Warm Paper Cream' },
  { hex: '#FFFFFF', name: 'Pure White' },
  { hex: '#EEF2E6', name: 'Soft Sage Paper' },
  { hex: '#E8E4D8', name: 'Warm Sand' },
  { hex: '#E6F0F8', name: 'Morning Sky' },
];

export const PERSON_ROLES = [
  { id: 'anak_lk', name: 'Anak Laki-laki (SD/TK)' },
  { id: 'anak_pr', name: 'Anak Perempuan (Hijab)' },
  { id: 'ayah',    name: 'Ayah (Peci & Koko)' },
  { id: 'ibu',     name: 'Ibu (Hijab)' },
  { id: 'guru',    name: 'Guru / Ustadz' },
  { id: 'satpam',  name: 'Satpam' },
];

export const PERSON_POSES = [
  { id: 'standing', name: 'Standing (Berdiri)' },
  { id: 'walking',  name: 'Walking (Berjalan)' },
  { id: 'waving',   name: 'Waving (Melambai)' },
  { id: 'sitting',  name: 'Sitting (Duduk)' },
  { id: 'sujud',    name: 'Sujud / Praying' },
  { id: 'carrying', name: 'Carrying (Membawa)' },
  { id: 'pointing', name: 'Pointing (Menunjuk)' },
];

export const PERSON_ITEMS = [
  { id: 'none',         name: 'None' },
  { id: 'book',         name: 'Book (Buku)' },
  { id: 'watering_can', name: 'Watering Can (Gembor)' },
  { id: 'magnifier',    name: 'Magnifying Glass' },
  { id: 'backpack',     name: 'Backpack (Tas)' },
  { id: 'plant_pot',    name: 'Plant Pot (Pot)' },
  { id: 'shopping_bag', name: 'Shopping Bag' },
  { id: 'umbrella',     name: 'Umbrella (Payung)' },
  { id: 'racket',       name: 'Badminton Racket' },
];

export const ASSETS = {
  roads: [
    { id: 'grass_tile',     name: 'Grass Tile',      layer: 'ground', icon: '🟩', w: 1, d: 1 },
    { id: 'park_plaza',     name: 'Park Plaza',      layer: 'ground', icon: '⬜', w: 1, d: 1 },
    { id: 'road_straight',  name: 'Road Straight',   layer: 'ground', icon: '🛣️', w: 1, d: 1 },
    { id: 'road_corner',    name: 'Road Corner',     layer: 'ground', icon: '↱',  w: 1, d: 1 },
    { id: 'road_t',         name: 'Road T-Junc',     layer: 'ground', icon: '⊤',  w: 1, d: 1 },
    { id: 'road_cross',     name: 'Road 4-Way',      layer: 'ground', icon: '✚',  w: 1, d: 1 },
    { id: 'road_zebra',     name: 'Zebra Crosswalk', layer: 'ground', icon: '🦓', w: 1, d: 1 },
    { id: 'dirt_path',      name: 'Dirt Path',       layer: 'ground', icon: '🟤', w: 1, d: 1 },
    { id: 'river_straight', name: 'Canal / River',   layer: 'ground', icon: '🌊', w: 1, d: 1 },
    { id: 'river_corner',   name: 'Canal Corner',    layer: 'ground', icon: '↪️', w: 1, d: 1 },
    { id: 'bridge_wood',    name: 'Wood Footbridge', layer: 'ground', icon: '🌉', w: 1, d: 1 },
    { id: 'bridge_stone',   name: 'Stone Bridge',    layer: 'ground', icon: '🪨', w: 1, d: 1 },
    { id: 'sawah',          name: 'Sawah / Paddy',   layer: 'ground', icon: '🌾', w: 1, d: 1 },
  ],
  large: [
    { id: 'masjid_joglo',       name: 'Masjid Joglo Besar',  layer: 'prop', icon: '🕌', w: 2, d: 2 },
    { id: 'sekolah_2lt',        name: 'Sekolah 2 Lantai',    layer: 'prop', icon: '🏫', w: 3, d: 2 },
    { id: 'greenhouse',         name: 'Rumah Kaca',          layer: 'prop', icon: '🪴', w: 2, d: 2 },
    { id: 'lapangan_basket',    name: 'Lapangan Basket',     layer: 'prop', icon: '🏀', w: 2, d: 2 },
    { id: 'saung_belajar',      name: 'Saung Belajar',       layer: 'prop', icon: '🛖', w: 2, d: 2 },
    { id: 'alun_beringin',      name: 'Alun-alun Beringin',  layer: 'prop', icon: '🌳', w: 2, d: 2 },
    { id: 'stasiun_krl',        name: 'Stasiun KRL',         layer: 'prop', icon: '🚆', w: 3, d: 1 },
    { id: 'lapangan_badminton', name: 'Lapangan Badminton',  layer: 'prop', icon: '🏸', w: 2, d: 1 },
    { id: 'taman_bermain',      name: 'Taman Bermain',       layer: 'prop', icon: '🛝', w: 2, d: 1 },
    { id: 'ruko_2lt',           name: 'Ruko 2 Lantai',       layer: 'prop', icon: '🏬', w: 2, d: 1 },
    { id: 'gapura_satpam',      name: 'Gapura & Pos Satpam', layer: 'prop', icon: '🚧', w: 2, d: 1 },
    { id: 'aula_sekolah',       name: 'Aula Sekolah',        layer: 'prop', icon: '🏛️', w: 2, d: 2 },
  ],
  small: [
    { id: 'house_village', name: 'Rumah Kampung',    layer: 'prop', icon: '🏡', w: 1, d: 1 },
    { id: 'house_blue',    name: 'Rumah Biru',       layer: 'prop', icon: '🏠', w: 1, d: 1 },
    { id: 'warung',        name: 'Warung Kelontong', layer: 'prop', icon: '🏪', w: 1, d: 1 },
    { id: 'lapak_pasar',   name: 'Lapak Pasar',      layer: 'prop', icon: '🧺', w: 1, d: 1 },
    { id: 'klinik',        name: 'Klinik / Puskes',  layer: 'prop', icon: '🏥', w: 1, d: 1 },
    { id: 'musholla',      name: 'Musholla Kecil',   layer: 'prop', icon: '🕌', w: 1, d: 1 },
    { id: 'tempat_wudhu',  name: 'Tempat Wudhu',     layer: 'prop', icon: '🚰', w: 1, d: 1 },
    { id: 'kolam_koi',     name: 'Kolam Koi Mini',   layer: 'prop', icon: '🐟', w: 1, d: 1 },
    { id: 'kebun_sayur',   name: 'Kebun Sayur',      layer: 'prop', icon: '🥬', w: 1, d: 1 },
    { id: 'compost',       name: 'Compost Shed',     layer: 'prop', icon: '♻️', w: 1, d: 1 },
    { id: 'halte_bus',     name: 'Halte Bus',        layer: 'prop', icon: '🚏', w: 1, d: 1 },
    { id: 'parkir_sepeda', name: 'Parkir Sepeda',    layer: 'prop', icon: '🚲', w: 1, d: 1 },
    { id: 'tiang_bendera', name: 'Tiang Bendera',    layer: 'prop', icon: '🇮🇩', w: 1, d: 1 },
    { id: 'tong_sampah',   name: 'Tong Sampah 3W',   layer: 'prop', icon: '🗑️', w: 1, d: 1 },
  ],
  nature: [
    { id: 'tree_shade',   name: 'Pohon Rindang',   layer: 'prop', icon: '🌳', w: 1, d: 1 },
    { id: 'tree_buah',    name: 'Pohon Buah',      layer: 'prop', icon: '🍊', w: 1, d: 1 },
    { id: 'tree_pisang',  name: 'Pohon Pisang',    layer: 'prop', icon: '🍌', w: 1, d: 1 },
    { id: 'tree_cypress', name: 'Pohon Cemara',    layer: 'prop', icon: '🌲', w: 1, d: 1 },
    { id: 'flower_patch', name: 'Taman Bunga',     layer: 'prop', icon: '🌸', w: 1, d: 1 },
    { id: 'fence',        name: 'Pagar Kayu',      layer: 'prop', icon: '🪵', w: 1, d: 1 },
    { id: 'park_bench',   name: 'Bangku & Lampu',  layer: 'prop', icon: '🪑', w: 1, d: 1 },
    { id: 'planter',      name: 'Pot Kebun',       layer: 'prop', icon: '🪴', w: 1, d: 1 },
  ],
  free: [
    { id: 'free_person',   name: 'Posable Person',   icon: '🧍', type: 'person' },
    { id: 'free_motor',    name: 'Sepeda Motor',     icon: '🛵', type: 'vehicle', hasRider: true,  defaultColor: '#dc2626' },
    { id: 'free_pesepeda', name: 'Pesepeda',         icon: '🚴', type: 'vehicle', hasRider: true,  defaultColor: '#2563eb' },
    { id: 'free_mobil',    name: 'Mobil / City Car', icon: '🚗', type: 'vehicle', hasRider: false, defaultColor: '#3b82f6' },
    { id: 'free_bus',      name: 'Bus Sekolah',      icon: '🚌', type: 'vehicle', hasRider: false, defaultColor: '#f59e0b' },
    { id: 'free_angkot',   name: 'Angkot / Van',     icon: '🚐', type: 'vehicle', hasRider: false, defaultColor: '#0ea5e9' },
    { id: 'free_lampu',    name: 'Lampu Jalan',      icon: '💡', type: 'prop' },
    { id: 'free_bangku',   name: 'Bangku Taman',     icon: '🪑', type: 'prop' },
    { id: 'free_tong',     name: 'Tong Sampah 3W',   icon: '🗑️', type: 'prop' },
    { id: 'free_kucing',   name: 'Kucing',           icon: '🐈', type: 'prop' },
    { id: 'free_ayam',     name: 'Ayam',             icon: '🐓', type: 'prop' },
    { id: 'free_pot',      name: 'Pot Tanaman',      icon: '🪴', type: 'prop' },
    { id: 'free_gerobak',  name: 'Gerobak / Barrow', icon: '🛒', type: 'prop' },
  ],
};
