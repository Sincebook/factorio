import * as THREE from 'three';

const MINERAL_TYPES = {
  coal: {
    label: '煤矿',
    modelKeys: ['rock1', 'rock2', 'rock3'],
    count: 30,
    patchSize: [3, 6],
    heightRange: [0.24, 0.45],
    icon: '⬛',
    nodeScale: [3, 5],
  },
  iron: {
    label: '铁矿',
    modelKeys: ['rock1', 'rock2', 'rock3'],
    count: 25,
    patchSize: [3, 5],
    heightRange: [0.30, 0.55],
    icon: '🔩',
    nodeScale: [3, 5],
  },
  copper: {
    label: '铜矿',
    modelKeys: ['rock1', 'rock2'],
    count: 20,
    patchSize: [2, 5],
    heightRange: [0.26, 0.50],
    icon: '🟠',
    nodeScale: [3, 5],
  },
  gold: {
    label: '金矿',
    modelKeys: ['gold1', 'gold2', 'gold3'],
    count: 12,
    patchSize: [2, 4],
    heightRange: [0.50, 0.80],
    icon: '🟡',
    nodeScale: [4, 7],
  },
};

function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export default class MineralManager {
  constructor(terrain, scene, assets) {
    this.terrain = terrain;
    this.scene = scene;
    this.assets = assets;
    this.deposits = [];
    this.instancedMeshes = [];
    this.selectables = [];
    this.markers = [];
    this.colliders = []; // { x, z, r, kind, refName }

    this._generate();
  }

  _generate() {
    const terrain = this.terrain;
    const { size, maxHeight } = terrain.config;
    const rng = seededRandom(314);
    const occupiedCells = new Set();
    const cellSize = 50;

    const allNodesByModel = {};
    const dummy = new THREE.Object3D();

    for (const [typeKey, typeDef] of Object.entries(MINERAL_TYPES)) {
      const patches = this._samplePatchPositions(
        typeDef, rng, size, maxHeight, occupiedCells, cellSize
      );

      for (const patch of patches) {
        const nodeCount = typeDef.patchSize[0] +
          Math.floor(rng() * (typeDef.patchSize[1] - typeDef.patchSize[0]));

        for (let n = 0; n < nodeCount; n++) {
          const angle = rng() * Math.PI * 2;
          const dist = 2 + rng() * 6;
          const nx = patch.x + Math.cos(angle) * dist;
          const nz = patch.z + Math.sin(angle) * dist;
          const ny = terrain.getHeightAt(nx, nz);

          const key = typeDef.modelKeys[Math.floor(rng() * typeDef.modelKeys.length)];
          const scale = typeDef.nodeScale[0] + rng() * (typeDef.nodeScale[1] - typeDef.nodeScale[0]);
          const rotY = rng() * Math.PI * 2;

          if (!allNodesByModel[key]) allNodesByModel[key] = [];
          allNodesByModel[key].push({ x: nx, y: ny, z: nz, scale, rotY });
        }

        const marker = this._createPatchMarker(typeKey, typeDef, patch, terrain);
        this.scene.add(marker);
        this.selectables.push(marker);
        this.markers.push(marker);

        this.deposits.push({
          type: typeKey,
          label: typeDef.label,
          position: { x: patch.x, z: patch.z },
          amount: 500 + Math.floor(rng() * 1500),
          group: marker,
        });
      }
    }

    for (const [key, nodes] of Object.entries(allNodesByModel)) {
      const original = this.assets.getOriginal(key);
      if (!original) continue;

      original.traverse(child => {
        if (!child.isMesh) return;
        const inst = new THREE.InstancedMesh(child.geometry, child.material.clone(), nodes.length);
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.name = `mineral_${key}`;

        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          dummy.position.set(n.x, n.y, n.z);
          dummy.scale.setScalar(n.scale);
          dummy.rotation.set(0, n.rotY, 0);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        this.scene.add(inst);
        this.instancedMeshes.push(inst);
      });
    }
  }

  _buildColliders() {
    // use marker position + fixed radius (good enough)
    this.colliders = this.markers.map((m) => ({
      x: m.position.x,
      z: m.position.z,
      r: 14,
      kind: 'mineral',
      refName: m.name || 'mineral',
    }));
  }

  _samplePatchPositions(typeDef, rng, size, maxHeight, occupiedCells, cellSize) {
    const terrain = this.terrain;
    const patches = [];
    let attempts = 0;

    while (patches.length < typeDef.count && attempts < typeDef.count * 20) {
      attempts++;
      const x = (rng() - 0.5) * size * 0.85;
      const z = (rng() - 0.5) * size * 0.85;

      const cellKey = `${Math.round(x / cellSize)},${Math.round(z / cellSize)}`;
      if (occupiedCells.has(cellKey)) continue;

      const h = terrain.getHeightAt(x, z) / maxHeight;
      if (h < typeDef.heightRange[0] || h > typeDef.heightRange[1]) continue;
      if (terrain.getSlopeAt(x, z) > 8) continue;

      occupiedCells.add(cellKey);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          occupiedCells.add(
            `${Math.round(x / cellSize) + dx},${Math.round(z / cellSize) + dz}`
          );
        }
      }
      patches.push({ x, z });
    }
    return patches;
  }

  _createPatchMarker(typeKey, typeDef, patch, terrain) {
    const geo = new THREE.BoxGeometry(10, 8, 10);
    geo.translate(0, 4, 0);
    const mat = new THREE.MeshBasicMaterial({ visible: false });
    const mesh = new THREE.Mesh(geo, mat);

    const y = terrain.getHeightAt(patch.x, patch.z);
    mesh.position.set(patch.x, y, patch.z);
    mesh.name = typeDef.label;
    mesh.userData = {
      type: 'mineral',
      mineralType: typeKey,
      label: typeDef.label,
      icon: typeDef.icon,
      selectable: true,
    };
    return mesh;
  }

  getSelectables() {
    return this.selectables;
  }

  getAllSelectableMeshes() {
    return this.selectables;
  }

  getColliders() {
    if (!this.colliders || this.colliders.length === 0) this._buildColliders();
    return this.colliders;
  }

  dispose() {
    for (const inst of this.instancedMeshes) {
      inst.geometry.dispose();
      inst.material.dispose();
    }
    for (const m of this.markers) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
