import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudioEngine, SubtitlePayload } from './audio';
import { SISTER_CALL_IDS } from './dialogue';
import { LEVEL_CONFIGS, ParsedLevel, parseLevel, WorldPoint } from './levels';
import {
  buildOpenWorldLevel,
  formatCustomNames,
  loadOpenWorldNames,
  OPEN_WORLD_MISSIONS,
  OpenWorldMissionDef,
  OpenWorldNames,
  saveOpenWorldNames,
} from './openWorld';
import {
  buildAlleyDog,
  buildBananaTree,
  buildCandlePickup,
  buildNpc,
  buildPlayer,
  buildPlayerCandle,
  buildRickshaw,
  buildShrub,
  buildSister,
  buildTaskItem,
  buildTeaStall,
  buildTinHouse,
  buildUtilityPole,
  CharacterRig,
  DogRig,
  NpcRig,
  PlayerCandleRig,
  SisterRig,
  TeaStallRig,
} from './models';
import {
  computeStars,
  GameSettings,
  GraphicsQuality,
  loadProgress,
  loadSettings,
  recordLevelWin,
  SavedProgress,
  saveSettings,
} from './progress';
import { createNeighborhoodTextures, NeighborhoodTextures } from './textures';

export type GamePhase = 'title' | 'level_select' | 'open_world_setup' | 'playing' | 'paused' | 'victory' | 'gameover';
export type GameMode = 'story' | 'open_world';
export type GameOverReason = 'battery' | 'timeout' | null;
export type CameraMode = 'third' | 'first' | 'top';

export interface RadarMarker {
  id: string;
  kind: 'tea' | 'item' | 'npc' | 'sister' | 'dog';
  dx: number;
  dz: number;
}

export const CAMERA_LABELS_BN: Record<CameraMode, string> = {
  third: 'পেছন থেকে',
  first: 'নিজের চোখে',
  top: 'উপর থেকে',
};

export interface NearbyAction {
  kind: 'tea_charge' | 'tea_talk' | 'tea_give_items' | 'pickup_item' | 'pickup_candle' | 'npc_talk';
  label: string; // English button label
  itemId?: string;
  npcId?: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  levelId: number;
  levelTitleBn: string;
  taskTitleBn: string;
  riddleBn: string;
  cameraMode: CameraMode;
  battery: number;
  torchOn: boolean;
  running: boolean;
  candlesCount: number;
  candleActive: boolean;
  candleSecondsLeft: number;
  powerComebackSeconds: number; // >0 while temporary 30s electricity is back
  isRaining: boolean;
  dogChasing: boolean;
  timeRemaining: number | null;
  elapsedSeconds: number;
  chargeUsed: boolean;
  clueText: string | null;
  itemsTotal: number;
  itemsCollected: number;
  taskActive: boolean;
  nearbyAction: NearbyAction | null;
  gameOverReason: GameOverReason;
  muted: boolean;
  subtitle: SubtitlePayload | null;
  progress: SavedProgress;
  settings: GameSettings;
  unlockedNextLevel: boolean;
  earnedStars: number;
  openWorldNames: OpenWorldNames;
  owMissionTitleBn: string;
  owSisterFound: boolean;
  playerYaw: number;
  radarMarkers: RadarMarker[];
}

const CLUE_SHORT_BN: Record<ParsedLevel['clueLineId'], string> = {
  clue_north: 'উত্তর দিকের গলি',
  clue_south: 'দক্ষিণ দিকের গলি',
  clue_east: 'পূর্ব দিকের গলি',
  clue_west: 'পশ্চিম দিকের গলি',
};

const PLAYER_RADIUS = 0.46;
const WALK_SPEED = 3.5;
const RUN_SPEED = 6.9;
const SISTER_FIND_DIST = 2.55;
const INTERACT_DIST = 3.7;
const CAMERA_WALL_MARGIN = 0.36;

const _moveDir = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();
const _torchWorldPos = new THREE.Vector3();
const _torchTargetPos = new THREE.Vector3();
const _bgColorNight = new THREE.Color(0x091020);
const _bgColorPower = new THREE.Color(0x202b3d);

function detectSoftwareWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class LoadsheddingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: NeighborhoodTextures;
  private worldGroup = new THREE.Group();
  private audio = new GameAudioEngine();
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;

  // Game & progression state
  private phase: GamePhase = 'title';
  private mode: GameMode = 'story';
  private levelId = 1;
  private openWorldNames: OpenWorldNames = loadOpenWorldNames();
  private activeMission: OpenWorldMissionDef = OPEN_WORLD_MISSIONS[0];
  private owSisterFound = false;
  private level: ParsedLevel;
  private progress: SavedProgress;
  private settings: GameSettings;
  private lastSisterIndex: Record<number, number> = {};
  private cameraMode: CameraMode = 'third';
  private baseFov = 62;
  private battery = 18;
  private torchOn = true;
  private running = false;
  private candlesCount = 0;
  private candleActive = false;
  private candleSecondsLeft = 0;
  private powerComebackTriggered = false;
  private powerComebackTimer = 0; // countdown when >0
  private powerComebackTriggerAt = 32;
  private lightningFlash = 0;
  private nextLightningAt = 12;
  private dogWarned = false;
  private dogChasingAny = false;
  private earnedStars = 0;
  private reunionTime = 0;
  private timeRemaining: number | null = null;
  private elapsedSeconds = 0;
  private chargeUsed = false;
  private collectedItemIds = new Set<string>();
  private collectedCandleIds = new Set<string>();
  private taskActive = false;
  private clueGiven = false;
  private clueText: string | null = null;
  private warn7Played = false;
  private warn3Played = false;
  private openingStoryPlayed = false;
  private unlockedNextLevel = false;
  private gameOverReason: GameOverReason = null;
  private subtitle: SubtitlePayload | null = null;
  private subtitleExpiresAt = 0;
  private muted = false;

  // Lighting & scene references
  private hemiLight!: THREE.HemisphereLight;
  private moonLight!: THREE.DirectionalLight;
  private playerRig!: CharacterRig;
  private playerCandleRig!: PlayerCandleRig;
  private sisterRig!: SisterRig;
  private teaStallRig!: TeaStallRig;
  private itemObjects = new Map<string, THREE.Group>();
  private candleObjects = new Map<string, THREE.Group>();
  private npcRigs: Array<{ rig: NpcRig; id: string; lineId: string; x: number; z: number; labelBn: string }> = [];
  private houseWindowMats: THREE.MeshStandardMaterial[] = [];
  private dogStates: Array<{
    rig: DogRig;
    x: number;
    z: number;
    yaw: number;
    homeX: number;
    homeZ: number;
    patrolX: number;
    patrolZ: number;
    toPatrol: boolean;
    sleeping: boolean;
    chasing: boolean;
    hitCooldown: number;
    barkCooldown: number;
    gaitPhase: number;
  }> = [];
  private torchLight!: THREE.SpotLight;
  private torchTarget!: THREE.Object3D;
  private torchCone!: THREE.Mesh;
  private rainLines: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;
  private fireflies!: THREE.Points;
  private fireflyBasePos!: Float32Array;
  private fireflyPhases!: Float32Array;
  private colliders: Array<{ x: number; z: number; r: number }> = [];

  // Smooth kinematics
  private playerX = 0;
  private playerZ = 0;
  private playerYaw = 0;
  private camYaw = 0;
  private camPitch = 0.28;
  private currentSpeed = 0;
  private turnRate = 0;
  private walkCycle = 0;
  private stepAccum = 0;
  private sisterCallTimer = 4.5;
  private sisterCallIndex = 0;
  private titleOrbitAngle = 0.35;
  private hudEmitAccum = 0;
  private lastHudPhase: GamePhase = 'title';
  private shakeTime = 0;

  // Inputs
  private joystickX = 0;
  private joystickY = 0;
  private keys = new Set<string>();
  private onHudUpdate: (snap: HudSnapshot) => void;

  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleBlurBound: () => void;

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGl();
    this.progress = loadProgress();
    this.settings = loadSettings();
    this.audio.applySettings(this.settings.soundEnabled, this.settings.soundVolume, this.settings.voiceEnabled);
    this.levelId = Math.min(this.progress.unlockedLevel, LEVEL_CONFIGS.length);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(this.computeTargetPixelRatio());
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x091020);
    this.scene.fog = new THREE.FogExp2(0x091020, 0.036);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.22;
    pmrem.dispose();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    this.baseFov = this.computeBaseFov(aspect);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.12, 160);
    this.renderer.setSize(width, height, false);

    // Richer cool moonlight + warm/cool hemisphere fill so alleys read clearly without washing out darkness
    this.hemiLight = new THREE.HemisphereLight(0x4a6fa8, 0x191d28, 0.66);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xb2cef5, 0.78);
    this.moonLight.position.set(22, 34, -22);
    if (!this.isSoftwareGl) {
      const moonSize = this.settings.quality === 'high' ? 1024 : 512;
      this.moonLight.castShadow = this.settings.quality === 'high';
      this.moonLight.shadow.mapSize.set(moonSize, moonSize);
      this.moonLight.shadow.camera.near = 2;
      this.moonLight.shadow.camera.far = 110;
      const d = 38;
      this.moonLight.shadow.camera.left = -d;
      this.moonLight.shadow.camera.right = d;
      this.moonLight.shadow.camera.top = d;
      this.moonLight.shadow.camera.bottom = -d;
      this.moonLight.shadow.bias = -0.0005;
      this.moonLight.shadow.normalBias = 0.025;
      this.moonLight.shadow.radius = 2.5;
    }
    this.scene.add(this.moonLight);

    // Visible atmospheric full moon disc & soft glow halo in night sky
    this.textures = createNeighborhoodTextures(this.renderer.capabilities.getMaxAnisotropy());
    const moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 24),
      new THREE.MeshBasicMaterial({ color: 0xe6effc, fog: false })
    );
    moonDisc.position.set(36, 44, -52);
    moonDisc.lookAt(0, 0, 0);
    this.scene.add(moonDisc);

    const moonHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.radialGlow,
        color: 0xaac8f2,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    moonHalo.scale.set(18, 18, 1);
    moonHalo.position.set(35, 43, -50);
    this.scene.add(moonHalo);

    this.scene.add(this.worldGroup);

    // Initial live preview world
    const parsed = parseLevel(1, -1);
    this.level = parsed.level;
    this.lastSisterIndex[1] = parsed.sisterIndex;
    this.rebuildWorld(this.level);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.handleResize.bind(this);
    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleBlurBound = () => this.keys.clear();
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('orientationchange', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);

    this.emitHud(true);
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private clearWorldGroup(): void {
    this.worldGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material?.dispose();
      }
    });
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.colliders = [];
    this.itemObjects.clear();
    this.candleObjects.clear();
    this.npcRigs = [];
    this.dogStates = [];
    this.houseWindowMats = [];
    this.rainLines = null;
    this.rainPositions = null;
  }

  private rebuildWorld(level: ParsedLevel): void {
    this.clearWorldGroup();
    const { rows, cols, cellSize, config } = level;
    const worldW = cols * cellSize;
    const worldD = rows * cellSize;

    // Tactile wet cobble alley floor with bump & roughness puddle variation
    const groundSize = Math.max(worldW, worldD) + 64;
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.groundColor,
      roughnessMap: this.textures.groundRoughness,
      bumpMap: this.textures.groundBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.1,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(groundSize, groundSize), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Tin-roof houses filling '#' cells
    const polePoints: THREE.Vector3[] = [];
    let houseCounter = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!level.isSolid(r, c)) continue;
        const p = level.gridToWorld(r, c);
        const hWidth = cellSize * (0.9 + ((r * 7 + c * 3) % 3) * 0.03);
        const hDepth = cellSize * (0.9 + ((r * 5 + c * 11) % 3) * 0.03);
        const hasWarmWindow =
          houseCounter % 6 === 2 && !(r === 0 || r === rows - 1 || c === 0 || c === cols - 1);
        const house = buildTinHouse(hWidth, hDepth, this.textures, houseCounter, hasWarmWindow);
        let faceAngle = 0;
        if (r + 1 < rows && !level.isSolid(r + 1, c)) faceAngle = 0;
        else if (r - 1 >= 0 && !level.isSolid(r - 1, c)) faceAngle = Math.PI;
        else if (c + 1 < cols && !level.isSolid(r, c + 1)) faceAngle = Math.PI / 2;
        else if (c - 1 >= 0 && !level.isSolid(r, c - 1)) faceAngle = -Math.PI / 2;
        house.rotation.y = faceAngle;
        house.position.set(p.x, 0, p.z);
        house.traverse((ch) => {
          if (ch instanceof THREE.Mesh && ch.material instanceof THREE.MeshStandardMaterial) {
            if (ch.material.userData?.isHouseWindow) {
              this.houseWindowMats.push(ch.material);
            }
          }
        });
        this.worldGroup.add(house);
        houseCounter++;
      }
    }

    // Natural perimeter banana groves + scattered leafy shrubs along dead-end corners
    const treeCount = Math.min(36, 22 + config.id * 2);
    for (let i = 0; i < treeCount; i++) {
      const side = i % 4;
      const t = (i / treeCount) * 1.15 - 0.575;
      const margin = 4.4 + (i % 3) * 1.7;
      let tx = 0;
      let tz = 0;
      if (side === 0) {
        tx = t * (worldW + 6);
        tz = -worldD / 2 - margin;
      } else if (side === 1) {
        tx = t * (worldW + 6);
        tz = worldD / 2 + margin;
      } else if (side === 2) {
        tx = -worldW / 2 - margin;
        tz = t * (worldD + 6);
      } else {
        tx = worldW / 2 + margin;
        tz = t * (worldD + 6);
      }
      const tree = buildBananaTree(0.92 + (i % 4) * 0.14);
      tree.position.set(tx, 0, tz);
      tree.rotation.y = i * 1.1;
      this.worldGroup.add(tree);
    }

    // Leafy shrubs tucking neatly against occasional alley walls (non-blocking visual depth)
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        if (!level.isSolid(r, c) && (r * 13 + c * 7) % 19 === 0) {
          const wp = level.gridToWorld(r, c);
          if (Math.hypot(wp.x - level.spawn.x, wp.z - level.spawn.z) < 4) continue;
          if (Math.hypot(wp.x - level.teaStall.x, wp.z - level.teaStall.z) < 4) continue;
          const shrub = buildShrub(0.8 + ((r + c) % 3) * 0.15);
          shrub.position.set(wp.x + 1.55, 0, wp.z + 1.55);
          this.worldGroup.add(shrub);
        }
      }
    }

    // Electrical poles & sagging overhead cables
    for (let r = 2; r < rows - 2; r += 4) {
      for (let c = 2; c < cols - 2; c += 4) {
        if (!level.isSolid(r, c)) {
          const p = level.gridToWorld(r, c);
          const pole = buildUtilityPole(6.4);
          pole.position.set(p.x + cellSize * 0.36, 0, p.z + cellSize * 0.36);
          this.worldGroup.add(pole);
          polePoints.push(new THREE.Vector3(p.x + cellSize * 0.36, 5.9, p.z + cellSize * 0.36));
        }
      }
    }
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x0a0d14 });
    for (let i = 0; i < polePoints.length; i++) {
      for (let j = i + 1; j < polePoints.length; j++) {
        const d = polePoints[i].distanceTo(polePoints[j]);
        if (d < cellSize * 5.2 && d > 1) {
          const mid = polePoints[i].clone().lerp(polePoints[j], 0.5);
          mid.y -= 0.65 + d * 0.03;
          const curve = new THREE.QuadraticBezierCurve3(polePoints[i], mid, polePoints[j]);
          this.worldGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.022, 4, false), wireMat));
        }
      }
    }

    // Tea Stall with warm hurricane lantern (dimmer on Levels 9-10 with no charge)
    const isTeaLit = config.teaStallCharge > 0 || config.id <= 8;
    this.teaStallRig = buildTeaStall(this.textures, isTeaLit);
    this.teaStallRig.root.position.set(level.teaStall.x, 0, level.teaStall.z - 0.8);
    this.worldGroup.add(this.teaStallRig.root);
    this.colliders.push({ x: level.teaStall.x, z: level.teaStall.z - 0.95, r: 0.92 });

    // Parked Rickshaws
    level.rickshaws.forEach((rp, idx) => {
      const rickshaw = buildRickshaw(this.textures);
      rickshaw.position.set(rp.x + (idx % 2 === 0 ? -0.95 : 0.95), 0, rp.z);
      rickshaw.rotation.y = idx % 2 === 0 ? 0.25 : -0.35 + Math.PI * 0.5;
      this.worldGroup.add(rickshaw);
      this.colliders.push({ x: rickshaw.position.x, z: rickshaw.position.z, r: 0.72 });
    });

    // Collectible task/puzzle items for this level
    for (const itemDef of level.items) {
      const itemObj = buildTaskItem(itemDef.kind, this.textures);
      itemObj.position.set(itemDef.x, 0, itemDef.z);
      this.worldGroup.add(itemObj);
      this.itemObjects.set(itemDef.id, itemObj);
    }

    // Collectible candles & matchboxes (মোমবাতি ও দিয়াশলাই)
    for (const cDef of level.candles) {
      const cObj = buildCandlePickup(this.textures);
      cObj.position.set(cDef.x, 0, cDef.z);
      this.worldGroup.add(cObj);
      this.candleObjects.set(cDef.id, cObj);
    }

    // Helpful clue NPCs (দাদি, রিকশাওয়ালা, পাহারাদার)
    for (const nDef of level.npcs) {
      const npc = buildNpc(nDef.kind, this.textures);
      npc.root.position.set(nDef.x, 0, nDef.z);
      npc.root.rotation.y = Math.atan2(level.spawn.x - nDef.x, level.spawn.z - nDef.z);
      this.worldGroup.add(npc.root);
      this.colliders.push({ x: nDef.x, z: nDef.z, r: 0.45 });
      this.npcRigs.push({
        rig: npc,
        id: nDef.id,
        lineId: nDef.lineId,
        x: nDef.x,
        z: nDef.z,
        labelBn: nDef.labelBn,
      });
    }

    // Patrolling / sleeping alley dogs (পাড়ার কুকুর)
    for (const dDef of level.dogs) {
      const dog = buildAlleyDog(this.textures);
      dog.root.position.set(dDef.homeX, 0, dDef.homeZ);
      this.worldGroup.add(dog.root);
      this.dogStates.push({
        rig: dog,
        x: dDef.homeX,
        z: dDef.homeZ,
        yaw: Math.random() * Math.PI * 2,
        homeX: dDef.homeX,
        homeZ: dDef.homeZ,
        patrolX: dDef.patrolX,
        patrolZ: dDef.patrolZ,
        toPatrol: true,
        sleeping: dDef.sleeping,
        chasing: false,
        hitCooldown: 0,
        barkCooldown: 0,
        gaitPhase: Math.random() * Math.PI * 2,
      });
    }

    // Little Sister (ছোট বোন - মিতু)
    this.sisterRig = buildSister(this.textures);
    this.sisterRig.root.position.set(level.chosenSister.x, 0, level.chosenSister.z);
    this.sisterRig.root.rotation.y = Math.atan2(
      level.spawn.x - level.chosenSister.x,
      level.spawn.z - level.chosenSister.z
    );
    this.worldGroup.add(this.sisterRig.root);

    // Articulated Player (ভাই) + handheld candle flame in left hand
    this.playerRig = buildPlayer(this.textures);
    this.playerCandleRig = buildPlayerCandle(this.textures);
    this.playerCandleRig.group.position.set(0, -0.28, -0.08);
    this.playerRig.leftElbow.add(this.playerCandleRig.group);
    this.playerX = level.spawn.x;
    this.playerZ = level.spawn.z;
    this.playerYaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.28;
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.worldGroup.add(this.playerRig.root);
    this.applyCameraModeVisibility();

    // Smartphone Torch SpotLight (soft penumbra + crisp shadows) + Feathered Cone
    this.torchTarget = new THREE.Object3D();
    this.worldGroup.add(this.torchTarget);

    this.torchLight = new THREE.SpotLight(0xfff1d2, 52, 26, 0.5, 0.85, 1.3);
    this.torchLight.castShadow = !this.isSoftwareGl && this.settings.quality !== 'low';
    if (!this.isSoftwareGl) {
      const torchSize = this.settings.quality === 'high' ? 1024 : 512;
      this.torchLight.shadow.mapSize.set(torchSize, torchSize);
      this.torchLight.shadow.camera.near = 0.3;
      this.torchLight.shadow.camera.far = 28;
      this.torchLight.shadow.bias = -0.0005;
      this.torchLight.shadow.normalBias = 0.025;
      this.torchLight.shadow.radius = 3;
    }
    this.torchLight.target = this.torchTarget;
    this.worldGroup.add(this.torchLight);

    const coneGeo = new THREE.ConeGeometry(2.9, 8.8, 22, 1, true);
    coneGeo.translate(0, -4.4, 0);
    coneGeo.rotateX(-Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      map: this.textures.torchBeam,
      color: 0xffefc9,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.torchCone = new THREE.Mesh(coneGeo, coneMat);
    this.worldGroup.add(this.torchCone);

    // Fireflies (জোনাকি পোকা)
    const ffCount = Math.min(72, 46 + config.id * 3);
    const ffPos = new Float32Array(ffCount * 3);
    this.fireflyBasePos = new Float32Array(ffCount * 3);
    this.fireflyPhases = new Float32Array(ffCount);
    for (let i = 0; i < ffCount; i++) {
      const fx = (Math.random() - 0.5) * worldW * 0.92;
      const fy = 0.7 + Math.random() * 2.9;
      const fz = (Math.random() - 0.5) * worldD * 0.92;
      ffPos[i * 3] = fx;
      ffPos[i * 3 + 1] = fy;
      ffPos[i * 3 + 2] = fz;
      this.fireflyBasePos[i * 3] = fx;
      this.fireflyBasePos[i * 3 + 1] = fy;
      this.fireflyBasePos[i * 3 + 2] = fz;
      this.fireflyPhases[i] = Math.random() * Math.PI * 2;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    const ffMat = new THREE.PointsMaterial({
      map: this.textures.radialGlow,
      color: 0xdff57a,
      size: 0.34,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireflies = new THREE.Points(ffGeo, ffMat);
    this.fireflies.visible = this.settings.quality !== 'low';
    this.worldGroup.add(this.fireflies);

    // Rain particle streaks on rainy levels
    if (config.hasRain) {
      const dropCount = this.settings.quality === 'high' ? 420 : this.settings.quality === 'medium' ? 260 : 120;
      const pos = new Float32Array(dropCount * 6);
      for (let i = 0; i < dropCount; i++) {
        const rx = this.playerX + (Math.random() - 0.5) * 32;
        const ry = Math.random() * 14;
        const rz = this.playerZ + (Math.random() - 0.5) * 32;
        pos[i * 6] = rx;
        pos[i * 6 + 1] = ry;
        pos[i * 6 + 2] = rz;
        pos[i * 6 + 3] = rx - 0.08;
        pos[i * 6 + 4] = ry - 0.72;
        pos[i * 6 + 5] = rz;
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const rMat = new THREE.LineBasicMaterial({
        color: 0xaec9ed,
        transparent: true,
        opacity: 0.38,
      });
      this.rainPositions = pos;
      this.rainLines = new THREE.LineSegments(rGeo, rMat);
      this.rainLines.frustumCulled = false;
      this.worldGroup.add(this.rainLines);
    }

    this.updateTorchTransform();
  }

  private applyCameraModeVisibility(): void {
    if (!this.playerRig) return;
    // Hide own body/head mesh cleanly during first-person POV so nothing blocks the eyes
    const showBody = this.cameraMode !== 'first';
    this.playerRig.body.visible = showBody;
  }

  // Public API called by React UI
  openLevelSelect(): void {
    this.audio.unlock();
    this.audio.setRainActive(false);
    this.progress = loadProgress();
    this.phase = 'level_select';
    this.audio.setLevel(Math.min(this.progress.unlockedLevel, LEVEL_CONFIGS.length));
    if (!this.openingStoryPlayed) {
      this.openingStoryPlayed = true;
      this.audio.playDialogue('story_opening', (s) => this.setSubtitle(s), { interrupt: true });
    }
    this.emitHud(true);
  }

  startLevel(levelId: number): void {
    const safeId = Math.max(1, Math.min(LEVEL_CONFIGS.length, levelId));
    if (safeId > this.progress.unlockedLevel) return;

    this.mode = 'story';
    this.owSisterFound = false;
    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.stopAllVoices();
    this.levelId = safeId;
    this.audio.setLevel(safeId);

    const parsed = parseLevel(safeId, this.lastSisterIndex[safeId] ?? -1);
    this.level = parsed.level;
    this.lastSisterIndex[safeId] = parsed.sisterIndex;
    this.rebuildWorld(this.level);

    this.battery = this.level.config.initialBattery;
    this.torchOn = true;
    this.running = false;
    this.candlesCount = 0;
    this.candleActive = false;
    this.candleSecondsLeft = 0;
    this.powerComebackTriggered = false;
    this.powerComebackTimer = 0;
    this.powerComebackTriggerAt = 24 + Math.random() * 20;
    this.lightningFlash = 0;
    this.nextLightningAt = 9 + Math.random() * 8;
    this.dogWarned = false;
    this.dogChasingAny = false;
    this.earnedStars = 0;
    this.reunionTime = 0;
    this.timeRemaining = this.level.config.timeLimitSeconds;
    this.elapsedSeconds = 0;
    this.chargeUsed = false;
    this.collectedItemIds.clear();
    this.collectedCandleIds.clear();
    this.taskActive = true;
    this.clueGiven = false;
    this.clueText = null;
    this.warn7Played = false;
    this.warn3Played = false;
    this.unlockedNextLevel = false;
    this.gameOverReason = null;
    this.sisterCallTimer = 8.5;
    this.sisterCallIndex = 0;
    this.currentSpeed = 0;
    this.turnRate = 0;
    this.phase = 'playing';
    this.keys.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.audio.setRainActive(this.level.config.hasRain);
    this.applyCameraModeVisibility();
    this.updateTorchTransform();

    this.audio.playDialogue(`lvl_${safeId}_intro`, (s) => this.setSubtitle(s), { interrupt: true });
    if (this.level.config.hasRain) {
      this.audio.playDialogue('bro_rain_start', (s) => this.setSubtitle(s));
    }
    this.emitHud(true);
  }

  openOpenWorldSetup(): void {
    this.audio.unlock();
    this.audio.setRainActive(false);
    this.audio.stopAllVoices();
    this.openWorldNames = loadOpenWorldNames();
    this.phase = 'open_world_setup';
    this.keys.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.emitHud(true);
  }

  startOpenWorld(customBro: string, customSis: string, missionId?: string): void {
    this.openWorldNames = saveOpenWorldNames({ brother: customBro, sister: customSis });
    const foundMission = OPEN_WORLD_MISSIONS.find((m) => m.id === missionId);
    this.activeMission = foundMission ?? OPEN_WORLD_MISSIONS[0];
    this.mode = 'open_world';
    this.owSisterFound = false;
    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.stopAllVoices();
    this.levelId = 1;
    this.audio.setLevel(1);

    this.level = buildOpenWorldLevel(this.activeMission, this.openWorldNames);
    this.rebuildWorld(this.level);

    this.battery = this.level.config.initialBattery;
    this.torchOn = true;
    this.running = false;
    this.candlesCount = 1;
    this.candleActive = false;
    this.candleSecondsLeft = 0;
    this.powerComebackTriggered = false;
    this.powerComebackTimer = 0;
    this.powerComebackTriggerAt = 40 + Math.random() * 25;
    this.lightningFlash = 0;
    this.dogWarned = false;
    this.dogChasingAny = false;
    this.earnedStars = 0;
    this.reunionTime = 0;
    this.timeRemaining = null;
    this.elapsedSeconds = 0;
    this.chargeUsed = false;
    this.collectedItemIds.clear();
    this.collectedCandleIds.clear();
    this.taskActive = true;
    this.clueGiven = false;
    this.clueText = null;
    this.warn7Played = false;
    this.warn3Played = false;
    this.unlockedNextLevel = false;
    this.gameOverReason = null;
    this.sisterCallTimer = 11.0;
    this.sisterCallIndex = 0;
    this.currentSpeed = 0;
    this.turnRate = 0;
    this.phase = 'playing';
    this.keys.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.audio.setRainActive(false);
    this.applyCameraModeVisibility();
    this.updateTorchTransform();

    this.audio.playDialogue(this.activeMission.introLineId, (s) => this.setSubtitle(s), { interrupt: true });
    this.emitHud(true);
  }

  continueFreeRoam(): void {
    if (this.mode !== 'open_world') return;
    this.phase = 'playing';
    this.audio.setPaused(false);
    this.keys.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.emitHud(true);
  }

  nextLevel(): void {
    if (this.mode === 'open_world') {
      this.continueFreeRoam();
      return;
    }
    if (this.levelId < LEVEL_CONFIGS.length) {
      this.startLevel(this.levelId + 1);
    } else {
      this.openLevelSelect();
    }
  }

  restartLevel(): void {
    if (this.mode === 'open_world') {
      this.startOpenWorld(this.openWorldNames.brother, this.openWorldNames.sister, this.activeMission.id);
      return;
    }
    this.startLevel(this.levelId);
  }

  cycleCamera(): void {
    const order: CameraMode[] = ['third', 'first', 'top'];
    const nextIdx = (order.indexOf(this.cameraMode) + 1) % order.length;
    this.cameraMode = order[nextIdx];
    this.applyCameraModeVisibility();
    if (this.cameraMode === 'first') {
      // Align gaze forward with character facing direction immediately
      this.camYaw = this.playerYaw;
      this.camPitch = 0.04;
    } else if (this.cameraMode === 'third') {
      this.camPitch = 0.28;
    }
    this.emitHud(true);
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.setPaused(true);
      this.keys.clear();
      this.joystickX = 0;
      this.joystickY = 0;
      this.emitHud(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.audio.setPaused(false);
      this.emitHud(true);
    }
  }

  toggleTorch(): void {
    if (this.phase !== 'playing') return;
    if (this.battery <= 0) {
      this.torchOn = false;
      return;
    }
    this.torchOn = !this.torchOn;
    this.audio.playTorchClick(this.torchOn);
    this.emitHud(true);
  }

  setRunning(active: boolean): void {
    if (this.running === active) return;
    this.running = active;
    this.emitHud(true);
  }

  toggleRunning(): void {
    if (this.phase !== 'playing') return;
    this.running = !this.running;
    this.emitHud(true);
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.emitHud(true);
  }

  toggleCandle(): void {
    if (this.phase !== 'playing') return;
    if (this.candleActive) {
      this.candleActive = false;
      this.emitHud(true);
      return;
    }
    if (this.candleSecondsLeft > 0) {
      this.candleActive = true;
      this.audio.playCandleStrike();
      this.emitHud(true);
      return;
    }
    if (this.candlesCount > 0) {
      this.candlesCount -= 1;
      this.candleSecondsLeft = 36;
      this.candleActive = true;
      this.audio.playCandleStrike();
      this.emitHud(true);
    }
  }

  private computeTargetPixelRatio(): number {
    if (this.isSoftwareGl || this.settings.quality === 'low') return 1;
    const dpr = window.devicePixelRatio || 1;
    return this.settings.quality === 'medium' ? Math.min(dpr, 1.25) : Math.min(dpr, 1.5);
  }

  updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    saveSettings(this.settings);
    this.audio.applySettings(this.settings.soundEnabled, this.settings.soundVolume, this.settings.voiceEnabled);

    this.renderer.setPixelRatio(this.computeTargetPixelRatio());
    const shadows = !this.isSoftwareGl && this.settings.quality !== 'low';
    const highShadows = !this.isSoftwareGl && this.settings.quality === 'high';
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.shadowMap.needsUpdate = true;
    if (this.moonLight) {
      this.moonLight.castShadow = highShadows;
      const ms = highShadows ? 1024 : 512;
      if (this.moonLight.shadow.mapSize.x !== ms) {
        this.moonLight.shadow.mapSize.set(ms, ms);
        this.moonLight.shadow.map?.dispose();
        this.moonLight.shadow.map = null;
      }
    }
    if (this.torchLight) {
      this.torchLight.castShadow = shadows;
      const ts = highShadows ? 1024 : 512;
      if (this.torchLight.shadow.mapSize.x !== ts) {
        this.torchLight.shadow.mapSize.set(ts, ts);
        this.torchLight.shadow.map?.dispose();
        this.torchLight.shadow.map = null;
      }
    }
    if (this.fireflies) this.fireflies.visible = this.settings.quality !== 'low';
    this.handleResize();
    this.emitHud(true);
  }

  getQuality(): GraphicsQuality {
    return this.settings.quality;
  }

  setJoystick(x: number, y: number): void {
    this.joystickX = Math.max(-1, Math.min(1, x));
    this.joystickY = Math.max(-1, Math.min(1, y));
  }

  rotateCamera(deltaYaw: number, deltaPitch: number): void {
    if (this.phase !== 'playing') return;
    this.camYaw -= deltaYaw;
    if (this.cameraMode === 'first') {
      this.camPitch = Math.max(-0.45, Math.min(0.45, this.camPitch - deltaPitch));
      this.playerYaw = this.camYaw;
    } else {
      this.camPitch = Math.max(0.14, Math.min(0.62, this.camPitch + deltaPitch));
    }
  }

  triggerNearbyAction(): void {
    if (this.phase !== 'playing') return;
    const action = this.computeNearbyAction();
    if (!action) return;

    if (action.kind === 'pickup_candle' && action.itemId) {
      this.collectedCandleIds.add(action.itemId);
      const obj = this.candleObjects.get(action.itemId);
      if (obj) obj.visible = false;
      this.candlesCount += 1;
      this.audio.playChime('pickup');
      this.audio.playDialogue('bro_candle_found', (s) => this.setSubtitle(s), { interrupt: true });
      this.emitHud(true);
      return;
    }

    if (action.kind === 'npc_talk' && action.npcId) {
      const npc = this.npcRigs.find((n) => n.id === action.npcId);
      if (npc) {
        const dirHint = CLUE_SHORT_BN[this.level.clueLineId];
        this.audio.playDialogue(npc.lineId, (s) => this.setSubtitle(s), {
          hint: `${npc.labelBn} · ${dirHint}`,
          interrupt: true,
        });
        this.emitHud(true);
      }
      return;
    }

    if (action.kind === 'pickup_item' && action.itemId) {
      this.collectedItemIds.add(action.itemId);
      const obj = this.itemObjects.get(action.itemId);
      if (obj) obj.visible = false;

      if (this.mode === 'open_world') {
        this.battery = Math.min(100, this.battery + this.level.config.itemBonusCharge);
        this.audio.playChime('pickup');
        this.audio.playDialogue(this.activeMission.itemFoundLineId, (s) => this.setSubtitle(s), { interrupt: true });
      } else if (this.level.config.itemBonusCharge > 0) {
        this.battery = Math.min(100, this.battery + this.level.config.itemBonusCharge);
        this.audio.playChime('charge');
        this.audio.playDialogue('bro_battery_item_found', (s) => this.setSubtitle(s), { interrupt: true });
      } else {
        this.audio.playChime('pickup');
        this.audio.playDialogue('bro_item_found', (s) => this.setSubtitle(s), { interrupt: true });
      }
      this.emitHud(true);
      return;
    }

    if (action.kind === 'tea_charge') {
      if (this.mode === 'open_world') {
        this.battery = 100;
        this.audio.playChime('charge');
        if (!this.clueGiven) {
          this.audio.playDialogue(this.activeMission.shopTaskLineId, (s) => this.setSubtitle(s), { interrupt: true });
        } else {
          this.audio.playDialogue(this.activeMission.doneLineId, (s) => this.setSubtitle(s), { interrupt: true });
        }
        this.emitHud(true);
        return;
      }
      if (!this.chargeUsed && this.level.config.teaStallCharge > 0) {
        this.chargeUsed = true;
        this.battery = Math.min(100, this.battery + this.level.config.teaStallCharge);
        this.audio.playChime('charge');
        this.audio.playDialogue('shop_charge', (s) => this.setSubtitle(s), { interrupt: true });
        if (this.collectedItemIds.size < this.level.items.length && !this.clueGiven) {
          this.audio.playDialogue('shop_ask_task', (s) => this.setSubtitle(s));
        }
        this.emitHud(true);
      }
      return;
    }

    if (action.kind === 'tea_give_items') {
      this.taskActive = false;
      this.clueGiven = true;
      if (this.mode === 'open_world') {
        this.clueText = formatCustomNames(this.activeMission.sisterHintBn, this.openWorldNames);
        this.battery = 100;
        this.audio.playChime('charge');
        this.audio.playDialogue(this.activeMission.doneLineId, (s) => this.setSubtitle(s), { interrupt: true });
      } else {
        this.clueText = CLUE_SHORT_BN[this.level.clueLineId];
        this.audio.playChime('charge');
        this.audio.playDialogue('shop_task_done', (s) => this.setSubtitle(s), { interrupt: true });
        this.audio.playDialogue(this.level.clueLineId, (s) => this.setSubtitle(s), {
          hint: `ইঙ্গিত: ${this.clueText}`,
        });
      }
      this.emitHud(true);
      return;
    }

    if (action.kind === 'tea_talk') {
      if (this.mode === 'open_world') {
        this.audio.playDialogue(
          this.clueGiven ? this.activeMission.doneLineId : this.activeMission.shopTaskLineId,
          (s) => this.setSubtitle(s),
          { interrupt: true }
        );
      } else if (this.clueGiven) {
        this.audio.playDialogue(this.level.clueLineId, (s) => this.setSubtitle(s), {
          hint: this.clueText ? `ইঙ্গিত: ${this.clueText}` : undefined,
          interrupt: true,
        });
      } else if (this.collectedItemIds.size > 0 && this.collectedItemIds.size < this.level.items.length) {
        this.audio.playDialogue('shop_need_more', (s) => this.setSubtitle(s), { interrupt: true });
      } else if (this.level.config.teaStallCharge === 0 && !this.chargeUsed) {
        this.chargeUsed = true;
        this.audio.playDialogue('shop_no_charge', (s) => this.setSubtitle(s), { interrupt: true });
      } else {
        this.audio.playDialogue('shop_ask_task', (s) => this.setSubtitle(s), { interrupt: true });
      }
      this.emitHud(true);
    }
  }

  private setSubtitle(_sub: SubtitlePayload): void {
    // Subtitles disabled per user preference so the viewport stays unobstructed in landscape & portrait
    this.subtitle = null;
    this.subtitleExpiresAt = 0;
  }

  private computeBaseFov(aspect: number): number {
    if (aspect >= 1.2) return 62;
    if (aspect >= 0.9) return 68;
    // Widen vertical FOV on narrow portrait phones so alleys stay comfortably visible
    return Math.min(84, 68 + (0.9 - aspect) * 32);
  }

  private computeNearbyAction(): NearbyAction | null {
    // Check item pickups first
    for (const def of this.level.items) {
      if (this.collectedItemIds.has(def.id)) continue;
      const d = Math.hypot(this.playerX - def.x, this.playerZ - def.z);
      if (d < 2.85) {
        return { kind: 'pickup_item', label: 'Pick Up', itemId: def.id };
      }
    }

    // Collectible candles
    for (const cDef of this.level.candles) {
      if (this.collectedCandleIds.has(cDef.id)) continue;
      const d = Math.hypot(this.playerX - cDef.x, this.playerZ - cDef.z);
      if (d < 2.65) {
        return { kind: 'pickup_candle', label: 'Pick Up', itemId: cDef.id };
      }
    }

    // Helpful alley NPCs (grandma, rickshaw puller, guard)
    for (const npc of this.npcRigs) {
      const d = Math.hypot(this.playerX - npc.x, this.playerZ - npc.z);
      if (d < 3.0) {
        return { kind: 'npc_talk', label: 'Talk', npcId: npc.id };
      }
    }

    const dTea = Math.hypot(this.playerX - this.level.teaStall.x, this.playerZ - this.level.teaStall.z);
    if (dTea < INTERACT_DIST) {
      if (this.collectedItemIds.size >= this.level.items.length && !this.clueGiven) {
        return { kind: 'tea_give_items', label: 'Give' };
      }
      if (this.mode === 'open_world' && this.battery < 95) {
        return { kind: 'tea_charge', label: 'Full Charge' };
      }
      if (this.mode === 'story' && !this.chargeUsed && this.level.config.teaStallCharge > 0) {
        return { kind: 'tea_charge', label: `Charge +${this.level.config.teaStallCharge}%` };
      }
      return { kind: 'tea_talk', label: 'Talk' };
    }

    return null;
  }

  private isPointInsideWall(x: number, z: number, margin: number): boolean {
    const { cellSize, rows, cols } = this.level;
    const half = cellSize * 0.5 + margin;
    const cell = this.level.worldToGrid(x, z);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = cell.r + dr;
        const cc = cell.c + dc;
        if (rr < 0 || cc < 0 || rr >= rows || cc >= cols || this.level.isSolid(rr, cc)) {
          const w = this.level.gridToWorld(rr, cc);
          if (Math.abs(x - w.x) < half && Math.abs(z - w.z) < half) {
            return true;
          }
        }
      }
    }
    return false;
  }

  // Prevents third-person camera from ever entering or clipping behind solid brick walls
  private computeSafeCameraPos(pivotX: number, pivotZ: number, desiredX: number, desiredZ: number): WorldPoint {
    const steps = 16;
    let safeX = pivotX;
    let safeZ = pivotZ;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = pivotX + (desiredX - pivotX) * t;
      const sz = pivotZ + (desiredZ - pivotZ) * t;
      if (this.isPointInsideWall(sx, sz, CAMERA_WALL_MARGIN)) {
        break;
      }
      safeX = sx;
      safeZ = sz;
    }
    return { x: safeX, z: safeZ };
  }

  private resolveCollisions(nx: number, nz: number): WorldPoint {
    let x = nx;
    let z = nz;
    const { cellSize, rows, cols } = this.level;
    const halfCell = cellSize * 0.5;
    const curCell = this.level.worldToGrid(x, z);

    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = curCell.r + dr;
        const cc = curCell.c + dc;
        if (rr < 0 || cc < 0 || rr >= rows || cc >= cols || this.level.isSolid(rr, cc)) {
          const wall = this.level.gridToWorld(rr, cc);
          const closestX = Math.max(wall.x - halfCell, Math.min(x, wall.x + halfCell));
          const closestZ = Math.max(wall.z - halfCell, Math.min(z, wall.z + halfCell));
          const dx = x - closestX;
          const dz = z - closestZ;
          const distSq = dx * dx + dz * dz;
          if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
            const dist = Math.sqrt(distSq);
            if (dist > 0.0001) {
              const push = PLAYER_RADIUS - dist;
              x += (dx / dist) * push;
              z += (dz / dist) * push;
            } else {
              z += PLAYER_RADIUS;
            }
          }
        }
      }
    }

    for (const c of this.colliders) {
      const dx = x - c.x;
      const dz = z - c.z;
      const minD = c.r + PLAYER_RADIUS;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = minD - dist;
        x += (dx / dist) * push;
        z += (dz / dist) * push;
      }
    }

    return { x, z };
  }

  private updateTorchTransform(): void {
    if (!this.torchLight || !this.playerRig || !this.torchCone) return;

    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);

    if (this.cameraMode === 'first' && this.phase === 'playing') {
      // Lower-right hand torch position in first-person eye view
      const rightX = Math.cos(this.playerYaw);
      const rightZ = -Math.sin(this.playerYaw);
      _torchWorldPos.set(
        this.playerX + rightX * 0.24 + fwdX * 0.36,
        1.32 - Math.sin(this.camPitch) * 0.12,
        this.playerZ + rightZ * 0.24 + fwdZ * 0.36
      );
      _torchTargetPos.set(
        _torchWorldPos.x + fwdX * 8.6,
        _torchWorldPos.y - Math.sin(this.camPitch) * 5.2 - 0.35,
        _torchWorldPos.z + fwdZ * 8.6
      );
    } else {
      this.playerRig.root.updateMatrixWorld(true);
      this.playerRig.torchOrigin.getWorldPosition(_torchWorldPos);
      _torchTargetPos.set(
        _torchWorldPos.x + fwdX * 8.4,
        Math.max(0.25, _torchWorldPos.y - 0.92),
        _torchWorldPos.z + fwdZ * 8.4
      );
    }

    this.torchLight.position.copy(_torchWorldPos);
    this.torchTarget.position.copy(_torchTargetPos);
    this.torchCone.position.copy(_torchWorldPos);
    this.torchCone.lookAt(_torchTargetPos);

    const isLow = this.battery < 3.6;
    const flicker = isLow ? (Math.sin(performance.now() * 0.032) > -0.2 ? 0.84 : 0.18) : 1;
    const active = this.torchOn && this.battery > 0;
    this.torchLight.intensity = active ? 52 * flicker : 0;
    this.torchCone.visible = active && flicker > 0.35 && this.cameraMode !== 'top';
    this.playerRig.phoneLed.visible = active && flicker > 0.25;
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
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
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

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTimestamp) / 1000, 0.05);
    this.lastTimestamp = now;

    if (this.subtitle && now > this.subtitleExpiresAt) {
      this.subtitle = null;
      this.emitHud(true);
    }

    this.animateAmbience(now * 0.001, dt);

    if (this.phase === 'title' || this.phase === 'level_select') {
      // Gentle cinematic sway squarely facing the glowing "মামার চায়ের দোকান" banner!
      this.titleOrbitAngle += dt * 0.28;
      const center = this.level.teaStall;
      this.camera.position.set(
        center.x + Math.sin(this.titleOrbitAngle) * 3.1,
        2.55 + Math.sin(now * 0.0007) * 0.14,
        center.z + 6.4 + Math.cos(this.titleOrbitAngle) * 0.65
      );
      this.camera.lookAt(center.x, 1.95, center.z - 0.1);
      this.updateTorchTransform();
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    } else if (this.phase === 'victory') {
      // Emotional kneeling hug & soft crying reunion animation between brother and Mitu
      this.reunionTime += dt;
      this.titleOrbitAngle += dt * 0.24;

      const sisX = this.level.chosenSister.x;
      const sisZ = this.level.chosenSister.z;
      const dirX = this.playerX - sisX;
      const dirZ = this.playerZ - sisZ;
      const len = Math.max(0.001, Math.hypot(dirX, dirZ));
      const hugX = sisX + (dirX / len) * 0.62;
      const hugZ = sisZ + (dirZ / len) * 0.62;

      this.playerX = THREE.MathUtils.damp(this.playerX, hugX, 3.8, dt);
      this.playerZ = THREE.MathUtils.damp(this.playerZ, hugZ, 3.8, dt);
      const faceSisterYaw = Math.atan2(this.playerX - sisX, this.playerZ - sisZ);
      this.playerYaw = THREE.MathUtils.damp(this.playerYaw, faceSisterYaw, 5, dt);
      const faceBrotherYaw = Math.atan2(this.playerX - sisX, this.playerZ - sisZ);
      this.sisterRig.root.rotation.y = THREE.MathUtils.damp(this.sisterRig.root.rotation.y, faceBrotherYaw, 5, dt);

      const sob = Math.sin(this.reunionTime * 5.2);
      const sobSlow = Math.sin(this.reunionTime * 2.6);

      // Brother kneels down tenderly on both knees and wraps both arms around Mitu
      this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
      this.playerRig.root.rotation.y = this.playerYaw;
      this.playerRig.body.position.y = THREE.MathUtils.damp(this.playerRig.body.position.y, -0.36 + sob * 0.012, 4.5, dt);
      this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, 1.18, 4.8, dt);
      this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, 0.35, 4.8, dt);
      this.playerRig.leftKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.leftKnee.rotation.x, -1.78, 4.8, dt);
      this.playerRig.rightKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.rightKnee.rotation.x, -1.55, 4.8, dt);
      this.playerRig.chest.rotation.x = THREE.MathUtils.damp(this.playerRig.chest.rotation.x, -0.36 + sobSlow * 0.035, 4.5, dt);
      this.playerRig.chest.rotation.y = THREE.MathUtils.damp(this.playerRig.chest.rotation.y, 0, 5, dt);
      this.playerRig.chest.rotation.z = THREE.MathUtils.damp(this.playerRig.chest.rotation.z, sob * 0.025, 6, dt);
      this.playerRig.head.rotation.x = THREE.MathUtils.damp(this.playerRig.head.rotation.x, 0.24 + sob * 0.045, 5, dt);
      this.playerRig.head.rotation.y = THREE.MathUtils.damp(this.playerRig.head.rotation.y, 0.08, 5, dt);

      // Both arms embracing Mitu softly
      this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, 1.12, 5, dt);
      this.playerRig.leftElbow.rotation.x = THREE.MathUtils.damp(this.playerRig.leftElbow.rotation.x, 0.62, 5, dt);
      this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, 1.15, 5, dt);
      this.playerRig.rightElbow.rotation.x = THREE.MathUtils.damp(this.playerRig.rightElbow.rotation.x, 0.58, 5, dt);

      // Mitu leans gently against brother's shoulder crying in relief
      this.sisterRig.body.position.y = THREE.MathUtils.damp(this.sisterRig.body.position.y, Math.abs(sob) * 0.02, 6, dt);
      this.sisterRig.body.rotation.x = THREE.MathUtils.damp(this.sisterRig.body.rotation.x, 0.22 + sobSlow * 0.04, 4.5, dt);
      this.sisterRig.waveArm.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveArm.rotation.z, -1.25, 5, dt);
      this.sisterRig.waveElbow.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveElbow.rotation.z, -0.9, 5, dt);
      this.sisterRig.head.rotation.x = THREE.MathUtils.damp(this.sisterRig.head.rotation.x, 0.14 + sob * 0.05, 5, dt);
      this.sisterRig.head.rotation.z = THREE.MathUtils.damp(this.sisterRig.head.rotation.z, -0.18 + sobSlow * 0.05, 5, dt);

      // Keep soft warm light illuminating the hugging siblings
      this.torchLight.position.set(this.playerX + 1.1, 2.2, this.playerZ + 1.2);
      this.torchTarget.position.set((this.playerX + sisX) * 0.5, 0.72, (this.playerZ + sisZ) * 0.5);
      this.torchLight.intensity = 34;
      this.torchCone.visible = false;

      const sx = (this.playerX + sisX) * 0.5;
      const sz = (this.playerZ + sisZ) * 0.5;
      _camPos.set(sx + Math.sin(this.titleOrbitAngle) * 3.35, 1.85, sz + Math.cos(this.titleOrbitAngle) * 3.35);
      this.camera.position.lerp(_camPos, 1 - Math.exp(-3.5 * dt));
      this.camera.lookAt(sx, 0.78, sz);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private animateAmbience(t: number, dt: number): void {
    if (this.teaStallRig) {
      const lit = this.level.config.teaStallCharge > 0 || this.level.config.id <= 8 || this.powerComebackTimer > 0;
      if (lit) {
        const flick = 0.88 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 17.1) * 0.05;
        this.teaStallRig.lanternLight.intensity = 13.5 * flick;
        this.teaStallRig.signLight.intensity = 5.6 * (0.94 + Math.sin(t * 5.2) * 0.04);
        this.teaStallRig.signMaterial.emissiveIntensity = this.powerComebackTimer > 0 ? 1.15 : 0.92;
        this.teaStallRig.lanternFlame.scale.set(0.75, 1.25 + Math.sin(t * 11.4) * 0.16, 0.75);
        this.teaStallRig.lanternHalo.material.opacity = 0.55 + Math.sin(t * 8.1) * 0.08;
      } else {
        this.teaStallRig.signLight.intensity = 1.6;
        this.teaStallRig.signMaterial.emissiveIntensity = 0.48;
      }
      this.teaStallRig.lanternGroup.rotation.z = Math.sin(t * 1.4) * 0.035;
      this.teaStallRig.shopkeeperBody.scale.y = 1 + Math.sin(t * 2.0) * 0.015;
      this.teaStallRig.shopkeeperHead.rotation.y = Math.sin(t * 0.75) * 0.18;
    }

    // Power comeback / rain lightning dynamic atmosphere lighting
    const powerLit = this.powerComebackTimer > 0;
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.4);
    }
    const targetHemi = (powerLit ? 1.65 : 0.66) + this.lightningFlash * 1.3;
    const targetMoon = (powerLit ? 1.25 : 0.78) + this.lightningFlash * 2.2;
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, targetHemi, 3.8, dt);
    this.moonLight.intensity = THREE.MathUtils.damp(this.moonLight.intensity, targetMoon, 4.5, dt);
    if (this.scene.fog instanceof THREE.FogExp2) {
      const targetFog = powerLit ? 0.02 : this.level.config.hasRain ? 0.041 : 0.036;
      this.scene.fog.density = THREE.MathUtils.damp(this.scene.fog.density, targetFog, 2.5, dt);
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(powerLit ? _bgColorPower : _bgColorNight, 1 - Math.exp(-2.8 * dt));
    }
    for (const mat of this.houseWindowMats) {
      const base = mat.userData?.baseWarm ? 0.78 : 0.0;
      const targetEm = powerLit ? 1.15 : base;
      if (Math.abs(mat.emissiveIntensity - targetEm) > 0.004) {
        mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, targetEm, 4.2, dt);
      }
    }

    // Candle flicker in player's left hand
    if (this.playerCandleRig) {
      this.playerCandleRig.group.visible = this.candleActive && this.candleSecondsLeft > 0;
      if (this.playerCandleRig.group.visible) {
        const cf = 0.86 + Math.sin(t * 14.3) * 0.1 + Math.cos(t * 23.1) * 0.06;
        this.playerCandleRig.light.intensity = 15.5 * cf;
        this.playerCandleRig.flame.scale.set(0.75, 1.35 * cf, 0.75);
        this.playerCandleRig.halo.material.opacity = 0.6 * cf;
      } else {
        this.playerCandleRig.light.intensity = 0;
      }
    }

    // Rain streak motion around player (skip while paused)
    if (this.phase !== 'paused' && this.rainLines && this.rainPositions) {
      const pos = this.rainPositions;
      const count = pos.length / 6;
      for (let i = 0; i < count; i++) {
        pos[i * 6 + 1] -= dt * 16.5;
        pos[i * 6 + 4] -= dt * 16.5;
        if (pos[i * 6 + 1] < 0) {
          const rx = this.playerX + (Math.random() - 0.5) * 30;
          const ry = 10 + Math.random() * 6;
          const rz = this.playerZ + (Math.random() - 0.5) * 30;
          pos[i * 6] = rx;
          pos[i * 6 + 1] = ry;
          pos[i * 6 + 2] = rz;
          pos[i * 6 + 3] = rx - 0.08;
          pos[i * 6 + 4] = ry - 0.72;
          pos[i * 6 + 5] = rz;
        }
      }
      (this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.phase !== 'paused' && this.fireflies && this.fireflies.visible) {
      const posAttr = this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.fireflyPhases.length; i++) {
        const ph = this.fireflyPhases[i];
        posAttr.setXYZ(
          i,
          this.fireflyBasePos[i * 3] + Math.sin(t * 0.65 + ph) * 0.8,
          this.fireflyBasePos[i * 3 + 1] + Math.sin(t * 1.15 + ph * 1.7) * 0.42,
          this.fireflyBasePos[i * 3 + 2] + Math.cos(t * 0.55 + ph) * 0.8
        );
      }
      posAttr.needsUpdate = true;
    }

    this.itemObjects.forEach((obj) => {
      if (!obj.visible) return;
      const mesh = obj.getObjectByName('itemMesh');
      const glint = obj.getObjectByName('itemGlint');
      if (mesh) mesh.rotation.y += dt * 1.1;
      if (glint && glint instanceof THREE.Sprite) {
        glint.material.opacity = 0.36 + 0.28 * Math.sin(t * 3.6);
      }
    });

    this.candleObjects.forEach((obj) => {
      if (!obj.visible) return;
      const mesh = obj.getObjectByName('candleMesh');
      const glint = obj.getObjectByName('candleGlint');
      if (mesh) mesh.rotation.y += dt * 0.8;
      if (glint && glint instanceof THREE.Sprite) {
        glint.material.opacity = 0.45 + 0.25 * Math.sin(t * 5.2);
      }
    });

    // Subtle idle breathing for helpful NPCs turning gently toward player
    for (const npc of this.npcRigs) {
      npc.rig.body.scale.y = 1 + Math.sin(t * 2.1 + npc.x) * 0.015;
      const d = Math.hypot(this.playerX - npc.x, this.playerZ - npc.z);
      if (d < 8 && this.phase === 'playing') {
        const yaw = Math.atan2(this.playerX - npc.x, this.playerZ - npc.z);
        npc.rig.root.rotation.y = THREE.MathUtils.damp(npc.rig.root.rotation.y, yaw, 3.2, dt);
      }
    }

    if (this.sisterRig && this.phase === 'playing') {
      const d = Math.hypot(this.playerX - this.level.chosenSister.x, this.playerZ - this.level.chosenSister.z);
      this.sisterRig.body.scale.y = 1 + Math.sin(t * 2.8) * 0.024;
      if (d < 9.5) {
        const targetYaw = Math.atan2(this.playerX - this.level.chosenSister.x, this.playerZ - this.level.chosenSister.z);
        this.sisterRig.root.rotation.y = THREE.MathUtils.damp(this.sisterRig.root.rotation.y, targetYaw, 3.2, dt);
        this.sisterRig.waveArm.rotation.z = -1.85 + Math.sin(t * 5.2) * 0.26;
        this.sisterRig.waveElbow.rotation.z = -0.35 + Math.sin(t * 5.2 - 0.6) * 0.22;
        this.sisterRig.head.rotation.y = Math.sin(t * 1.6) * 0.1;
      } else {
        this.sisterRig.waveArm.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveArm.rotation.z, -0.22, 4, dt);
        this.sisterRig.waveElbow.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveElbow.rotation.z, -0.18, 4, dt);
        this.sisterRig.head.rotation.y = Math.sin(t * 1.2) * 0.24;
      }
    }
  }

  private updateGameplay(dt: number): void {
    this.elapsedSeconds += dt;

    if (this.timeRemaining !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.triggerGameOver('timeout');
        return;
      }
    }

    // Sudden 30-second power comeback event!
    if (this.level.config.hasPowerComeback) {
      if (!this.powerComebackTriggered && (this.elapsedSeconds >= this.powerComebackTriggerAt || this.battery <= 8.5)) {
        this.powerComebackTriggered = true;
        this.powerComebackTimer = 30;
        this.audio.playPowerEvent(true);
        this.audio.playDialogue('bro_power_back', (s) => this.setSubtitle(s), { interrupt: true });
      } else if (this.powerComebackTimer > 0) {
        this.powerComebackTimer = Math.max(0, this.powerComebackTimer - dt);
        if (this.powerComebackTimer === 0) {
          this.audio.playPowerEvent(false);
          this.audio.playDialogue('bro_power_gone', (s) => this.setSubtitle(s), { interrupt: true });
        }
      }
    }

    // Rain thunder & lightning flashes
    if (this.level.config.hasRain) {
      this.nextLightningAt -= dt;
      if (this.nextLightningAt <= 0) {
        this.lightningFlash = 1.0;
        this.nextLightningAt = 11 + Math.random() * 14;
        this.audio.playThunder();
      }
    }

    // Active handheld candle burn timer (provides warm light with ZERO battery drain!)
    if (this.candleActive) {
      this.candleSecondsLeft = Math.max(0, this.candleSecondsLeft - dt);
      if (this.candleSecondsLeft === 0) {
        this.candleActive = false;
      }
    }

    // Battery ONLY drains when Torch is ON
    if (this.torchOn && this.battery > 0) {
      this.battery = Math.max(0, this.battery - this.level.config.drainPerSecond * dt);
      if (this.battery <= 7 && !this.warn7Played) {
        this.warn7Played = true;
        this.audio.playDialogue('bro_low_battery_warn', (s) => this.setSubtitle(s));
      }
      if (this.battery <= 3.5 && !this.warn3Played) {
        this.warn3Played = true;
        this.audio.playDialogue('bro_low_battery', (s) => this.setSubtitle(s));
      }
      if (this.battery <= 0) {
        this.torchOn = false;
        this.shakeTime = 0.28;
        this.triggerGameOver('battery');
        return;
      }
    }

    // Gather movement input
    let ix = this.joystickX;
    let iy = this.joystickY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;

    const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const isRunningNow = this.running || shiftHeld;
    const maxSpeed = isRunningNow ? RUN_SPEED : WALK_SPEED;
    const mag = Math.hypot(ix, iy);
    const hasMove = mag > 0.06;
    const targetSpeed = hasMove ? maxSpeed * Math.min(1, mag) : 0;
    this.currentSpeed = THREE.MathUtils.damp(
      this.currentSpeed,
      targetSpeed,
      hasMove ? (isRunningNow ? 13.0 : 9.0) : 9.5,
      dt
    );
    const walkBlend = Math.min(1, this.currentSpeed / WALK_SPEED);
    const runBlend = Math.max(0, Math.min(1, (this.currentSpeed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED)));
    const moveBlend = walkBlend;

    let desiredTurnDelta = 0;
    if (hasMove) {
      ix /= mag;
      iy /= mag;
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      const worldMoveX = ix * cosY + iy * sinY;
      const worldMoveZ = -ix * sinY + iy * cosY;
      _moveDir.set(worldMoveX, 0, worldMoveZ).normalize();

      if (this.cameraMode !== 'first') {
        const targetYaw = Math.atan2(-_moveDir.x, -_moveDir.z);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        desiredTurnDelta = diff;
        this.playerYaw += diff * (1 - Math.exp(-(9.5 + runBlend * 3) * dt));
      }
    } else if (this.currentSpeed > 0.04) {
      _moveDir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
    }

    if (this.currentSpeed > 0.04) {
      const next = this.resolveCollisions(
        this.playerX + _moveDir.x * this.currentSpeed * dt,
        this.playerZ + _moveDir.z * this.currentSpeed * dt
      );
      this.playerX = next.x;
      this.playerZ = next.z;
    }

    this.turnRate = THREE.MathUtils.damp(this.turnRate, Math.max(-1.6, Math.min(1.6, desiredTurnDelta)), 8, dt);

    const tNow = performance.now() * 0.001;
    // পায়ের গতি হাঁটার দূরত্বের সাথে মেলানো, যাতে পা পিছলে না যায়
    const cycleRate = this.currentSpeed * 2.7;
    this.walkCycle += dt * cycleRate * (moveBlend > 0.06 ? 1 : 0);
    if (moveBlend > 0.2) {
      this.stepAccum += dt * (walkBlend + runBlend * 0.65);
      if (this.stepAccum >= 0.44) {
        this.stepAccum = 0;
        this.audio.playFootstep(Math.random() < 0.25);
      }
    }

    // Smooth articulated Walk -> Run gait angles
    const s = Math.sin(this.walkCycle);
    const c = Math.cos(this.walkCycle);
    const legAmp = 0.56 * walkBlend + 0.28 * runBlend;
    const kneeAmp = 0.58 * walkBlend + 0.36 * runBlend;
    const lHipTarget = s * legAmp;
    const rHipTarget = -s * legAmp;
    const lKneeTarget = -Math.max(0.05 * moveBlend, (-c * kneeAmp + 0.34 * walkBlend + 0.16 * runBlend) * moveBlend);
    const rKneeTarget = -Math.max(0.05 * moveBlend, (c * kneeAmp + 0.34 * walkBlend + 0.16 * runBlend) * moveBlend);
    const candleHoldBlend = this.candleActive ? 1 : 0;
    const lShoulderTarget = candleHoldBlend ? 0.68 + Math.sin(tNow * 2.1) * 0.02 : -s * (0.46 * walkBlend + 0.3 * runBlend);
    const lElbowTarget = candleHoldBlend ? 0.85 : 0.14 + Math.max(0, -s * 0.44 + 0.24) * moveBlend + 0.38 * runBlend;
    const torchOnBlend = this.torchOn ? 1 : 0;
    const rShoulderTarget = torchOnBlend
      ? 0.58 + Math.sin(tNow * 1.9) * 0.025 + c * (0.03 * walkBlend + 0.06 * runBlend)
      : 0.16 - s * (0.28 * walkBlend + 0.26 * runBlend);
    const rElbowTarget = torchOnBlend ? 0.94 + Math.cos(tNow * 1.9) * 0.02 : 0.22 + 0.24 * moveBlend + 0.35 * runBlend;

    this.playerRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.x, lHipTarget, 13, dt);
    this.playerRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.x, rHipTarget, 13, dt);
    this.playerRig.leftKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.leftKnee.rotation.x, lKneeTarget, 14, dt);
    this.playerRig.rightKnee.rotation.x = THREE.MathUtils.damp(this.playerRig.rightKnee.rotation.x, rKneeTarget, 14, dt);
    this.playerRig.leftArm.rotation.x = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.x, lShoulderTarget, 12, dt);
    this.playerRig.leftElbow.rotation.x = THREE.MathUtils.damp(this.playerRig.leftElbow.rotation.x, lElbowTarget, 12, dt);
    this.playerRig.rightArm.rotation.x = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.x, rShoulderTarget, 11, dt);
    this.playerRig.rightElbow.rotation.x = THREE.MathUtils.damp(this.playerRig.rightElbow.rotation.x, rElbowTarget, 11, dt);

    const bob = Math.abs(s) * (0.048 * walkBlend + 0.052 * runBlend);
    const idleBreath = Math.sin(tNow * 2.0) * 0.015 * (1 - moveBlend);
    this.playerRig.body.position.y = THREE.MathUtils.damp(this.playerRig.body.position.y, bob + idleBreath, 14, dt);
    this.playerRig.body.rotation.z = THREE.MathUtils.damp(
      this.playerRig.body.rotation.z,
      -this.turnRate * 0.055 * (0.35 + 0.65 * moveBlend),
      9,
      dt
    );
    this.playerRig.chest.rotation.x = THREE.MathUtils.damp(
      this.playerRig.chest.rotation.x,
      -0.065 * walkBlend - 0.175 * runBlend + Math.sin(tNow * 2.0) * 0.018,
      10,
      dt
    );
    this.playerRig.chest.rotation.y = THREE.MathUtils.damp(this.playerRig.chest.rotation.y, -s * 0.115 * moveBlend, 11, dt);
    this.playerRig.chest.rotation.z = THREE.MathUtils.damp(
      this.playerRig.chest.rotation.z,
      -this.turnRate * 0.085 * (0.4 + 0.6 * moveBlend) + Math.sin(tNow * 1.1) * 0.012 * (1 - moveBlend),
      9,
      dt
    );
    this.playerRig.head.rotation.y = THREE.MathUtils.damp(
      this.playerRig.head.rotation.y,
      this.turnRate * 0.28 + (1 - moveBlend) * Math.sin(tNow * 0.85) * 0.11,
      8.5,
      dt
    );
    this.playerRig.head.rotation.x = THREE.MathUtils.damp(
      this.playerRig.head.rotation.x,
      0.035 * walkBlend + 0.09 * runBlend + Math.sin(tNow * 1.5) * 0.024,
      9,
      dt
    );

    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;

    // Update Camera according to active mode (with strict wall-clip prevention!)
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      sx = (Math.random() - 0.5) * 0.12;
      sy = (Math.random() - 0.5) * 0.12;
    }

    const targetFov = this.baseFov + runBlend * 6.5;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === 'third') {
      const camDist = (this.camera.aspect < 0.85 ? 5.25 : 4.6) + runBlend * 0.35;
      const camH = (this.camera.aspect < 0.85 ? 2.1 : 1.9) + this.camPitch * 2.3;
      const desiredX = this.playerX + Math.sin(this.camYaw) * camDist;
      const desiredZ = this.playerZ + Math.cos(this.camYaw) * camDist;
      const safe = this.computeSafeCameraPos(this.playerX, this.playerZ, desiredX, desiredZ);
      _camPos.set(safe.x + sx, camH + sy, safe.z);
      this.camera.position.lerp(_camPos, 1 - Math.exp(-8.8 * dt));
      _lookAtPos.set(this.playerX, 1.38 + Math.abs(s) * 0.018 * moveBlend, this.playerZ);
      this.camera.lookAt(_lookAtPos);
    } else if (this.cameraMode === 'first') {
      const headBob = Math.abs(s) * 0.035 * moveBlend;
      this.camera.position.set(this.playerX + sx, 1.56 + headBob + sy, this.playerZ);
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      _lookAtPos.set(
        this.playerX + fwdX * 8,
        1.56 - Math.sin(this.camPitch) * 6,
        this.playerZ + fwdZ * 8
      );
      this.camera.lookAt(_lookAtPos);
    } else {
      // Top-down tactical alley view floating clearly above corrugated roofs
      const offsetDist = 4.2;
      _camPos.set(
        this.playerX + Math.sin(this.camYaw) * offsetDist,
        12.4,
        this.playerZ + Math.cos(this.camYaw) * offsetDist
      );
      this.camera.position.lerp(_camPos, 1 - Math.exp(-7 * dt));
      _lookAtPos.set(this.playerX, 0.4, this.playerZ);
      this.camera.lookAt(_lookAtPos);
    }

    this.updateTorchTransform();

    this.audio.updateListener(this.playerX, 1.5, this.playerZ, -Math.sin(this.camYaw), -Math.cos(this.camYaw));
    this.audio.updateSisterPosition(this.level.chosenSister.x, 1.0, this.level.chosenSister.z);

    for (const r of this.level.rickshaws) {
      if (Math.hypot(this.playerX - r.x, this.playerZ - r.z) < 3.4) {
        this.audio.playRickshawBell(0.24, 0.2, 16000);
        break;
      }
    }

    // Periodic non-overlapping spatial sister voice calls
    const distToSister = Math.hypot(this.playerX - this.level.chosenSister.x, this.playerZ - this.level.chosenSister.z);
    this.sisterCallTimer -= dt;
    if (this.sisterCallTimer <= 0 && !this.owSisterFound) {
      const [minI, maxI] = this.level.config.sisterCallInterval;
      this.sisterCallTimer = minI + Math.random() * (maxI - minI);
      const lineId =
        this.mode === 'open_world'
          ? this.activeMission.sisterCallLineId
          : SISTER_CALL_IDS[this.sisterCallIndex % SISTER_CALL_IDS.length];
      this.sisterCallIndex++;
      this.audio.playSpatialSisterCall(
        lineId,
        { x: this.level.chosenSister.x, y: 1.0, z: this.level.chosenSister.z },
        distToSister,
        this.level.config.sisterHearDistance,
        (s) => this.setSubtitle(s)
      );
    }

    // Update patrolling / sleeping alley dogs AI
    let chasingAny = false;
    for (const dog of this.dogStates) {
      dog.hitCooldown = Math.max(0, dog.hitCooldown - dt);
      dog.barkCooldown = Math.max(0, dog.barkCooldown - dt);
      const distPlayer = Math.hypot(this.playerX - dog.x, this.playerZ - dog.z);
      const detectRadius = this.torchOn || isRunningNow ? 5.6 : 2.8;

      if (!dog.chasing && distPlayer < detectRadius) {
        dog.chasing = true;
        dog.sleeping = false;
        if (!this.dogWarned) {
          this.dogWarned = true;
          this.audio.playDialogue('bro_dog_warn', (s) => this.setSubtitle(s));
        } else if (dog.barkCooldown <= 0) {
          this.audio.playDialogue('bro_dog_chase', (s) => this.setSubtitle(s));
        }
        dog.barkCooldown = 6;
        this.audio.playDogBarkClose();
      } else if (dog.chasing && distPlayer > 9.4) {
        dog.chasing = false;
      }

      if (dog.chasing) {
        chasingAny = true;
        const speed = 3.2;
        const tx = this.playerX;
        const tz = this.playerZ;
        const dlen = Math.max(0.01, Math.hypot(tx - dog.x, tz - dog.z));
        const nx = dog.x + ((tx - dog.x) / dlen) * speed * dt;
        const nz = dog.z + ((tz - dog.z) / dlen) * speed * dt;
        if (!this.isPointInsideWall(nx, nz, 0.35)) {
          dog.x = nx;
          dog.z = nz;
        }
        dog.yaw = Math.atan2(tx - dog.x, tz - dog.z);
        dog.gaitPhase += dt * 11;
        if (dog.barkCooldown <= 0) {
          this.audio.playDogBarkClose();
          dog.barkCooldown = 3.6;
        }
        if (distPlayer < 1.15 && dog.hitCooldown <= 0) {
          dog.hitCooldown = 2.6;
          this.shakeTime = 0.25;
          this.battery = Math.max(0.5, this.battery - 1.5);
          this.audio.playDogBarkClose();
        }
      } else if (!dog.sleeping) {
        const tx = dog.toPatrol ? dog.patrolX : dog.homeX;
        const tz = dog.toPatrol ? dog.patrolZ : dog.homeZ;
        const dlen = Math.hypot(tx - dog.x, tz - dog.z);
        if (dlen < 0.25) {
          dog.toPatrol = !dog.toPatrol;
        } else {
          const speed = 1.25;
          dog.x += ((tx - dog.x) / dlen) * speed * dt;
          dog.z += ((tz - dog.z) / dlen) * speed * dt;
          dog.yaw = Math.atan2(tx - dog.x, tz - dog.z);
          dog.gaitPhase += dt * 5.2;
        }
      }

      dog.rig.root.position.set(dog.x, 0, dog.z);
      dog.rig.root.rotation.y = dog.yaw;
      dog.rig.body.position.y = dog.sleeping ? -0.22 : 0;
      dog.rig.tail.rotation.y = Math.sin(tNow * (dog.chasing ? 12 : 4)) * 0.35;
      dog.rig.legs.forEach((leg, idx) => {
        leg.rotation.x = dog.sleeping ? 0.5 : Math.sin(dog.gaitPhase + (idx % 2 === 0 ? 0 : Math.PI)) * 0.45;
      });
    }
    this.dogChasingAny = chasingAny;

    if (distToSister < SISTER_FIND_DIST && !(this.mode === 'open_world' && this.owSisterFound)) {
      this.triggerVictory();
      return;
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.22 || this.lastHudPhase !== this.phase) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  }

  private triggerVictory(): void {
    this.phase = 'victory';
    this.reunionTime = 0;
    this.running = false;
    this.cameraMode = 'third';
    this.applyCameraModeVisibility();
    this.keys.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.torchOn = true;

    if (this.mode === 'open_world') {
      this.owSisterFound = true;
      this.earnedStars = 3;
      this.audio.playChime('victory');
      this.audio.playDialogue(this.activeMission.sisterFoundLineId, (s) => this.setSubtitle(s), { interrupt: true });
      this.emitHud(true);
      return;
    }

    const prevUnlocked = this.progress.unlockedLevel;
    this.earnedStars = computeStars(
      this.levelId,
      this.elapsedSeconds,
      this.battery,
      this.level.config.timeLimitSeconds
    );
    this.progress = recordLevelWin(this.levelId, this.elapsedSeconds, this.earnedStars);
    this.unlockedNextLevel = this.progress.unlockedLevel > prevUnlocked;

    this.audio.setRainActive(false);
    this.audio.playChime('victory');
    this.audio.playDialogue('sis_found', (s) => this.setSubtitle(s), { interrupt: true });
    this.audio.playDialogue('bro_found_sister', (s) => this.setSubtitle(s));
    this.emitHud(true);
  }

  private triggerGameOver(reason: GameOverReason): void {
    this.phase = 'gameover';
    this.gameOverReason = reason;
    this.audio.setRainActive(false);
    this.keys.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.audio.playChime('fail');
    this.audio.playDialogue(reason === 'timeout' ? 'bro_timeout' : 'bro_battery_dead', (s) => this.setSubtitle(s), {
      interrupt: true,
    });
    this.emitHud(true);
  }

  private buildRadarMarkers(): RadarMarker[] {
    if (this.phase !== 'playing') return [];
    const markers: RadarMarker[] = [
      {
        id: 'tea',
        kind: 'tea',
        dx: this.level.teaStall.x - this.playerX,
        dz: this.level.teaStall.z - this.playerZ,
      },
    ];
    for (const it of this.level.items) {
      if (this.collectedItemIds.has(it.id)) continue;
      markers.push({
        id: it.id,
        kind: 'item',
        dx: it.x - this.playerX,
        dz: it.z - this.playerZ,
      });
    }
    for (const npc of this.npcRigs) {
      markers.push({
        id: npc.id,
        kind: 'npc',
        dx: npc.x - this.playerX,
        dz: npc.z - this.playerZ,
      });
    }
    for (const dog of this.dogStates) {
      if (dog.chasing || Math.hypot(dog.x - this.playerX, dog.z - this.playerZ) < 18) {
        markers.push({
          id: dog.rig.root.uuid,
          kind: 'dog',
          dx: dog.x - this.playerX,
          dz: dog.z - this.playerZ,
        });
      }
    }
    if (this.clueGiven || this.owSisterFound || this.mode === 'open_world') {
      markers.push({
        id: 'sister',
        kind: 'sister',
        dx: this.level.chosenSister.x - this.playerX,
        dz: this.level.chosenSister.z - this.playerZ,
      });
    }
    return markers;
  }

  private emitHud(force: boolean): void {
    if (!force && this.disposed) return;
    this.lastHudPhase = this.phase;
    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      levelId: this.level.config.id,
      levelTitleBn: this.level.config.titleBn,
      taskTitleBn: this.level.config.taskTitleBn,
      riddleBn: this.level.config.riddleBn,
      cameraMode: this.cameraMode,
      battery: this.battery,
      torchOn: this.torchOn,
      running: this.running,
      candlesCount: this.candlesCount,
      candleActive: this.candleActive,
      candleSecondsLeft: this.candleSecondsLeft,
      powerComebackSeconds: this.powerComebackTimer,
      isRaining: this.level.config.hasRain,
      dogChasing: this.dogChasingAny,
      timeRemaining: this.timeRemaining,
      elapsedSeconds: this.elapsedSeconds,
      chargeUsed: this.chargeUsed,
      clueText: this.clueText,
      itemsTotal: this.level.items.length,
      itemsCollected: this.collectedItemIds.size,
      taskActive: this.taskActive,
      nearbyAction: this.phase === 'playing' ? this.computeNearbyAction() : null,
      gameOverReason: this.gameOverReason,
      muted: this.muted,
      subtitle: this.subtitle,
      progress: this.progress,
      settings: this.settings,
      unlockedNextLevel: this.unlockedNextLevel,
      earnedStars: this.earnedStars,
      openWorldNames: this.openWorldNames,
      owMissionTitleBn: formatCustomNames(this.activeMission.titleBn, this.openWorldNames),
      owSisterFound: this.owSisterFound,
      playerYaw: this.camYaw,
      radarMarkers: this.mode === 'open_world' ? this.buildRadarMarkers() : [],
    });
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.baseFov = this.computeBaseFov(aspect);
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.code === 'Escape') {
      if (this.phase === 'playing' || this.phase === 'paused') this.togglePause();
    } else if ((e.code === 'KeyF' || e.code === 'Space') && this.phase === 'playing') {
      this.toggleTorch();
    } else if (e.code === 'KeyC' && this.phase === 'playing') {
      this.cycleCamera();
    } else if (e.code === 'KeyE' && this.phase === 'playing') {
      this.triggerNearbyAction();
    } else if (e.code === 'KeyK' && this.phase === 'playing') {
      this.toggleCandle();
    } else if (e.code === 'KeyR' && this.phase === 'playing') {
      this.toggleRunning();
    } else if (e.code === 'Enter' && this.phase === 'title') {
      this.openLevelSelect();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('orientationchange', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    this.audio.dispose();
    this.textures.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material?.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
