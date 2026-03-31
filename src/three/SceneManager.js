import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import Terrain from './Terrain';
import Water from './Water';
import AssetLoader from './AssetLoader';
import EntityManager from './EntityManager';
import MineralManager from './MineralManager';
import InputController from './InputController';
import PlayerController from './PlayerController';

const MAP_SIZE = 2000;
const MAX_HEIGHT = 160;
const WATER_LEVEL = 0.20;

export default class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.timer = new THREE.Timer();
    this.frameCount = 0;
    this.fpsTime = 0;
    this.currentFps = 0;
    this.onStatsUpdate = null;
    this.assetsReady = false;

    this._initRenderer();
    this._initScene();
    this._initCamera();
    this._initControls();
    this._initLights();
    this._initFog();
    this._initTerrain();
    this._initInput();
    this._initHelpers();

    this._loadAssets();

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  async _loadAssets() {
    this.assetLoader = new AssetLoader();
    await this.assetLoader.loadAll((loaded, total) => {
      if (this.onStatsUpdate) {
        this.onStatsUpdate({ loadingAssets: `${loaded}/${total}` });
      }
    });
    this.assetsReady = true;
    this._initEntities();
    this._initMinerals();
    await this._initPlayer();
  }

  async _initPlayer() {
    this.player = new PlayerController(
      this.terrain, this.scene, this.camera, this.controls
    );
    await this.player.load(this.assetLoader);
    this.player.setCollidersProvider(() => ([
      ...(this.entities ? this.entities.getColliders() : []),
      ...(this.minerals ? this.minerals.getColliders() : []),
    ]));
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x1a1a2e);
  }

  _initScene() {
    this.scene = new THREE.Scene();
  }

  _initCamera() {
    const aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera = new THREE.PerspectiveCamera(45, aspect, 1, 6000);
    this.camera.position.set(200, 500, 350);
    this.camera.lookAt(0, 30, 0);
  }

  _initControls() {
    this.controls = new MapControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 60;
    this.controls.maxDistance = 1800;
    this.controls.minPolarAngle = Math.PI * 0.1;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.panSpeed = 2.0;
    this.controls.screenSpacePanning = false;
    this.controls.rotateSpeed = 0.5;
    this.controls.maxTargetRadius = MAP_SIZE * 0.5;
  }

  _initLights() {
    this.ambientLight = new THREE.AmbientLight(0x6688cc, 0.4);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x556b2f, 0.3);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffeedd, 1.8);
    this.sunLight.position.set(400, 500, 200);
    this.sunLight.target.position.set(0, 0, 0);
    this.sunLight.castShadow = true;

    this.sunLight.shadow.mapSize.width = 4096;
    this.sunLight.shadow.mapSize.height = 4096;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 1500;
    const shadowExtent = 600;
    this.sunLight.shadow.camera.left = -shadowExtent;
    this.sunLight.shadow.camera.right = shadowExtent;
    this.sunLight.shadow.camera.top = shadowExtent;
    this.sunLight.shadow.camera.bottom = -shadowExtent;
    this.sunLight.shadow.bias = -0.001;

    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  _initFog() {
    this.scene.fog = new THREE.FogExp2(0x1a1a2e, 0.0004);
  }

  _initTerrain() {
    this.terrain = new Terrain({
      size: MAP_SIZE,
      segments: 400,
      collisionSegments: 80,
      maxHeight: MAX_HEIGHT,
      waterLevel: WATER_LEVEL,
    });
    this.terrain.addTo(this.scene);

    this.water = new Water(MAP_SIZE, WATER_LEVEL * MAX_HEIGHT);
    this.water.addTo(this.scene);
  }

  _initEntities() {
    if (!this.assetsReady) return;
    this.entities = new EntityManager(this.terrain, this.scene, this.assetLoader);
  }

  _initMinerals() {
    if (!this.assetsReady) return;
    this.minerals = new MineralManager(this.terrain, this.scene, this.assetLoader);
  }

  _initInput() {
    this.input = new InputController(this);
  }

  _initHelpers() {
    const grid = new THREE.GridHelper(MAP_SIZE, 100, 0x2a4a2a, 0x1a3a1a);
    grid.position.y = 0.1;
    grid.material.transparent = true;
    grid.material.opacity = 0.2;
    this.scene.add(grid);
  }

  _onResize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  update() {
    this.timer.update();
    const delta = this.timer.getDelta();
    this.controls.update();

    if (this.water)  this.water.update(delta);
    if (this.player) this.player.update(delta);
    if (this.input)  this.input.update();

    this.frameCount++;
    this.fpsTime += delta;
    if (this.fpsTime >= 0.5) {
      this.currentFps = Math.round(this.frameCount / this.fpsTime);
      this.frameCount = 0;
      this.fpsTime = 0;

      if (this.onStatsUpdate) {
        const info = this.renderer.info;
        this.onStatsUpdate({
          fps: this.currentFps,
          triangles: info.render.triangles,
          drawCalls: info.render.calls,
          cameraY: this.camera.position.y,
        });
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.controls.dispose();

    if (this.terrain) this.terrain.dispose();
    if (this.water)   this.water.dispose();
    if (this.player)  this.player.dispose();
    if (this.entities) this.entities.dispose();
    if (this.minerals) this.minerals.dispose();
    if (this.input)   this.input.dispose();

    this.renderer.dispose();

    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}
