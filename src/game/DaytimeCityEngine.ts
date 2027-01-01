import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BRIBE_COST_TAKA,
  CASH_SPOTS,
  CITY_HALF_SIZE,
  FOOD_STALLS,
  INITIAL_SAFE_ZONE,
  MORNING_RIDDLES,
  ROAD_POSITIONS,
  ROAD_WIDTH,
  SISTER_MORNING_SPOT,
  VEHICLE_SPAWNS,
  type CityMarker,
  type FoodStallDef,
  type MorningHudSnapshot,
  type MorningRiddle,
} from './morningData';
import { StaticVoiceCache } from './ttsClient';

interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface VehicleEntity {
  id: string;
  kind: 'rickshaw' | 'car';
  occupied: boolean;
  driverGroup: THREE.Group | null;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  patrolAxis: 'x' | 'z';
  patrolDir: 1 | -1;
}

interface PedestrianEntity {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  x: number;
  z: number;
  yaw: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  minCoord: number;
  maxCoord: number;
  phase: number;
  bumpCooldown: number;
}

interface PoliceEntity {
  group: THREE.Group;
  redBar: THREE.Mesh;
  blueBar: THREE.Mesh;
  redMat: THREE.MeshStandardMaterial;
  blueMat: THREE.MeshStandardMaterial;
  wheels: THREE.Object3D[];
  x: number;
  z: number;
  yaw: number;
  speed: number;
}

interface RiddleLandmark {
  def: MorningRiddle;
  group: THREE.Group;
  beacon: THREE.Mesh;
  ring: THREE.Mesh;
  pillarMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
}

interface CashEntity {
  id: string;
  amount: number;
  x: number;
  z: number;
  collected: boolean;
  group: THREE.Group;
}

// Reusable scratch vectors to eliminate GC churn inside render loop
const _tmpVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();

class MorningAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private voiceCache = new StaticVoiceCache();
  private currentVoice: AudioBufferSourceNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenLfo: OscillatorNode | null = null;
  private muted = false;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = 1.05;
      this.voiceGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  preloadDayVoices(): void {
    if (!this.ctx) return;
    const files = [
      { id: 'day_intro', file: 'day_intro.mp3' },
      { id: 'day_riddle_ok', file: 'day_riddle_ok.mp3' },
      { id: 'day_riddle_wrong', file: 'day_riddle_wrong.mp3' },
      { id: 'day_hijack_warn', file: 'day_hijack_warn.mp3' },
      { id: 'day_police_5star', file: 'day_police_5star.mp3' },
      { id: 'day_bribe_done', file: 'day_bribe_done.mp3' },
      { id: 'day_sister_found', file: 'day_sister_found.mp3' },
      ...MORNING_RIDDLES.map((r) => ({ id: r.voiceId, file: r.voiceFile })),
    ];
    this.voiceCache.preloadLines(files, 99, this.ctx);
  }

  playVoice(lineId: string, file: string): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.voiceGain) return;
    const ctx = this.ctx;
    const gain = this.voiceGain;

    void this.voiceCache.getAudioBuffer(lineId, file, 99, ctx).then((buf) => {
      if (!buf || this.muted || !this.ctx || this.ctx.state === 'closed') return;
      if (this.currentVoice) {
        try {
          this.currentVoice.stop();
        } catch {
          // ignore
        }
        this.currentVoice = null;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(gain);
      src.onended = () => {
        if (this.currentVoice === src) this.currentVoice = null;
      };
      this.currentVoice = src;
      src.start();
    });
  }

  stopVoice(): void {
    if (this.currentVoice) {
      try {
        this.currentVoice.stop();
      } catch {
        // ignore
      }
      this.currentVoice = null;
    }
  }

  playTone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, freqEnd?: number): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
    }
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playHorn(kind: 'rickshaw' | 'car'): void {
    this.unlock();
    if (kind === 'rickshaw') {
      // Classic bright rickshaw double ring: "tring-tring!"
      this.playTone(2150, 0.14, 'triangle', 0.22, 2080);
      window.setTimeout(() => this.playTone(2220, 0.16, 'triangle', 0.2, 2120), 110);
    } else {
      // Compact city car dual-tone horn
      this.playTone(390, 0.26, 'sawtooth', 0.12);
      this.playTone(490, 0.26, 'sawtooth', 0.11);
    }
  }

  playCash(): void {
    this.unlock();
    this.playTone(880, 0.09, 'sine', 0.18, 1175);
    window.setTimeout(() => this.playTone(1320, 0.18, 'triangle', 0.18), 75);
  }

  playEat(): void {
    this.unlock();
    this.playTone(440, 0.08, 'triangle', 0.16, 620);
    window.setTimeout(() => this.playTone(660, 0.12, 'sine', 0.18, 880), 85);
  }

  playRiddleOk(): void {
    this.unlock();
    this.playTone(523.25, 0.12, 'triangle', 0.2);
    window.setTimeout(() => this.playTone(659.25, 0.12, 'triangle', 0.2), 110);
    window.setTimeout(() => this.playTone(783.99, 0.26, 'sine', 0.22), 220);
  }

  playRiddleWrong(): void {
    this.unlock();
    this.playTone(240, 0.18, 'sawtooth', 0.15, 190);
    window.setTimeout(() => this.playTone(170, 0.28, 'sawtooth', 0.16, 120), 160);
  }

  playWitnessAlert(): void {
    this.unlock();
    this.playTone(620, 0.1, 'square', 0.09, 920);
  }

  setSiren(active: boolean): void {
    if (!active) {
      if (this.sirenOsc) {
        try {
          this.sirenOsc.stop();
          this.sirenLfo?.stop();
        } catch {
          // ignore
        }
        this.sirenOsc.disconnect();
        this.sirenLfo?.disconnect();
        this.sirenGain?.disconnect();
        this.sirenOsc = null;
        this.sirenLfo = null;
        this.sirenGain = null;
      }
      return;
    }
    if (this.sirenOsc || !this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.value = 760;
    lfo.type = 'sine';
    lfo.frequency.value = 1.6;
    lfoGain.gain.value = 220;
    gain.gain.value = 0.065;

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    lfo.start();
    this.sirenOsc = osc;
    this.sirenLfo = lfo;
    this.sirenGain = gain;
  }

  dispose(): void {
    this.setSiren(false);
    this.stopVoice();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
  }
}

export class DaytimeCityEngine {
  private container: HTMLElement;
  private onHud: (snap: MorningHudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private audio = new MorningAudio();

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsedSeconds = 0;
  private animTime = 0;
  private hudTimer = 0;
  private resizeObserver: ResizeObserver;

  // Game State
  private phase: 'playing' | 'paused' | 'victory' = 'playing';
  private playerX = INITIAL_SAFE_ZONE.x;
  private playerZ = INITIAL_SAFE_ZONE.z;
  private playerYaw = Math.PI; // looking down the sunny avenue
  private cameraYaw = Math.PI;
  private cameraPitch = 0.24;
  private running = false;
  private energy = 100;
  private taka = 250;
  private wantedStars = 0;
  private policeActive = false;
  private policeAlertBn: string | null = null;
  private policeAlertTimer = 0;
  private starDecayTimer = 0;

  private safeZone = { ...INITIAL_SAFE_ZONE };
  private solvedIds = new Set<string>();
  private activeRiddle: MorningRiddle | null = null;
  private riddleFeedback: { ok: boolean; textBn: string } | null = null;
  private riddleResultTimer = 0;
  private dismissedRiddleId: string | null = null;
  private sisterUnlocked = false;
  private sisterFound = false;
  private toastBn: string | null = null;
  private toastTimer = 0;
  private introPlayed = false;

  // Input
  private joyX = 0;
  private joyY = 0;
  private keys = new Set<string>();

  // Entities
  private colliders: AABB[] = [];
  private clouds: THREE.Group[] = [];
  private vehicles: VehicleEntity[] = [];
  private activeVehicle: VehicleEntity | null = null;
  private peds: PedestrianEntity[] = [];
  private police: PoliceEntity[] = [];
  private riddleLandmarks: RiddleLandmark[] = [];
  private cashEntities: CashEntity[] = [];
  private playerGroup!: THREE.Group;
  private playerParts!: {
    leftLeg: THREE.Object3D;
    rightLeg: THREE.Object3D;
    leftArm: THREE.Object3D;
    rightArm: THREE.Object3D;
  };
  private sisterGroup!: THREE.Group;
  private sisterBeacon!: THREE.Mesh;
  private sisterArm!: THREE.Object3D;
  private sisterLightRing!: THREE.Mesh;
  private safeZoneRing!: THREE.Mesh;

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === 'e') this.triggerNearby();
    if (k === 'f') this.exitVehicle();
    if (k === 'h') this.playHorn();
    if (k === 'escape') this.togglePause();
  };
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
  };

  constructor(container: HTMLElement, onHud: (snap: MorningHudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;

    // Detect software WebGL strictly for rendering cost / pacing
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.3));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // Bright morning Bangladesh sky + soft distance haze
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88c7f5);
    this.scene.fog = new THREE.Fog(0xbce0f7, 56, 165);

    // Procedural studio reflections for cars, chrome, rickshaw trim
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.2, 240);

    // Warm morning sun + cool sky/ground fill
    const hemi = new THREE.HemisphereLight(0xaad9ff, 0x6c8052, 1.12);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 1.65);
    this.sunLight.position.set(36, 54, 24);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(512, 512);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.buildSkyAndSun();
    this.buildTerrainAndRoads();
    this.buildCityBlocks();
    this.buildFoodStalls();
    this.buildRiddleLandmarks();
    this.buildCashPickups();
    this.buildSister();
    this.buildVehicles();
    this.buildPedestrians();
    this.buildPoliceUnits();
    this.buildPlayer();
    this.buildSafeZoneRing();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    this.showToast('সকালের শহরে স্বাগতম! ৫টি ধাঁধা সমাধান করে বোনকে খুঁজে বের করো।', 4.5);
    this.emitHud(true);

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private buildSkyAndSun(): void {
    // Soft glowing morning sun disc high in the east sky
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(7.5, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff5c8 })
    );
    sunDisc.position.set(115, 78, -90);
    this.scene.add(sunDisc);

    // Composite drifting white low-poly clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0,
    });
    const puffGeo = new THREE.SphereGeometry(1, 8, 6);
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const puffs = 3 + (i % 2);
      for (let p = 0; p < puffs; p++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        m.position.set((p - 1) * 3.4, (p % 2) * 1.1, (p % 3 - 1) * 0.9);
        m.scale.set(3.2 + (p % 2) * 1.1, 1.5 + (p % 2) * 0.5, 2.5);
        g.add(m);
      }
      g.position.set(
        -95 + ((i * 37) % 190),
        34 + (i % 4) * 5,
        -85 + ((i * 53) % 170)
      );
      this.scene.add(g);
      this.clouds.push(g);
    }
  }

  private buildTerrainAndRoads(): void {
    // Wide extended green meadow extending far into horizon fog (no boxed floating walls)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 340),
      new THREE.MeshStandardMaterial({ color: 0x6b9352, roughness: 0.96, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Subtle sunlit asphalt texture using canvas
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 128;
    roadCanvas.height = 128;
    const rctx = roadCanvas.getContext('2d');
    if (rctx) {
      rctx.fillStyle = '#474c54';
      rctx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 240; i++) {
        const shade = 62 + ((i * 17) % 24);
        rctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
        rctx.fillRect((i * 29) % 128, (i * 47) % 128, 2, 2);
      }
    }
    const roadTex = new THREE.CanvasTexture(roadCanvas);
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(16, 2);
    roadTex.colorSpace = THREE.SRGBColorSpace;
    roadTex.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    const asphaltMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: 0xc8c0ae,
      roughness: 0.92,
      metalness: 0,
    });
    const dashMat = new THREE.MeshBasicMaterial({ color: 0xf6c945 });

    const roadLen = CITY_HALF_SIZE * 2 + 12;
    const swWidth = ROAD_WIDTH + 3.2;

    // Horizontal & vertical grid avenues
    for (const pos of ROAD_POSITIONS) {
      const swH = new THREE.Mesh(new THREE.BoxGeometry(roadLen, 0.06, swWidth), sidewalkMat);
      swH.position.set(0, 0.03, pos);
      swH.receiveShadow = true;
      this.scene.add(swH);

      const rdH = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, ROAD_WIDTH), asphaltMat);
      rdH.rotation.x = -Math.PI / 2;
      rdH.position.set(0, 0.085, pos);
      rdH.receiveShadow = true;
      this.scene.add(rdH);

      const swV = new THREE.Mesh(new THREE.BoxGeometry(swWidth, 0.06, roadLen), sidewalkMat);
      swV.position.set(pos, 0.03, 0);
      swV.receiveShadow = true;
      this.scene.add(swV);

      const rdV = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen), asphaltMat);
      rdV.rotation.x = -Math.PI / 2;
      rdV.position.set(pos, 0.09, 0);
      rdV.receiveShadow = true;
      this.scene.add(rdV);

      // Dashed yellow center markings (skip intersections lightly)
      for (let t = -CITY_HALF_SIZE + 4; t <= CITY_HALF_SIZE - 4; t += 7.5) {
        if (ROAD_POSITIONS.some((rp) => Math.abs(t - rp) < 5.6)) continue;
        const dH = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.24), dashMat);
        dH.rotation.x = -Math.PI / 2;
        dH.position.set(t, 0.1, pos);
        this.scene.add(dH);

        const dV = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 3.2), dashMat);
        dV.rotation.x = -Math.PI / 2;
        dV.position.set(pos, 0.105, t);
        this.scene.add(dV);
      }
    }
  }

  private buildCityBlocks(): void {
    // 9 sunny Bangladeshi neighborhood blocks centered between roads
    const blockCenters = [-32, 0, 32];
    const palette = [0xf2dfc0, 0xe7b9a4, 0xc9dff0, 0xd8e8c8, 0xf2e8c9, 0xdfd0e8, 0xf5c99f];
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.78 });
    const winMat = new THREE.MeshStandardMaterial({ color: 0x2a4563, roughness: 0.22, metalness: 0.45 });
    const roofTankMat = new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.55, metalness: 0.3 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x6c6e70, roughness: 0.8 });

    // Instanced trees around blocks & natural outer forest perimeter
    const trunkPositions: Array<{ x: number; z: number; s: number }> = [];

    let bIdx = 0;
    for (const bx of blockCenters) {
      for (const bz of blockCenters) {
        // Leave central courtyard space at (-32, -32) near sister spot open as a bright park!
        if (bx === -32 && bz === -32) {
          // Shishu Park (শিশু পার্ক) with grass & trees
          const parkPad = new THREE.Mesh(
            new THREE.BoxGeometry(19, 0.1, 19),
            new THREE.MeshStandardMaterial({ color: 0x569648, roughness: 0.94 })
          );
          parkPad.position.set(bx, 0.05, bz);
          parkPad.receiveShadow = true;
          this.scene.add(parkPad);
          trunkPositions.push(
            { x: bx - 6, z: bz - 5, s: 1.1 },
            { x: bx + 6, z: bz - 6, s: 1.0 },
            { x: bx + 5, z: bz + 6, s: 1.2 },
            { x: bx - 5, z: bz + 5, s: 0.95 }
          );
          continue;
        }

        // 2 composite colorful Bangladeshi buildings per block
        const offsets =
          (bIdx % 2 === 0)
            ? [
                { ox: -4.4, oz: -3.2, bw: 8.6, bd: 9.2, bh: 7 + (bIdx % 3) * 3.1 },
                { ox: 4.8, oz: 3.4, bw: 8.2, bd: 8.6, bh: 6.2 + ((bIdx + 1) % 3) * 3.4 },
              ]
            : [
                { ox: -4.4, oz: 3.4, bw: 8.4, bd: 8.4, bh: 9.4 + (bIdx % 2) * 2.8 },
                { ox: 4.8, oz: -3.2, bw: 8.0, bd: 9.0, bh: 5.8 + (bIdx % 3) * 2.8 },
              ];

        for (let k = 0; k < offsets.length; k++) {
          const o = offsets[k];
          const cx = bx + o.ox;
          const cz = bz + o.oz;
          const col = palette[(bIdx + k * 2) % palette.length];
          const grp = this.createBuilding(o.bw, o.bh, o.bd, col, trimMat, winMat, roofTankMat, k === 0 ? 0xc0523d : 0x2f7e62);
          grp.position.set(cx, 0, cz);
          this.scene.add(grp);

          this.colliders.push({
            minX: cx - o.bw / 2 - 0.35,
            maxX: cx + o.bw / 2 + 0.35,
            minZ: cz - o.bd / 2 - 0.35,
            maxZ: cz + o.bd / 2 + 0.35,
          });
        }

        // Street tree + electric pole at block edge
        trunkPositions.push({ x: bx - 8.2, z: bz + 8.0, s: 0.9 + (bIdx % 3) * 0.14 });
        trunkPositions.push({ x: bx + 8.2, z: bz - 8.0, s: 1.0 + (bIdx % 2) * 0.18 });

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6), poleMat);
        pole.position.set(bx - 8.8, 3.1, bz - 8.8);
        this.scene.add(pole);

        bIdx++;
      }
    }

    // Outer natural treeline boundary fading into morning fog
    for (let i = 0; i < 44; i++) {
      const ang = (i / 44) * Math.PI * 2;
      const rad = CITY_HALF_SIZE + 12 + (i % 3) * 8;
      trunkPositions.push({
        x: Math.cos(ang) * rad,
        z: Math.sin(ang) * rad,
        s: 1.2 + (i % 3) * 0.32,
      });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.8, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4b32, roughness: 0.94 });
    const leafGeo = new THREE.DodecahedronGeometry(1.75, 0);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7d39, roughness: 0.88 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkPositions.length);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, trunkPositions.length);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    trunkPositions.forEach((p, i) => {
      dummy.position.set(p.x, 1.4 * p.s, p.z);
      dummy.scale.set(p.s, p.s, p.s);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, 3.5 * p.s, p.z);
      dummy.scale.set(p.s * 1.08, p.s * 0.9, p.s * 1.08);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);

      tint.setHSL(0.28 + ((i * 7) % 10) * 0.008, 0.44, 0.35 + (i % 3) * 0.06);
      leaves.setColorAt(i, tint);
    });
    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    this.scene.add(trunks, leaves);
  }

  private createBuilding(
    w: number,
    h: number,
    d: number,
    wallColor: number,
    trimMat: THREE.MeshStandardMaterial,
    winMat: THREE.MeshStandardMaterial,
    tankMat: THREE.MeshStandardMaterial,
    awningColor: number
  ): THREE.Group {
    const grp = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.86, metalness: 0.02 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h / 2;
    body.castShadow = !this.isSoftwareGl;
    body.receiveShadow = true;
    grp.add(body);

    // Roof parapet trim
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.42, d + 0.35), trimMat);
    parapet.position.y = h + 0.21;
    grp.add(parapet);

    // Roof water tank (iconic Dhaka rooftop silhouette)
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.35, 8), tankMat);
    tank.position.set(w * 0.22, h + 1.08, -d * 0.18);
    grp.add(tank);

    // Ground floor shop awning
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.78, 0.18, 1.35),
      new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.72 })
    );
    awning.position.set(0, 2.75, d / 2 + 0.55);
    awning.rotation.x = 0.18;
    grp.add(awning);

    // Recessed glossy windows on front & back faces
    const floors = Math.max(1, Math.floor((h - 2.6) / 2.6));
    const winGeo = new THREE.BoxGeometry(1.15, 1.25, 0.12);
    for (let f = 0; f < floors; f++) {
      const wy = 4.1 + f * 2.55;
      for (const side of [-1, 1]) {
        for (const ox of [-w * 0.26, 0, w * 0.26]) {
          const win = new THREE.Mesh(winGeo, winMat);
          win.position.set(ox, wy, side * (d / 2 + 0.02));
          grp.add(win);
        }
      }
      // Subtle balcony ledge
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.16, 0.45), trimMat);
      ledge.position.set(0, wy - 0.75, d / 2 + 0.18);
      grp.add(ledge);
    }

    return grp;
  }

  private buildFoodStalls(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2b, roughness: 0.88 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, roughness: 0.35, metalness: 0.7 });

    for (const def of FOOD_STALLS) {
      const grp = this.createFoodStallMesh(def, woodMat, metalMat);
      grp.position.set(def.x, 0, def.z);
      this.scene.add(grp);
    }
  }

  private createFoodStallMesh(
    def: FoodStallDef,
    woodMat: THREE.MeshStandardMaterial,
    metalMat: THREE.MeshStandardMaterial
  ): THREE.Group {
    const g = new THREE.Group();
    const cartMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.62 });

    // Cart counter + base
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.95, 1.25), cartMat);
    counter.position.y = 0.85;
    counter.castShadow = !this.isSoftwareGl;
    g.add(counter);

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.12, 1.38), woodMat);
    top.position.y = 1.38;
    g.add(top);

    // Legs & wheels
    for (const sx of [-0.95, 0.95]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 10), metalMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.32, 0);
      g.add(wheel);
    }

    // Umbrella pole + colorful canopy
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.75, 6), metalMat);
    pole.position.set(0, 1.9, 0);
    g.add(pole);

    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.05, 0.85, 8), cartMat);
    canopy.position.set(0, 3.25, 0);
    g.add(canopy);

    // Snack tray glowing gently so stalls pop cleanly in daylight
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.24, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0x5c3c00, emissiveIntensity: 0.35, roughness: 0.45 })
    );
    tray.position.set(-0.4, 1.54, 0.1);
    g.add(tray);

    return g;
  }

  private buildRiddleLandmarks(): void {
    for (const r of MORNING_RIDDLES) {
      const g = new THREE.Group();
      g.position.set(r.x, 0, r.z);

      const pillarMat = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.48, metalness: 0.22 });
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.28, 12), pillarMat);
      pedestal.position.y = 0.14;
      g.add(pedestal);

      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd447, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.85, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.16;
      g.add(ring);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: 0xffd84d,
        emissive: 0xe69500,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.4,
      });
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), beaconMat);
      beacon.position.y = 2.45;
      g.add(beacon);

      this.scene.add(g);
      this.riddleLandmarks.push({ def: r, group: g, beacon, ring, pillarMat, beaconMat, ringMat });
    }
  }

  private buildCashPickups(): void {
    const billMat = new THREE.MeshStandardMaterial({
      color: 0x3ec96b,
      emissive: 0x166630,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xf6c945, roughness: 0.35, metalness: 0.5 });

    for (const c of CASH_SPOTS) {
      const g = new THREE.Group();
      const stack = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.26, 0.45), billMat);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.29, 0.48), bandMat);
      g.add(stack, band);
      g.position.set(c.x, 1.05, c.z);
      this.scene.add(g);
      this.cashEntities.push({ id: c.id, amount: c.amount, x: c.x, z: c.z, collected: false, group: g });
    }
  }

  private buildSister(): void {
    const char = this.createHumanoid(0xf26ca7, 0xf2c7a0, 0x341c14, 0.82);
    this.sisterGroup = char.group;
    this.sisterArm = char.rightArm;
    this.sisterGroup.position.set(SISTER_MORNING_SPOT.x, 0, SISTER_MORNING_SPOT.z);

    this.sisterLightRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.65, 24),
      new THREE.MeshBasicMaterial({ color: 0xff80b5, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    this.sisterLightRing.rotation.x = -Math.PI / 2;
    this.sisterLightRing.position.y = 0.14;
    this.sisterGroup.add(this.sisterLightRing);

    this.sisterBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.65, 14, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff9ec7, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false })
    );
    this.sisterBeacon.position.y = 7;
    this.sisterGroup.add(this.sisterBeacon);

    this.scene.add(this.sisterGroup);
  }

  private buildSafeZoneRing(): void {
    this.safeZoneRing = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.25, 28),
      new THREE.MeshBasicMaterial({ color: 0x45e08a, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    this.safeZoneRing.rotation.x = -Math.PI / 2;
    this.safeZoneRing.position.set(this.safeZone.x, 0.13, this.safeZone.z);
    this.scene.add(this.safeZoneRing);
  }

  private createHumanoid(shirtCol: number, skinCol: number, hairCol: number, scale = 1) {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtCol, roughness: 0.8 });
    const pantMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.85 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.9 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.3), shirtMat);
    torso.position.y = 1.1;
    torso.castShadow = !this.isSoftwareGl;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), skinMat);
    head.position.y = 1.66;
    group.add(head);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.y = 1.69;
    group.add(hair);

    const legGeo = new THREE.BoxGeometry(0.2, 0.72, 0.22);
    const leftLeg = new THREE.Object3D();
    leftLeg.position.set(-0.14, 0.72, 0);
    const lMesh = new THREE.Mesh(legGeo, pantMat);
    lMesh.position.y = -0.36;
    leftLeg.add(lMesh);
    group.add(leftLeg);

    const rightLeg = new THREE.Object3D();
    rightLeg.position.set(0.14, 0.72, 0);
    const rMesh = new THREE.Mesh(legGeo, pantMat);
    rMesh.position.y = -0.36;
    rightLeg.add(rMesh);
    group.add(rightLeg);

    const armGeo = new THREE.BoxGeometry(0.16, 0.56, 0.16);
    const leftArm = new THREE.Object3D();
    leftArm.position.set(-0.37, 1.38, 0);
    const laMesh = new THREE.Mesh(armGeo, shirtMat);
    laMesh.position.y = -0.26;
    leftArm.add(laMesh);
    group.add(leftArm);

    const rightArm = new THREE.Object3D();
    rightArm.position.set(0.37, 1.38, 0);
    const raMesh = new THREE.Mesh(armGeo, shirtMat);
    raMesh.position.y = -0.26;
    rightArm.add(raMesh);
    group.add(rightArm);

    group.scale.setScalar(scale);
    return { group, leftLeg, rightLeg, leftArm, rightArm };
  }

  private buildPlayer(): void {
    const p = this.createHumanoid(0x2878d4, 0xd9a075, 0x1b1512, 1.0);
    // Small yellow backpack for clear third-person silhouette
    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.48, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xe69f2e, roughness: 0.78 })
    );
    pack.position.set(0, 1.12, -0.24);
    p.group.add(pack);

    this.playerGroup = p.group;
    this.playerParts = { leftLeg: p.leftLeg, rightLeg: p.rightLeg, leftArm: p.leftArm, rightArm: p.rightArm };
    this.playerGroup.position.set(this.playerX, 0, this.playerZ);
    this.scene.add(this.playerGroup);
  }

  private buildVehicles(): void {
    for (const def of VEHICLE_SPAWNS) {
      const built = def.kind === 'rickshaw' ? this.createRickshawMesh(def.color) : this.createCarMesh(def.color);
      built.group.position.set(def.x, 0, def.z);
      built.group.rotation.y = def.yaw;
      let driverGroup: THREE.Group | null = null;
      if (def.occupied) {
        const d = this.createHumanoid(0xe6d5b8, 0xc78f66, 0x1e1815, 0.85);
        d.group.position.set(0, def.kind === 'rickshaw' ? 0.35 : 0.25, def.kind === 'rickshaw' ? 0.55 : -0.15);
        built.group.add(d.group);
        driverGroup = d.group;
      }
      this.scene.add(built.group);

      const patrolAxis: 'x' | 'z' = Math.abs(Math.sin(def.yaw)) > 0.5 ? 'x' : 'z';
      this.vehicles.push({
        id: def.id,
        kind: def.kind,
        occupied: def.occupied,
        driverGroup,
        group: built.group,
        wheels: built.wheels,
        x: def.x,
        z: def.z,
        yaw: def.yaw,
        speed: def.occupied ? (def.kind === 'rickshaw' ? 3.2 : 5.4) : 0,
        steer: 0,
        patrolAxis,
        patrolDir: 1,
      });
    }
  }

  private createRickshawMesh(color: number): { group: THREE.Group; wheels: THREE.Object3D[] } {
    const g = new THREE.Group();
    const wheels: THREE.Object3D[] = [];
    const paintMat = new THREE.MeshStandardMaterial({ color, roughness: 0.48, metalness: 0.15 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x3b4047, roughness: 0.35, metalness: 0.72 });
    const hoodMat = new THREE.MeshStandardMaterial({ color: 0xe64963, roughness: 0.72 });
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12);

    // Base chassis
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 2.05), paintMat);
    base.position.y = 0.55;
    base.castShadow = !this.isSoftwareGl;
    g.add(base);

    // Passenger seat + colorful folding hood canopy
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.42, 0.72), new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.85 }));
    seat.position.set(0, 0.88, -0.45);
    g.add(seat);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.12, 1.02), hoodMat);
    hood.position.set(0, 1.48, -0.42);
    g.add(hood);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 1.08), new THREE.MeshStandardMaterial({ color: 0xffd15c, roughness: 0.35 }));
    trim.position.set(0, 2.06, -0.42);
    g.add(trim);

    // Handlebar front stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6), metalMat);
    stem.position.set(0, 0.95, 0.86);
    g.add(stem);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.78, 6), metalMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.38, 0.86);
    g.add(bar);

    // 3 wheels
    const wCoords: Array<[number, number, number]> = [
      [-0.64, 0.42, -0.58],
      [0.64, 0.42, -0.58],
      [0, 0.42, 0.88],
    ];
    for (const [wx, wy, wz] of wCoords) {
      const w = new THREE.Mesh(wheelGeo, metalMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      g.add(w);
      wheels.push(w);
    }

    return { group: g, wheels };
  }

  private createCarMesh(color: number): { group: THREE.Group; wheels: THREE.Object3D[] } {
    const g = new THREE.Group();
    const wheels: THREE.Object3D[] = [];
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.42 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x20354a, roughness: 0.14, metalness: 0.65 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.86 });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff5c0 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.66, 3.85), bodyMat);
    chassis.position.y = 0.68;
    chassis.castShadow = !this.isSoftwareGl;
    g.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.62, 1.98), glassMat);
    cabin.position.set(0, 1.3, -0.15);
    g.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 1.88), bodyMat);
    roof.position.set(0, 1.62, -0.15);
    g.add(roof);

    // Headlights & taillights
    for (const sx of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), headMat);
      hl.position.set(sx, 0.72, 1.93);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), tailMat);
      tl.position.set(sx, 0.74, -1.93);
      g.add(tl);
    }

    // 4 wheels
    const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.24, 12);
    const wCoords: Array<[number, number, number]> = [
      [-0.95, 0.38, 1.15],
      [0.95, 0.38, 1.15],
      [-0.95, 0.38, -1.15],
      [0.95, 0.38, -1.15],
    ];
    for (const [wx, wy, wz] of wCoords) {
      const w = new THREE.Mesh(wGeo, tireMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, wy, wz);
      g.add(w);
      wheels.push(w);
    }

    return { group: g, wheels };
  }

  private buildPedestrians(): void {
    const shirts = [0xe07a5f, 0x3d405b, 0x81b29a, 0xf2cc8f, 0x9b5de5, 0x00bbf9];
    for (let i = 0; i < 10; i++) {
      const road = ROAD_POSITIONS[i % ROAD_POSITIONS.length];
      const axis: 'x' | 'z' = i % 2 === 0 ? 'x' : 'z';
      const side = (i % 4 < 2 ? 1 : -1) * (ROAD_WIDTH / 2 + 1.05);
      const span = -52 + ((i * 23) % 104);
      const x = axis === 'x' ? span : road + side;
      const z = axis === 'x' ? road + side : span;

      const h = this.createHumanoid(shirts[i % shirts.length], 0xc9936d, 0x1d1714, 0.96);
      h.group.position.set(x, 0, z);
      this.scene.add(h.group);

      this.peds.push({
        group: h.group,
        leftLeg: h.leftLeg,
        rightLeg: h.rightLeg,
        leftArm: h.leftArm,
        rightArm: h.rightArm,
        x,
        z,
        yaw: axis === 'x' ? Math.PI / 2 : 0,
        axis,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 1.45 + (i % 3) * 0.25,
        minCoord: -60,
        maxCoord: 60,
        phase: i * 1.3,
        bumpCooldown: 0,
      });
    }
  }

  private buildPoliceUnits(): void {
    for (let i = 0; i < 2; i++) {
      const built = this.createCarMesh(0x1f3a68);
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.96, 0.16, 3.88),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
      );
      stripe.position.y = 0.72;
      built.group.add(stripe);

      const redMat = new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff1111, emissiveIntensity: 1.4 });
      const blueMat = new THREE.MeshStandardMaterial({ color: 0x2980ff, emissive: 0x1166ff, emissiveIntensity: 1.4 });
      const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.34), redMat);
      redBar.position.set(-0.34, 1.76, -0.15);
      const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.34), blueMat);
      blueBar.position.set(0.34, 1.76, -0.15);
      built.group.add(redBar, blueBar);

      built.group.visible = false;
      this.scene.add(built.group);

      this.police.push({
        group: built.group,
        redBar,
        blueBar,
        redMat,
        blueMat,
        wheels: built.wheels,
        x: 60,
        z: 60,
        yaw: 0,
        speed: 0,
      });
    }
  }

  // Public Controls API
  setJoystick(x: number, y: number): void {
    this.joyX = x;
    this.joyY = y;
    if (!this.introPlayed && (Math.abs(x) > 0.1 || Math.abs(y) > 0.1)) {
      this.introPlayed = true;
      this.audio.unlock();
      this.audio.preloadDayVoices();
      this.audio.playVoice('day_intro', 'day_intro.mp3');
    }
  }

  rotateCamera(dyaw: number, dpitch: number): void {
    this.cameraYaw -= dyaw;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dpitch, 0.08, 0.68);
  }

  toggleRunning(): void {
    this.running = !this.running;
    this.emitHud(true);
  }

  toggleMute(): void {
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud(true);
  }

  togglePause(): void {
    if (this.phase === 'victory') return;
    this.phase = this.phase === 'paused' ? 'playing' : 'paused';
    if (this.phase === 'paused') {
      this.audio.setSiren(false);
    } else if (this.policeActive) {
      this.audio.setSiren(true);
    }
    this.emitHud(true);
  }

  playHorn(): void {
    if (this.activeVehicle) {
      this.audio.playHorn(this.activeVehicle.kind);
    }
  }

  exitVehicle(): void {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    const sideX = Math.cos(v.yaw) * 1.9;
    const sideZ = -Math.sin(v.yaw) * 1.9;
    this.playerX = THREE.MathUtils.clamp(v.x + sideX, -CITY_HALF_SIZE, CITY_HALF_SIZE);
    this.playerZ = THREE.MathUtils.clamp(v.z + sideZ, -CITY_HALF_SIZE, CITY_HALF_SIZE);
    this.playerYaw = v.yaw;
    v.speed = 0;
    this.activeVehicle = null;
    this.playerGroup.visible = true;
    this.emitHud(true);
  }

  triggerNearby(): void {
    if (this.phase !== 'playing' || this.activeRiddle) return;
    this.audio.unlock();
    if (!this.introPlayed) {
      this.introPlayed = true;
      this.audio.preloadDayVoices();
    }

    // 1. Check Sister when unlocked
    if (this.sisterUnlocked && !this.sisterFound) {
      if (Math.hypot(this.playerX - SISTER_MORNING_SPOT.x, this.playerZ - SISTER_MORNING_SPOT.z) < 4.5) {
        this.sisterFound = true;
        this.phase = 'victory';
        this.audio.setSiren(false);
        this.audio.playRiddleOk();
        this.audio.playVoice('day_sister_found', 'day_sister_found.mp3');
        this.emitHud(true);
        return;
      }
    }

    // 2. Check unsolved Riddle landmarks
    for (const lm of this.riddleLandmarks) {
      if (this.solvedIds.has(lm.def.id)) continue;
      if (Math.hypot(this.playerX - lm.def.x, this.playerZ - lm.def.z) < 4.2) {
        this.openRiddle(lm.def);
        return;
      }
    }

    // 3. Check Street Food Stalls
    for (const f of FOOD_STALLS) {
      if (Math.hypot(this.playerX - f.x, this.playerZ - f.z) < 4.0) {
        if (this.taka < f.costTaka) {
          this.showToast(`টাকা কম! ${f.itemBn} খেতে ৳${f.costTaka} লাগবে।`, 2.8);
          this.audio.playRiddleWrong();
        } else {
          this.taka -= f.costTaka;
          this.energy = Math.min(100, this.energy + f.energyGain);
          this.audio.playEat();
          this.showToast(`${f.itemBn} খেয়ে শক্তি বাড়ল! (+${f.energyGain}%)`, 2.6);
        }
        this.emitHud(true);
        return;
      }
    }

    // 4. Check Vehicles (Enter empty / Hijack occupied)
    if (!this.activeVehicle) {
      let closest: VehicleEntity | null = null;
      let bestDist = 4.2;
      for (const v of this.vehicles) {
        const d = Math.hypot(this.playerX - v.x, this.playerZ - v.z);
        if (d < bestDist) {
          bestDist = d;
          closest = v;
        }
      }
      if (closest) {
        if (closest.occupied) {
          closest.occupied = false;
          if (closest.driverGroup) {
            closest.driverGroup.visible = false;
            closest.driverGroup = null;
          }
          this.audio.playWitnessAlert();
          this.audio.playVoice('day_hijack_warn', 'day_hijack_warn.mp3');
          this.addWantedStars(2, 'পথচারী দেখে ফেলেছে! পুলিশে রিপোর্ট হয়েছে।');
        }
        this.activeVehicle = closest;
        this.playerGroup.visible = false;
        this.cameraYaw = closest.yaw;
        this.audio.playHorn(closest.kind);
        this.showToast(
          closest.kind === 'rickshaw' ? 'রিকশা চালাচ্ছ! হর্ন বা নামো বাটন ব্যবহার করো।' : 'গাড়ি চালাচ্ছ! হর্ন বা নামো বাটন ব্যবহার করো।',
          2.6
        );
        this.emitHud(true);
      }
    }
  }

  private addWantedStars(amount: number, alertText: string): void {
    const prev = this.wantedStars;
    this.wantedStars = Math.min(5, this.wantedStars + amount);
    this.starDecayTimer = 18;
    this.policeAlertBn = alertText;
    this.policeAlertTimer = 3.5;

    // CRITICAL RULE: Police only spawn & chase when wantedStars hits 5!
    if (this.wantedStars === 5 && prev < 5) {
      this.activateFiveStarPolice();
    } else if (this.wantedStars < 5) {
      this.showToast(`${alertText} (${this.wantedStars}/৫ স্টার)`, 2.8);
    }
  }

  private activateFiveStarPolice(): void {
    this.policeActive = true;
    this.policeAlertBn = '৫ স্টার! পুলিশ ধাওয়া করছে — ৳৫০০ ঘুষ দিয়ে বাঁচতে পারো!';
    this.policeAlertTimer = 8;
    this.audio.setSiren(true);
    this.audio.playVoice('day_police_5star', 'day_police_5star.mp3');
    this.showToast('ফাইভ স্টার অ্যালার্ট! পুলিশ বেরিয়েছে!', 3.8);

    this.police.forEach((p, idx) => {
      const ang = this.playerYaw + (idx === 0 ? 0.8 : -0.8);
      p.x = THREE.MathUtils.clamp(this.playerX + Math.sin(ang) * 32, -CITY_HALF_SIZE + 4, CITY_HALF_SIZE - 4);
      p.z = THREE.MathUtils.clamp(this.playerZ + Math.cos(ang) * 32, -CITY_HALF_SIZE + 4, CITY_HALF_SIZE - 4);
      p.yaw = Math.atan2(this.playerX - p.x, this.playerZ - p.z);
      p.speed = 9.5;
      p.group.position.set(p.x, 0, p.z);
      p.group.rotation.y = p.yaw;
      p.group.visible = true;
    });
  }

  private clearPolice(): void {
    this.wantedStars = 0;
    this.policeActive = false;
    this.policeAlertBn = null;
    this.audio.setSiren(false);
    for (const p of this.police) {
      p.group.visible = false;
    }
  }

  bribePolice(): void {
    if (!this.policeActive) return;
    if (this.taka < BRIBE_COST_TAKA) {
      this.showToast(`ঘুষ দেওয়ার জন্য ৳${BRIBE_COST_TAKA} দরকার! রাস্তায় টাকা সংগ্রহ করো বা ধাঁধা সমাধান করো।`, 3.0);
      this.audio.playRiddleWrong();
      this.emitHud(true);
      return;
    }
    this.taka -= BRIBE_COST_TAKA;
    this.clearPolice();
    this.audio.playCash();
    this.audio.playVoice('day_bribe_done', 'day_bribe_done.mp3');
    this.showToast('৳৫০০ ঘুষ দিয়ে ছাড়া পেলে! সব স্টার মুছে গেছে।', 3.4);
    this.emitHud(true);
  }

  private openRiddle(r: MorningRiddle): void {
    this.activeRiddle = r;
    this.riddleFeedback = null;
    this.riddleResultTimer = 0;
    this.joyX = 0;
    this.joyY = 0;
    this.audio.playVoice(r.voiceId, r.voiceFile);
    this.emitHud(true);
  }

  replayRiddleVoice(): void {
    if (!this.activeRiddle) return;
    this.audio.playVoice(this.activeRiddle.voiceId, this.activeRiddle.voiceFile);
  }

  closeRiddle(): void {
    if (this.activeRiddle && !this.riddleFeedback) {
      this.dismissedRiddleId = this.activeRiddle.id;
    }
    this.activeRiddle = null;
    this.riddleFeedback = null;
    this.emitHud(true);
  }

  answerRiddle(optionIndex: number): void {
    if (!this.activeRiddle || this.riddleFeedback) return;
    const r = this.activeRiddle;
    if (optionIndex === r.correctIndex) {
      this.solvedIds.add(r.id);
      this.taka += r.rewardTaka;
      this.safeZone = { nameBn: r.landmarkBn, x: r.x, z: r.z };
      this.safeZoneRing.position.set(r.x, 0.13, r.z);

      // Update landmark visuals to emerald green solved state
      const lm = this.riddleLandmarks.find((l) => l.def.id === r.id);
      if (lm) {
        lm.pillarMat.color.setHex(0x2eb872);
        lm.beaconMat.color.setHex(0x5ef0a2);
        lm.beaconMat.emissive.setHex(0x1f8f53);
        lm.ringMat.color.setHex(0x45e08a);
      }

      this.audio.playRiddleOk();
      this.audio.playVoice('day_riddle_ok', 'day_riddle_ok.mp3');
      this.riddleFeedback = {
        ok: true,
        textBn: `সঠিক! +৳${r.rewardTaka} · ম্যাপে টিক চিহ্ন ও নতুন সেভ জোন!`,
      };
      this.riddleResultTimer = 1.45;

      if (this.solvedIds.size >= MORNING_RIDDLES.length && !this.sisterUnlocked) {
        this.sisterUnlocked = true;
        this.showToast('সব ৫টি ধাঁধা শেষ! ম্যাপে শিশু পার্কের গোলাপি চিহ্নে বোনকে পাবে!', 5.0);
        const bm = this.sisterBeacon.material as THREE.MeshBasicMaterial;
        bm.opacity = 0.28;
        const rm = this.sisterLightRing.material as THREE.MeshBasicMaterial;
        rm.opacity = 0.92;
      }
    } else {
      this.audio.playRiddleWrong();
      this.audio.playVoice('day_riddle_wrong', 'day_riddle_wrong.mp3');
      this.riddleFeedback = {
        ok: false,
        textBn: `ভুল উত্তর! শেষ সেভ জোন (${this.safeZone.nameBn})-এ ফিরে যাচ্ছ...`,
      };
      this.riddleResultTimer = 1.25;
    }
    this.emitHud(true);
  }

  restart(): void {
    this.clearPolice();
    this.phase = 'playing';
    this.energy = 100;
    this.taka = 250;
    this.elapsedSeconds = 0;
    this.safeZone = { ...INITIAL_SAFE_ZONE };
    this.safeZoneRing.position.set(this.safeZone.x, 0.13, this.safeZone.z);
    this.playerX = INITIAL_SAFE_ZONE.x;
    this.playerZ = INITIAL_SAFE_ZONE.z;
    this.playerYaw = Math.PI;
    this.cameraYaw = Math.PI;
    this.activeVehicle = null;
    this.playerGroup.visible = true;
    this.solvedIds.clear();
    this.activeRiddle = null;
    this.riddleFeedback = null;
    this.dismissedRiddleId = null;
    this.sisterUnlocked = false;
    this.sisterFound = false;

    const bm = this.sisterBeacon.material as THREE.MeshBasicMaterial;
    bm.opacity = 0.08;
    const rm = this.sisterLightRing.material as THREE.MeshBasicMaterial;
    rm.opacity = 0.5;

    for (const lm of this.riddleLandmarks) {
      lm.pillarMat.color.setHex(0xd99b26);
      lm.beaconMat.color.setHex(0xffd84d);
      lm.beaconMat.emissive.setHex(0xe69500);
      lm.ringMat.color.setHex(0xffd447);
    }

    for (const c of this.cashEntities) {
      c.collected = false;
      c.group.visible = true;
    }

    this.vehicles.forEach((v, i) => {
      const def = VEHICLE_SPAWNS[i];
      v.x = def.x;
      v.z = def.z;
      v.yaw = def.yaw;
      v.occupied = def.occupied;
      v.speed = def.occupied ? (def.kind === 'rickshaw' ? 3.2 : 5.4) : 0;
      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.y = v.yaw;
    });

    this.showToast('আবার শুরু হলো! বোনকে খুঁজতে ৫টি ধাঁধা সমাধান করো।', 3.4);
    this.emitHud(true);
  }

  private showToast(textBn: string, dur: number): void {
    this.toastBn = textBn;
    this.toastTimer = dur;
  }

  private resolveCollisions(x: number, z: number, radius: number): { x: number; z: number } {
    let rx = THREE.MathUtils.clamp(x, -CITY_HALF_SIZE + radius, CITY_HALF_SIZE - radius);
    let rz = THREE.MathUtils.clamp(z, -CITY_HALF_SIZE + radius, CITY_HALF_SIZE - radius);
    for (const b of this.colliders) {
      if (rx > b.minX - radius && rx < b.maxX + radius && rz > b.minZ - radius && rz < b.maxZ + radius) {
        const dLeft = Math.abs(rx - (b.minX - radius));
        const dRight = Math.abs(b.maxX + radius - rx);
        const dTop = Math.abs(rz - (b.minZ - radius));
        const dBot = Math.abs(b.maxZ + radius - rz);
        const m = Math.min(dLeft, dRight, dTop, dBot);
        if (m === dLeft) rx = b.minX - radius;
        else if (m === dRight) rx = b.maxX + radius;
        else if (m === dTop) rz = b.minZ - radius;
        else rz = b.maxZ + radius;
      }
    }
    return { x: rx, z: rz };
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.animTime += dt;

    if (this.phase === 'playing') {
      this.elapsedSeconds += dt;
      this.updateTimers(dt);
      this.updateInputAndMovement(dt);
      this.updateVehicles(dt);
      this.updatePedestrians(dt);
      this.updatePolice(dt);
      this.updatePickupsAndProximity();
    }

    // Subtle living sky & beacon animation
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.position.x += (0.85 + (i % 3) * 0.22) * dt;
      if (c.position.x > 110) c.position.x = -110;
    }
    for (const lm of this.riddleLandmarks) {
      lm.beacon.rotation.y += dt * 1.45;
      lm.beacon.position.y = 2.4 + Math.sin(this.animTime * 2.5 + lm.def.order) * 0.24;
    }
    for (const cash of this.cashEntities) {
      if (cash.collected) continue;
      cash.group.rotation.y += dt * 2.2;
      cash.group.position.y = 1.0 + Math.sin(this.animTime * 3 + cash.x) * 0.16;
    }
    this.sisterArm.rotation.z = this.sisterUnlocked
      ? -2.2 + Math.sin(this.animTime * 6.5) * 0.35
      : -0.25 + Math.sin(this.animTime * 2) * 0.1;

    this.updateCamera(dt);
    this.sunLight.position.set(this.playerX + 36, 54, this.playerZ + 24);
    this.sunLight.target.position.set(this.playerX, 0, this.playerZ);

    this.renderer.render(this.scene, this.camera);

    this.hudTimer += dt;
    if (this.hudTimer >= 0.18) {
      this.hudTimer = 0;
      this.emitHud(false);
    }

    this.scheduleNextFrame();
  }

  private updateTimers(dt: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastBn = null;
    }
    if (this.policeAlertTimer > 0) {
      this.policeAlertTimer -= dt;
      if (this.policeAlertTimer <= 0 && !this.policeActive) this.policeAlertBn = null;
    }
    if (this.wantedStars > 0 && !this.policeActive) {
      this.starDecayTimer -= dt;
      if (this.starDecayTimer <= 0) {
        this.wantedStars = Math.max(0, this.wantedStars - 1);
        this.starDecayTimer = 14;
      }
    }
    if (this.riddleFeedback && this.riddleResultTimer > 0) {
      this.riddleResultTimer -= dt;
      if (this.riddleResultTimer <= 0) {
        const wasOk = this.riddleFeedback.ok;
        this.activeRiddle = null;
        this.riddleFeedback = null;
        if (!wasOk) {
          if (this.activeVehicle) this.exitVehicle();
          this.playerX = this.safeZone.x;
          this.playerZ = this.safeZone.z;
          this.playerGroup.position.set(this.playerX, 0, this.playerZ);
          this.showToast(`শেষ সেভ জোন (${this.safeZone.nameBn})-এ ফিরে এসেছ।`, 3.0);
        }
        this.emitHud(true);
      }
    }
  }

  private updateInputAndMovement(dt: number): void {
    if (this.activeRiddle) return;

    let moveX = this.joyX;
    let moveY = this.joyY;
    if (this.keys.has('w') || this.keys.has('arrowup')) moveY -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) moveY += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) moveX -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) moveX += 1;

    const mag = Math.min(1, Math.hypot(moveX, moveY));
    const speedMult = this.energy < 15 ? 0.68 : 1;

    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const throttle = -moveY;
      const steerInput = -moveX;
      const maxSpeed = v.kind === 'car' ? 14.5 : 9.8;
      if (Math.abs(throttle) > 0.05) {
        v.speed = THREE.MathUtils.damp(v.speed, throttle * maxSpeed * speedMult, 3.8, dt);
      } else {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 4.2, dt);
      }
      if (Math.abs(v.speed) > 0.4) {
        const dirSign = v.speed >= 0 ? 1 : -1;
        v.yaw += steerInput * 2.25 * dirSign * Math.min(1, Math.abs(v.speed) / 4.5) * dt;
      }
      const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
      const nz = v.z + Math.cos(v.yaw) * v.speed * dt;
      const col = this.resolveCollisions(nx, nz, v.kind === 'car' ? 1.25 : 0.85);
      v.x = col.x;
      v.z = col.z;
      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.y = v.yaw;
      for (const w of v.wheels) w.rotation.x += v.speed * dt * 2.2;

      this.playerX = v.x;
      this.playerZ = v.z;
      this.playerYaw = v.yaw;
      this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, v.yaw, 2.6, dt);
      return;
    }

    // Walking / Running on foot
    if (mag > 0.06) {
      const baseSpeed = this.running ? 8.6 : 5.2;
      const inputAngle = Math.atan2(moveX, moveY);
      const worldYaw = this.cameraYaw + Math.PI + inputAngle;
      const moveAngle = this.cameraYaw + Math.PI - inputAngle;

      // Forward relative to camera look: forward vector is (-sin(cameraYaw), -cos(cameraYaw))
      const fx = -Math.sin(this.cameraYaw);
      const fz = -Math.cos(this.cameraYaw);
      const rx = Math.cos(this.cameraYaw);
      const rz = -Math.sin(this.cameraYaw);
      const wx = fx * -moveY + rx * moveX;
      const wz = fz * -moveY + rz * moveX;
      const wLen = Math.hypot(wx, wz) || 1;
      const vx = (wx / wLen) * baseSpeed * mag * speedMult;
      const vz = (wz / wLen) * baseSpeed * mag * speedMult;

      const col = this.resolveCollisions(this.playerX + vx * dt, this.playerZ + vz * dt, 0.55);
      this.playerX = col.x;
      this.playerZ = col.z;

      const targetYaw = Math.atan2(vx, vz);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 11);
      void worldYaw;
      void moveAngle;

      const stride = this.running ? 13 : 8.5;
      const swing = Math.sin(this.animTime * stride) * (this.running ? 0.65 : 0.42);
      this.playerParts.leftLeg.rotation.x = swing;
      this.playerParts.rightLeg.rotation.x = -swing;
      this.playerParts.leftArm.rotation.x = -swing * 0.85;
      this.playerParts.rightArm.rotation.x = swing * 0.85;

      // Gentle energy drain encouraging street food stalls
      this.energy = Math.max(0, this.energy - (this.running ? 1.55 : 0.45) * dt);
    } else {
      this.playerParts.leftLeg.rotation.x *= 0.82;
      this.playerParts.rightLeg.rotation.x *= 0.82;
      this.playerParts.leftArm.rotation.x *= 0.82;
      this.playerParts.rightArm.rotation.x *= 0.82;
    }

    this.playerGroup.position.set(this.playerX, 0, this.playerZ);
    this.playerGroup.rotation.y = this.playerYaw;
  }

  private updateVehicles(dt: number): void {
    for (const v of this.vehicles) {
      if (v === this.activeVehicle || !v.occupied) continue;
      if (v.patrolAxis === 'x') {
        v.x += v.patrolDir * v.speed * dt;
        if (v.x > 62) {
          v.x = 62;
          v.patrolDir = -1;
        } else if (v.x < -62) {
          v.x = -62;
          v.patrolDir = 1;
        }
        v.yaw = v.patrolDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        v.z += v.patrolDir * v.speed * dt;
        if (v.z > 62) {
          v.z = 62;
          v.patrolDir = -1;
        } else if (v.z < -62) {
          v.z = -62;
          v.patrolDir = 1;
        }
        v.yaw = v.patrolDir > 0 ? 0 : Math.PI;
      }
      v.group.position.set(v.x, 0, v.z);
      v.group.rotation.y = v.yaw;
      for (const w of v.wheels) w.rotation.x += v.speed * dt * 2.1;
    }
  }

  private updatePedestrians(dt: number): void {
    for (const p of this.peds) {
      if (p.bumpCooldown > 0) p.bumpCooldown -= dt;

      if (p.axis === 'x') {
        p.x += p.dir * p.speed * dt;
        if (p.x > p.maxCoord) p.dir = -1;
        if (p.x < p.minCoord) p.dir = 1;
        p.yaw = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        p.z += p.dir * p.speed * dt;
        if (p.z > p.maxCoord) p.dir = -1;
        if (p.z < p.minCoord) p.dir = 1;
        p.yaw = p.dir > 0 ? 0 : Math.PI;
      }
      p.group.position.set(p.x, 0, p.z);
      p.group.rotation.y = p.yaw;

      const s = Math.sin(this.animTime * 6 + p.phase) * 0.35;
      p.leftLeg.rotation.x = s;
      p.rightLeg.rotation.x = -s;
      p.leftArm.rotation.x = -s * 0.7;
      p.rightArm.rotation.x = s * 0.7;

      // Witness bump detection (increases wanted stars toward 5!)
      const dist = Math.hypot(this.playerX - p.x, this.playerZ - p.z);
      const hitDist = this.activeVehicle ? 1.85 : 0.95;
      const movingFast = this.activeVehicle ? Math.abs(this.activeVehicle.speed) > 3.2 : this.running;
      if (dist < hitDist && movingFast && p.bumpCooldown <= 0) {
        p.bumpCooldown = 3.2;
        this.audio.playWitnessAlert();
        this.addWantedStars(1, 'পথচারী পুলিশে রিপোর্ট করেছে!');
      }
    }
  }

  private updatePolice(dt: number): void {
    if (!this.policeActive) return;
    const flash = Math.floor(this.animTime * 9) % 2 === 0;

    for (const p of this.police) {
      p.redMat.emissiveIntensity = flash ? 2.1 : 0.2;
      p.blueMat.emissiveIntensity = flash ? 0.2 : 2.1;

      const dx = this.playerX - p.x;
      const dz = this.playerZ - p.z;
      const dist = Math.hypot(dx, dz) || 1;
      const targetYaw = Math.atan2(dx, dz);
      p.yaw = targetYaw;
      const chaseSpeed = this.activeVehicle ? 11.4 : 7.8;
      const nx = p.x + (dx / dist) * chaseSpeed * dt;
      const nz = p.z + (dz / dist) * chaseSpeed * dt;
      const col = this.resolveCollisions(nx, nz, 1.15);
      p.x = col.x;
      p.z = col.z;
      p.group.position.set(p.x, 0, p.z);
      p.group.rotation.y = p.yaw;
      for (const w of p.wheels) w.rotation.x += chaseSpeed * dt * 2.1;

      // Caught by police
      if (dist < 2.25) {
        if (this.taka >= BRIBE_COST_TAKA) {
          this.showToast('পুলিশ ঘিরে ফেলেছে! দ্রুত "ঘুষ দাও ৳৫০০" বাটনে চাপো!', 2.4);
        } else {
          if (this.activeVehicle) this.exitVehicle();
          this.clearPolice();
          this.playerX = this.safeZone.x;
          this.playerZ = this.safeZone.z;
          this.playerGroup.position.set(this.playerX, 0, this.playerZ);
          this.audio.playRiddleWrong();
          this.showToast(`পুলিশ ধরে ফেলেছিল! শেষ সেভ জোন (${this.safeZone.nameBn})-এ ফিরিয়ে দেওয়া হয়েছে।`, 4.0);
          this.emitHud(true);
        }
      }
    }
  }

  private updatePickupsAndProximity(): void {
    for (const cash of this.cashEntities) {
      if (cash.collected) continue;
      if (Math.hypot(this.playerX - cash.x, this.playerZ - cash.z) < 2.4) {
        cash.collected = true;
        cash.group.visible = false;
        this.taka += cash.amount;
        this.audio.playCash();
        this.showToast(`+৳${cash.amount} পাওয়া গেছে!`, 2.0);
        this.emitHud(true);
      }
    }

    // Auto-open riddle card once when arriving right onto its beacon
    if (!this.activeRiddle) {
      let nearUnsolved: MorningRiddle | null = null;
      for (const lm of this.riddleLandmarks) {
        if (this.solvedIds.has(lm.def.id)) continue;
        if (Math.hypot(this.playerX - lm.def.x, this.playerZ - lm.def.z) < 3.1) {
          nearUnsolved = lm.def;
          break;
        }
      }
      if (!nearUnsolved) {
        this.dismissedRiddleId = null;
      } else if (nearUnsolved.id !== this.dismissedRiddleId) {
        this.openRiddle(nearUnsolved);
      }
    }
  }

  private updateCamera(dt: number): void {
    const dist = this.activeVehicle ? (this.activeVehicle.kind === 'car' ? 9.2 : 7.6) : 6.4;
    const height = this.activeVehicle ? 3.9 : 2.9;

    _tmpVec.set(
      Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * dist,
      Math.sin(this.cameraPitch) * dist + height * 0.45,
      Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * dist
    );
    _camDesired.set(this.playerX, 1.35, this.playerZ).add(_tmpVec);
    _camTarget.lerp(_camDesired, 1 - Math.exp(-8.5 * dt));

    if (this.camera.position.lengthSq() < 1) {
      this.camera.position.copy(_camDesired);
    } else {
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-9.0 * dt));
    }

    _lookAtPos.set(this.playerX, 1.6, this.playerZ);
    this.camera.lookAt(_lookAtPos);
  }

  private computeNearbyPrompt(): MorningHudSnapshot['nearbyPrompt'] {
    if (this.activeRiddle) return null;

    if (this.sisterUnlocked && !this.sisterFound) {
      if (Math.hypot(this.playerX - SISTER_MORNING_SPOT.x, this.playerZ - SISTER_MORNING_SPOT.z) < 4.5) {
        return { kind: 'sister', labelBn: 'বোনের সাথে দেখা করো!' };
      }
    }

    for (const lm of this.riddleLandmarks) {
      if (this.solvedIds.has(lm.def.id)) continue;
      if (Math.hypot(this.playerX - lm.def.x, this.playerZ - lm.def.z) < 4.2) {
        return { kind: 'riddle', labelBn: 'ধাঁধা খোলো' };
      }
    }

    for (const f of FOOD_STALLS) {
      if (Math.hypot(this.playerX - f.x, this.playerZ - f.z) < 4.0) {
        return { kind: 'food', labelBn: `${f.itemBn} খাও (৳${f.costTaka})`, costTaka: f.costTaka };
      }
    }

    if (!this.activeVehicle) {
      for (const v of this.vehicles) {
        if (Math.hypot(this.playerX - v.x, this.playerZ - v.z) < 4.2) {
          const name = v.kind === 'rickshaw' ? 'রিকশা' : 'গাড়ি';
          return v.occupied
            ? { kind: 'vehicle_hijack', labelBn: `${name} ছিনতাই` }
            : { kind: 'vehicle_enter', labelBn: `${name} ওঠো` };
        }
      }
    }

    return null;
  }

  private buildMarkers(): CityMarker[] {
    const markers: CityMarker[] = [];

    for (const lm of this.riddleLandmarks) {
      markers.push({
        id: lm.def.id,
        kind: this.solvedIds.has(lm.def.id) ? 'riddle_done' : 'riddle',
        dx: lm.def.x - this.playerX,
        dz: lm.def.z - this.playerZ,
      });
    }
    for (const f of FOOD_STALLS) {
      markers.push({ id: f.id, kind: 'food', dx: f.x - this.playerX, dz: f.z - this.playerZ });
    }
    for (const v of this.vehicles) {
      if (v === this.activeVehicle) continue;
      markers.push({ id: v.id, kind: 'vehicle', dx: v.x - this.playerX, dz: v.z - this.playerZ });
    }
    if (this.policeActive) {
      this.police.forEach((p, idx) => {
        markers.push({ id: `pol_${idx}`, kind: 'police', dx: p.x - this.playerX, dz: p.z - this.playerZ });
      });
    }
    markers.push({
      id: 'safe_zone',
      kind: 'safe',
      dx: this.safeZone.x - this.playerX,
      dz: this.safeZone.z - this.playerZ,
    });
    markers.push({
      id: 'sister',
      kind: 'sister',
      dx: SISTER_MORNING_SPOT.x - this.playerX,
      dz: SISTER_MORNING_SPOT.z - this.playerZ,
    });
    return markers;
  }

  private emitHud(_force: boolean): void {
    this.onHud({
      phase: this.phase,
      energy: Math.round(this.energy),
      taka: Math.round(this.taka),
      wantedStars: this.wantedStars,
      policeActive: this.policeActive,
      policeAlertBn: this.policeAlertBn,
      inVehicle: this.activeVehicle ? this.activeVehicle.kind : null,
      running: this.running,
      muted: this.audio.isMuted(),
      playerYaw: this.cameraYaw,
      solvedIds: Array.from(this.solvedIds),
      totalRiddles: MORNING_RIDDLES.length,
      sisterUnlocked: this.sisterUnlocked,
      activeRiddle: this.activeRiddle,
      riddleFeedback: this.riddleFeedback,
      nearbyPrompt: this.computeNearbyPrompt(),
      toastBn: this.toastBn,
      safeZoneNameBn: this.safeZone.nameBn,
      elapsedSeconds: this.elapsedSeconds,
      markers: this.buildMarkers(),
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.audio.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m?.dispose();
      }
    });
    this.envRT?.dispose();
    this.renderer.dispose();
  }
}
