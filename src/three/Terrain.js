import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';

// ═══════════════════════════════════════════════════════════
//  Math & SDF helpers
// ═══════════════════════════════════════════════════════════

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo = 0, hi = 1) { return Math.max(lo, Math.min(hi, v)); }
function lerpColor(a, b, t) {
  return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t };
}

function dist2D(x, z, cx, cz) {
  const dx = x - cx, dz = z - cz;
  return Math.sqrt(dx * dx + dz * dz);
}

function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  if (len2 < 1e-6) return dist2D(px, pz, ax, az);
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / len2);
  return dist2D(px, pz, ax + t * dx, az + t * dz);
}

function projT(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
  if (len2 < 1e-6) return 0;
  return clamp(((px - ax) * dx + (pz - az) * dz) / len2);
}

function fbm(noise2D, x, z, octaves, pers, lac, scale) {
  let val = 0, amp = 1, freq = scale, maxA = 0;
  for (let o = 0; o < octaves; o++) {
    val += amp * noise2D(x * freq, z * freq);
    maxA += amp;
    amp *= pers;
    freq *= lac;
  }
  return val / maxA;
}

// ═══════════════════════════════════════════════════════════
//  Lost Temple map layout constants
// ═══════════════════════════════════════════════════════════

const GROUND   = 0.30;
const BASE_H   = 0.46;
const CENTER_H = 0.58;
const EXP_H    = 0.35;
const MOAT_H   = 0.04;
const BORDER_H = 0.75;

const TEMPLE = { x: 0, z: 0, r: 160 };

const BASES = [
  { x: -500, z: -500, r: 140 },
  { x:  500, z: -500, r: 140 },
  { x:  500, z:  500, r: 140 },
  { x: -500, z:  500, r: 140 },
];

const EXPANSIONS = [
  { x:    0, z: -420, r: 70 },
  { x:  420, z:    0, r: 70 },
  { x:    0, z:  420, r: 70 },
  { x: -420, z:    0, r: 70 },
];

const MOAT_R  = 250;
const MOAT_HW = 45;

// Base exit ramps: A = plateau side, B = ground side
const BASE_RAMPS = [
  // NW
  { ax: -365, az: -500, bx: -290, bz: -500, w: 50, hA: BASE_H, hB: GROUND },
  { ax: -500, az: -365, bx: -500, bz: -290, w: 50, hA: BASE_H, hB: GROUND },
  // NE
  { ax: 365, az: -500, bx: 290, bz: -500, w: 50, hA: BASE_H, hB: GROUND },
  { ax: 500, az: -365, bx: 500, bz: -290, w: 50, hA: BASE_H, hB: GROUND },
  // SE
  { ax: 365, az: 500, bx: 290, bz: 500, w: 50, hA: BASE_H, hB: GROUND },
  { ax: 500, az: 365, bx: 500, bz: 290, w: 50, hA: BASE_H, hB: GROUND },
  // SW
  { ax: -365, az: 500, bx: -290, bz: 500, w: 50, hA: BASE_H, hB: GROUND },
  { ax: -500, az: 365, bx: -500, bz: 290, w: 50, hA: BASE_H, hB: GROUND },
];

// Center access ramps: bridge over moat + ramp to temple
// A = outside moat (ground), B = temple island edge
const CENTER_BRIDGES = [
  { ax: 0, az: -310, bx: 0, bz: -125, w: 52 },
  { ax: 310, az: 0, bx: 125, bz: 0, w: 52 },
  { ax: 0, az: 310, bx: 0, bz: 125, w: 52 },
  { ax: -310, az: 0, bx: -125, bz: 0, w: 52 },
];

// ═══════════════════════════════════════════════════════════
//  Biome coloring (WC3 Lordaeron Summer palette)
// ═══════════════════════════════════════════════════════════

const BIOME = {
  deepWater:  { r: 0.02, g: 0.05, b: 0.18 },
  water:      { r: 0.05, g: 0.14, b: 0.35 },
  wetSand:    { r: 0.45, g: 0.40, b: 0.28 },
  sand:       { r: 0.62, g: 0.56, b: 0.38 },
  grassBright:{ r: 0.32, g: 0.58, b: 0.16 },
  grass:      { r: 0.20, g: 0.46, b: 0.10 },
  grassDark:  { r: 0.12, g: 0.34, b: 0.06 },
  forest:     { r: 0.08, g: 0.24, b: 0.04 },
  rockLight:  { r: 0.54, g: 0.52, b: 0.48 },
  rock:       { r: 0.42, g: 0.40, b: 0.36 },
  rockDark:   { r: 0.30, g: 0.28, b: 0.25 },
  snow:       { r: 0.88, g: 0.90, b: 0.94 },
  dirt:       { r: 0.42, g: 0.34, b: 0.22 },
  dirtDark:   { r: 0.30, g: 0.24, b: 0.14 },
};

function getTerrainColor(h, ny, cn, riverDist) {
  const steep = clamp(ny);

  if (h < 0.08) return BIOME.deepWater;
  if (h < 0.16) return lerpColor(BIOME.deepWater, BIOME.water, (h - 0.08) / 0.08);
  if (h < 0.20) return lerpColor(BIOME.water, BIOME.wetSand, (h - 0.16) / 0.04);

  // Cliff faces → rock
  if (steep < 0.55) {
    const t = smoothstep(0.30, 0.55, steep);
    return lerpColor(BIOME.rockDark, BIOME.rock, t);
  }
  if (steep < 0.72) {
    const t = smoothstep(0.55, 0.72, steep);
    const flat = h > 0.60 ? BIOME.grassDark : BIOME.dirt;
    return lerpColor(BIOME.rockLight, flat, t);
  }

  // Shore
  if (h < 0.25) return lerpColor(BIOME.wetSand, BIOME.sand, (h - 0.20) / 0.05);
  if (h < 0.28) return lerpColor(BIOME.sand, BIOME.grassBright, (h - 0.25 + cn * 0.02) / 0.03);

  // River bank coloring — wet sand → sand → dirt → grass
  if (riverDist < 90 && h < 0.38) {
    const outerColor = _groundColor(h, cn);
    if (riverDist < 20) {
      return lerpColor(BIOME.wetSand, BIOME.sand, smoothstep(0, 20, riverDist));
    }
    if (riverDist < 45) {
      const inner = lerpColor(BIOME.sand, BIOME.dirt, smoothstep(20, 45, riverDist));
      return inner;
    }
    const blend = smoothstep(45, 90, riverDist);
    return lerpColor(BIOME.dirt, outerColor, blend);
  }

  return _groundColor(h, cn);
}

function _groundColor(h, cn) {
  // Ground corridors
  if (h < 0.36) {
    const t = clamp((h - 0.28 + cn * 0.04) / 0.08);
    return lerpColor(BIOME.grass, BIOME.grassDark, t);
  }

  // Ramp / transition zone
  if (h < 0.42) return lerpColor(BIOME.grassDark, BIOME.dirt, clamp((h - 0.36 + cn * 0.03) / 0.06));

  // Elevated plateaus — bright, well-kept grass (base areas)
  if (h < 0.52) {
    const t = clamp((h - 0.42 + cn * 0.04) / 0.10);
    return lerpColor(BIOME.grassBright, BIOME.grass, t);
  }

  // Center temple — special bright grass
  if (h < 0.62) {
    const t = clamp((h - 0.52 + cn * 0.03) / 0.10);
    return lerpColor(BIOME.grass, BIOME.grassBright, t);
  }

  // Border mountains
  if (h < 0.72) return lerpColor(BIOME.forest, BIOME.rock, clamp((h - 0.62 + cn * 0.02) / 0.10));
  if (h < 0.85) return lerpColor(BIOME.rock, BIOME.rockDark, clamp((h - 0.72) / 0.13));
  return lerpColor(BIOME.rockDark, BIOME.snow, clamp((h - 0.85 + cn * 0.02) / 0.12));
}

// ═══════════════════════════════════════════════════════════
//  River system — natural meander paths + brute-force dist
// ═══════════════════════════════════════════════════════════

const RIVER_BASE_WIDTH = 42;
const RIVER_BANK       = 32;
const RIVER_DEPTH      = 0.03;

function _buildRiverCurves() {
  const r1 = [
    new THREE.Vector3(-720, 0, -180),
    new THREE.Vector3(-580, 0, -210),
    new THREE.Vector3(-440, 0, -280),
    new THREE.Vector3(-320, 0, -340),
    new THREE.Vector3(-180, 0, -370),
    new THREE.Vector3( -40, 0, -380),
    new THREE.Vector3( 100, 0, -350),
    new THREE.Vector3( 220, 0, -290),
    new THREE.Vector3( 310, 0, -200),
    new THREE.Vector3( 370, 0,  -80),
    new THREE.Vector3( 390, 0,   60),
    new THREE.Vector3( 380, 0,  170),
    new THREE.Vector3( 330, 0,  280),
    new THREE.Vector3( 240, 0,  360),
    new THREE.Vector3( 120, 0,  410),
    new THREE.Vector3(  -30, 0, 440),
    new THREE.Vector3(-160, 0,  480),
    new THREE.Vector3(-240, 0,  560),
    new THREE.Vector3(-260, 0,  660),
    new THREE.Vector3(-250, 0,  740),
  ];

  const r2 = [
    new THREE.Vector3( 300, 0, -720),
    new THREE.Vector3( 260, 0, -580),
    new THREE.Vector3( 200, 0, -460),
    new THREE.Vector3( 120, 0, -380),
    new THREE.Vector3(  20, 0, -330),
    new THREE.Vector3(-110, 0, -310),
    new THREE.Vector3(-250, 0, -340),
    new THREE.Vector3(-380, 0, -360),
    new THREE.Vector3(-500, 0, -330),
    new THREE.Vector3(-600, 0, -260),
    new THREE.Vector3(-700, 0, -200),
  ];

  const c1 = new THREE.CatmullRomCurve3(r1, false, 'catmullrom', 0.5);
  const c2 = new THREE.CatmullRomCurve3(r2, false, 'catmullrom', 0.5);

  const s1 = c1.getSpacedPoints(100);
  const s2 = c2.getSpacedPoints(60);

  return [
    s1.map(p => ({ x: p.x, z: p.z })),
    s2.map(p => ({ x: p.x, z: p.z })),
  ];
}

// ═══════════════════════════════════════════════════════════
//  Terrain class
// ═══════════════════════════════════════════════════════════

const DEFAULT_CONFIG = {
  size: 2000,
  segments: 400,
  collisionSegments: 80,
  maxHeight: 160,
  waterLevel: 0.20,
  seed: 42,
};

export default class Terrain {
  constructor(config = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.mesh = null;
    this.collisionMesh = null;
    this.heightData = null;
    this.regionData = null;
    this.minHeight = Infinity;
    this.maxHeightVal = -Infinity;

    const s = this.config.seed;
    this.n0 = createNoise2D(() => s / 1000);
    this.n1 = createNoise2D(() => (s + 31) / 1000);
    this.n2 = createNoise2D(() => (s + 97) / 1000);

    this.riverPaths = _buildRiverCurves();
    this.riverBboxes = this.riverPaths.map(path => {
      let x0 = 1e6, x1 = -1e6, z0 = 1e6, z1 = -1e6;
      for (const p of path) {
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
        if (p.z < z0) z0 = p.z; if (p.z > z1) z1 = p.z;
      }
      return { x0, x1, z0, z1 };
    });

    this._generate();
    this._generateCollisionMesh();
  }

  // ─── Edge falloff (map border → water) ─────────────────
  _edgeFalloff(x, z) {
    const s = this.config.size * 0.49;
    const d = Math.max(Math.abs(x), Math.abs(z)) / s;
    return clamp(1 - smoothstep(0.90, 1.0, d));
  }

  // ─── Cliff: sharp plateau transition ───────────────────
  _cliff(dist, radius, wobble) {
    const r = radius + wobble;
    return smoothstep(r + 6, r - 6, dist);
  }

  // ─── Plateau evaluation ────────────────────────────────
  _evalPlateau(x, z, def, plateauH) {
    const d = dist2D(x, z, def.x, def.z);
    if (d > def.r + 40) return 0;
    const wobble = this.n1(x * 0.012 + def.x * 0.1, z * 0.012 + def.z * 0.1) * 14;
    const t = this._cliff(d, def.r, wobble);
    return lerp(GROUND, plateauH, t);
  }

  // ─── Ramp evaluation (base exits) ──────────────────────
  _evalRamp(x, z, ramp) {
    const d = distToSeg(x, z, ramp.ax, ramp.az, ramp.bx, ramp.bz);
    if (d > ramp.w) return -1;
    const t = projT(x, z, ramp.ax, ramp.az, ramp.bx, ramp.bz);
    const rampH = lerp(ramp.hA, ramp.hB, t);
    const edge = smoothstep(ramp.w, ramp.w * 0.45, d);
    return lerp(GROUND * 0.95, rampH, edge);
  }

  // ─── Center bridge + ramp ──────────────────────────────
  _evalCenterBridge(x, z, bridge) {
    const d = distToSeg(x, z, bridge.ax, bridge.az, bridge.bx, bridge.bz);
    if (d > bridge.w) return -1;
    const t = projT(x, z, bridge.ax, bridge.az, bridge.bx, bridge.bz);
    // Flat bridge for first 55%, then ramp up in last 45%
    const rampT = smoothstep(0.55, 1.0, t);
    const h = lerp(GROUND, CENTER_H, rampT);
    const edge = smoothstep(bridge.w, bridge.w * 0.4, d);
    return lerp(GROUND * 0.9, h, edge);
  }

  // ─── Is point on a center bridge? ──────────────────────
  _isOnBridge(x, z) {
    for (const b of CENTER_BRIDGES) {
      if (distToSeg(x, z, b.ax, b.az, b.bx, b.bz) < b.w + 8) return true;
    }
    return false;
  }

  // ─── Moat carving ──────────────────────────────────────
  _evalMoat(x, z, h) {
    const d = dist2D(x, z, 0, 0);
    const ringDist = Math.abs(d - MOAT_R);
    if (ringDist > MOAT_HW + 12) return h;
    if (this._isOnBridge(x, z)) return h;

    const wobble = this.n1(x * 0.02, z * 0.02) * 5;
    const moatT = smoothstep(MOAT_HW + 8 + wobble, MOAT_HW - 10, ringDist);
    return lerp(h, MOAT_H, moatT);
  }

  // ─── Border mountain wall ──────────────────────────────
  _evalBorder(x, z) {
    const s = this.config.size;
    const dx = Math.abs(x), dz = Math.abs(z);
    const maxD = Math.max(dx, dz);
    const borderStart = s * 0.35;
    const borderEnd   = s * 0.44;
    if (maxD < borderStart) return 0;

    let t = smoothstep(borderStart, borderEnd, maxD);
    // Noise variation for interesting mountain silhouette
    const n = this.n0(x * 0.004, z * 0.004) * 0.3
            + this.n0(x * 0.012, z * 0.012) * 0.15;
    const h = BORDER_H + n;
    return h * t;
  }

  // ─── Surface detail noise ──────────────────────────────
  _surfaceNoise(x, z) {
    return fbm(this.n2, x, z, 3, 0.5, 2.2, 0.006) * 0.008
         + fbm(this.n2, x, z, 2, 0.5, 2.5, 0.02) * 0.003;
  }

  // ─── River: bbox-accelerated distance to polylines ─────
  _distToRiver(x, z) {
    const M = RIVER_BASE_WIDTH + RIVER_BANK + 20;
    let minDist = 1e6;
    for (let p = 0; p < this.riverPaths.length; p++) {
      const bb = this.riverBboxes[p];
      if (x < bb.x0 - M || x > bb.x1 + M || z < bb.z0 - M || z > bb.z1 + M) continue;
      const path = this.riverPaths[p];
      for (let i = 0; i < path.length - 1; i++) {
        const d = distToSeg(x, z, path[i].x, path[i].z, path[i + 1].x, path[i + 1].z);
        if (d < minDist) minDist = d;
      }
    }
    return minDist;
  }

  // ─── River carving (only on ground-level terrain) ──────
  _evalRiver(x, z, h) {
    if (h > GROUND + 0.05) return h;

    const d = this._distToRiver(x, z);
    const wn1 = this.n1(x * 0.006, z * 0.006) * 10;
    const wn2 = this.n0(x * 0.015, z * 0.015) * 5;
    const effectiveWidth = RIVER_BASE_WIDTH + wn1 + wn2;
    const totalWidth = effectiveWidth + RIVER_BANK;
    if (d > totalWidth) return h;

    if (d < effectiveWidth) {
      const centerT = d / effectiveWidth;
      const depthMod = this.n2(x * 0.012, z * 0.012) * 0.02;
      const depthProfile = 0.5 + 0.5 * Math.cos(centerT * Math.PI);
      const deepest = RIVER_DEPTH + depthMod;
      const riverH = lerp(GROUND * 0.50, deepest, depthProfile);
      return Math.min(h, riverH);
    }

    const bankT = (d - effectiveWidth) / RIVER_BANK;
    const bankFade = smoothstep(0, 1, bankT);
    const bankEdge = lerp(GROUND * 0.50, RIVER_DEPTH, 0.15);
    return lerp(bankEdge, h, bankFade);
  }

  // ─── Main height sampler ───────────────────────────────
  _sampleHeight(x, z) {
    const edge = this._edgeFalloff(x, z);
    if (edge < 0.001) return 0;

    // Start with flat ground
    let h = GROUND;

    // Border mountains
    const border = this._evalBorder(x, z);
    if (border > h) h = border;

    // Center temple plateau
    const center = this._evalPlateau(x, z, TEMPLE, CENTER_H);
    if (center > h) h = center;

    // Base plateaus
    for (const b of BASES) {
      const bp = this._evalPlateau(x, z, b, BASE_H);
      if (bp > h) h = bp;
    }

    // Expansion mini-plateaus
    for (const e of EXPANSIONS) {
      const ep = this._evalPlateau(x, z, e, EXP_H);
      if (ep > h) h = ep;
    }

    // Base exit ramps
    for (const r of BASE_RAMPS) {
      const rh = this._evalRamp(x, z, r);
      if (rh > h) h = rh;
    }

    // Center bridges + ramps
    for (const b of CENTER_BRIDGES) {
      const bh = this._evalCenterBridge(x, z, b);
      if (bh > h) h = bh;
    }

    // Carve water moat (subtractive)
    h = this._evalMoat(x, z, h);

    // Carve rivers (subtractive, only on ground level)
    h = this._evalRiver(x, z, h);

    // Surface detail
    h += this._surfaceNoise(x, z);

    h *= edge;
    return clamp(h);
  }

  // ─── Generate visual mesh ──────────────────────────────
  _generate() {
    const { size, segments, maxHeight } = this.config;
    const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position;
    const vertexCount = positions.count;
    this.heightData = new Float32Array(vertexCount);
    this.regionData = new Float32Array(vertexCount);

    for (let i = 0; i < vertexCount; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const normalized = this._sampleHeight(x, z);
      positions.setY(i, normalized * maxHeight);
      this.heightData[i] = normalized;
      this.regionData[i] = normalized;
      const ht = normalized * maxHeight;
      if (ht < this.minHeight) this.minHeight = ht;
      if (ht > this.maxHeightVal) this.maxHeightVal = ht;
    }

    positions.needsUpdate = true;
    geometry.computeVertexNormals();

    // Vertex colors
    const colors = new Float32Array(vertexCount * 3);
    const normals = geometry.attributes.normal;

    for (let i = 0; i < vertexCount; i++) {
      const h = this.heightData[i];
      const ny = normals.getY(i);
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const cn = this.n2(x * 0.007, z * 0.007);
      const rd = h < 0.40 ? this._distToRiver(x, z) : 1e6;

      const biome = getTerrainColor(h, ny, cn, rd);
      const slopeFactor = 0.55 + 0.45 * clamp(ny);
      const variation = 0.95 + cn * 0.05 + Math.random() * 0.04;

      colors[i * 3]     = biome.r * slopeFactor * variation;
      colors[i * 3 + 1] = biome.g * slopeFactor * variation;
      colors[i * 3 + 2] = biome.b * slopeFactor * variation;
    }

    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.FrontSide,
      flatShading: false,
    }));
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.mesh.name = 'terrain';
  }

  // ─── Low-res collision mesh ────────────────────────────
  _generateCollisionMesh() {
    const { size, collisionSegments, maxHeight } = this.config;
    const geometry = new THREE.PlaneGeometry(size, size, collisionSegments, collisionSegments);
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      positions.setY(i, this._sampleHeight(x, z) * maxHeight);
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();

    this.collisionMesh = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.collisionMesh.name = 'terrainCollision';
  }

  // ─── Public API ────────────────────────────────────────

  getHeightAt(x, z) {
    const { size, segments } = this.config;
    const half = size / 2;
    const gx = ((x + half) / size) * segments;
    const gz = ((z + half) / size) * segments;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    if (ix < 0 || ix >= segments || iz < 0 || iz >= segments) return 0;
    const fx = gx - ix, fz = gz - iz;
    const stride = segments + 1;
    const pos = this.mesh.geometry.attributes.position;
    const h00 = pos.getY(iz * stride + ix);
    const h10 = pos.getY(iz * stride + Math.min(ix + 1, segments));
    const h01 = pos.getY(Math.min(iz + 1, segments) * stride + ix);
    const h11 = pos.getY(Math.min(iz + 1, segments) * stride + Math.min(ix + 1, segments));
    return lerp(lerp(h00, h10, fx), lerp(h01, h11, fx), fz);
  }

  getNormalizedHeightAt(x, z) { return this._sampleHeight(x, z); }
  getRegionAt(x, z) { return this._sampleHeight(x, z); }

  isAboveWater(x, z) {
    return this.getHeightAt(x, z) > this.config.waterLevel * this.config.maxHeight;
  }

  getSlopeAt(x, z) {
    const d = 4;
    const h = this.getHeightAt(x, z);
    return Math.sqrt(
      (this.getHeightAt(x + d, z) - h) ** 2 +
      (this.getHeightAt(x, z + d) - h) ** 2
    );
  }

  addTo(scene) {
    scene.add(this.mesh);
    scene.add(this.collisionMesh);
  }

  dispose() {
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
    if (this.collisionMesh) { this.collisionMesh.geometry.dispose(); this.collisionMesh.material.dispose(); }
  }
}
