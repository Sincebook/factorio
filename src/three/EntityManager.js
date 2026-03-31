import * as THREE from 'three';

function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const BASES = [
  { x: -500, z: -500 },
  { x:  500, z: -500 },
  { x: -500, z:  500 },
  { x:  500, z:  500 },
];

export default class EntityManager {
  constructor(terrain, scene, assets) {
    this.terrain = terrain;
    this.scene = scene;
    this.assets = assets;

    this.treeObjects = [];
    this.buildings = [];
    this.decorations = [];
    this.selectables = [];
    this.colliders = []; // { x, z, r, kind, refName }

    this._placeTrees();
    this._placeBaseBuildings();
    this._placeCenterTemple();
    this._placeDecorations();

    this._buildColliders();
  }

  // ─── Trees using glTF InstancedMesh ──────────────────────
  _placeTrees() {
    const positions = this._sampleTreePositions(2000, 77);
    const rng = seededRandom(999);

    const treeKeys = ['pineTree', 'tree1', 'tree2'];
    const groups = {};

    for (const key of treeKeys) {
      const original = this.assets.getOriginal(key);
      if (!original) continue;
      groups[key] = { meshData: [], positions: [] };
      original.traverse(child => {
        if (child.isMesh) {
          groups[key].meshData.push({
            geometry: child.geometry,
            material: child.material.clone(),
          });
        }
      });
    }

    for (const pos of positions) {
      const key = treeKeys[Math.floor(rng() * treeKeys.length)];
      if (!groups[key]) continue;
      const scale = 8 + rng() * 6;
      const rotY = rng() * Math.PI * 2;
      groups[key].positions.push({ ...pos, scale, rotY });
    }

    const dummy = new THREE.Object3D();
    for (const [key, group] of Object.entries(groups)) {
      const count = group.positions.length;
      if (count === 0) continue;

      for (const md of group.meshData) {
        const instanced = new THREE.InstancedMesh(md.geometry, md.material, count);
        instanced.castShadow = true;
        instanced.receiveShadow = true;
        instanced.name = `tree_${key}`;

        for (let i = 0; i < count; i++) {
          const p = group.positions[i];
          dummy.position.set(p.x, p.height, p.z);
          dummy.scale.setScalar(p.scale);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.updateMatrix();
          instanced.setMatrixAt(i, dummy.matrix);
        }
        instanced.instanceMatrix.needsUpdate = true;
        this.scene.add(instanced);
        this.treeObjects.push(instanced);
      }
    }
  }

  _sampleTreePositions(targetCount, seed) {
    const rng = seededRandom(seed);
    const terrain = this.terrain;
    const { size, maxHeight, waterLevel } = terrain.config;
    const half = size / 2;
    const minH = waterLevel + 0.06;
    const maxH = 0.65;
    const positions = [];

    const clusterCount = 40 + Math.floor(rng() * 20);
    const clusters = [];
    for (let c = 0; c < clusterCount; c++) {
      const cx = (rng() - 0.5) * size * 0.85;
      const cz = (rng() - 0.5) * size * 0.85;
      const h = terrain.getHeightAt(cx, cz) / maxHeight;
      if (h >= minH && h <= maxH) {
        clusters.push({ x: cx, z: cz, radius: 40 + rng() * 100 });
      }
    }

    let attempts = 0;
    while (positions.length < targetCount && attempts < targetCount * 8) {
      attempts++;
      let x, z;
      if (clusters.length > 0 && rng() < 0.75) {
        const cl = clusters[Math.floor(rng() * clusters.length)];
        const angle = rng() * Math.PI * 2;
        const dist = rng() * cl.radius;
        x = cl.x + Math.cos(angle) * dist;
        z = cl.z + Math.sin(angle) * dist;
      } else {
        x = (rng() - 0.5) * size * 0.88;
        z = (rng() - 0.5) * size * 0.88;
      }
      if (Math.abs(x) > half || Math.abs(z) > half) continue;

      const height = terrain.getHeightAt(x, z);
      const normalizedH = height / maxHeight;
      if (normalizedH < minH || normalizedH > maxH) continue;
      if (terrain.getSlopeAt(x, z) > 6) continue;

      positions.push({ x, z, height });
    }
    return positions;
  }

  // ─── Buildings on base plateaus ─────────────────────────
  _placeBaseBuildings() {
    const rng = seededRandom(42);

    for (const base of BASES) {
      const layout = [
        { key: 'townCenter', dx: 0, dz: 0, s: 12, label: 'Town Center' },
        { key: 'barracks',   dx: -60, dz: -30, s: 10, label: 'Barracks' },
        { key: 'archery',    dx: 50, dz: -40, s: 10, label: 'Archery Range' },
        { key: 'house1',     dx: -40, dz: 50, s: 9, label: 'House' },
        { key: 'house2',     dx: 10, dz: 55, s: 9, label: 'House' },
        { key: 'house3',     dx: 55, dz: 30, s: 9, label: 'House' },
        { key: 'farm',       dx: -55, dz: 40, s: 8, label: 'Farm' },
        { key: 'storage',    dx: 60, dz: -10, s: 8, label: 'Storage' },
        { key: 'watchTower', dx: -20, dz: -60, s: 10, label: 'Watch Tower' },
        { key: 'market',     dx: 30, dz: -55, s: 8, label: 'Market' },
      ];

      for (const item of layout) {
        const wx = base.x + item.dx;
        const wz = base.z + item.dz;
        const model = this.assets.get(item.key);
        if (!model) continue;

        const y = this.terrain.getHeightAt(wx, wz);
        model.scale.setScalar(item.s);
        model.position.set(wx, y, wz);
        model.rotation.y = rng() * Math.PI * 0.5;

        model.name = item.label;
        model.userData = { type: 'building', label: item.label, selectable: true };
        this._makeSelectable(model);

        this.scene.add(model);
        this.buildings.push(model);
        this.selectables.push(model);
      }
    }
  }

  // ─── Center temple ──────────────────────────────────────
  _placeCenterTemple() {
    const keys = [
      { key: 'temple',     dx: 0, dz: 0, s: 14, label: 'Temple' },
      { key: 'wonder',     dx: -40, dz: 30, s: 10, label: 'Wonder' },
      { key: 'towerHouse', dx: 35, dz: -25, s: 10, label: 'Tower House' },
      { key: 'windmill',   dx: -30, dz: -35, s: 9, label: 'Windmill' },
    ];

    for (const item of keys) {
      const model = this.assets.get(item.key);
      if (!model) continue;

      const y = this.terrain.getHeightAt(item.dx, item.dz);
      model.scale.setScalar(item.s);
      model.position.set(item.dx, y, item.dz);
      model.name = item.label;
      model.userData = { type: 'building', label: item.label, selectable: true };
      this._makeSelectable(model);

      this.scene.add(model);
      this.buildings.push(model);
      this.selectables.push(model);
    }
  }

  _buildColliders() {
    // Buildings only (trees/decors omitted to keep collider count low)
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();

    this.colliders = [];
    for (const b of this.buildings) {
      box.setFromObject(b);
      if (!isFinite(box.min.x) || !isFinite(box.max.x)) continue;
      box.getSize(size);
      box.getCenter(center);

      const r = Math.max(size.x, size.z) * 0.5 * 0.55; // slightly forgiving
      if (!isFinite(r) || r <= 0) continue;
      this.colliders.push({
        x: center.x,
        z: center.z,
        r,
        kind: 'building',
        refName: b.name || 'building',
      });
    }
  }

  getColliders() {
    return this.colliders;
  }

  // ─── Rocks, logs, barrels along corridors ───────────────
  _placeDecorations() {
    const rng = seededRandom(1337);
    const terrain = this.terrain;
    const { size, maxHeight, waterLevel } = terrain.config;

    const instancedDecoKeys = ['rock', 'rockGroup'];
    const singleDecoKeys = ['logs', 'barrel', 'crate'];

    const instPositions = {};
    for (const key of instancedDecoKeys) instPositions[key] = [];

    for (let i = 0; i < 250; i++) {
      const x = (rng() - 0.5) * size * 0.85;
      const z = (rng() - 0.5) * size * 0.85;
      const h = terrain.getHeightAt(x, z);
      const nh = h / maxHeight;
      if (nh < waterLevel + 0.04 || nh > 0.60) continue;
      if (terrain.getSlopeAt(x, z) > 10) continue;

      const allKeys = [...instancedDecoKeys, ...singleDecoKeys];
      const key = allKeys[Math.floor(rng() * allKeys.length)];
      const scale = 4 + rng() * 8;
      const rotY = rng() * Math.PI * 2;

      if (instancedDecoKeys.includes(key)) {
        instPositions[key].push({ x, z, height: h, scale, rotY });
      } else {
        const model = this.assets.get(key);
        if (!model) continue;
        model.scale.setScalar(scale);
        model.position.set(x, h, z);
        model.rotation.y = rotY;
        this.scene.add(model);
        this.decorations.push(model);
      }
    }

    this._createInstancedDecorations(instPositions);
    this._placeBorderRocks(rng);
  }

  _createInstancedDecorations(posMap) {
    const dummy = new THREE.Object3D();
    for (const [key, positions] of Object.entries(posMap)) {
      if (positions.length === 0) continue;
      const original = this.assets.getOriginal(key);
      if (!original) continue;

      original.traverse(child => {
        if (!child.isMesh) return;
        const inst = new THREE.InstancedMesh(child.geometry, child.material.clone(), positions.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.name = `deco_${key}`;
        for (let i = 0; i < positions.length; i++) {
          const p = positions[i];
          dummy.position.set(p.x, p.height, p.z);
          dummy.scale.setScalar(p.scale);
          dummy.rotation.set(0, p.rotY, 0);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        this.scene.add(inst);
        this.decorations.push(inst);
      });
    }
  }

  _placeBorderRocks(rng) {
    const terrain = this.terrain;
    const { maxHeight } = terrain.config;
    const keys = ['mountainSingle', 'mountainLarge', 'mountainGroup1'];
    const posMap = {};
    for (const key of keys) posMap[key] = [];

    for (let i = 0; i < 40; i++) {
      const angle = rng() * Math.PI * 2;
      const radius = 600 + rng() * 150;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const h = terrain.getHeightAt(x, z);
      const nh = h / maxHeight;
      if (nh < 0.50) continue;

      const key = keys[Math.floor(rng() * keys.length)];
      const scale = 8 + rng() * 14;
      const rotY = rng() * Math.PI * 2;
      posMap[key].push({ x, z, height: h, scale, rotY });
    }

    this._createInstancedDecorations(posMap);
  }

  _makeSelectable(obj) {
    obj.traverse(child => {
      if (child.isMesh) {
        child.userData = { ...obj.userData };
      }
    });
  }

  getSelectables() {
    return this.selectables;
  }

  getAllSelectableMeshes() {
    const meshes = [];
    for (const obj of this.selectables) {
      if (obj.isMesh) {
        meshes.push(obj);
      } else {
        obj.traverse(child => {
          if (child.isMesh) meshes.push(child);
        });
      }
    }
    return meshes;
  }

  dispose() {
    const disposeObj = (obj) => {
      if (obj.isInstancedMesh) {
        obj.geometry.dispose();
        obj.material.dispose();
        return;
      }
      obj.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
          else child.material.dispose();
        }
      });
    };

    for (const t of this.treeObjects) disposeObj(t);
    for (const b of this.buildings) disposeObj(b);
    for (const d of this.decorations) disposeObj(d);
  }
}
