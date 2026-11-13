// Paper squares in the toon colours: they burst up off the table, tumble,
// land flat, lie there a beat, then shrink away. Ported from the cube.
import * as THREE from "three";

interface Bit {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  life: number;
  landed: boolean;
}

const MAX = 320;
const LIFE = 4.2;

export class Confetti {
  private mesh: THREE.InstancedMesh;
  private bits: Bit[] = [];
  private dummy = new THREE.Object3D();
  private colors: THREE.Color[];

  /** The table is the XY plane; `floorZ` is its height. */
  constructor(parent: THREE.Object3D, hex: number[], gradientMap: THREE.Texture, private floorZ: number) {
    this.colors = hex.map((value) => new THREE.Color(value));
    this.mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.2, 0.2),
      new THREE.MeshToonMaterial({ side: THREE.DoubleSide, gradientMap }),
      MAX,
    );
    this.mesh.count = 0;
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }

  get active(): boolean {
    return this.bits.length > 0;
  }

  burst(count: number) {
    for (let index = 0; index < count; index += 1) {
      if (this.bits.length >= MAX) this.bits.shift();
      const dir = new THREE.Vector3().randomDirection();
      dir.z = Math.abs(dir.z) * 1.4 + 0.3;
      dir.normalize();
      this.bits.push({
        pos: dir.clone().multiplyScalar(0.8),
        vel: dir.multiplyScalar(5 + Math.random() * 6),
        rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        spin: new THREE.Vector3().randomDirection().multiplyScalar(6 + Math.random() * 10),
        life: LIFE * (0.75 + Math.random() * 0.5),
        landed: false,
      });
    }
    this.syncColors();
  }

  private syncColors() {
    this.bits.forEach((_, index) => this.mesh.setColorAt(index, this.colors[index % this.colors.length]));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    if (!this.bits.length && this.mesh.count === 0) return;
    for (const bit of this.bits) {
      bit.life -= dt;
      if (bit.landed) continue;
      bit.vel.z -= 14 * dt;
      // Paper flutter: heavy air drag, plus a sideways wobble on the way down.
      bit.vel.multiplyScalar(Math.exp(-2.2 * dt));
      bit.vel.x += Math.sin(bit.life * 7 + bit.spin.x) * 3 * dt;
      bit.pos.addScaledVector(bit.vel, dt);
      bit.rot.x += bit.spin.x * dt;
      bit.rot.y += bit.spin.y * dt;
      bit.rot.z += bit.spin.z * dt;
      if (bit.pos.z <= this.floorZ + 0.01) {
        bit.pos.z = this.floorZ + 0.005 + Math.random() * 0.004;
        bit.rot.set(0, 0, Math.random() * Math.PI);
        bit.landed = true;
      }
    }
    const before = this.bits.length;
    this.bits = this.bits.filter((bit) => bit.life > 0);

    this.bits.forEach((bit, index) => {
      this.dummy.position.copy(bit.pos);
      this.dummy.rotation.copy(bit.rot);
      this.dummy.scale.setScalar(Math.min(1, bit.life / 0.5));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(index, this.dummy.matrix);
    });
    this.mesh.count = this.bits.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.bits.length !== before) this.syncColors();
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
