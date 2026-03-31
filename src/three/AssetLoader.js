import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = '/src/asset/glTF/';

const MANIFEST_PLAYER = {
  mike: 'Mike.gltf',
};

const MANIFEST = {
  pineTree:       'Resource_PineTree.gltf',
  tree1:          'Resource_Tree1.gltf',
  tree2:          'Resource_Tree2.gltf',
  treeGroup:      'Resource_Tree_Group.gltf',
  pineTreeGroup:  'Resource_PineTree_Group.gltf',

  townCenter:     'TownCenter_FirstAge_Level1.gltf',
  barracks:       'Barracks_FirstAge_Level1.gltf',
  archery:        'Archery_FirstAge_Level1.gltf',
  farm:           'Farm_FirstAge_Level1_Wheat.gltf',
  house1:         'Houses_FirstAge_1_Level1.gltf',
  house2:         'Houses_FirstAge_2_Level1.gltf',
  house3:         'Houses_FirstAge_3_Level1.gltf',
  watchTower:     'WatchTower_FirstAge_Level1.gltf',
  market:         'Market_FirstAge_Level1.gltf',
  storage:        'Storage_FirstAge_Level1.gltf',
  temple:         'Temple_FirstAge_Level1.gltf',
  mine:           'Mine.gltf',
  windmill:       'Windmill_FirstAge.gltf',
  towerHouse:     'TowerHouse_FirstAge.gltf',
  wonder:         'Wonder_FirstAge_Level1.gltf',
  wall:           'Wall_FirstAge.gltf',
  wallTower:      'WallTowers_FirstAge.gltf',
  wallDoor:       'WallTowers_Door_FirstAge.gltf',
  dock:           'Dock_FirstAge.gltf',
  port:           'Port_FirstAge_Level1.gltf',

  gold1:          'Resource_Gold_1.gltf',
  gold2:          'Resource_Gold_2.gltf',
  gold3:          'Resource_Gold_3.gltf',
  rock1:          'Resource_Rock_1.gltf',
  rock2:          'Resource_Rock_2.gltf',
  rock3:          'Resource_Rock_3.gltf',

  rock:           'Rock.gltf',
  rockGroup:      'Rock_Group.gltf',
  mountainSingle: 'Mountain_Single.gltf',
  mountainLarge:  'MountainLarge_Single.gltf',
  mountainGroup1: 'Mountain_Group_1.gltf',
  logs:           'Logs.gltf',
  barrel:         'Barrel.gltf',
  crate:          'Crate.gltf',
};

export default class AssetLoader {
  constructor() {
    this.loader = new GLTFLoader();
    this.cache = {};
    this.gltfCache = {};
    this.ready = false;
  }

  async loadAll(onProgress) {
    const entries = Object.entries(MANIFEST);
    let loaded = 0;

    const promises = entries.map(async ([key, file]) => {
      try {
        const gltf = await this.loader.loadAsync(BASE + file);
        const scene = gltf.scene;
        scene.traverse(child => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        this.cache[key] = scene;
      } catch (e) {
        console.warn(`Failed to load ${file}:`, e.message);
      }
      loaded++;
      if (onProgress) onProgress(loaded, entries.length);
    });

    await Promise.all(promises);
    this.ready = true;
  }

  // 加载带动画的 glTF，返回完整 gltf 对象（含 animations）
  async loadAnimated(key) {
    const file = MANIFEST_PLAYER[key];
    if (!file) throw new Error(`Unknown animated asset: ${key}`);
    if (this.gltfCache[key]) return this.gltfCache[key];

    const gltf = await this.loader.loadAsync(BASE + file);
    gltf.scene.traverse(child => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.gltfCache[key] = gltf;
    return gltf;
  }

  get(key) {
    const original = this.cache[key];
    if (!original) return null;
    return original.clone();
  }

  getOriginal(key) {
    return this.cache[key] || null;
  }
}
