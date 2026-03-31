import * as THREE from 'three';

export default class Water {
  constructor(size = 1000, waterLevel = 20) {
    const geometry = new THREE.PlaneGeometry(size * 0.95, size * 0.95);
    geometry.rotateX(-Math.PI / 2);

    this.material = new THREE.MeshPhongMaterial({
      color: 0x1a5276,
      transparent: true,
      opacity: 0.6,
      shininess: 120,
      specular: 0x4488aa,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.position.y = waterLevel;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'water';

    this.time = 0;
    this.baseY = waterLevel;
  }

  update(delta) {
    this.time += delta;
    this.mesh.position.y = this.baseY + Math.sin(this.time * 0.5) * 0.15;
  }

  addTo(scene) {
    scene.add(this.mesh);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
