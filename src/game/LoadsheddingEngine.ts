import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudioEngine, SubtitlePayload } from './audio';
import { SISTER_CALL_IDS } from './dialogue';
import { LEVEL_CONFIGS, ParsedLevel, parseLevel, WorldPoint } from './levels';
import { getMissionConfig, MissionConfig, MissionTimeOfDay, OPEN_WORLD_MISSIONS } from './missions';
import {
  buildAlleyDog,
  buildBananaTree,
  buildBazarStall,
  buildCandlePickup,
  buildMangoTree,
  buildMissionMarker,
  buildNpc,
  buildParkBench,
  buildPlayer,
  buildPlayerCandle,
  buildPond,
  buildRickshaw,
  buildShrub,
  buildSister,
  buildStreetLamp,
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

export type GamePhase = 'title' | 'level_select' | 'playing' | 'paused' | 'victory' | 'gameover';
export type GameOverReason = 'battery' | 'timeout' | null;
export type CameraMode = 'third' | 'first' | 'top';

export const CAMERA_LABELS_BN: Record<CameraMode, string> = {
  third: 'পেছন থেকে',
  first: 'নিজের চোখে',
  top: 'উপর থেকে',
};

export interface NearbyAction {
  kind:
    | 'tea_charge'
    | 'tea_talk'
    | 'tea_give_items'
    | 'pickup_item'
    | 'pickup_candle'
    | 'npc_talk'
    | 'mission_objective';
  label: string; // English button label
  itemId?: string;
  npcId?: string;
  objectiveId?: string;
}

export interface RadarMarker {
  id: string;
  kind: 'tea' | 'item' | 'sister' | 'dog' | 'npc';
  dx: number;
  dz: number;
}

export interface RadarWall {
  dx: number;
  dz: number;
  w: number;
  d: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: 'levels' | 'mission';
  levelId: number;
  levelTitleBn: string;
  taskTitleBn: string;
  riddleBn: string;
  missionId: number | null;
  missionTitleBn: string;
  missionTimeOfDay: MissionTimeOfDay;
  missionObjectivesTotal: number;
  missionObjectivesDone: number;
  missionCurrentGoalBn: string;
  hasBattery: boolean;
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
  playerYaw: number;
  radarMarkers: RadarMarker[];
  radarWalls: RadarWall[];
}

const CLUE_SHORT_BN: Record<ParsedLevel['clueLineId'], string> = {
  clue_north: 'উত্তর দিকের গলি',
  clue_south: 'দক্ষিণ দিকের গলি',
  clue_east: 'পূর্ব দিকের গলি',
  clue_west: 'পশ্চিম দিকের গলি',
};

const PLAYER_RADIUS = 0.46;
const WALK_SPEED = 4.55;
const RUN_SPEED = 7.15;
const SISTER_FIND_DIST = 2.55;
const INTERACT_DIST = 3.7;
const CAMERA_WALL_MARGIN = 0.36;

const _moveDir = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();
const _torchWorldPos = new THREE.Vector3();
const _torchTargetPos = new THREE.Vector3();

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
  private mode: 'levels' | 'mission' = 'levels';
  private activeMission: MissionConfig | null = null;
  private completedObjectiveIds = new Set<string>();
  private missionMarkers = new Map<string, THREE.Group>();
  private levelId = 1;
  private level: ParsedLevel;
  private progress: SavedProgress;
  private settings: GameSettings;
  private lastSisterIndex: Record<number, number> = {};
  private cameraMode: CameraMode = 'third';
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
  private moonDisc!: THREE.Mesh;
  private moonHalo!: THREE.Sprite;
  private sunDisc!: THREE.Mesh;
  private sunHalo!: THREE.Sprite;
  private playerRig!: CharacterRig;
  private playerCandleRig!: PlayerCandleRig;
  private sisterRig!: SisterRig;
  private teaStallRig!: TeaStallRig;
  private itemObjects = new Map<string, THREE.Group>();
  private candleObjects = new Map<string, THREE.Group>();
  private npcRigs: Array<{ rig: NpcRig; id: string; lineId: string; x: number; z: number; labelBn: string }> = [];
  private houseWindowMats: THREE.MeshStandardMaterial[] = [];
  private streetLamps: Array<{ bulbMat: THREE.MeshBasicMaterial; light: THREE.PointLight }> = [];
  private boxColliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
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
  // Sister Mitu companion follow state (active in Open-World Missions 1-3)
  private sisterX = 0;
  private sisterZ = 0;
  private sisterYaw = 0;
  private sisterSpeed = 0;
  private sisterWalkCycle = 0;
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
    const targetPr =
      this.isSoftwareGl || this.settings.quality === 'low'
        ? 1
        : this.settings.quality === 'medium'
          ? Math.min(window.devicePixelRatio || 1, 1.5)
          : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(targetPr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.12, 160);
    this.renderer.setSize(width, height, false);

    // Richer cool moonlight + warm/cool hemisphere fill so alleys read clearly without washing out darkness
    this.hemiLight = new THREE.HemisphereLight(0x4a6fa8, 0x191d28, 0.66);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xb2cef5, 0.78);
    this.moonLight.position.set(22, 34, -22);
    if (!this.isSoftwareGl) {
      this.moonLight.castShadow = this.settings.quality !== 'low';
      this.moonLight.shadow.mapSize.set(1024, 1024);
      this.moonLight.shadow.camera.near = 2;
      this.moonLight.shadow.camera.far = 110;
      const d = 38;
      this.moonLight.shadow.camera.left = -d;
      this.moonLight.shadow.camera.right = d;
      this.moonLight.shadow.camera.top = d;
      this.moonLight.shadow.camera.bottom = -d;
      this.moonLight.shadow.bias = -0.0005;
      this.moonLight.shadow.normalBias = 0.025;
      this.moonLight.shadow.radius = 3;
    }
    this.scene.add(this.moonLight);

    // Visible atmospheric full moon disc & soft glow halo in night sky
    this.textures = createNeighborhoodTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.6, 24),
      new THREE.MeshBasicMaterial({ color: 0xe6effc, fog: false })
    );
    this.moonDisc.position.set(36, 44, -52);
    this.moonDisc.lookAt(0, 0, 0);
    this.scene.add(this.moonDisc);

    this.moonHalo = new THREE.Sprite(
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
    this.moonHalo.scale.set(18, 18, 1);
    this.moonHalo.position.set(35, 43, -50);
    this.scene.add(this.moonHalo);

    // Warm morning sun disc & halo (visible in Daytime Mission 3 & Dusk Mission 2)
    this.sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.8, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff0b8, fog: false })
    );
    this.sunDisc.position.set(34, 42, -52);
    this.sunDisc.lookAt(0, 0, 0);
    this.sunDisc.visible = false;
    this.scene.add(this.sunDisc);

    this.sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.textures.radialGlow,
        color: 0xffd580,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    );
    this.sunHalo.scale.set(28, 28, 1);
    this.sunHalo.position.set(33, 41, -50);
    this.sunHalo.visible = false;
    this.scene.add(this.sunHalo);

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
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);

    this.emitHud(true);
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private clearWorldGroup(): void {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    this.colliders = [];
    this.boxColliders = [];
    this.missionMarkers.clear();
    this.streetLamps = [];
    this.itemObjects.clear();
    this.candleObjects.clear();
    this.npcRigs = [];
    this.dogStates = [];
    this.houseWindowMats = [];
    this.rainLines = null;
    this.rainPositions = null;
  }

  private applyAtmosphere(timeOfDay: MissionTimeOfDay): void {
    const isDay = timeOfDay === 'day';
    const isDusk = timeOfDay === 'dusk';

    this.moonDisc.visible = !isDay;
    this.moonHalo.visible = !isDay;
    this.sunDisc.visible = isDay || isDusk;
    this.sunHalo.visible = isDay || isDusk;

    if (isDay) {
      this.scene.background = new THREE.Color(0x8bc6ec);
      this.scene.fog = new THREE.FogExp2(0xbfe0f5, 0.011);
      this.hemiLight.color.setHex(0xdff3ff);
      this.hemiLight.groundColor.setHex(0x6d8450);
      this.hemiLight.intensity = 1.45;
      this.moonLight.color.setHex(0xfff4d6);
      this.moonLight.intensity = 1.85;
      this.moonLight.position.set(28, 42, -26);
      this.sunDisc.position.set(34, 42, -52);
      this.sunHalo.position.set(33, 41, -50);
      (this.sunDisc.material as THREE.MeshBasicMaterial).color.setHex(0xfff4c2);
      this.sunHalo.material.color.setHex(0xffdf8e);
      this.sunHalo.material.opacity = 0.56;
      this.renderer.toneMappingExposure = 1.08;
      this.scene.environmentIntensity = 0.46;
    } else if (isDusk) {
      this.scene.background = new THREE.Color(0x3a2e47);
      this.scene.fog = new THREE.FogExp2(0x4a3852, 0.018);
      this.hemiLight.color.setHex(0xc48b84);
      this.hemiLight.groundColor.setHex(0x282130);
      this.hemiLight.intensity = 0.92;
      this.moonLight.color.setHex(0xffc38c);
      this.moonLight.intensity = 1.05;
      this.moonLight.position.set(-28, 18, -32);
      this.sunDisc.position.set(-34, 14, -52);
      this.sunHalo.position.set(-33, 14, -50);
      (this.sunDisc.material as THREE.MeshBasicMaterial).color.setHex(0xffa45b);
      this.sunHalo.material.color.setHex(0xff7e47);
      this.sunHalo.material.opacity = 0.62;
      this.renderer.toneMappingExposure = 1.15;
      this.scene.environmentIntensity = 0.3;
    } else {
      this.scene.background = new THREE.Color(0x091020);
      this.scene.fog = new THREE.FogExp2(0x091020, this.mode === 'mission' ? 0.024 : 0.036);
      this.hemiLight.color.setHex(0x4a6fa8);
      this.hemiLight.groundColor.setHex(0x191d28);
      this.hemiLight.intensity = 0.66;
      this.moonLight.color.setHex(0xb2cef5);
      this.moonLight.intensity = 0.78;
      this.moonLight.position.set(22, 34, -22);
      this.renderer.toneMappingExposure = 1.18;
      this.scene.environmentIntensity = 0.22;
    }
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
    this.sisterX = level.chosenSister.x;
    this.sisterZ = level.chosenSister.z;
    this.sisterYaw = Math.atan2(
      level.spawn.x - level.chosenSister.x,
      level.spawn.z - level.chosenSister.z
    );
    this.sisterRig.root.position.set(this.sisterX, 0, this.sisterZ);
    this.sisterRig.root.rotation.y = this.sisterYaw;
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
      this.torchLight.shadow.mapSize.set(1024, 1024);
      this.torchLight.shadow.camera.near = 0.3;
      this.torchLight.shadow.camera.far = 28;
      this.torchLight.shadow.bias = -0.0005;
      this.torchLight.shadow.normalBias = 0.025;
      this.torchLight.shadow.radius = 4;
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

  private rebuildMissionWorld(mission: MissionConfig): void {
    this.clearWorldGroup();
    const isDay = mission.timeOfDay === 'day';
    const isDusk = mission.timeOfDay === 'dusk';

    // Spacious courtyard ground (warm grassy dirt by day, damp evening cobble at dusk/night)
    const groundMat = isDay
      ? new THREE.MeshStandardMaterial({ color: 0x7b9952, roughness: 0.94, metalness: 0.01 })
      : new THREE.MeshStandardMaterial({
          map: this.textures.groundColor,
          roughnessMap: this.textures.groundRoughness,
          bumpMap: this.textures.groundBump,
          bumpScale: 0.035,
          roughness: 0.88,
          metalness: 0.08,
        });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(92, 92), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Subtle dirt/brick courtyard paths linking home, tea stall, bazar, and pond
    const pathMat = new THREE.MeshStandardMaterial({
      color: isDay ? 0xc2aa82 : 0x453e38,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const addPath = (x: number, z: number, w: number, d: number, rotY = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), pathMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rotY;
      m.position.set(x, 0.018, z);
      m.receiveShadow = true;
      this.worldGroup.add(m);
    };
    addPath(0, -6.2, 26, 3.0); // Home <-> Tea Stall <-> Rickshaw
    addPath(0, 1.5, 3.4, 24); // North <-> South avenue
    addPath(6, 3.6, 14, 2.8); // Center <-> Bazar
    addPath(-3.2, 5.5, 5.2, 2.8); // Path to Pond Ghat

    // Tin-roof Bangladeshi houses framing the neighborhood courtyard
    mission.houses.forEach((h, idx) => {
      const house = buildTinHouse(h.w, h.d, this.textures, idx, !isDay && h.warm);
      house.position.set(h.x, 0, h.z);
      house.rotation.y = h.rotY;
      house.traverse((ch) => {
        if (ch instanceof THREE.Mesh && ch.material instanceof THREE.MeshStandardMaterial) {
          if (ch.material.userData?.isHouseWindow) {
            this.houseWindowMats.push(ch.material);
          }
        }
      });
      this.worldGroup.add(house);
      const rotated = Math.abs(Math.sin(h.rotY)) > 0.5;
      const hw = (rotated ? h.d : h.w) * 0.5;
      const hd = (rotated ? h.w : h.d) * 0.5;
      this.boxColliders.push({
        minX: h.x - hw,
        maxX: h.x + hw,
        minZ: h.z - hd,
        maxZ: h.z + hd,
      });
    });

    // Natural Mango & Banana trees
    mission.trees.forEach((t, idx) => {
      const tree = t.kind === 'mango' ? buildMangoTree(t.scale) : buildBananaTree(t.scale);
      tree.position.set(t.x, 0, t.z);
      tree.rotation.y = idx * 1.1;
      this.worldGroup.add(tree);
      if (t.kind === 'mango') {
        this.colliders.push({ x: t.x, z: t.z, r: 0.42 * t.scale });
      }
    });

    // Lush shrubs accenting courtyard corners
    const shrubCoords: Array<[number, number, number]> = [
      [-12.8, -6.2, 0.9],
      [-5.2, -10.8, 0.85],
      [6.4, -10.2, 0.95],
      [14.8, 4.8, 0.8],
      [-11.8, 12.6, 0.95],
      [4.8, 13.8, 0.85],
    ];
    for (const [sx, sz, sc] of shrubCoords) {
      const sh = buildShrub(sc);
      sh.position.set(sx, 0, sz);
      this.worldGroup.add(sh);
    }

    // Arched neighborhood streetlamps
    for (const lp of mission.lamps) {
      const lamp = buildStreetLamp(!isDay);
      lamp.root.position.set(lp.x, 0, lp.z);
      this.worldGroup.add(lamp.root);
      this.streetLamps.push({ bulbMat: lamp.bulbMat, light: lamp.light });
      this.colliders.push({ x: lp.x, z: lp.z, r: 0.24 });
    }

    // Wooden park benches
    for (const b of mission.benches) {
      const bench = buildParkBench(this.textures);
      bench.position.set(b.x, 0, b.z);
      bench.rotation.y = b.rotY;
      this.worldGroup.add(bench);
      this.colliders.push({ x: b.x, z: b.z, r: 0.65 });
    }

    // Tea Stall with bright banner & lantern
    this.teaStallRig = buildTeaStall(this.textures, !isDay);
    this.teaStallRig.root.position.set(mission.teaStallPos.x, 0, mission.teaStallPos.z - 0.8);
    this.worldGroup.add(this.teaStallRig.root);
    this.boxColliders.push({
      minX: mission.teaStallPos.x - 1.9,
      maxX: mission.teaStallPos.x + 1.9,
      minZ: mission.teaStallPos.z - 2.3,
      maxZ: mission.teaStallPos.z - 0.1,
    });

    // Colorful Fruit & Grocery Bazar Stall
    const bazar = buildBazarStall(this.textures);
    bazar.position.set(mission.bazarPos.x, 0, mission.bazarPos.z);
    this.worldGroup.add(bazar);
    this.boxColliders.push({
      minX: mission.bazarPos.x - 1.65,
      maxX: mission.bazarPos.x + 1.65,
      minZ: mission.bazarPos.z - 0.9,
      maxZ: mission.bazarPos.z + 0.9,
    });

    // Peaceful Pond with brick ghat & shapla lotuses
    const pond = buildPond(isDay);
    pond.position.set(mission.pondPos.x, 0, mission.pondPos.z);
    this.worldGroup.add(pond);
    this.colliders.push({ x: mission.pondPos.x, z: mission.pondPos.z, r: 3.75 });

    // Parked Rickshaws
    mission.rickshaws.forEach((rp) => {
      const rick = buildRickshaw(this.textures);
      rick.position.set(rp.x, 0, rp.z);
      rick.rotation.y = rp.rotY;
      this.worldGroup.add(rick);
      this.colliders.push({ x: rp.x, z: rp.z, r: 0.72 });
    });

    // Mission NPCs (Mother, Old Man, Rickshaw Puller)
    for (const nDef of mission.npcs) {
      const npc = buildNpc(nDef.kind, this.textures, !isDay);
      npc.root.position.set(nDef.x, 0, nDef.z);
      npc.root.rotation.y = Math.atan2(mission.spawn.x - nDef.x, mission.spawn.z - nDef.z);
      this.worldGroup.add(npc.root);
      this.colliders.push({ x: nDef.x, z: nDef.z, r: 0.44 });
      this.npcRigs.push({
        rig: npc,
        id: nDef.id,
        lineId: nDef.lineId,
        x: nDef.x,
        z: nDef.z,
        labelBn: nDef.labelBn,
      });
    }

    // Optional patrolling alley dog (Mission 1)
    for (const dDef of mission.dogs) {
      const dog = buildAlleyDog(this.textures);
      dog.root.position.set(dDef.homeX, 0, dDef.homeZ);
      this.worldGroup.add(dog.root);
      this.dogStates.push({
        rig: dog,
        x: dDef.homeX,
        z: dDef.homeZ,
        yaw: 0,
        homeX: dDef.homeX,
        homeZ: dDef.homeZ,
        patrolX: dDef.patrolX,
        patrolZ: dDef.patrolZ,
        toPatrol: true,
        sleeping: dDef.sleeping,
        chasing: false,
        hitCooldown: 0,
        barkCooldown: 0,
        gaitPhase: 0,
      });
    }

    // Mission objective beacon markers
    for (const obj of mission.objectives) {
      const marker = buildMissionMarker(obj.markerColor, this.textures);
      marker.position.set(obj.x, 0, obj.z);
      marker.visible = !obj.requiresAllPrevious;
      this.worldGroup.add(marker);
      this.missionMarkers.set(obj.id, marker);
    }

    // Player (Brother)
    this.playerRig = buildPlayer(this.textures);
    this.playerCandleRig = buildPlayerCandle(this.textures);
    this.playerCandleRig.group.position.set(0, -0.28, -0.08);
    this.playerRig.leftElbow.add(this.playerCandleRig.group);
    this.playerX = mission.spawn.x;
    this.playerZ = mission.spawn.z;
    this.playerYaw = Math.PI; // looking gently toward central courtyard (+Z)
    this.camYaw = Math.PI;
    this.camPitch = 0.28;
    this.playerRig.root.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.worldGroup.add(this.playerRig.root);
    this.applyCameraModeVisibility();

    // Little Sister Mitu companion spawned right beside/behind Brother
    this.sisterRig = buildSister(this.textures);
    this.sisterX = this.playerX - 1.25;
    this.sisterZ = this.playerZ - 1.0;
    this.sisterYaw = 0; // local +Z forward toward courtyard
    this.sisterSpeed = 0;
    this.sisterWalkCycle = 0;
    this.sisterRig.root.position.set(this.sisterX, 0, this.sisterZ);
    this.sisterRig.root.rotation.y = this.sisterYaw;
    this.worldGroup.add(this.sisterRig.root);

    // Torch setup (kept hidden/off in Daytime Mission 3)
    this.torchTarget = new THREE.Object3D();
    this.worldGroup.add(this.torchTarget);
    this.torchLight = new THREE.SpotLight(0xfff1d2, isDay ? 0 : 52, 26, 0.5, 0.85, 1.3);
    this.torchLight.castShadow = !isDay && !this.isSoftwareGl && this.settings.quality !== 'low';
    if (!this.isSoftwareGl) {
      this.torchLight.shadow.mapSize.set(1024, 1024);
      this.torchLight.shadow.camera.near = 0.3;
      this.torchLight.shadow.camera.far = 28;
      this.torchLight.shadow.bias = -0.0005;
      this.torchLight.shadow.normalBias = 0.025;
      this.torchLight.shadow.radius = 4;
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
      opacity: isDusk ? 0.1 : 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.torchCone = new THREE.Mesh(coneGeo, coneMat);
    this.worldGroup.add(this.torchCone);

    // Ambient floating fireflies (night/dusk) or golden sunlit pollen/butterflies (day)
    const ffCount = 60;
    const ffPos = new Float32Array(ffCount * 3);
    this.fireflyBasePos = new Float32Array(ffCount * 3);
    this.fireflyPhases = new Float32Array(ffCount);
    for (let i = 0; i < ffCount; i++) {
      const fx = (Math.random() - 0.5) * 38;
      const fy = 0.7 + Math.random() * 2.8;
      const fz = (Math.random() - 0.5) * 38;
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
      color: isDay ? 0xfff6b8 : 0xdff57a,
      size: isDay ? 0.28 : 0.34,
      transparent: true,
      opacity: isDay ? 0.55 : 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireflies = new THREE.Points(ffGeo, ffMat);
    this.fireflies.visible = this.settings.quality !== 'low';
    this.worldGroup.add(this.fireflies);

    this.applyAtmosphere(mission.timeOfDay);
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
    this.audio.setDaytimeMode(false);
    this.mode = 'levels';
    this.activeMission = null;
    this.applyAtmosphere('night');
    this.progress = loadProgress();
    this.phase = 'level_select';
    if (!this.openingStoryPlayed) {
      this.openingStoryPlayed = true;
      this.audio.playDialogue('story_opening', (s) => this.setSubtitle(s), { interrupt: true });
    }
    this.emitHud(true);
  }

  startLevel(levelId: number): void {
    const safeId = Math.max(1, Math.min(LEVEL_CONFIGS.length, levelId));
    if (safeId > this.progress.unlockedLevel) return;

    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.stopAllVoices();
    this.audio.setDaytimeMode(false);
    this.subtitle = null;
    this.mode = 'levels';
    this.activeMission = null;
    this.completedObjectiveIds.clear();
    this.levelId = safeId;
    this.audio.setLevel(safeId);

    const parsed = parseLevel(safeId, this.lastSisterIndex[safeId] ?? -1);
    this.level = parsed.level;
    this.lastSisterIndex[safeId] = parsed.sisterIndex;
    this.rebuildWorld(this.level);
    this.applyAtmosphere('night');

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
    this.sisterCallTimer = 18;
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
    this.emitHud(true);
  }

  startMission(missionId: number): void {
    const mission = getMissionConfig(missionId);
    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.stopAllVoices();
    this.audio.setRainActive(false);
    this.audio.setDaytimeMode(mission.timeOfDay === 'day');
    this.subtitle = null;

    this.mode = 'mission';
    this.activeMission = mission;
    this.completedObjectiveIds.clear();
    this.rebuildMissionWorld(mission);

    this.battery = mission.hasBattery ? 100 : 100;
    this.torchOn = mission.hasBattery && mission.timeOfDay === 'night';
    this.running = false;
    this.candlesCount = 0;
    this.candleActive = false;
    this.candleSecondsLeft = 0;
    this.powerComebackTriggered = true;
    this.powerComebackTimer = 0;
    this.lightningFlash = 0;
    this.dogWarned = false;
    this.dogChasingAny = false;
    this.earnedStars = 3;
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
    this.currentSpeed = 0;
    this.turnRate = 0;
    this.phase = 'playing';
    this.keys.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.applyCameraModeVisibility();
    this.updateTorchTransform();

    if (mission.introLines.length > 0) {
      this.audio.playDialogue(mission.introLines[0], (s) => this.setSubtitle(s), { interrupt: true });
    }
    this.emitHud(true);
  }

  nextLevel(): void {
    if (this.mode === 'mission' && this.activeMission) {
      if (this.activeMission.id < OPEN_WORLD_MISSIONS.length) {
        this.startMission(this.activeMission.id + 1);
      } else {
        this.openLevelSelect();
      }
      return;
    }
    if (this.levelId < LEVEL_CONFIGS.length) {
      this.startLevel(this.levelId + 1);
    } else {
      this.openLevelSelect();
    }
  }

  restartLevel(): void {
    if (this.mode === 'mission' && this.activeMission) {
      this.startMission(this.activeMission.id);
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
    if (this.mode === 'mission' && this.activeMission && !this.activeMission.hasBattery) return;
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

  triggerSearchHint(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();

    let targetX = this.level.chosenSister.x;
    let targetZ = this.level.chosenSister.z;
    let targetLabel = 'মিতু';

    if (this.mode === 'mission' && this.activeMission) {
      const nextObj = this.activeMission.objectives.find((o) => !this.completedObjectiveIds.has(o.id));
      if (nextObj) {
        targetX = nextObj.x;
        targetZ = nextObj.z;
        targetLabel = nextObj.labelBn || 'লক্ষ্য';
      }
    } else if (this.level.items.some((it) => !this.collectedItemIds.has(it.id))) {
      let bestDist = Infinity;
      for (const it of this.level.items) {
        if (this.collectedItemIds.has(it.id)) continue;
        const d = Math.hypot(it.x - this.playerX, it.z - this.playerZ);
        if (d < bestDist) {
          bestDist = d;
          targetX = it.x;
          targetZ = it.z;
          targetLabel = 'খোঁজার জিনিস';
        }
      }
    } else if (!this.clueGiven) {
      targetX = this.level.teaStall.x;
      targetZ = this.level.teaStall.z;
      targetLabel = 'চায়ের দোকান';
    }

    const dx = targetX - this.playerX;
    const dz = targetZ - this.playerZ;
    const dist = Math.round(Math.hypot(dx, dz));
    const angle = Math.atan2(dx, -dz); // 0 = North (-Z), +PI/2 = East (+X)
    const deg = ((angle * 180) / Math.PI + 360) % 360;
    const dirBn =
      deg >= 337.5 || deg < 22.5
        ? 'উত্তর'
        : deg < 67.5
          ? 'উত্তর-পূর্ব'
          : deg < 112.5
            ? 'পূর্ব'
            : deg < 157.5
              ? 'দক্ষিণ-পূর্ব'
              : deg < 202.5
                ? 'দক্ষিণ'
                : deg < 247.5
                  ? 'দক্ষিণ-পশ্চিম'
                  : deg < 292.5
                    ? 'পশ্চিম'
                    : 'উত্তর-পশ্চিম';

    this.audio.playChime('pickup');
    this.setSubtitle({
      lineId: 'search_hint',
      speaker: 'brother',
      speakerLabel: 'দিকনির্দেশ',
      text: `${targetLabel} আছে ${dirBn} দিকে (প্রায় ${dist} মিটার দূরে)।`,
      durationMs: 3600,
    });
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

  updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    saveSettings(this.settings);
    this.audio.applySettings(this.settings.soundEnabled, this.settings.soundVolume, this.settings.voiceEnabled);

    const targetPr =
      this.isSoftwareGl || this.settings.quality === 'low'
        ? 1
        : this.settings.quality === 'medium'
          ? Math.min(window.devicePixelRatio || 1, 1.5)
          : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(targetPr);
    const shadows = !this.isSoftwareGl && this.settings.quality !== 'low';
    this.renderer.shadowMap.enabled = shadows;
    if (this.moonLight) this.moonLight.castShadow = shadows;
    if (this.torchLight) this.torchLight.castShadow = shadows;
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

    if (action.kind === 'mission_objective' && action.objectiveId && this.activeMission) {
      const obj = this.activeMission.objectives.find((o) => o.id === action.objectiveId);
      if (!obj || this.completedObjectiveIds.has(obj.id)) return;
      this.completedObjectiveIds.add(obj.id);
      const marker = this.missionMarkers.get(obj.id);
      if (marker) marker.visible = false;

      // Unlock any final objective once all previous objectives are completed
      const allNonFinalDone = this.activeMission.objectives
        .filter((o) => !o.requiresAllPrevious)
        .every((o) => this.completedObjectiveIds.has(o.id));
      if (allNonFinalDone) {
        for (const o of this.activeMission.objectives) {
          if (o.requiresAllPrevious && !this.completedObjectiveIds.has(o.id)) {
            const m = this.missionMarkers.get(o.id);
            if (m) m.visible = true;
          }
        }
      }

      const allDone = this.activeMission.objectives.every((o) => this.completedObjectiveIds.has(o.id));
      if (allDone) {
        this.triggerMissionVictory();
        return;
      }

      this.audio.playChime(obj.kind === 'item' ? 'pickup' : 'charge');
      this.audio.playDialogue(obj.dialogueId, (s) => this.setSubtitle(s), { interrupt: true });
      this.emitHud(true);
      return;
    }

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
        const hint =
          this.mode === 'mission' ? npc.labelBn : `${npc.labelBn} · ${CLUE_SHORT_BN[this.level.clueLineId]}`;
        this.audio.playDialogue(npc.lineId, (s) => this.setSubtitle(s), {
          hint,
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

      if (this.level.config.itemBonusCharge > 0) {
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
      if (!this.chargeUsed && this.level.config.teaStallCharge > 0) {
        this.chargeUsed = true;
        this.battery = Math.min(100, this.battery + this.level.config.teaStallCharge);
        this.audio.playChime('charge');
        this.audio.playDialogue('shop_charge', (s) => this.setSubtitle(s), { interrupt: true });
        this.emitHud(true);
      }
      return;
    }

    if (action.kind === 'tea_give_items') {
      this.taskActive = false;
      this.clueGiven = true;
      this.clueText = CLUE_SHORT_BN[this.level.clueLineId];
      this.audio.playChime('charge');
      this.audio.playDialogue('shop_task_done', (s) => this.setSubtitle(s), { interrupt: true });
      this.audio.playDialogue(this.level.clueLineId, (s) => this.setSubtitle(s), {
        hint: `ইঙ্গিত: ${this.clueText}`,
      });
      this.emitHud(true);
      return;
    }

    if (action.kind === 'tea_talk') {
      if (this.clueGiven) {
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

  private setSubtitle(sub: SubtitlePayload): void {
    this.subtitle = sub;
    this.subtitleExpiresAt = performance.now() + sub.durationMs;
    this.emitHud(true);
  }

  private computeNearbyAction(): NearbyAction | null {
    if (this.mode === 'mission' && this.activeMission) {
      const allNonFinalDone = this.activeMission.objectives
        .filter((o) => !o.requiresAllPrevious)
        .every((o) => this.completedObjectiveIds.has(o.id));

      for (const obj of this.activeMission.objectives) {
        if (this.completedObjectiveIds.has(obj.id)) continue;
        if (obj.requiresAllPrevious && !allNonFinalDone) continue;
        const d = Math.hypot(this.playerX - obj.x, this.playerZ - obj.z);
        if (d < 3.6) {
          return { kind: 'mission_objective', label: obj.actionLabel, objectiveId: obj.id };
        }
      }

      for (const npc of this.npcRigs) {
        const d = Math.hypot(this.playerX - npc.x, this.playerZ - npc.z);
        if (d < 3.1) {
          return { kind: 'npc_talk', label: 'Talk', npcId: npc.id };
        }
      }
      return null;
    }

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
      if (!this.chargeUsed && this.level.config.teaStallCharge > 0) {
        return { kind: 'tea_charge', label: `Charge +${this.level.config.teaStallCharge}%` };
      }
      return { kind: 'tea_talk', label: 'Talk' };
    }

    return null;
  }

  private isPointInsideWall(x: number, z: number, margin: number): boolean {
    if (this.mode === 'mission') {
      if (Math.abs(x) > 22.8 - margin || Math.abs(z) > 22.8 - margin) return true;
      for (const b of this.boxColliders) {
        if (x > b.minX - margin && x < b.maxX + margin && z > b.minZ - margin && z < b.maxZ + margin) {
          return true;
        }
      }
      for (const c of this.colliders) {
        if (Math.hypot(x - c.x, z - c.z) < c.r + margin) return true;
      }
      return false;
    }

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

  private resolveCollisions(nx: number, nz: number, radius = PLAYER_RADIUS): WorldPoint {
    let x = nx;
    let z = nz;

    if (this.mode === 'mission') {
      const lim = 22.8 - radius;
      x = Math.max(-lim, Math.min(lim, x));
      z = Math.max(-lim, Math.min(lim, z));
      for (const b of this.boxColliders) {
        const closestX = Math.max(b.minX, Math.min(x, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(z, b.maxZ));
        const dx = x - closestX;
        const dz = z - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = radius - dist;
            x += (dx / dist) * push;
            z += (dz / dist) * push;
          } else {
            z += radius;
          }
        }
      }
      for (const c of this.colliders) {
        const dx = x - c.x;
        const dz = z - c.z;
        const minD = c.r + radius;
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
          if (distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            if (dist > 0.0001) {
              const push = radius - dist;
              x += (dx / dist) * push;
              z += (dz / dist) * push;
            } else {
              z += radius;
            }
          }
        }
      }
    }

    for (const c of this.colliders) {
      const dx = x - c.x;
      const dz = z - c.z;
      const minD = c.r + radius;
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

    const isDayMission = this.mode === 'mission' && this.activeMission?.timeOfDay === 'day';
    if (isDayMission) {
      this.torchLight.intensity = 0;
      this.torchCone.visible = false;
      this.playerRig.phoneLed.visible = false;
      return;
    }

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
      // Pull back smoothly and soften horizontal sway on portrait phones so the full signboard stays visible.
      this.titleOrbitAngle += dt * 0.28;
      const center = this.level.teaStall;
      const aspect = this.camera.aspect || 1;
      const portraitPull = aspect < 1 ? Math.min(6.4, (1 - aspect) * 9.5) : 0;
      const swayX = aspect < 1 ? 0.65 + aspect * 1.4 : 3.1;
      this.camera.position.set(
        center.x + Math.sin(this.titleOrbitAngle) * swayX,
        2.55 + Math.sin(now * 0.0007) * 0.14,
        center.z + 6.4 + portraitPull + Math.cos(this.titleOrbitAngle) * 0.55
      );
      this.camera.lookAt(center.x, 1.95, center.z - 0.1);
      this.updateTorchTransform();
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    } else if (this.phase === 'victory') {
      // Emotional kneeling hug & soft relief animation between brother and Mitu
      this.reunionTime += dt;
      this.titleOrbitAngle += dt * 0.24;

      const sisX = this.mode === 'mission' ? this.sisterX : this.level.chosenSister.x;
      const sisZ = this.mode === 'mission' ? this.sisterZ : this.level.chosenSister.z;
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
      this.sisterRig.root.position.set(sisX, 0, sisZ);
      this.sisterRig.root.rotation.y = THREE.MathUtils.damp(this.sisterRig.root.rotation.y, faceBrotherYaw, 5, dt);

      const sob = Math.sin(this.reunionTime * 5.2);
      const sobSlow = Math.sin(this.reunionTime * 2.6);

      // Brother kneels down tenderly and wraps both arms around Mitu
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

      // Reset Mitu's legs cleanly & lean gently against brother
      this.sisterRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.sisterRig.leftLeg.rotation.x, 0, 6, dt);
      this.sisterRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.sisterRig.rightLeg.rotation.x, 0, 6, dt);
      this.sisterRig.leftKnee.rotation.x = THREE.MathUtils.damp(this.sisterRig.leftKnee.rotation.x, 0, 6, dt);
      this.sisterRig.rightKnee.rotation.x = THREE.MathUtils.damp(this.sisterRig.rightKnee.rotation.x, 0, 6, dt);
      this.sisterRig.body.position.y = THREE.MathUtils.damp(this.sisterRig.body.position.y, Math.abs(sob) * 0.018, 6, dt);
      this.sisterRig.chest.rotation.x = THREE.MathUtils.damp(this.sisterRig.chest.rotation.x, 0.2 + sobSlow * 0.035, 4.5, dt);
      this.sisterRig.leftArm.rotation.x = THREE.MathUtils.damp(this.sisterRig.leftArm.rotation.x, -1.0, 5, dt);
      this.sisterRig.leftElbow.rotation.x = THREE.MathUtils.damp(this.sisterRig.leftElbow.rotation.x, -0.5, 5, dt);
      this.sisterRig.waveArm.rotation.x = THREE.MathUtils.damp(this.sisterRig.waveArm.rotation.x, -1.0, 5, dt);
      this.sisterRig.waveArm.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveArm.rotation.z, -0.25, 5, dt);
      this.sisterRig.waveElbow.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveElbow.rotation.z, -0.35, 5, dt);
      this.sisterRig.head.rotation.x = THREE.MathUtils.damp(this.sisterRig.head.rotation.x, 0.14 + sob * 0.04, 5, dt);
      this.sisterRig.head.rotation.z = THREE.MathUtils.damp(this.sisterRig.head.rotation.z, -0.15 + sobSlow * 0.04, 5, dt);

      // Keep soft warm light illuminating the hugging siblings (except in sunny daytime)
      const isDay = this.mode === 'mission' && this.activeMission?.timeOfDay === 'day';
      this.torchLight.position.set(this.playerX + 1.1, 2.2, this.playerZ + 1.2);
      this.torchTarget.position.set((this.playerX + sisX) * 0.5, 0.72, (this.playerZ + sisZ) * 0.5);
      this.torchLight.intensity = isDay ? 0 : 34;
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
    const isDayMission = this.mode === 'mission' && this.activeMission?.timeOfDay === 'day';
    const isDuskMission = this.mode === 'mission' && this.activeMission?.timeOfDay === 'dusk';

    if (this.teaStallRig) {
      const lit =
        !isDayMission &&
        (this.mode === 'mission' ||
          this.level.config.teaStallCharge > 0 ||
          this.level.config.id <= 8 ||
          this.powerComebackTimer > 0);
      if (lit) {
        const flick = 0.88 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 17.1) * 0.05;
        this.teaStallRig.lanternLight.intensity = 13.5 * flick;
        this.teaStallRig.signLight.intensity = 5.6 * (0.94 + Math.sin(t * 5.2) * 0.04);
        this.teaStallRig.signMaterial.emissiveIntensity = this.powerComebackTimer > 0 ? 1.15 : 0.92;
        this.teaStallRig.lanternFlame.scale.set(0.75, 1.25 + Math.sin(t * 11.4) * 0.16, 0.75);
        this.teaStallRig.lanternHalo.material.opacity = 0.55 + Math.sin(t * 8.1) * 0.08;
      } else {
        this.teaStallRig.lanternLight.intensity = 0;
        this.teaStallRig.signLight.intensity = isDayMission ? 0 : 1.6;
        this.teaStallRig.signMaterial.emissiveIntensity = isDayMission ? 0.12 : 0.48;
      }
      this.teaStallRig.lanternGroup.rotation.z = Math.sin(t * 1.4) * 0.035;
      this.teaStallRig.shopkeeperBody.scale.y = 1 + Math.sin(t * 2.0) * 0.015;
      this.teaStallRig.shopkeeperHead.rotation.y = Math.sin(t * 0.75) * 0.18;
    }

    // Dynamic atmosphere lighting (only sway night/power-comeback in night/level mode)
    if (!isDayMission && !isDuskMission) {
      const powerLit = this.powerComebackTimer > 0;
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.4);
      }
      const targetHemi = (powerLit ? 1.65 : 0.66) + this.lightningFlash * 1.3;
      const targetMoon = (powerLit ? 1.25 : 0.78) + this.lightningFlash * 2.2;
      this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, targetHemi, 3.8, dt);
      this.moonLight.intensity = THREE.MathUtils.damp(this.moonLight.intensity, targetMoon, 4.5, dt);
      if (this.scene.fog instanceof THREE.FogExp2) {
        const targetFog = powerLit
          ? 0.02
          : this.mode === 'mission'
            ? 0.024
            : this.level.config.hasRain
              ? 0.041
              : 0.036;
        this.scene.fog.density = THREE.MathUtils.damp(this.scene.fog.density, targetFog, 2.5, dt);
      }
      const targetBgHex = powerLit ? 0x202b3d : 0x091020;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.lerp(new THREE.Color(targetBgHex), 1 - Math.exp(-2.8 * dt));
      }
      for (const mat of this.houseWindowMats) {
        const base = mat.userData?.baseWarm ? 0.78 : 0.0;
        const targetEm = powerLit ? 1.15 : base;
        mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, targetEm, 4.2, dt);
      }
    }

    // Animate Open-World Mission objective beacon rings
    if (this.mode === 'mission') {
      this.missionMarkers.forEach((marker) => {
        if (!marker.visible) return;
        const ring = marker.getObjectByName('markerRing');
        const orb = marker.getObjectByName('markerOrb');
        if (ring) {
          const s = 0.92 + Math.sin(t * 3.2) * 0.1;
          ring.scale.set(s, s, 1);
        }
        if (orb && orb instanceof THREE.Sprite) {
          orb.position.y = 2.0 + Math.sin(t * 2.5) * 0.18;
          orb.material.opacity = 0.45 + 0.25 * Math.sin(t * 3.8);
        }
      });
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

    // Rain streak motion around player
    if (this.rainLines && this.rainPositions) {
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

    if (this.fireflies && this.fireflies.visible) {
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

    if (this.sisterRig && this.phase === 'playing' && this.mode === 'levels') {
      const d = Math.hypot(this.playerX - this.level.chosenSister.x, this.playerZ - this.level.chosenSister.z);
      this.sisterRig.body.scale.y = 1 + Math.sin(t * 2.8) * 0.024;
      if (d < 9.5) {
        const targetYaw = Math.atan2(this.playerX - this.level.chosenSister.x, this.playerZ - this.level.chosenSister.z);
        this.sisterRig.root.rotation.y = THREE.MathUtils.damp(this.sisterRig.root.rotation.y, targetYaw, 3.2, dt);
        this.sisterRig.waveArm.rotation.z = 1.95 + Math.sin(t * 5.2) * 0.28;
        this.sisterRig.waveElbow.rotation.z = 0.3 + Math.sin(t * 5.2 - 0.6) * 0.22;
        this.sisterRig.head.rotation.y = Math.sin(t * 1.6) * 0.1;
      } else {
        this.sisterRig.waveArm.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveArm.rotation.z, 0.16, 4, dt);
        this.sisterRig.waveElbow.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveElbow.rotation.z, 0.1, 4, dt);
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

    // Sudden 30-second power comeback event! (Levels mode only)
    if (this.mode === 'levels' && this.level.config.hasPowerComeback) {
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

    // Rain thunder & lightning flashes (Levels mode only)
    if (this.mode === 'levels' && this.level.config.hasRain) {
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

    // Battery ONLY drains when Torch is ON and active mode uses battery
    const drainRate =
      this.mode === 'mission'
        ? this.activeMission && this.activeMission.hasBattery
          ? this.activeMission.drainPerSecond
          : 0
        : this.level.config.drainPerSecond;
    if (drainRate > 0 && this.torchOn && this.battery > 0) {
      this.battery = Math.max(0, this.battery - drainRate * dt);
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

    // Auto-run: when Run toggle is ON and joystick/keys are released, keep running forward automatically!
    const rawMag = Math.hypot(ix, iy);
    if (this.running && rawMag <= 0.06) {
      iy = -1;
    }

    const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const isRunningNow = this.running || shiftHeld;
    const maxSpeed = isRunningNow ? RUN_SPEED : WALK_SPEED;
    const mag = Math.hypot(ix, iy);
    const hasMove = mag > 0.06;
    const targetSpeed = hasMove ? maxSpeed * Math.min(1, mag) : 0;
    this.currentSpeed = THREE.MathUtils.damp(this.currentSpeed, targetSpeed, hasMove ? 8.5 : 9.0, dt);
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
    const cycleRate = 2.6 + 6.9 * walkBlend + 4.4 * runBlend;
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

    const bob = Math.abs(s) * (0.05 * walkBlend + 0.045 * runBlend);
    const idleBreath = Math.sin(tNow * 2.1) * 0.012 * (1 - moveBlend);
    this.playerRig.body.position.y = THREE.MathUtils.damp(this.playerRig.body.position.y, bob + idleBreath, 12, dt);
    this.playerRig.chest.rotation.x = THREE.MathUtils.damp(
      this.playerRig.chest.rotation.x,
      -0.07 * walkBlend - 0.14 * runBlend + Math.sin(tNow * 2.1) * 0.015,
      9,
      dt
    );
    this.playerRig.chest.rotation.y = THREE.MathUtils.damp(this.playerRig.chest.rotation.y, -s * 0.1 * moveBlend, 10, dt);
    this.playerRig.chest.rotation.z = THREE.MathUtils.damp(
      this.playerRig.chest.rotation.z,
      -this.turnRate * 0.075 * (0.4 + 0.6 * moveBlend),
      8,
      dt
    );
    this.playerRig.head.rotation.y = THREE.MathUtils.damp(
      this.playerRig.head.rotation.y,
      this.turnRate * 0.24 + (1 - moveBlend) * Math.sin(tNow * 0.9) * 0.09,
      8,
      dt
    );
    this.playerRig.head.rotation.x = THREE.MathUtils.damp(
      this.playerRig.head.rotation.x,
      0.04 * moveBlend + Math.sin(tNow * 1.4) * 0.025,
      8,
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

    if (this.cameraMode === 'third') {
      const camDist = 4.6;
      const camH = 1.9 + this.camPitch * 2.3;
      const desiredX = this.playerX + Math.sin(this.camYaw) * camDist;
      const desiredZ = this.playerZ + Math.cos(this.camYaw) * camDist;
      const safe = this.computeSafeCameraPos(this.playerX, this.playerZ, desiredX, desiredZ);
      _camPos.set(safe.x + sx, camH + sy, safe.z);
      this.camera.position.lerp(_camPos, 1 - Math.exp(-10.5 * dt));
      _lookAtPos.set(this.playerX, 1.38, this.playerZ);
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

    if (this.mode === 'mission') {
      // Active Sister Mitu companion follow AI with obstacle steering & articulated walk/run/idle gait!
      this.updateSisterCompanion(dt, tNow);
    } else {
      this.audio.updateSisterPosition(this.level.chosenSister.x, 1.0, this.level.chosenSister.z);

      for (const r of this.level.rickshaws) {
        if (Math.hypot(this.playerX - r.x, this.playerZ - r.z) < 3.4) {
          this.audio.playRickshawBell(0.24, 0.2, 16000);
          break;
        }
      }

      // Periodic non-overlapping spatial sister voice calls — strictly when within hearing range & after intro settles
      const distToSister = Math.hypot(this.playerX - this.level.chosenSister.x, this.playerZ - this.level.chosenSister.z);
      this.sisterCallTimer -= dt;
      if (this.sisterCallTimer <= 0 && this.elapsedSeconds > 14) {
        if (distToSister <= this.level.config.sisterHearDistance) {
          const [minI, maxI] = this.level.config.sisterCallInterval;
          this.sisterCallTimer = Math.max(14, minI) + Math.random() * Math.max(4, maxI - minI);
          const lineId = SISTER_CALL_IDS[this.sisterCallIndex % SISTER_CALL_IDS.length];
          this.sisterCallIndex++;
          this.audio.playSpatialSisterCall(
            lineId,
            { x: this.level.chosenSister.x, y: 1.0, z: this.level.chosenSister.z },
            distToSister,
            this.level.config.sisterHearDistance,
            (s) => this.setSubtitle(s)
          );
        } else {
          // Recheck smoothly once the player actually walks closer
          this.sisterCallTimer = 3.0;
        }
      }
    }

    // Update patrolling / sleeping alley dogs AI (silenced in sunny daytime missions)
    const isDayMission = this.mode === 'mission' && this.activeMission?.timeOfDay === 'day';
    let chasingAny = false;
    for (const dog of isDayMission ? [] : this.dogStates) {
      dog.hitCooldown = Math.max(0, dog.hitCooldown - dt);
      dog.barkCooldown = Math.max(0, dog.barkCooldown - dt);
      const distPlayer = Math.hypot(this.playerX - dog.x, this.playerZ - dog.z);
      const detectRadius = this.torchOn || isRunningNow ? 5.6 : 2.8;

      if (!dog.chasing && distPlayer < detectRadius) {
        dog.chasing = true;
        dog.sleeping = false;
        if (!this.dogWarned) {
          this.dogWarned = true;
          this.audio.playDialogue('bro_dog_warn', (s) => this.setSubtitle(s), { cooldownMs: 14000 });
        } else if (dog.barkCooldown <= 0) {
          this.audio.playDialogue('bro_dog_chase', (s) => this.setSubtitle(s), { cooldownMs: 14000 });
        }
        dog.barkCooldown = 14;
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

    if (this.mode === 'levels') {
      const distToSister = Math.hypot(this.playerX - this.level.chosenSister.x, this.playerZ - this.level.chosenSister.z);
      if (distToSister < SISTER_FIND_DIST) {
        this.triggerVictory();
        return;
      }
    } else if (this.activeMission) {
      for (const r of this.activeMission.rickshaws) {
        if (Math.hypot(this.playerX - r.x, this.playerZ - r.z) < 3.2) {
          this.audio.playRickshawBell(0.22, 0.2, 16000);
          break;
        }
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.12 || this.lastHudPhase !== this.phase) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  }

  // Smooth articulated companion follow AI so Mitu genuinely walks/jogs/runs beside & behind Brother
  private updateSisterCompanion(dt: number, tNow: number): void {
    if (!this.sisterRig) return;
    const dxToBro = this.playerX - this.sisterX;
    const dzToBro = this.playerZ - this.sisterZ;
    const distToBro = Math.hypot(dxToBro, dzToBro);

    // Safety catch-up warp if player somehow got far ahead
    if (distToBro > 14.5) {
      const backX = Math.sin(this.playerYaw) * 1.9;
      const backZ = Math.cos(this.playerYaw) * 1.9;
      const safe = this.resolveCollisions(this.playerX + backX, this.playerZ + backZ, 0.34);
      this.sisterX = safe.x;
      this.sisterZ = safe.z;
    }

    // Desired spot gently behind and slightly left/right of Brother
    const backX = Math.sin(this.playerYaw);
    const backZ = Math.cos(this.playerYaw);
    const rightX = Math.cos(this.playerYaw);
    const rightZ = -Math.sin(this.playerYaw);
    const targetX = this.playerX + backX * 1.55 - rightX * 0.85;
    const targetZ = this.playerZ + backZ * 1.55 - rightZ * 0.85;

    const tx = targetX - this.sisterX;
    const tz = targetZ - this.sisterZ;
    const distTarget = Math.hypot(tx, tz);

    let desiredSpeed = 0;
    if (distToBro > 1.85 && distTarget > 0.35) {
      desiredSpeed = distToBro > 4.2 ? 6.4 : distToBro > 2.6 ? 4.2 : 2.7;
    }
    this.sisterSpeed = THREE.MathUtils.damp(this.sisterSpeed, desiredSpeed, desiredSpeed > 0 ? 7.5 : 8.5, dt);

    if (this.sisterSpeed > 0.12) {
      const baseAngle = Math.atan2(tx, tz);
      // Light obstacle steering across 5 angles so Mitu goes around houses/bench/pond cleanly
      const offsets = [0, 0.45, -0.45, 0.95, -0.95, 1.45, -1.45];
      let chosenAngle = baseAngle;
      for (const off of offsets) {
        const ang = baseAngle + off;
        const probeX = this.sisterX + Math.sin(ang) * 0.95;
        const probeZ = this.sisterZ + Math.cos(ang) * 0.95;
        if (!this.isPointInsideWall(probeX, probeZ, 0.36)) {
          chosenAngle = ang;
          break;
        }
      }

      const step = this.sisterSpeed * dt;
      const next = this.resolveCollisions(
        this.sisterX + Math.sin(chosenAngle) * step,
        this.sisterZ + Math.cos(chosenAngle) * step,
        0.34
      );
      this.sisterX = next.x;
      this.sisterZ = next.z;

      // Sister local forward is +Z -> yaw = atan2(dirX, dirZ)
      let diff = chosenAngle - this.sisterYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.sisterYaw += diff * (1 - Math.exp(-9.5 * dt));
    } else {
      // Gently turn head/body to look at Brother when idle
      const lookYaw = Math.atan2(dxToBro, dzToBro);
      let diff = lookYaw - this.sisterYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.sisterYaw += diff * (1 - Math.exp(-4.5 * dt));
    }

    const walkBlend = Math.min(1, this.sisterSpeed / 3.8);
    const runBlend = Math.max(0, Math.min(1, (this.sisterSpeed - 3.8) / 2.6));
    const moveBlend = Math.min(1, this.sisterSpeed / 1.4);

    this.sisterWalkCycle += dt * (3.0 + 7.4 * walkBlend + 4.2 * runBlend) * (moveBlend > 0.08 ? 1 : 0);
    const s = Math.sin(this.sisterWalkCycle);
    const c = Math.cos(this.sisterWalkCycle);

    // Remember: SisterRig faces +Z!
    // Forward thigh swing (+Z) = negative X rotation; backward knee bend (-Z) = positive X rotation.
    const legAmp = 0.56 * walkBlend + 0.3 * runBlend;
    const kneeAmp = 0.55 * walkBlend + 0.36 * runBlend;
    const lHip = -s * legAmp * moveBlend;
    const rHip = s * legAmp * moveBlend;
    const lKnee = Math.max(0.04 * moveBlend, (-c * kneeAmp + 0.28 * walkBlend + 0.14 * runBlend) * moveBlend);
    const rKnee = Math.max(0.04 * moveBlend, (c * kneeAmp + 0.28 * walkBlend + 0.14 * runBlend) * moveBlend);

    this.sisterRig.leftLeg.rotation.x = THREE.MathUtils.damp(this.sisterRig.leftLeg.rotation.x, lHip, 13, dt);
    this.sisterRig.rightLeg.rotation.x = THREE.MathUtils.damp(this.sisterRig.rightLeg.rotation.x, rHip, 13, dt);
    this.sisterRig.leftKnee.rotation.x = THREE.MathUtils.damp(this.sisterRig.leftKnee.rotation.x, lKnee, 14, dt);
    this.sisterRig.rightKnee.rotation.x = THREE.MathUtils.damp(this.sisterRig.rightKnee.rotation.x, rKnee, 14, dt);

    // Natural opposing arm swing while walking/running
    const lArm = s * (0.44 * walkBlend + 0.26 * runBlend) * moveBlend;
    const rArm = -s * (0.44 * walkBlend + 0.26 * runBlend) * moveBlend;
    this.sisterRig.leftArm.rotation.x = THREE.MathUtils.damp(this.sisterRig.leftArm.rotation.x, lArm, 12, dt);
    this.sisterRig.leftElbow.rotation.x = THREE.MathUtils.damp(
      this.sisterRig.leftElbow.rotation.x,
      -0.14 - (0.2 + 0.25 * runBlend) * moveBlend,
      12,
      dt
    );
    this.sisterRig.waveArm.rotation.x = THREE.MathUtils.damp(this.sisterRig.waveArm.rotation.x, rArm, 12, dt);
    this.sisterRig.waveArm.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveArm.rotation.z, 0.12, 8, dt);
    this.sisterRig.waveElbow.rotation.z = THREE.MathUtils.damp(this.sisterRig.waveElbow.rotation.z, 0.08, 8, dt);
    this.sisterRig.waveElbow.rotation.x = THREE.MathUtils.damp(
      this.sisterRig.waveElbow.rotation.x,
      -0.14 - (0.2 + 0.25 * runBlend) * moveBlend,
      12,
      dt
    );

    const bob = Math.abs(s) * (0.042 * walkBlend + 0.036 * runBlend) * moveBlend;
    const breath = Math.sin(tNow * 2.6) * 0.012 * (1 - moveBlend);
    this.sisterRig.body.position.y = THREE.MathUtils.damp(this.sisterRig.body.position.y, bob + breath, 12, dt);
    this.sisterRig.chest.rotation.x = THREE.MathUtils.damp(
      this.sisterRig.chest.rotation.x,
      0.06 * walkBlend + 0.1 * runBlend,
      9,
      dt
    );
    this.sisterRig.head.rotation.y = THREE.MathUtils.damp(
      this.sisterRig.head.rotation.y,
      (1 - moveBlend) * Math.sin(tNow * 1.1) * 0.14,
      6,
      dt
    );

    this.sisterRig.root.position.set(this.sisterX, 0, this.sisterZ);
    this.sisterRig.root.rotation.y = this.sisterYaw;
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

  private triggerMissionVictory(): void {
    this.phase = 'victory';
    this.reunionTime = 0;
    this.running = false;
    this.cameraMode = 'third';
    this.applyCameraModeVisibility();
    this.keys.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.earnedStars = 3;
    this.unlockedNextLevel = false;
    this.audio.setRainActive(false);
    this.audio.playChime('victory');
    if (this.activeMission) {
      this.audio.playDialogue(this.activeMission.completeLine, (s) => this.setSubtitle(s), { interrupt: true });
    }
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

  private emitHud(force: boolean): void {
    if (!force && this.disposed) return;
    this.lastHudPhase = this.phase;

    const missionObjectivesTotal = this.activeMission ? this.activeMission.objectives.length : 0;
    const missionObjectivesDone = this.activeMission
      ? this.activeMission.objectives.filter((o) => this.completedObjectiveIds.has(o.id)).length
      : 0;
    let missionCurrentGoalBn = '';
    if (this.activeMission) {
      const nextObj = this.activeMission.objectives.find((o) => !this.completedObjectiveIds.has(o.id));
      missionCurrentGoalBn = nextObj ? nextObj.labelBn : 'সব কাজ সম্পন্ন!';
    }

    const radarMarkers: RadarMarker[] = [];
    const radarWalls: RadarWall[] = [];

    if (this.phase === 'playing') {
      const isDay = this.mode === 'mission' && this.activeMission?.timeOfDay === 'day';
      // Tea stall landmark
      radarMarkers.push({
        id: 'tea_stall',
        kind: 'tea',
        dx: this.level.teaStall.x - this.playerX,
        dz: this.level.teaStall.z - this.playerZ,
      });

      if (this.mode === 'mission' && this.activeMission) {
        for (const obj of this.activeMission.objectives) {
          if (this.completedObjectiveIds.has(obj.id)) continue;
          radarMarkers.push({
            id: `obj_${obj.id}`,
            kind: 'item',
            dx: obj.x - this.playerX,
            dz: obj.z - this.playerZ,
          });
        }
        radarMarkers.push({
          id: 'sister_companion',
          kind: 'sister',
          dx: this.sisterX - this.playerX,
          dz: this.sisterZ - this.playerZ,
        });
      } else {
        for (const it of this.level.items) {
          if (this.collectedItemIds.has(it.id)) continue;
          radarMarkers.push({
            id: `item_${it.id}`,
            kind: 'item',
            dx: it.x - this.playerX,
            dz: it.z - this.playerZ,
          });
        }
        const sisDx = this.level.chosenSister.x - this.playerX;
        const sisDz = this.level.chosenSister.z - this.playerZ;
        if (this.clueGiven || Math.hypot(sisDx, sisDz) < 15) {
          radarMarkers.push({
            id: 'sister_mitu',
            kind: 'sister',
            dx: sisDx,
            dz: sisDz,
          });
        }
      }

      for (const npc of this.npcRigs) {
        radarMarkers.push({
          id: `npc_${npc.id}`,
          kind: 'npc',
          dx: npc.x - this.playerX,
          dz: npc.z - this.playerZ,
        });
      }

      if (!isDay) {
        this.dogStates.forEach((dog, idx) => {
          radarMarkers.push({
            id: `dog_${idx}`,
            kind: 'dog',
            dx: dog.x - this.playerX,
            dz: dog.z - this.playerZ,
          });
        });
      }

      // Nearby walls / buildings so the mini-map shows real alleys and turns
      for (const box of this.boxColliders) {
        const cx = (box.minX + box.maxX) * 0.5;
        const cz = (box.minZ + box.maxZ) * 0.5;
        const dx = cx - this.playerX;
        const dz = cz - this.playerZ;
        if (Math.abs(dx) > 48 || Math.abs(dz) > 48) continue;
        radarWalls.push({
          dx,
          dz,
          w: box.maxX - box.minX,
          d: box.maxZ - box.minZ,
        });
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      levelId: this.level.config.id,
      levelTitleBn: this.mode === 'mission' && this.activeMission ? this.activeMission.titleBn : this.level.config.titleBn,
      taskTitleBn: this.level.config.taskTitleBn,
      riddleBn: this.mode === 'mission' && this.activeMission ? this.activeMission.subtitleBn : this.level.config.riddleBn,
      missionId: this.activeMission ? this.activeMission.id : null,
      missionTitleBn: this.activeMission ? this.activeMission.titleBn : '',
      missionTimeOfDay: this.activeMission ? this.activeMission.timeOfDay : 'night',
      missionObjectivesTotal,
      missionObjectivesDone,
      missionCurrentGoalBn,
      hasBattery: this.mode === 'mission' && this.activeMission ? this.activeMission.hasBattery : true,
      cameraMode: this.cameraMode,
      battery: this.battery,
      torchOn: this.torchOn,
      running: this.running,
      candlesCount: this.candlesCount,
      candleActive: this.candleActive,
      candleSecondsLeft: this.candleSecondsLeft,
      powerComebackSeconds: this.powerComebackTimer,
      isRaining: this.mode === 'levels' && this.level.config.hasRain,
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
      playerYaw: this.camYaw,
      radarMarkers,
      radarWalls,
    });
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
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
