import * as THREE from 'three';

const WALK_SPEED  = 60;   // units/s
const RUN_SPEED   = 140;  // units/s when Shift held
const ROTATE_SPEED = 6;   // rad/s for smooth facing turn
const MODEL_SCALE  = 1.8;
const ANIM_FADE    = 0.25; // crossfade duration (s)

// PUBG-ish third-person default
const TPS_TARGET_Y = 28;   // look-at height above feet
const TPS_BACK     = 140;  // camera behind target
const TPS_UP       = 70;   // camera above target

// Collision (simple 2D circles in XZ)
const PLAYER_RADIUS = 8.5;

export default class PlayerController {
  constructor(terrain, scene, camera, controls) {
    this.terrain  = terrain;
    this.scene    = scene;
    this.camera   = camera;
    this.controls = controls;

    this.model   = null;
    this.mixer   = null;
    this.actions = {};
    this.current = null;
    this.ready   = false;

    this.keys = {
      ArrowUp:    false,
      ArrowDown:  false,
      ArrowLeft:  false,
      ArrowRight: false,
      ShiftLeft:  false,
      ShiftRight: false,
    };

    this._targetFacing = 0; // target yaw
    this._camTarget    = new THREE.Vector3();
    this._camPos       = new THREE.Vector3();
    this._prevMikePos  = null;
    this._getColliders = null;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp   = this._onKeyUp.bind(this);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup',   this._onKeyUp);
  }

  async load(assetLoader) {
    const gltf = await assetLoader.loadAnimated('mike');
    this.model = gltf.scene;
    this.model.scale.setScalar(MODEL_SCALE);

    // Spawn at map center at ground height
    const spawnX = 0, spawnZ = 0;
    const spawnY = this.terrain.getHeightAt(spawnX, spawnZ);
    this.model.position.set(spawnX, spawnY, spawnZ);

    this.scene.add(this.model);

    // Build animation mixer + named actions
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const clip of gltf.animations) {
      this.actions[clip.name] = this.mixer.clipAction(clip);
    }

    // Start in idle
    this._play('Idle');
    this.ready = true;

    this._applyThirdPersonDefaultView();
    this._prevMikePos = this.model.position.clone();
  }

  setCollidersProvider(fn) {
    this._getColliders = fn;
  }

  _applyThirdPersonDefaultView() {
    const pos = this.model.position;
    const target = new THREE.Vector3(pos.x, pos.y + TPS_TARGET_Y, pos.z);

    // Put camera behind current facing (initially 0, so behind -Z)
    const yaw = this.model.rotation.y;
    const behind = new THREE.Vector3(
      Math.sin(yaw) * TPS_BACK,
      0,
      Math.cos(yaw) * TPS_BACK
    );

    this.controls.target.copy(target);
    this.camera.position.set(
      target.x - behind.x,
      target.y + TPS_UP,
      target.z - behind.z
    );
    this.camera.lookAt(target);

    // Controls limits more suitable for 3rd person
    this.controls.minDistance = 80;
    this.controls.maxDistance = 520;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.rotateSpeed = 0.6;
    this.controls.panSpeed = 0.9;
  }

  _play(name) {
    const next = this.actions[name];
    if (!next || this.current === next) return;

    if (this.current) {
      this.current.fadeOut(ANIM_FADE);
    }
    next.reset().setEffectiveWeight(1).fadeIn(ANIM_FADE).play();
    this.current = next;
  }

  _onKeyDown(e) {
    if (e.code in this.keys) {
      this.keys[e.code] = true;
      e.preventDefault();
    }
  }

  _onKeyUp(e) {
    if (e.code in this.keys) {
      this.keys[e.code] = false;
    }
  }

  update(delta) {
    if (!this.ready) return;

    this.mixer.update(delta);

    const up    = this.keys.ArrowUp;
    const down  = this.keys.ArrowDown;
    const left  = this.keys.ArrowLeft;
    const right = this.keys.ArrowRight;
    const shift = this.keys.ShiftLeft || this.keys.ShiftRight;
    const moving = up || down || left || right;

    if (moving) {
      // Build movement direction from camera's horizontal facing
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      camDir.y = 0;
      camDir.normalize();

      const camRight = new THREE.Vector3();
      camRight.crossVectors(camDir, new THREE.Vector3(0, 1, 0)).normalize();

      const move = new THREE.Vector3();
      if (up)    move.add(camDir);
      if (down)  move.sub(camDir);
      if (right) move.add(camRight);
      if (left)  move.sub(camRight);

      if (move.lengthSq() > 0) {
        move.normalize();
        const speed = shift ? RUN_SPEED : WALK_SPEED;
        const pos   = this.model.position;

        const nx = pos.x + move.x * speed * delta;
        const nz = pos.z + move.z * speed * delta;
        const half = this.terrain.config.size / 2 - 10;
        const cx = Math.max(-half, Math.min(half, nx));
        const cz = Math.max(-half, Math.min(half, nz));
        const resolved = this._resolveXZCollisions(cx, cz, PLAYER_RADIUS);
        const cy = this.terrain.getHeightAt(resolved.x, resolved.z);
        pos.set(resolved.x, cy, resolved.z);

        // Smooth facing towards movement direction
        this._targetFacing = Math.atan2(move.x, move.z);
      }

      this._play(shift ? 'Run' : 'Walk');
    } else {
      this._play('Idle');
    }

    // Smooth model rotation
    const curY = this.model.rotation.y;
    let diff = this._targetFacing - curY;
    while (diff >  Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.model.rotation.y += diff * Math.min(ROTATE_SPEED * delta, 1);

    this._syncCameraToMike();
  }

  _resolveXZCollisions(x, z, radius) {
    const colliders = this._getColliders ? this._getColliders() : null;
    if (!colliders || colliders.length === 0) return { x, z };

    let px = x;
    let pz = z;

    // A few solver iterations to handle stacked overlaps
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        const dx = px - c.x;
        const dz = pz - c.z;
        const rr = radius + c.r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;

        // If exactly on center, push along X
        if (d2 === 0) {
          px += rr;
          moved = true;
          continue;
        }

        const d = Math.sqrt(d2);
        const push = (rr - d) + 0.001;
        px += (dx / d) * push;
        pz += (dz / d) * push;
        moved = true;
      }
      if (!moved) break;
    }

    return { x: px, z: pz };
  }

  /** Mike 位移时同步平移相机与 orbit 目标，保持相对视角（仍可用右键旋转、滚轮缩放、左键平移改机位） */
  _syncCameraToMike() {
    const pos = this.model.position;
    if (!this._prevMikePos) {
      this._prevMikePos = pos.clone();
      return;
    }
    const dx = pos.x - this._prevMikePos.x;
    const dy = pos.y - this._prevMikePos.y;
    const dz = pos.z - this._prevMikePos.z;
    if (dx !== 0 || dy !== 0 || dz !== 0) {
      this.camera.position.x += dx;
      this.camera.position.y += dy;
      this.camera.position.z += dz;
      this.controls.target.x += dx;
      this.controls.target.y += dy;
      this.controls.target.z += dz;
    }
    this._prevMikePos.copy(pos);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup',   this._onKeyUp);
    if (this.mixer) this.mixer.stopAllAction();
    if (this.model) this.scene.remove(this.model);
  }
}
