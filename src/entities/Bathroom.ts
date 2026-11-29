import * as THREE from 'three';

/**
 * Cozy bathroom: tiled walls/floor, clawfoot tub with animated water,
 * shower head, soap bottle, rubber duck, towel rack.
 */
export class Bathroom {
  readonly group = new THREE.Group();
  readonly tubCenter = new THREE.Vector3(0, 0.9, 0);
  readonly waterSurfaceY = 1.05;

  private readonly water: THREE.Mesh;
  private readonly waterBase: Float32Array;
  private readonly duck: THREE.Group;
  private readonly steamPuffs: THREE.Mesh[] = [];

  constructor() {
    const floorTex = makeTileTexture('#cfe8e4', '#b7d9d4', 8);
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(6, 6);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.35, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const wallTex = makeTileTexture('#f3e7d8', '#e8d6c2', 10);
    wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(8, 4);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.5 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(24, 10), wallMat);
    backWall.position.set(0, 5, -7);
    backWall.receiveShadow = true;
    this.group.add(backWall);
    const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(24, 10), wallMat);
    sideWall.position.set(-9, 5, 0);
    sideWall.rotation.y = Math.PI / 2;
    sideWall.receiveShadow = true;
    this.group.add(sideWall);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.18, 0.06),
      new THREE.MeshStandardMaterial({ color: '#7fc4b8', roughness: 0.4 }),
    );
    stripe.position.set(0, 2.4, -6.96);
    this.group.add(stripe);

    const tub = this.makeTub();
    this.group.add(tub);

    const waterGeo = new THREE.PlaneGeometry(3.6, 2.2, 36, 22);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterBase = Float32Array.from(waterGeo.attributes.position.array);
    this.water = new THREE.Mesh(
      waterGeo,
      new THREE.MeshPhysicalMaterial({
        color: '#67c8e8',
        transparent: true,
        opacity: 0.72,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 0.6,
        side: THREE.DoubleSide,
      }),
    );
    this.water.position.set(0, this.waterSurfaceY, 0);
    this.water.receiveShadow = true;
    this.group.add(this.water);

    const fixtureMat = new THREE.MeshStandardMaterial({
      color: '#c9ced6',
      roughness: 0.25,
      metalness: 0.85,
    });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 12), fixtureMat);
    pipe.position.set(0, 3.4, -6.6);
    this.group.add(pipe);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 12), fixtureMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, 4.55, -6.15);
    this.group.add(arm);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.16, 20), fixtureMat);
    head.position.set(0, 4.4, -5.7);
    head.rotation.x = 0.25;
    this.group.add(head);

    const faucet = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 10, 24, Math.PI), fixtureMat);
    faucet.position.set(0, 1.9, -1.35);
    faucet.rotation.x = Math.PI / 2;
    this.group.add(faucet);

    this.duck = this.makeDuck();
    this.duck.position.set(1.25, this.waterSurfaceY + 0.05, 0.55);
    this.duck.rotation.y = -0.7;
    this.group.add(this.duck);

    const bottle = new THREE.Group();
    const bottleBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.62, 18),
      new THREE.MeshStandardMaterial({ color: '#a8e6cf', roughness: 0.3, transparent: true, opacity: 0.9 }),
    );
    bottleBody.position.y = 0.31;
    const pump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: '#ef8fab', roughness: 0.4 }),
    );
    pump.position.y = 0.7;
    bottle.add(bottleBody, pump);
    bottle.position.set(-2.6, 1.55, -0.4);
    this.group.add(bottle);

    const soapBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.18, 0.35),
      new THREE.MeshStandardMaterial({ color: '#fff3f6', roughness: 0.55 }),
    );
    soapBar.position.set(2.35, 1.6, 0.3);
    soapBar.rotation.y = 0.3;
    soapBar.castShadow = true;
    this.group.add(soapBar);

    const rack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.6, 10),
      new THREE.MeshStandardMaterial({ color: '#b8bec8', metalness: 0.7, roughness: 0.3 }),
    );
    rack.rotation.z = Math.PI / 2;
    rack.position.set(-5.5, 3.2, -6.7);
    this.group.add(rack);
    const towel = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.3, 0.1),
      new THREE.MeshStandardMaterial({ color: '#ffd6e0', roughness: 0.9 }),
    );
    towel.position.set(-5.5, 2.5, -6.65);
    towel.castShadow = true;
    this.group.add(towel);

    const windowFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 2.0, 0.1),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }),
    );
    windowFrame.position.set(4.5, 4.6, -6.92);
    this.group.add(windowFrame);
    const windowPane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.7),
      new THREE.MeshBasicMaterial({ color: '#eaf9ff' }),
    );
    windowPane.position.set(4.5, 4.6, -6.85);
    this.group.add(windowPane);

    const steamMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    for (let i = 0; i < 8; i += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.3 + Math.random() * 0.3, 12, 10), steamMat.clone());
      puff.position.set((Math.random() - 0.5) * 3, 1.4 + Math.random() * 0.8, (Math.random() - 0.5) * 1.6);
      puff.scale.y = 0.6;
      this.steamPuffs.push(puff);
      this.group.add(puff);
    }
  }

  private makeTub(): THREE.Group {
    const tub = new THREE.Group();
    const ceramicMat = new THREE.MeshStandardMaterial({
      color: '#f7fbfc',
      roughness: 0.22,
      metalness: 0.05,
    });
    const innerMat = new THREE.MeshStandardMaterial({ color: '#dceef2', roughness: 0.3 });

    const bottom = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 2.8), innerMat);
    bottom.position.y = 0.3;
    bottom.receiveShadow = true;
    tub.add(bottom);

    const wallH = 1.4;
    const wallT = 0.16;
    const walls: { geo: THREE.BoxGeometry; pos: [number, number, number] }[] = [
      { geo: new THREE.BoxGeometry(4.4, wallH, wallT), pos: [0, 0.3 + wallH / 2, 1.32] },
      { geo: new THREE.BoxGeometry(4.4, wallH, wallT), pos: [0, 0.3 + wallH / 2, -1.32] },
      { geo: new THREE.BoxGeometry(wallT, wallH, 2.8), pos: [-2.12, 0.3 + wallH / 2, 0] },
      { geo: new THREE.BoxGeometry(wallT, wallH, 2.8), pos: [2.12, 0.3 + wallH / 2, 0] },
    ];
    for (const { geo, pos } of walls) {
      const wall = new THREE.Mesh(geo, ceramicMat);
      wall.position.set(...pos);
      wall.castShadow = true;
      wall.receiveShadow = true;
      tub.add(wall);
    }

    const rimLong = new THREE.BoxGeometry(4.55, 0.14, 0.3);
    for (const z of [1.32, -1.32]) {
      const rim = new THREE.Mesh(rimLong, ceramicMat);
      rim.position.set(0, 0.3 + wallH + 0.07, z);
      rim.castShadow = true;
      tub.add(rim);
    }
    const rimShort = new THREE.BoxGeometry(0.3, 0.14, 2.95);
    for (const x of [2.12, -2.12]) {
      const rim = new THREE.Mesh(rimShort, ceramicMat);
      rim.position.set(x, 0.3 + wallH + 0.07, 0);
      rim.castShadow = true;
      tub.add(rim);
    }

    const footMat = new THREE.MeshStandardMaterial({ color: '#d9b98a', roughness: 0.5 });
    for (const [x, z] of [
      [-1.8, 1.05],
      [1.8, 1.05],
      [-1.8, -1.05],
      [1.8, -1.05],
    ] as const) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), footMat);
      foot.position.set(x, 0.18, z);
      foot.scale.y = 1.3;
      foot.castShadow = true;
      tub.add(foot);
    }

    return tub;
  }

  private makeDuck(): THREE.Group {
    const duck = new THREE.Group();
    const yellow = new THREE.MeshStandardMaterial({ color: '#ffd93d', roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), yellow);
    body.scale.set(1.2, 0.9, 1);
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), yellow);
    head.position.set(0.2, 0.2, 0);
    head.castShadow = true;
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.16, 10),
      new THREE.MeshStandardMaterial({ color: '#ff9f1c', roughness: 0.4 }),
    );
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.38, 0.18, 0);
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#2a1b22' }),
    );
    eye.position.set(0.28, 0.26, 0.1);
    duck.add(body, head, beak, eye);
    return duck;
  }

  update(delta: number, elapsed: number, reducedMotion: boolean, agitation: number): void {
    if (reducedMotion) return;

    const pos = this.water.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const base = this.waterBase;
    const amp = 0.03 + agitation * 0.1;
    for (let i = 0; i < arr.length; i += 3) {
      const x = base[i];
      const z = base[i + 2];
      arr[i + 1] =
        Math.sin(x * 2.4 + elapsed * 2.2) * amp +
        Math.cos(z * 3.1 + elapsed * 1.7) * amp * 0.7;
    }
    pos.needsUpdate = true;
    this.water.geometry.computeVertexNormals();

    this.duck.position.y = this.waterSurfaceY + 0.05 + Math.sin(elapsed * 2.4) * 0.04;
    this.duck.rotation.z = Math.sin(elapsed * 1.8) * 0.08;

    for (let i = 0; i < this.steamPuffs.length; i += 1) {
      const puff = this.steamPuffs[i];
      puff.position.y += delta * (0.12 + (i % 3) * 0.04);
      puff.position.x += Math.sin(elapsed * 0.7 + i) * delta * 0.05;
      if (puff.position.y > 3.2) {
        puff.position.y = 1.35;
        puff.position.x = (Math.random() - 0.5) * 3;
        puff.position.z = (Math.random() - 0.5) * 1.6;
      }
      const mat = puff.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.1 + 0.08 * Math.sin(elapsed + i);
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

function makeTileTexture(base: string, grout: string, tiles: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('tile texture context unavailable');
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, size, size);
  const cell = size / tiles;
  ctx.fillStyle = base;
  for (let y = 0; y < tiles; y += 1) {
    for (let x = 0; x < tiles; x += 1) {
      ctx.fillRect(x * cell + 1.5, y * cell + 1.5, cell - 3, cell - 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
