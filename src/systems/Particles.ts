import * as THREE from 'three';
import { createSeededRandom } from '../utils/random';

type ParticleKind = 'foam' | 'splash' | 'mud';

interface Particle {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: ParticleKind;
  spin: number;
}

const MAX_PARTICLES = 220;

export class ParticleSystem {
  readonly group = new THREE.Group();

  private readonly pool: Particle[] = [];
  private readonly foamGeo: THREE.SphereGeometry;
  private readonly splashGeo: THREE.SphereGeometry;
  private readonly mudGeo: THREE.TetrahedronGeometry;
  private readonly foamMat: THREE.MeshStandardMaterial;
  private readonly splashMat: THREE.MeshStandardMaterial;
  private readonly mudMat: THREE.MeshStandardMaterial;
  private readonly rng: () => number;

  constructor(seed = 11) {
    this.rng = createSeededRandom(seed);
    this.foamGeo = new THREE.SphereGeometry(0.09, 8, 6);
    this.splashGeo = new THREE.SphereGeometry(0.05, 6, 5);
    this.mudGeo = new THREE.TetrahedronGeometry(0.07);
    this.foamMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.25,
      transparent: true,
      opacity: 0.95,
    });
    this.splashMat = new THREE.MeshStandardMaterial({
      color: '#9fe4ff',
      roughness: 0.1,
      transparent: true,
      opacity: 0.85,
    });
    this.mudMat = new THREE.MeshStandardMaterial({
      color: '#6b4a2f',
      roughness: 0.95,
      transparent: true,
      opacity: 0.95,
    });

    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const mesh = new THREE.Mesh(this.foamGeo, this.foamMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.pool.push({
        mesh,
        velocity: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        kind: 'foam',
        spin: 0,
      });
    }
  }

  spawnFoam(point: THREE.Vector3, count: number, spread = 0.55): void {
    for (let i = 0; i < count; i += 1) {
      const p = this.take();
      if (!p) return;
      p.kind = 'foam';
      p.mesh.geometry = this.foamGeo;
      p.mesh.material = this.foamMat;
      p.mesh.position.copy(point).add(this.randOffset(spread * 0.5));
      p.mesh.scale.setScalar(0.6 + this.rng() * 0.9);
      p.mesh.visible = true;
      p.velocity.set(
        (this.rng() - 0.5) * 1.4,
        0.8 + this.rng() * 1.4,
        (this.rng() - 0.5) * 1.4,
      );
      p.maxLife = 0.5 + this.rng() * 0.5;
      p.life = p.maxLife;
      p.spin = (this.rng() - 0.5) * 6;
    }
  }

  spawnSplash(point: THREE.Vector3, count: number, upward = 1): void {
    for (let i = 0; i < count; i += 1) {
      const p = this.take();
      if (!p) return;
      p.kind = 'splash';
      p.mesh.geometry = this.splashGeo;
      p.mesh.material = this.splashMat;
      p.mesh.position.copy(point).add(this.randOffset(0.3));
      p.mesh.scale.setScalar(0.5 + this.rng() * 0.8);
      p.mesh.visible = true;
      p.velocity.set(
        (this.rng() - 0.5) * 2.2,
        (1.2 + this.rng() * 2.4) * upward,
        (this.rng() - 0.5) * 2.2,
      );
      p.maxLife = 0.35 + this.rng() * 0.4;
      p.life = p.maxLife;
      p.spin = (this.rng() - 0.5) * 8;
    }
  }

  spawnMud(point: THREE.Vector3, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const p = this.take();
      if (!p) return;
      p.kind = 'mud';
      p.mesh.geometry = this.mudGeo;
      p.mesh.material = this.mudMat;
      p.mesh.position.copy(point).add(this.randOffset(0.25));
      p.mesh.scale.setScalar(0.7 + this.rng() * 0.8);
      p.mesh.visible = true;
      p.velocity.set(
        (this.rng() - 0.5) * 2.6,
        1.0 + this.rng() * 1.8,
        (this.rng() - 0.5) * 2.6,
      );
      p.maxLife = 0.4 + this.rng() * 0.35;
      p.life = p.maxLife;
      p.spin = (this.rng() - 0.5) * 10;
    }
  }

  update(delta: number, gravity = -6): void {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= delta;
      if (p.life <= 0) {
        p.mesh.visible = false;
        p.life = 0;
        continue;
      }
      p.velocity.y += gravity * delta;
      p.mesh.position.addScaledVector(p.velocity, delta);
      p.mesh.rotation.x += p.spin * delta;
      p.mesh.rotation.y += p.spin * 0.7 * delta;
      const k = p.life / p.maxLife;
      p.mesh.scale.multiplyScalar(1 - delta * 0.8);
      const mat = p.mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.min(0.95, k * 1.2);
      if (p.mesh.position.y < 0.05) {
        p.life = 0;
        p.mesh.visible = false;
      }
    }
  }

  private take(): Particle | null {
    for (const p of this.pool) {
      if (p.life <= 0) return p;
    }
    return null;
  }

  private randOffset(spread: number): THREE.Vector3 {
    return new THREE.Vector3(
      (this.rng() - 0.5) * 2 * spread,
      (this.rng() - 0.5) * 2 * spread,
      (this.rng() - 0.5) * 2 * spread,
    );
  }

  dispose(): void {
    this.foamGeo.dispose();
    this.splashGeo.dispose();
    this.mudGeo.dispose();
    this.foamMat.dispose();
    this.splashMat.dispose();
    this.mudMat.dispose();
  }
}
