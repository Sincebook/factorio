import * as THREE from 'three';

const GRID_SIZE = 20;
const CURSOR_COLOR = 0x00ff88;
const SELECT_COLOR = 0xffaa00;

export default class InputController {
  constructor(sceneManager) {
    this.sm = sceneManager;
    this.camera = sceneManager.camera;
    this.scene = sceneManager.scene;
    this.canvas = sceneManager.canvas;
    this.terrain = sceneManager.terrain;

    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = true;
    this.mouse = new THREE.Vector2(-9999, -9999);
    this.mouseDirty = false;

    this.selectedObject = null;
    this.selectionBox = null;
    this.onSelectionChange = null;

    this._createCursor();
    this._createSelectionBox();

    this._onMouseMove = this._onMouseMove.bind(this);
    this._onClick = this._onClick.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);

    this.canvas.addEventListener('mousemove', this._onMouseMove);
    this.canvas.addEventListener('click', this._onClick);
    window.addEventListener('keydown', this._onKeyDown);
  }

  _createCursor() {
    const half = GRID_SIZE / 2;
    const points = [
      new THREE.Vector3(-half, 0, -half),
      new THREE.Vector3(half, 0, -half),
      new THREE.Vector3(half, 0, half),
      new THREE.Vector3(-half, 0, half),
      new THREE.Vector3(-half, 0, -half),
    ];

    const geo = new THREE.BufferGeometry().setFromPoints(points);
    this.cursorLine = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({
      color: CURSOR_COLOR, linewidth: 2, transparent: true, opacity: 0.8, depthTest: false,
    }));
    this.cursorLine.renderOrder = 999;

    const fillGeo = new THREE.PlaneGeometry(GRID_SIZE, GRID_SIZE);
    fillGeo.rotateX(-Math.PI / 2);
    this.cursorFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({
      color: CURSOR_COLOR, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthTest: false,
    }));
    this.cursorFill.renderOrder = 998;

    this.cursorGroup = new THREE.Group();
    this.cursorGroup.add(this.cursorLine);
    this.cursorGroup.add(this.cursorFill);
    this._addCornerAccents(this.cursorGroup, half);
    this.cursorGroup.visible = false;
    this.scene.add(this.cursorGroup);
  }

  _addCornerAccents(group, half) {
    const len = GRID_SIZE * 0.25;
    const mat = new THREE.LineBasicMaterial({
      color: CURSOR_COLOR, linewidth: 2, transparent: true, opacity: 1.0, depthTest: false,
    });
    const corners = [
      { x: -half, z: -half, dx: [1, 0], dz: [0, 1] },
      { x: half, z: -half, dx: [-1, 0], dz: [0, 1] },
      { x: half, z: half, dx: [-1, 0], dz: [0, -1] },
      { x: -half, z: half, dx: [1, 0], dz: [0, -1] },
    ];
    for (const c of corners) {
      const pts = [
        new THREE.Vector3(c.x + c.dz[0] * len, 0, c.z + c.dz[1] * len),
        new THREE.Vector3(c.x, 0, c.z),
        new THREE.Vector3(c.x + c.dx[0] * len, 0, c.z + c.dx[1] * len),
      ];
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
      line.renderOrder = 999;
      group.add(line);
    }
  }

  _createSelectionBox() {
    this.selectionBox = new THREE.BoxHelper(new THREE.Mesh(), SELECT_COLOR);
    this.selectionBox.material.transparent = true;
    this.selectionBox.material.opacity = 0.9;
    this.selectionBox.material.depthTest = false;
    this.selectionBox.renderOrder = 1000;
    this.selectionBox.visible = false;
    this.scene.add(this.selectionBox);
  }

  _onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.mouseDirty = true;
  }

  _onClick(e) {
    if (e.button !== 0) return;

    const selectableMeshes = [
      ...(this.sm.entities ? this.sm.entities.getAllSelectableMeshes() : []),
      ...(this.sm.minerals ? this.sm.minerals.getAllSelectableMeshes() : []),
    ];

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObjects(selectableMeshes, false);

    if (hits.length > 0) {
      const hit = hits[0].object;
      const selectable = this._findSelectableParent(hit);
      this._select(selectable || hit);
    } else {
      this._deselect();
    }
  }

  _onKeyDown(e) {
    if (e.key === 'Escape') this._deselect();
  }

  _findSelectableParent(obj) {
    let current = obj;
    while (current) {
      if (current.userData && current.userData.selectable) return current;
      current = current.parent;
    }
    return null;
  }

  _select(obj) {
    if (this.selectedObject === obj) return;
    this._deselect();
    this.selectedObject = obj;

    this._setEmissive(obj, 0x443300);
    this.selectionBox.setFromObject(obj);
    this.selectionBox.visible = true;

    if (this.onSelectionChange) {
      const data = obj.userData || {};

      // Find deposit info for minerals
      let extra = {};
      if (data.type === 'mineral' && this.sm.minerals) {
        const dep = this.sm.minerals.deposits.find((d) => d.group === obj);
        if (dep) extra = { amount: dep.amount, mineralType: data.mineralType, icon: data.icon };
      }

      this.onSelectionChange({
        name: data.label || obj.name || 'Unknown',
        type: data.type || 'object',
        position: {
          x: obj.position.x.toFixed(1),
          y: obj.position.y.toFixed(1),
          z: obj.position.z.toFixed(1),
        },
        ...extra,
      });
    }
  }

  _deselect() {
    if (this.selectedObject) {
      this._setEmissive(this.selectedObject, 0x000000);
      this.selectedObject = null;
    }
    this.selectionBox.visible = false;
    if (this.onSelectionChange) this.onSelectionChange(null);
  }

  _setEmissive(obj, color) {
    const c = new THREE.Color(color);
    if (obj.isGroup) {
      obj.traverse((child) => {
        if (child.isMesh && child.material && child.material.emissive) {
          child.material.emissive.copy(c);
        }
      });
    } else if (obj.isMesh && obj.material && obj.material.emissive) {
      obj.material.emissive.copy(c);
    }
  }

  // Use low-res collision mesh for terrain raycasting
  update() {
    if (!this.mouseDirty) return;
    this.mouseDirty = false;
    if (this.mouse.x < -2) return;

    this.raycaster.setFromCamera(this.mouse, this.camera);

    const collisionMesh = this.terrain.collisionMesh;
    const hits = this.raycaster.intersectObject(collisionMesh, false);

    if (hits.length > 0) {
      const pt = hits[0].point;
      const snappedX = Math.round(pt.x / GRID_SIZE) * GRID_SIZE;
      const snappedZ = Math.round(pt.z / GRID_SIZE) * GRID_SIZE;
      const snappedY = this.terrain.getHeightAt(snappedX, snappedZ);

      this.cursorGroup.position.set(snappedX, snappedY + 0.5, snappedZ);
      this.cursorGroup.visible = true;
    } else {
      this.cursorGroup.visible = false;
    }

    if (this.selectionBox.visible && this.selectedObject) {
      this.selectionBox.setFromObject(this.selectedObject);
    }
  }

  dispose() {
    this.canvas.removeEventListener('mousemove', this._onMouseMove);
    this.canvas.removeEventListener('click', this._onClick);
    window.removeEventListener('keydown', this._onKeyDown);
    if (this.cursorGroup) {
      this.cursorGroup.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      });
    }
    if (this.selectionBox) {
      this.selectionBox.geometry.dispose();
      this.selectionBox.material.dispose();
    }
  }
}
