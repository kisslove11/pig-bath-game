import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRenderer, resizeRenderer } from '../core/Renderer';
import { Loop } from '../core/Loop';
import { Bathroom } from '../entities/Bathroom';
import { Pig } from '../entities/Pig';
import { AudioSystem } from '../systems/AudioSystem';
import { Hud, type WashTool } from '../systems/Hud';
import { ParticleSystem } from '../systems/Particles';
import { createSeededRandom } from '../utils/random';

type GameState = 'title' | 'playing' | 'won' | 'failed';

const FOAM_WIN_EPSILON = 0.03;
const DIRT_WIN_EPSILON = 0.03;

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  private controls!: OrbitControls;
  private readonly bathroom = new Bathroom();
  private readonly pig = new Pig();
  private readonly particles: ParticleSystem;
  private readonly audio: AudioSystem;
  private readonly hud = new Hud();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly loop = new Loop(
    (delta, elapsed) => this.update(delta, elapsed),
    () => this.render(),
  );

  private state: GameState = 'title';
  private tool: WashTool = 'soap';
  private foam = 0;
  private patience = 1;
  private elapsed = 0;
  private pointerDown = false;
  private pointerOnPig = false;
  private lastHitPoint = new THREE.Vector3();
  private scrubIntensity = 0;
  private waterAgitation = 0;
  private oinkCooldown = 0;
  private pausedForScreenshot = false;
  private reducedMotion = false;
  private cameraTouched = false;
  private rng = createSeededRandom(1);

  private readonly tuning = {
    exposure: 1.1,
    maxDpr: 2,
    scrubRadius: 0.85,
    patienceDrain: 0.017,
    patienceRestore: 0.011,
  };

  readonly ready: Promise<void>;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas);
    this.renderer.toneMappingExposure = this.tuning.exposure;
    this.particles = new ParticleSystem();
    this.audio = new AudioSystem(createSeededRandom(99));
    this.ready = this.initAsync();
  }

  private async initAsync(): Promise<void> {
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.set(0, 1.55, -0.2);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 12;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;
    this.controls.rotateSpeed = 0.75;
    this.controls.zoomSpeed = 0.85;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.45;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    this.controls.addEventListener('start', () => {
      this.cameraTouched = true;
      this.controls.autoRotate = false;
    });

    this.hud.on('tool', (tool) => {
      this.tool = tool;
      this.audio.uiClick();
      this.publishDiagnostics();
    });
    this.hud.on('action', () => this.restart());

    window.addEventListener('keydown', this.onKeyDown);
    this.canvas.addEventListener('pointerdown', this.onPointerDown, true);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('blur', this.onPointerUp);

    await this.pig.ready;
    if (this.controls) {
      this.controls.target.set(0, 1.55, -0.2);
      this.controls.update();
    }

    this.createScene();
    this.resize();
    window.addEventListener('resize', this.resize);
    this.hud.showIntro();
    this.installTestHooks();
    this.publishDiagnostics();
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    this.loop.stop();
    window.removeEventListener('keydown', this.onKeyDown);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown, true);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('blur', this.onPointerUp);
    window.removeEventListener('resize', this.resize);
    this.controls?.dispose();
    this.audio.dispose();
    this.particles.dispose();
    this.pig.dispose();
    this.bathroom.dispose();
    this.renderer.dispose();
    window.__THREE_GAME_DIAGNOSTICS__ = undefined;
    window.__THREE_GAME_TEST_HOOKS__ = undefined;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === '1') this.setTool('soap');
    if (event.key === '2') this.setTool('sponge');
    if (event.key === '3') this.setTool('rinse');
    if (event.key === 'm' || event.key === 'M') {
      this.audio.setMuted(!this.audio.isMuted());
    }
    if (event.key === 'Enter' && this.state !== 'playing') this.restart();
  };

  private setTool(tool: WashTool): void {
    this.tool = tool;
    const button = document.querySelector<HTMLButtonElement>(`[data-tool="${tool}"]`);
    button?.click();
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.pointerDown = true;
    this.updatePointer(event);
    this.castPointer();
    this.controls.enabled = !(this.pointerOnPig && this.state === 'playing');
    if (this.state !== 'playing') return;
    if (this.pointerOnPig && this.tool === 'soap') this.applySoap(0.12);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.updatePointer(event);
    this.castPointer();
  };

  private readonly onPointerUp = (): void => {
    this.pointerDown = false;
    this.controls.enabled = true;
  };

  private updatePointer(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private castPointer(): void {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.pig.hitMeshes, false);
    if (hits.length > 0) {
      this.pointerOnPig = true;
      this.lastHitPoint.copy(hits[0].point);
    } else {
      this.pointerOnPig = false;
    }
    if (this.pointerOnPig) {
      this.pig.lookAtTarget(this.lastHitPoint);
    } else {
      const far = this.raycaster.ray.at(8, new THREE.Vector3());
      this.pig.lookAtTarget(far);
    }
  }

  private applySoap(amount: number): void {
    const before = this.foam;
    this.foam = Math.min(1, this.foam + amount);
    if (this.foam > before) {
      this.particles.spawnFoam(this.lastHitPoint, 4, 0.5);
      if (this.foam - before > 0.05) this.audio.soapPop();
      this.pig.pulse();
    }
  }

  private scrubAt(power: number): number {
    const removed = this.pig.scrub(this.lastHitPoint, this.tuning.scrubRadius, power);
    if (removed > 0) {
      this.particles.spawnMud(this.lastHitPoint, removed > 0.15 ? 3 : 1);
      if (this.foam > 0.05) this.particles.spawnFoam(this.lastHitPoint, 2, 0.4);
      this.pig.pulse();
      this.oinkCooldown -= removed;
      if (this.oinkCooldown <= 0) {
        this.audio.oink(0.9 + this.rng() * 0.3);
        this.oinkCooldown = 0.6;
      }
    }
    return removed;
  }

  private rinseAt(delta: number): void {
    const before = this.foam;
    this.foam = Math.max(0, this.foam - delta * 0.55);
    if (this.foam < before) {
      this.particles.spawnSplash(this.lastHitPoint, 3, 1);
      if (before - this.foam > 0.04) this.audio.splash();
    }
    if (this.pig.dirt > 0) {
      this.pig.scrub(this.lastHitPoint, this.tuning.scrubRadius * 1.15, delta * 0.05);
    }
  }

  private updatePlaying(delta: number): void {
    this.elapsed += delta;
    this.oinkCooldown -= delta;

    const activelyWashing = this.pointerDown && this.pointerOnPig;

    if (activelyWashing) {
      if (this.tool === 'soap') {
        this.applySoap(delta * 0.55);
        this.scrubIntensity = 0.35;
      } else if (this.tool === 'sponge') {
        const power = delta * (1.6 + this.foam * 3.4);
        const removed = this.scrubAt(power);
        this.scrubIntensity = removed > 0 ? Math.min(1, 0.4 + removed * 4) : 0.15;
        this.patience = Math.min(1, this.patience + this.tuning.patienceRestore * delta);
      } else {
        this.rinseAt(delta);
        this.scrubIntensity = 0.5;
        this.waterAgitation = Math.min(1, this.waterAgitation + delta * 3);
        this.patience = Math.min(1, this.patience + this.tuning.patienceRestore * delta * 0.6);
      }
    } else {
      this.scrubIntensity = Math.max(0, this.scrubIntensity - delta * 4);
      this.waterAgitation = Math.max(0, this.waterAgitation - delta * 1.5);
    }

    const drain =
      this.tuning.patienceDrain * delta - (activelyWashing ? this.tuning.patienceRestore * delta * 0.5 : 0);
    this.patience = Math.max(0, this.patience - drain);

    this.audio.setScrub(this.tool === 'sponge' && activelyWashing ? this.scrubIntensity : 0);

    if (this.tool === 'soap' && this.foam > 0.7 && this.pig.dirt > 0.05) {
      this.hud.setStatus('肥皂够啦，切换「搓泡泡」去搓泥！');
    } else if (this.pig.dirt <= DIRT_WIN_EPSILON && this.foam > FOAM_WIN_EPSILON) {
      this.hud.setStatus('泥巴没啦！用水把泡沫冲干净～');
    }

    this.pig.setFoam(this.foam);

    if (this.pig.dirt <= DIRT_WIN_EPSILON && this.foam <= FOAM_WIN_EPSILON) {
      this.win();
    } else if (this.patience <= 0) {
      this.fail();
    }
  }

  private win(): void {
    if (this.state !== 'playing') return;
    this.state = 'won';
    this.audio.setScrub(0);
    this.audio.win();
    this.pig.celebrate();
    this.particles.spawnFoam(new THREE.Vector3(0, 2, 0), 30, 1.6);
    const stars = this.elapsed < 60 ? 3 : this.elapsed < 95 ? 2 : 1;
    this.hud.showWin(this.elapsed, stars);
    this.publishDiagnostics();
  }

  private fail(): void {
    if (this.state !== 'playing') return;
    this.state = 'failed';
    this.audio.setScrub(0);
    this.audio.fail();
    this.audio.oink(0.6);
    this.pig.jumpOut();
    this.hud.showFail();
    this.publishDiagnostics();
  }

  private restart(): void {
    this.state = 'playing';
    this.elapsed = 0;
    this.foam = 0;
    this.patience = 1;
    this.scrubIntensity = 0;
    this.waterAgitation = 0;
    this.rng = createSeededRandom(1);
    this.pig.resetMud();
    this.pig.setFoam(0);
    this.pig.stabilizeVisuals();
    this.hud.hideOverlay();
    this.hud.selectTool(this.tool);
    this.hud.setStatus('先涂肥皂，再搓掉泥巴，最后冲水！');
    this.audio.uiClick();
    this.publishDiagnostics();
  }

  private update(delta: number, elapsed: number): void {
    if (this.pausedForScreenshot) {
      this.publishDiagnostics();
      return;
    }
    const animDelta = this.reducedMotion ? 0 : delta;
    const animElapsed = this.reducedMotion ? 0 : elapsed;

    this.resize();

    if (this.state === 'playing') {
      this.updatePlaying(delta);
    } else {
      this.audio.setScrub(0);
    }

    this.pig.update(animDelta, animElapsed, this.reducedMotion);
    this.bathroom.update(animDelta, animElapsed, this.reducedMotion, this.waterAgitation);
    this.particles.update(animDelta);

    this.updateCamera(delta, animElapsed);
    this.hud.update(this.pig.dirt, this.patience, this.elapsed);
    this.publishDiagnostics();
  }

  private updateCamera(delta: number, elapsed: number): void {
    void elapsed;
    if (this.reducedMotion) {
      this.controls.autoRotate = false;
    }
    if (!this.cameraTouched && !this.reducedMotion) {
      const lookX = this.pig.group.position.x * 0.35;
      this.controls.target.x += (lookX - this.controls.target.x) * Math.min(1, delta * 2);
    }
    this.controls.update();
  }

  private render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private createScene(): void {
    this.scene.background = new THREE.Color('#dff3f0');
    this.scene.fog = new THREE.Fog('#dff3f0', 18, 42);

    const hemi = new THREE.HemisphereLight('#fff7ec', '#9fc4bd', 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff2d8', 2.4);
    sun.position.set(6, 8, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 30;
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight('#cfe9ff', 0.7);
    fill.position.set(-5, 4, 6);
    this.scene.add(fill);

    const warm = new THREE.PointLight('#ffd9a0', 12, 14, 2);
    warm.position.set(4.5, 4.6, -5.5);
    this.scene.add(warm);

    this.scene.add(this.bathroom.group);
    this.scene.add(this.pig.group);
    this.scene.add(this.particles.group);

    this.pig.setBaseY(0.55);
    this.pig.setBaseXZ(0, -0.2);
    this.pig.group.scale.setScalar(0.95);
    this.camera.position.set(0, 4.8, 6.2);
    this.controls.target.set(0, 1.35, -0.2);
    this.controls.update();
  }

  private readonly resize = (): void => {
    resizeRenderer(this.renderer, this.camera, this.tuning.maxDpr);
  };

  private installTestHooks(): void {
    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (value: number) => {
        this.rng = createSeededRandom(value);
      },
      setState: (name: string) => {
        if (name === 'title') {
          this.state = 'title';
          this.hud.showIntro();
        } else if (name === 'active-play') {
          this.restart();
        } else if (name === 'complete') {
          this.restart();
          this.pig.clearMud();
          this.foam = 0;
          this.pig.setFoam(0);
          this.state = 'playing';
          this.win();
          this.hud.update(this.pig.dirt, this.patience, this.elapsed);
        } else if (name === 'failed') {
          this.restart();
          this.patience = 0;
          this.state = 'playing';
          this.fail();
          this.hud.update(this.pig.dirt, this.patience, this.elapsed);
        } else {
          throw new Error(`Unknown test state: ${name}`);
        }
        this.render();
        this.publishDiagnostics();
        return { state: name };
      },
      setPausedForScreenshot: (paused: boolean) => {
        this.pausedForScreenshot = paused;
      },
      setReducedMotion: (enabled: boolean) => {
        this.reducedMotion = enabled;
        if (enabled) {
          this.pig.stabilizeVisuals();
          this.controls.autoRotate = false;
        }
        this.controls.update();
        this.render();
        this.publishDiagnostics();
      },
      hideDebugUi: () => {
        /* no debug UI */
      },
    };
  }

  private publishDiagnostics(): void {
    const info = this.renderer.info;
    const headWorld = this.pig.getHeadWorldPosition(new THREE.Vector3());
    const projected = headWorld.project(this.camera);
    const pigScreen = {
      x: Math.round(((projected.x + 1) / 2) * this.canvas.clientWidth),
      y: Math.round(((1 - projected.y) / 2) * this.canvas.clientHeight),
    };

    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) + 1,
      elapsed: this.elapsed,
      dirt: this.pig.dirt,
      initialDirt: 1,
      mudVisible: this.pig.countAttachedMud(),
      foam: this.foam,
      patience: this.patience,
      cleanliness: Math.round((1 - this.pig.dirt) * 100),
      tool: this.tool,
      complete: this.state === 'won',
      failed: this.state === 'failed',
      pigScreen,
      renderer: {
        calls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      },
      canvas: {
        clientWidth: this.canvas.clientWidth,
        clientHeight: this.canvas.clientHeight,
        width: this.canvas.width,
        height: this.canvas.height,
        dpr: Math.min(window.devicePixelRatio || 1, this.tuning.maxDpr),
      },
    };
  }
}
