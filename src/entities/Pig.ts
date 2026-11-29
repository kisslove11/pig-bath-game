import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createSeededRandom } from '../utils/random';
import { TweenManager, easeOutBack } from '../utils/tween';

export interface MudSpot {
  mesh: THREE.Mesh;
  dirt: number;
  baseScale: number;
  home: THREE.Object3D;
}

const PIG_GLB_URL = '/models/google-pig.glb';
const TARGET_HEIGHT = 2.0;

export class Pig {
  readonly group = new THREE.Group();
  readonly hitMeshes: THREE.Mesh[] = [];
  readonly mudSpots: MudSpot[] = [];
  readonly ready: Promise<void>;

  private readonly body = new THREE.Group();
  private readonly foamGroup = new THREE.Group();
  private readonly foamPuffs: THREE.Mesh[] = [];
  private readonly tweens = new TweenManager();
  private readonly rng: () => number;
  private readonly loadAbort = false;
  private modelRoot: THREE.Object3D | null = null;
  private modelMesh: THREE.Mesh | null = null;
  private fallback: THREE.Mesh | null = null;
  private baseY = 0;
  private readonly baseXZ = new THREE.Vector2(0, 0);
  private scrubSquash = 0;
  private wanderPhase = 0;
  private headOffsetY = 0.9;

  constructor(seed = 7) {
    this.rng = createSeededRandom(seed);
    this.group.add(this.body);
    const foamMat = new THREE.MeshStandardMaterial({
      color: '#ffffff', roughness: 0.3, metalness: 0.05, transparent: true, opacity: 0.92,
    });
    for (let i = 0; i < 22; i += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14 + this.rng() * 0.12, 14, 12), foamMat);
      const theta = this.rng() * Math.PI * 2;
      const phi = 0.35 + this.rng() * 1.5;
      const r = 0.95;
      puff.position.set(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r * 0.85 + 0.55,
        Math.sin(phi) * Math.sin(theta) * r * 0.9,
      );
      puff.scale.setScalar(0.001);
      this.foamGroup.add(puff);
      this.foamPuffs.push(puff);
    }
    this.foamGroup.visible = false;
    this.body.add(this.foamGroup);
    this.ready = this.loadModel();
  }

  private async loadModel(): Promise<void> {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(PIG_GLB_URL);
      if (this.loadAbort) return;
      const root = gltf.scene;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
          const mat = obj.material as THREE.MeshStandardMaterial;
          if (mat && 'roughness' in mat) {
            mat.roughness = Math.min(1, mat.roughness ?? 0.85);
            mat.metalness = 0;
          }
        }
      });
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const scale = TARGET_HEIGHT / Math.max(size.y, 0.001);
      const wrapper = new THREE.Group();
      root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
      root.scale.setScalar(scale);
      wrapper.add(root);
      wrapper.rotation.y = 0;
      this.modelRoot = wrapper;
      this.body.add(wrapper);
      let mesh: THREE.Mesh | null = null;
      wrapper.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !mesh) mesh = obj;
      });
      this.modelMesh = mesh;
      void this.modelRoot;
      void this.modelMesh;
      if (mesh) {
        this.hitMeshes.push(mesh);
        this.attachMudSpots(mesh, box, scale);
      }
      this.headOffsetY = TARGET_HEIGHT * 0.72;
    } catch (err) {
      console.warn('[Pig] GLB load failed, using fallback blob', err);
      this.buildFallback();
    }
  }

  private buildFallback(): void {
    const geo = new THREE.SphereGeometry(0.9, 32, 24);
    const mat = new THREE.MeshStandardMaterial({ color: '#ff9eb5', roughness: 0.55 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(1.1, 0.9, 1.0);
    mesh.castShadow = true;
    mesh.position.y = 0.85;
    mesh.userData.part = 'body';
    this.fallback = mesh;
    this.body.add(mesh);
    this.hitMeshes.push(mesh);
    void this.fallback;
    this.attachMudSpots(mesh, new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1.8, 1)), 1);
    this.headOffsetY = 1.2;
  }

  private attachMudSpots(host: THREE.Object3D, localBox: THREE.Box3, scale: number): void {
    const mudMat = new THREE.MeshStandardMaterial({
      color: '#6b4a2f', roughness: 0.95, metalness: 0, transparent: true, opacity: 0.95,
    });
    const height = TARGET_HEIGHT;
    const spots: { x: number; y: number; z: number; scale: number }[] = [
      { x: 0.55, y: height * 0.55, z: 0.35, scale: 0.28 },
      { x: -0.55, y: height * 0.45, z: 0.3, scale: 0.26 },
      { x: 0.15, y: height * 0.75, z: -0.25, scale: 0.3 },
      { x: -0.25, y: height * 0.35, z: 0.55, scale: 0.24 },
      { x: 0.6, y: height * 0.3, z: -0.3, scale: 0.26 },
      { x: -0.4, y: height * 0.65, z: -0.35, scale: 0.22 },
      { x: -0.1, y: height * 0.9, z: 0.15, scale: 0.18 },
      { x: 0.45, y: height * 0.8, z: -0.1, scale: 0.16 },
    ];
    void localBox;
    void scale;
    for (const s of spots) {
      const spotMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), mudMat.clone());
      const dir = new THREE.Vector3(s.x, s.y - height * 0.45, s.z);
      if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
      dir.normalize();
      spotMesh.position.set(s.x, s.y, s.z);
      spotMesh.lookAt(spotMesh.position.clone().add(dir));
      spotMesh.scale.set(s.scale, s.scale, 0.1);
      spotMesh.userData.isMud = true;
      host.add(spotMesh);
      this.mudSpots.push({ mesh: spotMesh, dirt: 1, baseScale: s.scale, home: host });
      this.hitMeshes.push(spotMesh);
    }
  }

  getHeadWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    this.body.getWorldPosition(target);
    target.y += this.headOffsetY;
    return target;
  }

  resetMud(): void {
    for (const spot of this.mudSpots) {
      spot.dirt = 1;
      const mat = spot.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = 0.95;
      mat.transparent = true;
      mat.depthWrite = true;
      const s = spot.baseScale;
      spot.mesh.scale.set(s, s, 0.1);
      spot.mesh.visible = true;
      if (spot.mesh.parent !== spot.home) spot.home.add(spot.mesh);
    }
  }

  clearMud(): void {
    for (const spot of this.mudSpots) {
      spot.dirt = 0;
      spot.mesh.visible = false;
      spot.mesh.removeFromParent();
      spot.mesh.scale.setScalar(0.0001);
      const mat = spot.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = 0;
      mat.transparent = true;
      mat.depthWrite = false;
    }
  }

  countAttachedMud(): number {
    let n = 0;
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData.isMud && obj.visible) n += 1;
    });
    return n;
  }

  get dirt(): number {
    if (this.mudSpots.length === 0) return 0;
    let sum = 0;
    for (const spot of this.mudSpots) sum += spot.dirt;
    return sum / this.mudSpots.length;
  }

  scrub(worldPoint: THREE.Vector3, radius: number, power: number): number {
    let removed = 0;
    for (const spot of this.mudSpots) {
      if (spot.dirt <= 0) continue;
      const spotWorld = spot.mesh.getWorldPosition(new THREE.Vector3());
      const dist = spotWorld.distanceTo(worldPoint);
      if (dist > radius) continue;
      const falloff = Math.max(0.3, 1 - dist / radius);
      const amount = Math.min(spot.dirt, power * falloff);
      spot.dirt -= amount;
      removed += amount;
      const s = spot.baseScale * (0.25 + 0.75 * spot.dirt);
      spot.mesh.scale.set(s, s, Math.max(0.02, 0.1 * spot.dirt));
      spot.mesh.visible = spot.dirt > 0.02;
      (spot.mesh.material as THREE.MeshStandardMaterial).opacity = Math.min(1, spot.dirt * 1.6);
    }
    if (removed > 0) this.scrubSquash = Math.min(1, this.scrubSquash + removed * 2.2);
    return removed;
  }

  setFoam(amount: number): void {
    const visible = amount > 0.01;
    this.foamGroup.visible = visible;
    if (!visible) return;
    const count = this.foamPuffs.length;
    const shown = amount * count;
    for (let i = 0; i < count; i += 1) {
      const puff = this.foamPuffs[i];
      const local = shown - i;
      const target = local <= 0 ? 0.001 : Math.min(1, local);
      const s = target * (0.75 + (i % 5) * 0.08);
      puff.scale.setScalar(Math.max(0.001, s));
    }
  }

  setBaseY(y: number): void {
    this.baseY = y;
    this.group.position.y = y;
  }

  setBaseXZ(x: number, z: number): void {
    this.baseXZ.set(x, z);
    this.group.position.x = x;
    this.group.position.z = z;
  }

  pulse(): void {
    this.tweens.tween(0.28, (t) => {
      const squash = 1 - 0.1 * (1 - t);
      this.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    }, easeOutBack, () => { this.body.scale.set(1, 1, 1); });
  }

  celebrate(): void {
    this.tweens.tween(0.7, (t) => {
      const hop = Math.sin(t * Math.PI) * 0.45;
      this.group.position.y = this.baseY + hop;
      const squash = 1 + 0.12 * Math.sin(t * Math.PI * 2);
      this.body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
    }, (t) => t, () => {
      this.group.position.y = this.baseY;
      this.body.scale.set(1, 1, 1);
    });
  }

  jumpOut(): void {
    this.tweens.tween(0.8, (t) => {
      this.group.position.y = this.baseY + Math.sin(t * Math.PI) * 1.6;
      this.group.rotation.z = t * Math.PI * 2;
    }, (t) => t, () => {
      this.group.position.y = this.baseY;
      this.group.rotation.z = 0;
    });
  }

  lookAtTarget(_target: THREE.Vector3): void {}

  stabilizeVisuals(): void {
    this.group.position.y = this.baseY;
    this.group.position.x = this.baseXZ.x;
    this.group.position.z = this.baseXZ.y;
    this.group.rotation.z = 0;
    this.body.scale.set(1, 1, 1);
    this.scrubSquash = 0;
  }

  update(delta: number, elapsed: number, reducedMotion: boolean): void {
    this.tweens.update(delta);
    if (reducedMotion) { this.stabilizeVisuals(); return; }
    this.wanderPhase += delta;
    const breathe = Math.sin(elapsed * 2.2) * 0.03;
    const swayX = Math.sin(this.wanderPhase * 0.7) * 0.14;
    const swayZ = Math.cos(this.wanderPhase * 0.45) * 0.08;
    this.group.position.x = this.baseXZ.x + swayX;
    this.group.position.z = this.baseXZ.y + swayZ;
    this.group.rotation.y = Math.sin(this.wanderPhase * 0.5) * 0.18;
    this.body.position.y = breathe;
    this.scrubSquash = Math.max(0, this.scrubSquash - delta * 3);
    if (this.scrubSquash > 0.001) {
      const s = 1 - 0.08 * this.scrubSquash;
      this.body.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    } else if (this.body.scale.y !== 1) {
      if (Math.abs(this.body.scale.y - 1) < 0.01) this.body.scale.set(1, 1, 1);
    }
    if (this.foamGroup.visible) {
      for (let i = 0; i < this.foamPuffs.length; i += 1) {
        const puff = this.foamPuffs[i];
        puff.position.y += Math.sin(elapsed * 3 + i) * 0.012 * delta * 8;
      }
    }
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose();
      }
    });
  }
}
