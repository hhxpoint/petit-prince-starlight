import {
  ACESFilmicToneMapping,
  AmbientLight,
  DirectionalLight,
  Color,
  MathUtils,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { get2D, makeCanvas } from '../core/canvas';
import { AudioDirector } from '../core/audio';
import { clamp } from '../core/math';
import type { GamePlatform, PointerInput } from '../platform/types';
import { PostPipeline } from '../render/post';
import { Hud, type HudMapState, type HudPhase, type HudState, type HudOverlay } from '../ui/hud';
import {
  BAOBAB_INTRO,
  BAOBAB_LINES,
  CHAPTER_ARRIVAL,
  DEPARTURE_LINES,
  ENDING_LINES,
  FINAL_LOCKED_LINE,
  FINAL_ENDING_LINES,
  FOX_MEET_LINES,
  FOX_TAMED_LINES,
  FOX_MEMORY_LINES,
  INTRO_LINES,
  KING_AFTER,
  KING_COMPLETE,
  KING_MEET,
  KING_SUNDIAL,
  LAMPLIGHTER_AFTER,
  LAMPLIGHTER_LIGHT,
  LAMPLIGHTER_MEET,
  LAMP_DAY_LINES,
  LAMP_LINES,
  LAMP_WAIT_LINE,
  MERCHANT_AFTER,
  MERCHANT_COMPLETE,
  MERCHANT_COUNT_LINES,
  MERCHANT_MEET,
  ROSE_WAITING_LINES,
  ROSE_WATER_LINES,
  VENT_INTRO,
  VENT_LINES,
  type Line,
} from './narrative';
import {
  BAOBAB_TARGET,
  DAY_LENGTH_SECONDS,
  KING_TARGET,
  MERCHANT_TARGET,
  MEMORY_TARGET,
  createProgress,
  VENT_TARGET,
  WATER_TARGET,
  addBaobab,
  addFoxMemory,
  addRoseMemory,
  addVent,
  addWater,
  b612Ready,
  chapterCompleted,
  completeB612,
  createState,
  daySegment,
  finalReady,
  finishJourney,
  formatClock,
  hourOf as hourOfState,
  isNightTime,
  meetFox,
  starlightOf,
  sunElevation,
  lightLamp,
  type GameState,
  type PlanetId,
  type QualityMode,
} from './progress';
import {
  STAR_MAP_ORDER,
  activeTime,
  b612Resource,
  chapterObjective,
  chapterTasks,
  planetMeta,
  resourceFor,
} from './planets';
import { clearSave, hasProgress, loadState, saveState } from './save';
import { PLACES, PLANET_RADIUS, slerpDir, tangentBasis } from '../world/layout';
import { isPondWater, surfacePointAt, surfaceRadiusAt, terrainNormalAt } from '../world/terrain';
import { Sky } from '../world/sky';
import { PlanetWorld } from '../world/planet';
import { Landmarks, SparkMarker, type LandmarkTarget } from '../world/landmarks';
import { DriftingPetals, Fireflies, PondMist, SparkBurst } from '../world/particles';
import { Fox, Prince, characterOrient } from '../world/characters';
import { qualityTier } from '../world/materials';
import { StoryPlanet } from '../world/storyPlanet';

type Phase = 'title' | 'playing' | 'dialogue' | 'ending';
type CameraMode = 'title' | 'play' | 'ending';

interface GameOptions {
  canvas: HTMLCanvasElement;
  platform: GamePlatform;
  hud: Hud;
  autoStart?: boolean;
  query?: URLSearchParams;
  /** Reuse a context created by the host (WeChat mini-game). */
  context?: WebGL2RenderingContext | WebGLRenderingContext;
}

const UP = new Vector3(0, 1, 0);
const QUALITY_ORDER: QualityMode[] = ['auto', 'high', 'balanced', 'low'];
const QUALITY_LABEL: Record<QualityMode, string> = {
  auto: '自动',
  high: '高',
  balanced: '均衡',
  low: '流畅',
};

export class Game {
  private readonly platform: GamePlatform;
  private readonly canvas: HTMLCanvasElement;
  private readonly hud: Hud;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly sky: Sky;
  private readonly planet: PlanetWorld;
  private readonly landmarks: Landmarks;
  private storyPlanet: StoryPlanet | null = null;
  private activePlanet: PlanetId = 'b612';
  private readonly spaceFox: Fox;
  private readonly spaceFoxTarget: LandmarkTarget;
  private readonly spaceFoxDir = new Vector3();
  private readonly spaceFoxFacing = new Vector3(0, 0, 1);
  private travel: { target: PlanetId; elapsed: number; switched: boolean } | null = null;
  private readonly prince: Prince;
  private readonly fireflies: Fireflies;
  private readonly petals: DriftingPetals;
  private readonly bursts: SparkBurst;
  private readonly mist: PondMist;
  private readonly audio = new AudioDirector();
  private readonly post: PostPipeline;
  private readonly ambient: AmbientLight;
  private readonly fillLight: DirectionalLight;

  private state: GameState;
  private phase: Phase = 'title';
  private cameraMode: CameraMode = 'title';
  private overlay: HudOverlay = null;
  private photo = false;
  private qualityMode: QualityMode = 'auto';
  private quality: 'high' | 'balanced' | 'low' = 'high';
  private resolvedAutoQuality: 'balanced' | 'low' = 'balanced';
  private hasSave = false;
  private started = false;

  private playerDir = PLACES.start.dir.clone();
  private playerPos = new Vector3();
  private facing = new Vector3(0, 0, 1);
  private altitude = 0;
  private verticalVelocity = 0;
  private grounded = true;
  private speed = 0;
  private cameraYaw = 0;
  private cameraPitch = 0.36;
  private cameraDistance = 9.0;
  private cameraLook = new Vector3();
  private cameraTarget = new Vector3();
  private cameraInitialized = false;
  private transition = 0;
  private foxDir = PLACES.fox.dir.clone();
  private foxFacing = new Vector3(0, 0, 1);
  private foxPosition = new Vector3();

  private keys = new Set<string>();
  private joystick = new Vector2();
  private joystickActive = false;
  private joystickId: number | null = null;
  private dragId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private inputVector = new Vector2();
  private walkTime = 0;
  private stepTimer = 0;

  private dialogueLines: Line[] = [];
  private dialogueIndex = 0;
  private afterDialogue: (() => void) | null = null;
  private lastAdvance = 0;
  private promptSignature = '';
  private currentTarget: LandmarkTarget | null = null;
  private lastMinute = -1;
  private lastNight = false;
  private nightAmount = 0;
  private time = 0;
  private lastFrame = 0;
  private instant = false;
  private frameAccumulator = 0;
  private frameCount = 0;
  private fps = 60;

  private endingElapsed = 0;
  private readonly titleTime = 0.9;
  private titleAngle = 0.7;
  private autosaveTimer = 0;
  private toastSerial = 0;
  private introSeenThisSession = false;
  private initialized = false;
  private hidden = false;
  private destroyed = false;
  private raf = 0;
  private bootHidden = false;

  constructor(options: GameOptions) {
    this.platform = options.platform;
    this.canvas = options.canvas;
    this.hud = options.hud;
    this.state = loadState(this.platform.storage) ?? createState();
    this.hasSave = hasProgress(this.state);

    const query = options.query;
    this.instant = query?.get('instant') === '1';
    const rawTime = query?.get('time');
    if (rawTime !== null && rawTime !== undefined && rawTime !== '') {
      const queryTime = Number(rawTime);
      if (Number.isFinite(queryTime) && queryTime >= 0 && queryTime <= 1) {
        this.state.timeOfDay = queryTime;
      }
    }
    const queryQuality = query?.get('quality') as QualityMode | null;
    if (queryQuality && QUALITY_ORDER.includes(queryQuality)) {
      this.qualityMode = queryQuality;
      this.state.settings.quality = queryQuality;
    } else {
      this.qualityMode = this.state.settings.quality;
    }
    this.quality = qualityTier(this.qualityMode, this.platform.isTouch, this.platform.pixelRatio);

    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      context: options.context,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    if (!this.renderer.capabilities.isWebGL2) {
      this.qualityMode = 'low';
      this.quality = 'low';
    }
    if (this.qualityMode === 'auto') {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      const weak = this.platform.isTouch || /intel|mali|adreno|powervr|apple|swiftshader|software|llvmpipe/i.test(gpu);
      this.resolvedAutoQuality = weak ? 'low' : 'balanced';
      this.quality = this.resolvedAutoQuality;
    }
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    this.renderer.shadowMap.enabled = this.quality !== 'low';
    this.renderer.shadowMap.type = PCFSoftShadowMap;

    const viewport = this.platform.viewport();
    this.camera = new PerspectiveCamera(46, viewport.width / viewport.height, 0.08, 900);
    this.camera.position.set(38, 16, 32);
    this.camera.lookAt(0, 2, 0);

    this.sky = new Sky(this.scene, this.quality);
    this.ambient = new AmbientLight(new Color('#dce5df'), 0.055);
    this.scene.add(this.ambient);
    this.fillLight = new DirectionalLight(new Color('#adc9d4'), 0.5);
    this.fillLight.castShadow = false;
    this.scene.add(this.fillLight, this.fillLight.target);
    this.planet = new PlanetWorld(this.quality);
    this.scene.add(this.planet.group);
    this.landmarks = new Landmarks();
    this.scene.add(this.landmarks.group);
    this.spaceFox = new Fox();
    this.spaceFox.group.visible = false;
    this.scene.add(this.spaceFox.group);
    const foxMarker = new SparkMarker('#ecc58c', 1.45, 0.8);
    this.spaceFox.group.add(foxMarker.group);
    this.spaceFoxTarget = {
      id: 'fox-memory',
      kind: 'fox',
      index: 0,
      root: this.spaceFox.group,
      marker: foxMarker,
      radius: 2.1,
      baseLabel: '听狐狸说',
      active: false,
    };
    this.prince = new Prince();
    this.scene.add(this.prince.group);
    this.fireflies = new Fireflies(this.scene);
    this.petals = new DriftingPetals(this.scene);
    this.bursts = new SparkBurst(this.scene);
    this.mist = new PondMist(this.scene);

    this.resetPlayer();
    this.foxPosition.copy(surfacePointAt(this.foxDir, 0.02));

    this.post = new PostPipeline(
      this.renderer,
      this.scene,
      this.camera,
      viewport.width,
      viewport.height,
      this.quality,
    );
    this.applyViewport(viewport.width, viewport.height);
    this.applyQuality(this.qualityMode, false);

    this.audio.setEnabled(this.state.settings.sound);
    this.setupHud();
    this.bindEvents();

    if (this.state.settings.sound) {
      // audio starts only after the first gesture; this call is a harmless no-op
      // in browsers that require one.
    }

    this.hud.setTouch(this.platform.isTouch);
    this.phase = 'title';
    this.cameraMode = 'title';
    this.titleAngle = 0.7;
    this.initTitleCamera();
    this.refreshHud(true);

    const autoStart = options.autoStart ?? false;
    if (autoStart) {
      this.beginSession(this.hasSave, false, true);
    }
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.lastFrame = this.platform.now();
    this.raf = this.platform.requestFrame(this.loop);
  }

  dispose(): void {
    this.destroyed = true;
    this.platform.cancelFrame(this.raf);
    this.hud.dispose();
    this.post.dispose();
    this.planet.dispose();
    this.storyPlanet?.dispose();
    this.renderer.dispose();
    this.audio.suspend();
  }

  private setupHud(): void {
    this.hud.update({
      phase: 'title',
      overlay: null,
      hasSave: this.hasSave,
      quality: QUALITY_LABEL[this.qualityMode],
      sound: this.state.settings.sound,
      touch: this.platform.isTouch,
      clock: formatClock(this.state.timeOfDay),
      segment: daySegment(this.state.timeOfDay),
      objective: '',
      tasks: [],
      starlight: starlightOf(this.state.progress),
      maxStarlight: 4,
      prompt: null,
      toast: null,
      dialogue: null,
      joystick: { active: false, dx: 0, dy: 0 },
      photo: false,
      canPostcard: this.platform.kind !== 'wechat',
      ending: null,
    });
  }

  private bindEvents(): void {
    this.platform.onPointer((event) => this.handlePointer(event));
    this.platform.onKey((event) => this.handleKey(event));
    this.platform.onWheel((delta) => {
      if (this.phase === 'title' || this.overlay || this.phase === 'dialogue') return;
      this.cameraDistance = clamp(this.cameraDistance + delta * 0.006, 4.5, 17);
    });
    this.platform.onResize((width, height) => this.applyViewport(width, height));
    this.platform.onVisibility((hidden) => {
      this.hidden = hidden;
      this.keys.clear();
      this.stopJoystick();
      if (hidden) {
        this.audio.suspend();
        this.saveGame();
      } else {
        this.audio.resume();
        this.lastFrame = this.platform.now();
      }
    });
  }

  private applyViewport(width: number, height: number): void {
    const safeWidth = Math.max(320, width);
    const safeHeight = Math.max(240, height);
    this.camera.aspect = safeWidth / safeHeight;
    this.camera.updateProjectionMatrix();
    let scale = 1;
    if (this.quality === 'high') scale = Math.min(this.platform.pixelRatio, 1.65, 2560 / safeWidth, 1440 / safeHeight);
    else if (this.quality === 'balanced') scale = Math.min(this.platform.pixelRatio, 1.25, 2200 / safeWidth, 1200 / safeHeight);
    else scale = Math.min(this.platform.pixelRatio, 1.0);
    scale = Math.max(0.75, scale);
    this.renderer.setPixelRatio(scale);
    this.renderer.setSize(safeWidth, safeHeight, false);
    this.post.resize(safeWidth, safeHeight);
    this.hud.resize(safeWidth, safeHeight);
    this.post.updateState(this.time, this.nightAmount, this.state.settings.grain);
  }

  private applyQuality(mode: QualityMode, rebuildPost = true): void {
    this.qualityMode = mode;
    this.quality = mode === 'auto'
      ? this.resolvedAutoQuality
      : qualityTier(mode, this.platform.isTouch, this.platform.pixelRatio);
    const viewport = this.platform.viewport();
    this.renderer.shadowMap.enabled = this.quality !== 'low';
    this.sky.setQuality(this.quality);
    let scale = 1;
    if (this.quality === 'high') scale = Math.min(this.platform.pixelRatio, 1.65, 2560 / viewport.width, 1440 / viewport.height);
    else if (this.quality === 'balanced') scale = Math.min(this.platform.pixelRatio, 1.25, 2200 / viewport.width, 1200 / viewport.height);
    else scale = Math.min(this.platform.pixelRatio, 1.0);
    this.renderer.setPixelRatio(Math.max(0.75, scale));
    this.renderer.setSize(viewport.width, viewport.height, false);
    if (rebuildPost) this.post.setQuality(this.quality);
    this.post.resize(viewport.width, viewport.height);
    this.hud.update({ quality: QUALITY_LABEL[mode] });
    this.state.settings.quality = mode;
    this.saveGame();
  }

  private initTitleCamera(): void {
    const angle = this.titleAngle;
    const pos = new Vector3(Math.cos(angle) * 59, 22, Math.sin(angle) * 59);
    this.camera.position.copy(pos);
    const dir = new Vector3().subVectors(new Vector3(0, 2, 0), pos).normalize();
    const right = new Vector3().crossVectors(dir, UP).normalize();
    this.camera.up.copy(UP);
    this.cameraLook.set(0, 2, 0).addScaledVector(right, -7.5);
    this.camera.lookAt(this.cameraLook);
    this.cameraInitialized = true;
  }

  private resetPlayer(): void {
    if (this.activePlanet === 'b612') {
      this.playerDir.copy(PLACES.start.dir);
      const towardRose = PLACES.rose.dir.clone().sub(this.playerDir).projectOnPlane(this.playerDir).normalize();
      if (towardRose.lengthSq() < 0.001) towardRose.set(0, 0, 1);
      this.facing.copy(towardRose);
      this.foxDir.copy(PLACES.fox.dir);
      this.foxFacing.copy(PLACES.fox.dir).cross(UP).normalize();
    } else {
      const story = this.storyPlanet;
      if (!story) return;
      this.playerDir.copy(story.startDir);
      this.facing.copy(story.startFacing);
      const { east } = tangentBasis(this.playerDir);
      this.spaceFoxDir.copy(this.playerDir).addScaledVector(east, -0.55 / story.radius).normalize();
      this.spaceFoxFacing.copy(this.playerDir).sub(this.spaceFoxDir).projectOnPlane(this.spaceFoxDir).normalize();
    }
    const { north, east } = tangentBasis(this.playerDir);
    this.cameraYaw = Math.atan2(this.facing.dot(east), this.facing.dot(north)) + 0.24;
    this.cameraPitch = this.activePlanet === 'b612' ? 0.58 : 0.52;
    this.cameraDistance = this.activePlanet === 'b612' ? 12.2 : 10.6;
    this.playerPos.copy(this.activeSurfacePointAt(this.playerDir, 0.02));
    this.prince.setTransform(this.playerPos, this.playerDir, this.facing);
    this.grounded = true;
    this.altitude = 0;
    this.verticalVelocity = 0;
    this.speed = 0;
  }

  private activeSurfacePointAt(dir: Vector3, lift = 0): Vector3 {
    if (this.activePlanet === 'b612') return surfacePointAt(dir, lift);
    return this.storyPlanet?.surfacePointAt(dir, lift) ?? new Vector3();
  }

  private activeSurfaceRadiusAt(dir: Vector3): number {
    if (this.activePlanet === 'b612') return surfaceRadiusAt(dir);
    return this.storyPlanet?.surfaceRadiusAt(dir) ?? PLANET_RADIUS;
  }

  private activeNormalAt(dir: Vector3): Vector3 {
    if (this.activePlanet === 'b612') return terrainNormalAt(dir);
    return this.storyPlanet?.normalAt(dir) ?? dir.clone();
  }

  private activeBlocked(dir: Vector3): boolean {
    if (this.activePlanet === 'b612') return isPondWater(dir);
    return this.storyPlanet?.isBlocked(dir) ?? false;
  }

  private activeTargets(): LandmarkTarget[] {
    if (this.activePlanet === 'b612') return this.landmarks.targets;
    const targets = this.storyPlanet ? [...this.storyPlanet.targets] : [];
    if (
      this.storyPlanet &&
      this.state.progress.fox &&
      chapterCompleted(this.state.progress, this.activePlanet) &&
      !this.state.progress.foxMemories.includes(this.activePlanet as Exclude<PlanetId, 'b612'>)
    ) {
      this.spaceFoxTarget.active = true;
      targets.push(this.spaceFoxTarget);
    } else {
      this.spaceFoxTarget.active = false;
    }
    return targets;
  }

  private activeClock(): number {
    return activeTime(this.state);
  }

  private enterPlanet(id: PlanetId, placeAtStart = true): void {
    this.activePlanet = id;
    this.state.currentPlanet = id;
    if (!this.state.visits.includes(id)) this.state.visits.push(id);
    const isB612 = id === 'b612';
    this.planet.group.visible = isB612;
    this.landmarks.group.visible = isB612;
    this.fireflies.points.visible = isB612;
    this.petals.points.visible = isB612;
    this.mist.mesh.visible = isB612;
    if (isB612) {
      if (this.storyPlanet) this.storyPlanet.group.visible = false;
    } else {
      if (!this.storyPlanet || this.storyPlanet.id !== id) {
        if (this.storyPlanet) {
          this.scene.remove(this.storyPlanet.group);
          this.storyPlanet.dispose();
        }
        this.storyPlanet = new StoryPlanet(id, this.quality, this.state.progress);
        this.scene.add(this.storyPlanet.group);
      }
      this.storyPlanet.group.visible = true;
    }
    this.spaceFox.group.visible = !isB612 && this.state.progress.fox;
    this.spaceFoxTarget.marker.setVisible(false);
    if (placeAtStart) this.resetPlayer();
    this.cameraInitialized = false;
    this.transition = this.instant ? 0 : 2.4;
    this.lastNight = isNightTime(this.activeClock());
    this.lastMinute = -1;
    this.updatePromptHud(true);
    this.refreshHud(true);
  }

  private placeFoxNearPlayer(): void {
    const { east } = tangentBasis(this.playerDir);
    const dir = this.playerDir.clone().addScaledVector(east, -0.65 / PLANET_RADIUS).normalize();
    this.foxDir.copy(dir);
    this.foxFacing.copy(this.playerDir).sub(dir).projectOnPlane(dir).normalize();
  }

  private beginSession(hasSave: boolean, fresh: boolean, silent = false): void {
    if (fresh || !hasSave) {
      const settings = this.state.settings;
      this.state = createState();
      this.state.settings = settings;
      this.state.started = true;
      clearSave(this.platform.storage);
      this.hasSave = true;
    }
    this.state.started = true;
    this.phase = 'playing';
    this.renderer.toneMappingExposure = 1.0;
    this.cameraMode = 'play';
    this.photo = false;
    this.overlay = null;
    this.state.timeOfDay = clamp(this.state.timeOfDay, 0, 0.9999);
    this.enterPlanet(this.state.currentPlanet, true);
    if (this.state.currentPlanet === 'b612' && this.state.progress.fox) this.placeFoxNearPlayer();
    this.transition = this.instant ? 0 : 2.7;
    this.lastMinute = -1;
    this.lastNight = isNightTime(this.activeClock());
    this.cameraInitialized = false;
    this.refreshHud(true);
    this.hud.update({ hasSave: true, phase: 'playing', overlay: null, photo: false });
    this.audio.setEnabled(this.state.settings.sound);
    if (this.state.settings.sound) void this.audio.start();
    this.saveGame();
    if (this.state.progress.finished) {
      this.enterPlanet('b612', true);
      this.enterEnding(false);
      return;
    }
    if (this.state.currentPlanet !== 'b612') {
      this.updatePromptHud(true);
      return;
    }
    if (this.state.introSeen || silent) {
      this.updatePromptHud(true);
      return;
    }
    this.startDialogue(INTRO_LINES, () => {
      this.state.introSeen = true;
      this.introSeenThisSession = true;
      this.saveGame();
    });
  }

  private saveGame(): void {
    this.state.started = this.phase !== 'title' || this.state.started;
    saveState(this.platform.storage, this.state);
    this.hasSave = hasProgress(this.state);
  }

  private currentPhaseHud(): HudPhase {
    return this.phase === 'title' ? 'title' : this.phase === 'dialogue' ? 'dialogue' : this.phase === 'ending' ? 'ending' : 'playing';
  }

  private refreshHud(force = false): void {
    const night = this.nightAmount > 0.55;
    const planet = this.activePlanet;
    const meta = planetMeta(planet);
    const tasks = chapterTasks(this.state.progress, planet, night);
    const resource = planet === 'b612' && !this.state.progress.b612Complete
      ? b612Resource(this.state.progress)
      : resourceFor(this.state.progress);
    const clock = this.activeClock();
    const hudState: Partial<HudState> = {
      phase: this.currentPhaseHud(),
      overlay: this.overlay,
      hasSave: this.hasSave,
      quality: QUALITY_LABEL[this.qualityMode],
      sound: this.state.settings.sound,
      touch: this.platform.isTouch,
      clock: formatClock(clock),
      segment: daySegment(clock),
      planetName: meta.asteroid,
      planetSubtitle: meta.epithet,
      objective: this.state.progress.finished
        ? '星球安静下来了。四处走走，看看晚霞。'
        : chapterObjective(this.state.progress, planet, night),
      tasks,
      resourceLabel: resource.label,
      starlight: resource.value,
      maxStarlight: resource.max,
      mapAvailable: this.state.progress.travelUnlocked,
      map: this.state.progress.travelUnlocked ? this.mapView() : null,
      travel: this.travel
        ? {
            name: planetMeta(this.travel.target).name,
            epithet: planetMeta(this.travel.target).epithet,
            color: planetMeta(this.travel.target).color,
            progress: 0,
          }
        : null,
      joystick: { active: this.joystickActive, dx: this.joystick.x, dy: this.joystick.y },
      photo: this.photo,
      canPostcard: this.platform.kind !== 'wechat' && this.state.progress.finished,
      ending: this.state.progress.finished
        ? {
            minutes: Math.max(1, Math.round(this.state.playSeconds / 60)),
            fox: this.state.progress.fox || this.state.progress.foxMemories.length > 0,
            percent: Math.min(100, Math.round((this.state.progress.roseMemories.length / MEMORY_TARGET) * 100)),
            memories: this.state.progress.roseMemories.length,
            foxCount: this.state.progress.foxMemories.length,
          }
        : null,
    };
    if (!this.photo && this.phase !== 'dialogue') {
      hudState.prompt = this.promptForCurrentTarget();
    }
    if (this.phase === 'dialogue') {
      hudState.dialogue = this.dialogueView();
    }
    this.hud.update(hudState);
    void force;
  }

  private mapView(): HudMapState {
    return {
      planets: STAR_MAP_ORDER.map((id) => {
        const meta = planetMeta(id);
        return {
          id,
          name: meta.shortName,
          title: meta.name,
          epithet: meta.epithet,
          color: meta.color,
          accent: meta.accent,
          current: id === this.activePlanet,
          complete:
            id === 'b612'
              ? this.state.progress.b612Complete
              : this.state.progress.roseMemories.includes(id),
          visited: id === this.activePlanet || this.state.visits.includes(id),
        };
      }),
      memories: this.state.progress.roseMemories.length,
      fox: this.state.progress.foxMemories.length,
    };
  }

  private openStarMap(): void {
    if (!this.state.progress.travelUnlocked) {
      this.showToast('先替玫瑰把四束星光带回来。');
      return;
    }
    if (this.phase !== 'playing' || this.photo || this.travel) return;
    this.toggleOverlay('map');
  }

  private startTravel(target: PlanetId): void {
    if (!this.state.progress.travelUnlocked || this.travel) return;
    if (target === this.activePlanet) {
      this.toggleOverlay(null);
      return;
    }
    this.overlay = null;
    this.photo = false;
    this.travel = { target, elapsed: 0, switched: false };
    this.stopJoystick();
    this.currentTarget = null;
    this.promptSignature = '';
    this.audio.chime(740, 0.035, 2.0);
    this.hud.update({
      overlay: null,
      prompt: null,
      photo: false,
      travel: {
        name: planetMeta(target).name,
        epithet: planetMeta(target).epithet,
        color: planetMeta(target).color,
        progress: 0,
      },
    });
  }

  private updateTravel(dt: number): void {
    const travel = this.travel;
    if (!travel) return;
    travel.elapsed += dt;
    const total = 2.15;
    const progress = clamp(travel.elapsed / total, 0, 1);
    if (!travel.switched && progress >= 0.52) {
      travel.switched = true;
      this.enterPlanet(travel.target, true);
      this.saveGame();
    }
    if (progress >= 1) {
      const arrived = travel.target;
      this.travel = null;
      this.hud.update({ travel: null });
      if (arrived !== 'b612') {
        const lines = CHAPTER_ARRIVAL[arrived];
        this.startDialogue(lines, () => this.openStarMapIfComplete(arrived));
      } else {
        this.showToast(
          this.state.progress.roseMemories.length >= MEMORY_TARGET
            ? '玫瑰园到了。她一直在等。'
            : 'B-612 到了。玫瑰还在原来的地方。',
        );
      }
      return;
    }
    this.hud.update({
      travel: {
        name: planetMeta(travel.target).name,
        epithet: planetMeta(travel.target).epithet,
        color: planetMeta(travel.target).color,
        progress,
      },
    });
  }

  private openStarMapIfComplete(planet: Exclude<PlanetId, 'b612'>): void {
    if (chapterCompleted(this.state.progress, planet)) {
      this.showToast('这段故事已经收进星忆。打开星图，去下一颗星球。');
    }
  }

  private dialogueView(): HudState['dialogue'] {
    const line = this.dialogueLines[this.dialogueIndex];
    if (!line) return null;
    return {
      speaker: line.speaker,
      text: line.text,
      soft: line.soft,
      index: this.dialogueIndex,
      total: this.dialogueLines.length,
    };
  }

  private startDialogue(lines: Line[], after?: () => void): void {
    if (!lines.length) {
      after?.();
      return;
    }
    this.phase = 'dialogue';
    this.dialogueLines = lines;
    this.dialogueIndex = 0;
    this.afterDialogue = after ?? null;
    this.currentTarget = null;
    this.promptSignature = '';
    this.hud.update({
      phase: 'dialogue',
      dialogue: this.dialogueView(),
      prompt: null,
      overlay: null,
      photo: false,
    });
    this.audio.chime(560, 0.018, 1.1);
  }

  private advanceDialogue(): void {
    const now = this.platform.now();
    if (now - this.lastAdvance < 120) return;
    this.lastAdvance = now;
    this.audio.ui();
    if (this.dialogueIndex + 1 < this.dialogueLines.length) {
      this.dialogueIndex++;
      this.hud.update({ dialogue: this.dialogueView() });
      return;
    }
    const callback = this.afterDialogue;
    this.afterDialogue = null;
    this.phase = 'playing';
    this.dialogueLines = [];
    this.dialogueIndex = 0;
    this.hud.update({ phase: 'playing', dialogue: null });
    if (callback) callback();
    if (this.phase === 'playing') {
      this.refreshHud(true);
      this.updatePromptHud(true);
    }
    this.saveGame();
  }

  private promptFor(target: LandmarkTarget | null): { key: string; verb: string; label: string } | null {
    if (!target) return null;
    if (target.id === 'fox-memory') {
      return { key: 'E', verb: '坐下', label: '听狐狸说一段记忆' };
    }
    switch (target.kind) {
      case 'rose':
        if (!this.state.progress.b612Complete && b612Ready(this.state.progress)) {
          return { key: 'E', verb: '交出', label: '把四束星光交给玫瑰' };
        }
        if (!this.state.progress.b612Complete && this.state.progress.water < WATER_TARGET) {
          return { key: 'E', verb: '浇水', label: '照料玫瑰' };
        }
        if (finalReady(this.state.progress)) return { key: 'E', verb: '交给她', label: '让玫瑰听见整个宇宙' };
        return { key: 'E', verb: '倾听', label: '和玫瑰说说话' };
      case 'baobab':
        return { key: 'E', verb: '拔起', label: '拔掉猴面包树幼苗' };
      case 'volcano':
        return { key: 'E', verb: '清理', label: '清理火山口' };
      case 'lamp':
        return this.nightAmount > 0.55
          ? { key: 'E', verb: '点亮', label: '替守灯人点灯' }
          : { key: 'E', verb: '等待', label: '等天色暗下来' };
      case 'fox':
        return this.state.progress.fox
          ? { key: 'E', verb: '坐下', label: '在狐狸身边坐一会儿' }
          : { key: 'E', verb: '停下', label: '在狐狸身边坐下' };
      case 'lamplighter':
        if (!this.state.progress.lamplighter.met) return { key: 'E', verb: '交谈', label: '和守灯人说话' };
        if (!this.state.progress.lamplighter.lit) return { key: 'E', verb: '守夜', label: '替他守一次灯' };
        return { key: 'E', verb: '道别', label: '和守灯人告别' };
      case 'merchant':
        if (!this.state.progress.merchant.met) return { key: 'E', verb: '交谈', label: '和商人说话' };
        if (this.state.progress.merchant.counted >= MERCHANT_TARGET) {
          return { key: 'E', verb: '交付', label: '告诉商人你数完了' };
        }
        return { key: 'E', verb: '交谈', label: '问问这些星星罐' };
      case 'king':
        if (!this.state.progress.king.met) return { key: 'E', verb: '觐见', label: '向国王行礼' };
        if (this.state.progress.king.commands === 1) return { key: 'E', verb: '聆听', label: '听国王的命令' };
        if (this.state.progress.king.commands === 2) return { key: 'E', verb: '告别', label: '向国王告别' };
        return { key: 'E', verb: '交谈', label: '和国王说说话' };
      case 'relic': {
        if (target.id.startsWith('jar-')) return { key: 'E', verb: '数一数', label: '看看罐里有多少星' };
        if (target.id === 'great-lamp') return { key: 'E', verb: '点亮', label: '替守灯人点亮大灯' };
        if (target.id === 'sundial') return { key: 'E', verb: '转动', label: '转动王家日晷' };
        return { key: 'E', verb: '查看', label: '看看这件旧物' };
      }
    }
    return null;
  }

  private promptForCurrentTarget(): { key: string; verb: string; label: string } | null {
    if (this.phase !== 'playing' || this.overlay || this.photo || this.travel) return null;
    const target = this.findNearestTarget();
    return this.promptFor(target);
  }

  private findNearestTarget(): LandmarkTarget | null {
    let nearest: LandmarkTarget | null = null;
    let nearestDistance = Infinity;
    const point = new Vector3();
    for (const target of this.activeTargets()) {
      if (!target.active) continue;
      target.root.getWorldPosition(point);
      const distance = point.distanceTo(this.playerPos);
      if (distance < target.radius + 0.7 && distance < nearestDistance) {
        nearest = target;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  private updatePromptHud(force = false): void {
    const target = this.findNearestTarget();
    const prompt = this.promptFor(target);
    this.currentTarget = target;
    const sig = target && prompt ? `${target.id}|${prompt.verb}|${prompt.label}` : '';
    if (force || sig !== this.promptSignature) {
      this.promptSignature = sig;
      this.hud.update({ prompt });
    }
  }

  private handleInteraction(): void {
    if (this.phase !== 'playing' || this.overlay || this.photo || this.travel) return;
    const target = this.findNearestTarget();
    if (!target) return;
    this.currentTarget = target;
    this.interactWith(target);
  }

  private interactWith(target: LandmarkTarget): void {
    const origin = new Vector3();
    target.root.getWorldPosition(origin);
    const up = origin.clone().normalize();
    const effectPos = origin.clone().addScaledVector(up, 0.8);
    if (this.activePlanet !== 'b612') {
      this.interactStory(target, effectPos);
      return;
    }
    switch (target.kind) {
      case 'rose': {
        if (!this.state.progress.b612Complete && b612Ready(this.state.progress)) {
          this.state.progress = completeB612(this.state.progress);
          this.audio.success();
          this.bursts.emit(effectPos, '#ffe2ae', 58, 3.2);
          this.saveGame();
          this.refreshHud(true);
          this.startDialogue(DEPARTURE_LINES, () => {
            this.refreshHud(true);
            this.openStarMap();
          });
          return;
        }
        if (this.state.progress.b612Complete) {
          if (finalReady(this.state.progress)) {
            this.state.progress = finishJourney(this.state.progress);
            this.audio.ending();
            this.bursts.emit(effectPos, '#ffe2ae', 80, 4.0);
            this.saveGame();
            const finalLines = this.state.progress.fox
              ? FINAL_ENDING_LINES
              : FINAL_ENDING_LINES.filter((line) => line.speaker !== '狐狸');
            this.startDialogue(finalLines, () => this.enterEnding(true));
          } else {
            this.startDialogue(ROSE_WAITING_LINES(MEMORY_TARGET - this.state.progress.roseMemories.length), () =>
              this.refreshHud(true),
            );
          }
          return;
        }
        if (this.state.progress.water < WATER_TARGET) {
          this.state.progress = addWater(this.state.progress);
          this.landmarks.waterRose();
          this.bursts.emit(effectPos, '#b6ddd2', 22, 1.4);
          this.audio.water();
          this.saveGame();
          this.refreshHud(true);
          this.updatePromptHud(true);
          if (this.state.progress.water >= WATER_TARGET) {
            this.audio.success();
            this.bursts.emit(effectPos, '#f2d3aa', 40, 2.4);
            this.startDialogue(ROSE_WATER_LINES[2], () => this.refreshHud(true));
          } else if (this.state.progress.water === 1) {
            this.startDialogue(ROSE_WATER_LINES[0], () => this.refreshHud(true));
          } else {
            this.showToast('水渗进土里。玫瑰的叶子亮了一点。');
          }
          return;
        }
        this.startDialogue([FINAL_LOCKED_LINE], () => this.refreshHud(true));
        return;
      }
      case 'baobab': {
        if (this.state.progress.baobabs >= BAOBAB_TARGET) return;
        this.state.progress = addBaobab(this.state.progress);
        this.bursts.emit(effectPos, '#b9c78e', 24, 1.8);
        audioSuccess(this.audio);
        this.saveGame();
        this.refreshHud(true);
        this.updatePromptHud(true);
        if (this.state.progress.baobabs >= BAOBAB_TARGET) {
          this.startDialogue(BAOBAB_LINES, () => this.refreshHud(true));
        } else if (this.state.progress.baobabs === 1) {
          this.startDialogue(BAOBAB_INTRO, () => this.refreshHud(true));
        } else {
          this.showToast(`拔掉一株幼苗 · ${this.state.progress.baobabs}/${BAOBAB_TARGET}`);
        }
        return;
      }
      case 'volcano': {
        if (this.state.progress.vents >= VENT_TARGET) return;
        this.state.progress = addVent(this.state.progress);
        this.bursts.emit(effectPos, '#f0b274', 30, 2.2);
        audioSuccess(this.audio);
        this.saveGame();
        this.refreshHud(true);
        this.updatePromptHud(true);
        if (this.state.progress.vents >= VENT_TARGET) {
          this.startDialogue(VENT_LINES, () => this.refreshHud(true));
        } else if (this.state.progress.vents === 1) {
          this.startDialogue(VENT_INTRO, () => this.refreshHud(true));
        } else {
          this.showToast('火山口干净了一点。它还在轻轻打鼾。');
        }
        return;
      }
      case 'lamp': {
        if (this.nightAmount <= 0.55) {
          this.startDialogue([LAMP_WAIT_LINE], () => this.refreshHud(true));
          return;
        }
        if (!this.state.progress.lamp) {
          this.state.progress = lightLamp(this.state.progress, true);
          this.audio.success();
          this.bursts.emit(effectPos, '#ffd99d', 48, 2.8);
          this.saveGame();
          this.refreshHud(true);
          this.startDialogue(LAMP_LINES, () => this.refreshHud(true));
        }
        return;
      }
      case 'fox': {
        if (this.state.progress.fox) {
          this.startDialogue(
            [{ speaker: '狐狸', text: '麦子熟了。你什么时候带我去看别的星球？' }],
            () => this.refreshHud(true),
          );
          return;
        }
        this.state.progress = meetFox(this.state.progress);
        this.audio.chime(660, 0.05, 2.8);
        this.bursts.emit(effectPos, '#f2c191', 36, 2.4);
        this.saveGame();
        this.refreshHud(true);
        this.startDialogue([...FOX_MEET_LINES, ...FOX_TAMED_LINES], () => {
          this.refreshHud(true);
          this.showToast('狐狸跟在了你身后。麦田的颜色从此有了意义。');
        });
        return;
      }
    }
  }

  private interactStory(target: LandmarkTarget, effectPos: Vector3): void {
    const planet = this.activePlanet as Exclude<PlanetId, 'b612'>;
    if (target.id === 'fox-memory') {
      if (!this.state.progress.fox || this.state.progress.foxMemories.includes(planet)) return;
      this.state.progress = addFoxMemory(this.state.progress, planet);
      this.audio.chime(720, 0.04, 2.2);
      this.bursts.emit(effectPos, '#f3c58f', 22, 1.8);
      this.saveGame();
      this.refreshHud(true);
      this.startDialogue(FOX_MEMORY_LINES[planet], () => this.refreshHud(true));
      return;
    }

    if (planet === 'lamplighter') {
      if (target.kind === 'lamplighter') {
        if (!this.state.progress.lamplighter.met) {
          this.state.progress = {
            ...this.state.progress,
            lamplighter: { ...this.state.progress.lamplighter, met: true },
          };
          this.audio.chime(520, 0.03, 1.4);
          this.saveGame();
          this.refreshHud(true);
          this.startDialogue(LAMPLIGHTER_MEET, () => this.refreshHud(true));
          return;
        }
        if (!this.state.progress.lamplighter.lit) {
          this.startDialogue(
            [{ speaker: '守灯人', text: '灯就在山顶。去吧，我在这里看着你。' }],
            () => this.refreshHud(true),
          );
          return;
        }
        this.startDialogue(LAMPLIGHTER_AFTER, () => this.refreshHud(true));
        return;
      }
      if (target.id === 'great-lamp') {
        if (!this.state.progress.lamplighter.met || this.state.progress.lamplighter.lit) return;
        this.state.progress = {
          ...this.state.progress,
          lamplighter: { ...this.state.progress.lamplighter, lit: true },
        };
        this.state.progress = addRoseMemory(this.state.progress, planet);
        this.audio.success();
        this.bursts.emit(effectPos, '#ffd18a', 64, 3.4);
        this.saveGame();
        this.refreshHud(true);
        this.startDialogue(LAMPLIGHTER_LIGHT, () => {
          this.refreshHud(true);
          this.showToast('星忆 · 有人愿意替你守一夜');
          this.openStarMap();
        });
      }
      return;
    }

    if (planet === 'merchant') {
      if (target.kind === 'merchant') {
        if (!this.state.progress.merchant.met) {
          this.state.progress = {
            ...this.state.progress,
            merchant: { ...this.state.progress.merchant, met: true },
          };
          this.audio.chime(610, 0.03, 1.5);
          this.saveGame();
          this.refreshHud(true);
          this.startDialogue(MERCHANT_MEET, () => this.refreshHud(true));
          return;
        }
        if (this.state.progress.merchant.counted < MERCHANT_TARGET) {
          this.startDialogue(
            [{ speaker: '商人', text: '别急，账本不会跑。先把三只罐子数完。' }],
            () => this.refreshHud(true),
          );
          return;
        }
        if (!this.state.progress.roseMemories.includes(planet)) {
          this.state.progress = addRoseMemory(this.state.progress, planet);
          this.audio.success();
          this.bursts.emit(effectPos, '#ffe0a2', 52, 3.0);
          this.saveGame();
          this.refreshHud(true);
          this.startDialogue(MERCHANT_COMPLETE, () => {
            this.refreshHud(true);
            this.showToast('星忆 · 有些东西不能被装进瓶子');
            this.openStarMap();
          });
          return;
        }
        this.startDialogue(MERCHANT_AFTER, () => this.refreshHud(true));
        return;
      }
      if (target.id.startsWith('jar-')) {
        const index = Number(target.id.slice(4));
        if (
          !this.state.progress.merchant.met ||
          index !== this.state.progress.merchant.counted ||
          index >= MERCHANT_TARGET
        ) {
          return;
        }
        this.state.progress = {
          ...this.state.progress,
          merchant: { ...this.state.progress.merchant, counted: index + 1 },
        };
        this.audio.chime(640 + index * 80, 0.035, 1.3);
        this.bursts.emit(effectPos, '#ffe7a8', 30, 2.0);
        this.saveGame();
        this.refreshHud(true);
        this.startDialogue(MERCHANT_COUNT_LINES[index], () => this.refreshHud(true));
      }
      return;
    }

    if (planet === 'king') {
      if (target.kind === 'king') {
        const commands = this.state.progress.king.commands;
        if (commands === 0) {
          this.state.progress = {
            ...this.state.progress,
            king: { met: true, commands: 1 },
          };
          this.audio.chime(480, 0.035, 1.6);
          this.saveGame();
          this.refreshHud(true);
          this.startDialogue(KING_MEET, () => this.refreshHud(true));
          return;
        }
        if (commands === 1) {
          this.startDialogue(
            [{ speaker: '国王', text: '去，问问太阳什么时候落下。它总是比我更懂时间。' }],
            () => this.refreshHud(true),
          );
          return;
        }
        if (commands === 2) {
          this.state.progress = {
            ...this.state.progress,
            king: { met: true, commands: 3 },
          };
          this.state.progress = addRoseMemory(this.state.progress, planet);
          this.audio.success();
          this.bursts.emit(effectPos, '#e5bb6f', 56, 3.2);
          this.saveGame();
          this.refreshHud(true);
          this.startDialogue(KING_COMPLETE, () => {
            this.refreshHud(true);
            this.showToast('星忆 · 放一个人走，也是一种权力');
            this.openStarMap();
          });
          return;
        }
        this.startDialogue(KING_AFTER, () => this.refreshHud(true));
        return;
      }
      if (target.id === 'sundial') {
        if (this.state.progress.king.commands !== 1) return;
        this.state.progress = {
          ...this.state.progress,
          king: { ...this.state.progress.king, commands: 2 },
        };
        this.audio.chime(420, 0.03, 1.6);
        this.bursts.emit(effectPos, '#e5bb6f', 26, 2.2);
        this.saveGame();
        this.refreshHud(true);
        this.startDialogue(KING_SUNDIAL, () => {
          this.refreshHud(true);
          this.showToast('回到国王面前，完成最后一次接见。');
        });
      }
      return;
    }
  }

  private showToast(message: string): void {
    this.toastSerial++;
    this.hud.update({ toast: message });
    void this.toastSerial;
  }

  private enterEnding(withCinematic: boolean): void {
    this.phase = 'ending';
    this.overlay = null;
    this.photo = false;
    this.cameraMode = 'ending';
    this.endingElapsed = 0;
    if (this.activePlanet === 'b612') {
      const roseDir = PLACES.rose.dir;
      const { east } = tangentBasis(roseDir);
      this.playerDir.copy(roseDir).addScaledVector(east, 0.13).normalize();
      this.facing.copy(roseDir).sub(this.playerDir).projectOnPlane(this.playerDir).normalize();
      this.playerPos.copy(surfacePointAt(this.playerDir, 0.02));
      this.prince.setTransform(this.playerPos, this.playerDir, this.facing);
      this.cameraInitialized = false;
    }
    this.refreshHud(true);
    this.hud.update({ phase: 'ending', prompt: null, dialogue: null, photo: false });
    this.saveGame();
    if (withCinematic) {
      this.audio.ending();
      this.bursts.emit(surfacePointAt(PLACES.rose.dir, 1.3), '#ffe3b3', 80, 4.0);
    }
  }

  private handlePointer(event: PointerInput): void {
    if (this.destroyed) return;
    if (event.type === 'down') {
      void this.audio.start();
      if (this.phase === 'title') {
        const action = this.hud.hitTest(event.x, event.y);
        if (action) this.handleAction(action);
        return;
      }
      if (this.phase === 'ending') {
        const action = this.hud.hitTest(event.x, event.y);
        if (action) this.handleAction(action);
        return;
      }
      if (this.overlay) {
        const action = this.hud.hitTest(event.x, event.y);
        if (action) this.handleAction(action);
        else this.toggleOverlay(null);
        return;
      }
      if (this.phase === 'dialogue') {
        const action = this.hud.hitTest(event.x, event.y);
        if (action && action !== 'dialogueNext') {
          this.handleAction(action);
          return;
        }
        this.advanceDialogue();
        return;
      }
      if (this.photo) {
        const action = this.hud.hitTest(event.x, event.y);
        if (action === 'photoExit') {
          this.togglePhoto();
          return;
        }
        this.beginDrag(event);
        return;
      }
      const action = this.hud.hitTest(event.x, event.y);
      if (action) {
        this.handleAction(action);
        return;
      }
      if (this.platform.isTouch && this.hud.inJoystickZone(event.x, event.y)) {
        this.joystickId = event.id;
        this.joystickActive = true;
        this.updateJoystick(event.x, event.y);
        return;
      }
      this.beginDrag(event);
      return;
    }

    if (event.type === 'move') {
      if (this.joystickId === event.id) {
        this.updateJoystick(event.x, event.y);
        return;
      }
      if (this.dragId === event.id) {
        const dx = event.x - this.lastPointerX;
        const dy = event.y - this.lastPointerY;
        this.lastPointerX = event.x;
        this.lastPointerY = event.y;
        this.cameraYaw -= dx * 0.0065;
        this.cameraPitch = clamp(this.cameraPitch + dy * 0.004, 0.08, 1.02);
        return;
      }
      if (!this.platform.isTouch) this.hud.setHover(event.x, event.y);
      return;
    }

    if (this.joystickId === event.id || event.type === 'cancel') {
      this.stopJoystick();
    }
    if (this.dragId === event.id || event.type === 'cancel') {
      this.dragId = null;
      (this.canvas as unknown as { classList?: DOMTokenList }).classList?.remove('dragging');
    }
  }

  private beginDrag(event: PointerInput): void {
    this.dragId = event.id;
    this.lastPointerX = event.x;
    this.lastPointerY = event.y;
    (this.canvas as unknown as { classList?: DOMTokenList }).classList?.add('dragging');
  }

  private updateJoystick(x: number, y: number): void {
    const center = this.hud.getJoystickCenter();
    const radius = center.radius * 0.66;
    this.joystick.set(clamp((x - center.x) / radius, -1, 1), clamp((y - center.y) / radius, -1, 1));
    if (this.joystick.length() < 0.16) this.joystick.set(0, 0);
    this.hud.setJoystick(true, this.joystick.x, this.joystick.y);
  }

  private stopJoystick(): void {
    this.joystickActive = false;
    this.joystickId = null;
    this.joystick.set(0, 0);
    this.hud.setJoystick(false, 0, 0);
  }

  private handleKey(input: { type: 'down' | 'up'; key: string; repeat: boolean }): void {
    const key = input.key.toLowerCase();
    if (key === 'm' && input.type === 'down' && !input.repeat) {
      if (this.phase === 'playing') this.openStarMap();
      return;
    }
    if (key === 'p' && input.type === 'down' && !input.repeat) {
      this.togglePhoto();
      return;
    }
    if (key === 'escape' && input.type === 'down' && !input.repeat) {
      if (this.overlay) this.toggleOverlay(null);
      else if (this.phase === 'playing') this.toggleOverlay('help');
      return;
    }
    if (this.phase === 'title') {
      if (input.type === 'down' && (key === 'enter' || key === ' ')) {
        this.handleAction(this.hasSave ? 'continue' : 'start');
      }
      return;
    }
    if (this.phase === 'ending') {
      if (input.type === 'down' && (key === 'enter' || key === ' ')) this.handleAction('restart');
      return;
    }
    if (this.phase === 'dialogue') {
      if (input.type === 'down' && (key === ' ' || key === 'enter' || key === 'e')) this.advanceDialogue();
      return;
    }
    if (this.overlay) {
      if (input.type === 'down' && (key === 'enter' || key === ' ')) this.toggleOverlay(null);
      return;
    }
    if (input.type === 'down') {
      if (key === 'e' || key === 'f') {
        if (!input.repeat) this.handleInteraction();
        return;
      }
      if (key === ' ' || key === 'j') {
        if (key === 'j' && !input.repeat) {
          this.toggleOverlay('journal');
          return;
        }
        if (!input.repeat) this.jump();
        return;
      }
      if (key === 'j' && !input.repeat) {
        this.toggleOverlay('journal');
        return;
      }
      if (key === 'k') {
        this.toggleOverlay('journal');
        return;
      }
    }
    if (input.type === 'down') this.keys.add(key);
    else this.keys.delete(key);
  }

  private jump(): void {
    if (!this.grounded || this.phase !== 'playing' || this.overlay || this.photo || this.travel) return;
    this.verticalVelocity = 4.6;
    this.grounded = false;
    this.audio.chime(392, 0.016, 0.35);
  }

  private toggleOverlay(overlay: HudOverlay): void {
    if (this.phase === 'title' || this.phase === 'ending' || this.travel) return;
    if (overlay === 'map' && !this.state.progress.travelUnlocked) {
      this.showToast('先替玫瑰把四束星光带回来。');
      return;
    }
    this.overlay = overlay === this.overlay ? null : overlay;
    this.hud.update({
      overlay: this.overlay,
      map: this.state.progress.travelUnlocked ? this.mapView() : null,
      prompt: null,
    });
    if (overlay) this.stopJoystick();
    this.updatePromptHud(true);
    this.audio.ui();
  }

  private togglePhoto(): void {
    if (this.phase !== 'playing' || this.overlay || this.travel) return;
    this.photo = !this.photo;
    this.hud.update({ photo: this.photo, prompt: null });
    if (!this.photo) {
      this.updatePromptHud(true);
    } else {
      this.stopJoystick();
    }
    this.audio.ui();
  }

  private toggleSound(): void {
    this.state.settings.sound = !this.state.settings.sound;
    this.audio.setEnabled(this.state.settings.sound);
    if (this.state.settings.sound) void this.audio.start();
    this.hud.update({ sound: this.state.settings.sound });
    this.saveGame();
  }

  private cycleQuality(): void {
    const index = QUALITY_ORDER.indexOf(this.qualityMode);
    const next = QUALITY_ORDER[(index + 1) % QUALITY_ORDER.length];
    this.applyQuality(next, true);
    this.hud.update({ quality: QUALITY_LABEL[next] });
    this.audio.ui();
  }

  private handleAction(action: string): void {
    this.audio.ui();
    switch (action) {
      case 'start':
        this.beginSession(false, true, false);
        break;
      case 'continue':
        this.beginSession(true, false, false);
        break;
      case 'quality':
        this.cycleQuality();
        break;
      case 'sound':
      case 'soundOff':
        this.toggleSound();
        break;
      case 'help':
        this.toggleOverlay('help');
        break;
      case 'journal':
        this.toggleOverlay('journal');
        break;
      case 'map':
        this.openStarMap();
        break;
      case 'camera':
        this.togglePhoto();
        break;
      case 'photoExit':
        this.togglePhoto();
        break;
      case 'closeOverlay':
      case 'helpCloseX':
        this.toggleOverlay(null);
        break;
      case 'dialogueNext':
        this.advanceDialogue();
        break;
      case 'interact':
        this.handleInteraction();
        break;
      case 'jump':
        this.jump();
        break;
      case 'restart':
        this.beginSession(false, true, false);
        break;
      case 'postcard':
        this.capturePostcard();
        break;
      default:
        if (action.startsWith('travel:')) {
          const target = action.slice('travel:'.length) as PlanetId;
          if (target === this.activePlanet) this.toggleOverlay(null);
          else this.startTravel(target);
        }
        break;
    }
  }

  private loop = (nowMs: number): void => {
    if (this.destroyed) return;
    this.raf = this.platform.requestFrame(this.loop);
    if (this.hidden) return;
    const now = nowMs / 1000;
    if (!this.lastFrame) this.lastFrame = now;
    const dt = Math.min(0.05, Math.max(0, now - this.lastFrame));
    this.lastFrame = now;
    this.update(dt, now);
    this.render();
    if (!this.bootHidden) {
      this.bootHidden = true;
      this.platform.setLoading?.(false);
    }
  };

  private update(dt: number, now: number): void {
    this.time = now;
    if (this.travel) this.updateTravel(dt);
    const timeFlows = this.phase === 'playing' && !this.overlay && !this.photo && !this.travel;
    if (timeFlows) {
      this.state.playSeconds += dt;
      this.autosaveTimer += dt;
      if (this.autosaveTimer > 5) {
        this.autosaveTimer = 0;
        this.saveGame();
      }
    }
    if (timeFlows && this.activePlanet === 'b612') {
      this.state.timeOfDay = (this.state.timeOfDay + dt / DAY_LENGTH_SECONDS) % 1;
    }
    const skyTime = this.phase === 'title' ? this.titleTime : this.activeClock();
    this.sky.update(dt, skyTime, now, this.quality);
    this.nightAmount = this.sky.currentNight;
    const fillDir = this.camera.position.clone().sub(this.playerPos).normalize();
    this.fillLight.position.copy(this.playerPos).addScaledVector(fillDir, 18).addScaledVector(this.playerDir, 7);
    this.fillLight.target.position.copy(this.playerPos);
    this.fillLight.intensity = 0.3 + (1 - this.nightAmount) * 0.48;
    if (this.activePlanet === 'b612') {
      this.planet.update(dt, now, this.sky.sunDirection, this.sky.horizonColor, this.nightAmount);
      this.fireflies.update(dt, now, this.nightAmount);
      this.petals.update(dt, now);
      this.mist.update(now, this.nightAmount);
      this.landmarks.update(dt, now, this.state.progress, this.nightAmount > 0.55);
      this.updateFox(dt);
    } else {
      this.storyPlanet?.update(dt, now, this.state.progress, this.nightAmount > 0.55, this.playerDir, this.facing);
      this.updateSpaceFox(dt);
    }
    this.bursts.update(dt);
    this.audio.setNight(this.nightAmount);
    this.audio.update(dt, this.nightAmount);

    if (this.phase === 'title') {
      this.cameraMode = 'title';
      this.messageFrameStats(dt);
    } else if (this.phase === 'ending') {
      this.endingElapsed += dt;
      this.cameraMode = 'ending';
      this.messageFrameStats(dt);
    } else {
      this.cameraMode = 'play';
      if (this.phase === 'playing' && !this.overlay && !this.photo && !this.travel) {
        this.updatePlayer(dt);
        this.updatePromptHud(false);
      } else {
        this.speed *= Math.exp(-dt * 10);
        this.prince.setTransform(this.playerPos, this.playerDir, this.facing);
        this.prince.update(dt, now, 0, this.altitude > 0.02 ? 1 : 0, false);
      }
      if (this.phase === 'playing' && !this.overlay) {
        const minute = Math.floor(hourOfState(this.activeClock()) * 60);
        if (minute !== this.lastMinute) {
          this.lastMinute = minute;
          this.hud.update({
            clock: formatClock(this.activeClock()),
            segment: daySegment(this.activeClock()),
          });
        }
        const night = this.nightAmount > 0.55;
        if (night !== this.lastNight) {
          this.lastNight = night;
          this.refreshHud(true);
          this.updatePromptHud(true);
          if (night && this.activePlanet === 'b612') this.showToast('天色暗了。山脊上的灯，在等一个人。');
        }
      }
      this.messageFrameStats(dt);
    }

    this.updateCamera(dt);
    this.sky.updateSkyClouds(this.camera);
    this.post.updateState(now, this.nightAmount, this.state.settings.grain);
    if (this.phase !== 'title' && this.transition > 0) this.transition -= dt;
    if (!this.initialized) this.initialized = true;
    (this.canvas as unknown as { classList?: DOMTokenList }).classList?.toggle('playing', this.phase === 'playing' && !this.overlay && !this.photo);
  }

  private updatePlayer(dt: number): void {
    const keyX = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const keyZ = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
    const targetX = clamp(keyX + this.joystick.x, -1, 1);
    const targetY = clamp(keyZ - this.joystick.y, -1, 1);
    const target = new Vector2(targetX, targetY);
    if (target.length() > 1) target.normalize();
    this.inputVector.lerp(target, 1 - Math.exp(-dt * 11));
    const inputLength = Math.min(1, this.inputVector.length());
    const moving = inputLength > 0.08;

    const up = this.playerDir.clone().normalize();
    const { north, east } = tangentBasis(up);
    const cameraForward = north.clone().multiplyScalar(Math.cos(this.cameraYaw)).addScaledVector(east, Math.sin(this.cameraYaw)).normalize();
    const cameraRight = new Vector3().crossVectors(cameraForward, up).normalize();
    const moveDirection = new Vector3()
      .addScaledVector(cameraForward, this.inputVector.y)
      .addScaledVector(cameraRight, this.inputVector.x);
    if (moveDirection.lengthSq() > 0.0001) moveDirection.normalize();

    const sprint = this.keys.has('shift') ? 1.38 : 1;
    const targetSpeed = moving ? (this.grounded ? 3.7 : 3.1) * sprint * inputLength : 0;
    this.speed += (targetSpeed - this.speed) * (1 - Math.exp(-dt * 9));

    if (moving && this.speed > 0.06) {
      const stepRadius = this.activePlanet === 'b612' ? PLANET_RADIUS : this.storyPlanet?.radius ?? PLANET_RADIUS;
      const step = (this.speed * dt) / stepRadius;
      const nextDir = this.playerDir.clone().addScaledVector(moveDirection, step).normalize();
      if (!this.activeBlocked(nextDir)) {
        this.playerDir.copy(nextDir);
      } else {
        this.speed *= 0.35;
      }
      const targetFacing = moveDirection.clone().projectOnPlane(this.playerDir).normalize();
      if (targetFacing.lengthSq() > 0.001) {
        this.facing.lerp(targetFacing, 1 - Math.exp(-dt * 12)).projectOnPlane(this.playerDir).normalize();
      }
      if (this.grounded) {
        this.stepTimer -= dt * this.speed;
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.72;
          this.audio.step();
        }
      }
    }
    if (this.facing.lengthSq() < 0.01) {
      this.facing.copy(cameraForward);
    }

    if (!this.grounded) {
      this.verticalVelocity -= 14.5 * dt;
      this.altitude += this.verticalVelocity * dt;
      if (this.altitude <= 0) {
        this.altitude = 0;
        this.verticalVelocity = 0;
        this.grounded = true;
        this.audio.step();
      }
    } else {
      this.altitude = 0;
    }

    const groundRadius = this.activeSurfaceRadiusAt(this.playerDir);
    this.playerPos.copy(this.playerDir).multiplyScalar(groundRadius + this.altitude + 0.02);
    this.prince.setTransform(this.playerPos, this.playerDir, this.facing);
    this.prince.update(dt, this.time, this.speed, this.grounded ? 0 : 1, moving);
  }

  private updateSpaceFox(dt: number): void {
    if (this.activePlanet === 'b612' || !this.state.progress.fox || !this.storyPlanet) {
      this.spaceFox.group.visible = false;
      this.spaceFoxTarget.marker.setVisible(false);
      return;
    }
    this.spaceFox.group.visible = true;
    const radius = this.storyPlanet.radius;
    const toward = this.facing.clone().normalize();
    const side = new Vector3().crossVectors(toward, this.playerDir).normalize();
    const followOffset = toward.clone().multiplyScalar(-0.72 / radius).addScaledVector(side, 0.4 / radius);
    const targetDir = this.playerDir.clone().add(followOffset).normalize();
    const distanceAngle = Math.acos(clamp(targetDir.dot(this.spaceFoxDir), -1, 1));
    if (distanceAngle > 0.01) {
      this.spaceFoxDir.lerp(targetDir, 1 - Math.exp(-dt * 3.4)).normalize();
    }
    const moveDir = this.spaceFoxDir.clone().sub(this.playerDir).projectOnPlane(this.spaceFoxDir);
    if (moveDir.lengthSq() > 0.0001) {
      this.spaceFoxFacing.lerp(moveDir.normalize(), 1 - Math.exp(-dt * 6)).projectOnPlane(this.spaceFoxDir).normalize();
    }
    const pos = this.storyPlanet.surfacePointAt(this.spaceFoxDir, 0.02);
    characterOrient(this.spaceFox.group, pos, this.spaceFoxDir, this.spaceFoxFacing);
    this.spaceFox.update(dt, this.time, this.speed > 0.2);
    const hasMemory = this.state.progress.foxMemories.includes(this.activePlanet as Exclude<PlanetId, 'b612'>);
    const canRemember = chapterCompleted(this.state.progress, this.activePlanet) && !hasMemory;
    this.spaceFoxTarget.active = canRemember;
    this.spaceFoxTarget.marker.setVisible(canRemember);
    this.spaceFoxTarget.marker.update(dt, this.time, false);
  }

  private updateFox(dt: number): void {
    if (this.state.progress.fox && this.phase !== 'title') {
      const toward = this.facing.clone().normalize();
      const side = new Vector3().crossVectors(toward, this.playerDir).normalize();
      const followOffset = toward.clone().multiplyScalar(-0.7 / PLANET_RADIUS).addScaledVector(side, 0.38 / PLANET_RADIUS);
      const targetDir = this.playerDir.clone().add(followOffset).normalize();
      const distanceAngle = Math.acos(clamp(targetDir.dot(this.playerDir), -1, 1));
      if (distanceAngle > 0.012) {
        this.foxDir.lerp(targetDir, 1 - Math.exp(-dt * 3.2)).normalize();
      }
      const moveDir = this.foxDir.clone().sub(this.playerDir).projectOnPlane(this.foxDir);
      if (moveDir.lengthSq() > 0.0001) {
        this.foxFacing.lerp(moveDir.normalize(), 1 - Math.exp(-dt * 6)).projectOnPlane(this.foxDir).normalize();
      }
      const pos = surfacePointAt(this.foxDir, 0.02);
      this.foxPosition.copy(pos);
      characterOrient(this.landmarks.foxGroup, pos, this.foxDir, this.foxFacing);
      this.landmarks.fox.group.visible = true;
    } else {
      this.landmarks.fox.update(dt, this.time, false);
    }
  }

  private updateCamera(dt: number): void {
    if (this.cameraMode === 'title') {
      this.titleAngle += dt * 0.033;
      const pos = new Vector3(Math.cos(this.titleAngle) * 59, 22 + Math.sin(this.titleAngle * 0.7) * 2.0, Math.sin(this.titleAngle) * 59);
      const dir = new Vector3().subVectors(new Vector3(0, 2, 0), pos).normalize();
      const right = new Vector3().crossVectors(dir, UP).normalize();
      const target = new Vector3(0, 2, 0).addScaledVector(right, this.camera.aspect > 1.1 ? -7.5 : 0);
      this.camera.position.lerp(pos, 1 - Math.exp(-dt * 0.7));
      this.cameraLook.lerp(target, 1 - Math.exp(-dt * 1.2));
      this.camera.up.lerp(UP, 1 - Math.exp(-dt * 2)).normalize();
      this.camera.lookAt(this.cameraLook);
      return;
    }
    if (this.cameraMode === 'ending') {
      const roseDir = PLACES.rose.dir;
      const approach = PLACES.start.dir.clone().sub(roseDir).projectOnPlane(roseDir).normalize();
      const sway = new Vector3().crossVectors(approach, roseDir).normalize();
      const center = surfacePointAt(roseDir, 1.15);
      const desired = center
        .clone()
        .addScaledVector(roseDir, 2.4 + Math.sin(this.endingElapsed * 0.18) * 0.35)
        .addScaledVector(approach, 4.7)
        .addScaledVector(sway, 2.6 + Math.sin(this.endingElapsed * 0.12) * 0.6);
      this.camera.position.lerp(desired, 1 - Math.exp(-dt * 1.2));
      this.camera.up.lerp(roseDir, 1 - Math.exp(-dt * 1.3)).normalize();
      const look = center.clone().addScaledVector(roseDir, 0.15);
      this.cameraLook.lerp(look, 1 - Math.exp(-dt * 2.2));
      this.camera.lookAt(this.cameraLook);
      return;
    }

    const up = this.playerDir.clone().normalize();
    const { north, east } = tangentBasis(up);
    const forward = north.clone().multiplyScalar(Math.cos(this.cameraYaw)).addScaledVector(east, Math.sin(this.cameraYaw)).normalize();
    const orbitHeight = this.cameraDistance * Math.sin(this.cameraPitch);
    const orbitBack = this.cameraDistance * Math.cos(this.cameraPitch);
    const desired = this.playerPos
      .clone()
      .addScaledVector(up, orbitHeight)
      .addScaledVector(forward, -orbitBack);
    const desiredLen = desired.length();
    const minLen = this.activeSurfaceRadiusAt(desired.clone().normalize()) + 0.65;
    if (desiredLen < minLen) desired.setLength(minLen);

    const lambda = this.transition > 0 ? 1.8 : 7.2;
    const target = this.playerPos.clone().addScaledVector(up, 1.0).addScaledVector(forward, 2.2);
    if (!this.cameraInitialized) {
      this.camera.position.copy(this.cameraMode === 'play' && this.transition > 0.1 ? this.camera.position : desired);
      this.cameraLook.copy(target);
      this.cameraInitialized = true;
    } else {
      this.camera.position.lerp(desired, 1 - Math.exp(-lambda * dt));
      this.cameraLook.lerp(target, 1 - Math.exp(-8 * dt));
    }
    this.camera.up.lerp(up, 1 - Math.exp(-5 * dt)).normalize();
    this.camera.lookAt(this.cameraLook);
    this.cameraTarget.copy(target);
  }

  private render(): void {
    this.post.updateState(this.time, this.nightAmount, this.state.settings.grain);
    this.post.render();
    this.hud.render(this.renderer);
  }

  private messageFrameStats(dt: number): void {
    if (dt <= 0) return;
    this.frameAccumulator += dt;
    this.frameCount++;
    if (this.frameAccumulator >= 1) {
      this.fps = this.frameCount / this.frameAccumulator;
      this.frameAccumulator = 0;
      this.frameCount = 0;
    }
  }

  private capturePostcard(): void {
    if (this.platform.kind === 'wechat') return;
    this.audio.chime(880, 0.04, 2.2);
    this.post.render();
    const source = this.renderer.domElement;
    const width = 1600;
    const height = 1000;
    const canvas = makeCanvas(width, height);
    const ctx = get2D(canvas);
    ctx.fillStyle = '#efe3cd';
    ctx.fillRect(0, 0, width, height);

    const inset = 42;
    const imageW = width - inset * 2;
    const imageH = 760;
    const sw = source.width;
    const sh = source.height;
    const targetAspect = imageW / imageH;
    const sourceAspect = sw / sh;
    let sx = 0;
    let sy = 0;
    let sourceW = sw;
    let sourceH = sh;
    if (sourceAspect > targetAspect) {
      sourceW = sh * targetAspect;
      sx = (sw - sourceW) / 2;
    } else {
      sourceH = sw / targetAspect;
      sy = (sh - sourceH) / 2;
    }
    ctx.drawImage(source, sx, sy, sourceW, sourceH, inset, inset, imageW, imageH);

    ctx.strokeStyle = 'rgba(36,49,56,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(inset + 0.5, inset + 0.5, imageW - 1, imageH - 1);
    ctx.fillStyle = '#223038';
    ctx.font = '500 30px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.fillText('小王子 · 星旅', inset, 862);
    ctx.fillStyle = 'rgba(34,48,56,0.64)';
    ctx.font = 'italic 19px "Songti SC","STSong","Noto Serif CJK SC",serif';
    ctx.fillText('“你替一颗很小的星球，照料好了它的光。”', inset, 900);
    ctx.fillStyle = 'rgba(34,48,56,0.38)';
    ctx.font = '14px Georgia,serif';
    ctx.fillText('B-612  ·  A SMALL PLANET FABLE', inset, 940);
    ctx.textAlign = 'right';
    ctx.fillText(formatClock(this.state.timeOfDay), width - inset, 940);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(200,164,105,0.9)';
    ctx.beginPath();
    ctx.arc(width - inset - 12, 862, 5, 0, Math.PI * 2);
    ctx.fill();

    try {
      if (!canvas.toDataURL) throw new Error('Canvas export is not available.');
      const dataUrl = canvas.toDataURL('image/png');
      if (typeof document !== 'undefined') {
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `B612-小王子星旅-${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      this.showToast('明信片已经保存到你的下载里。');
    } catch {
      this.showToast('这张明信片还没能寄出，请稍后再试。');
    }
  }

  /** Used by the boot screen and tests. */
  isReady(): boolean {
    return this.initialized;
  }

  getSnapshot(): {
    phase: Phase;
    progress: ReturnType<typeof createProgress>;
    fps: number;
    quality: string;
    planet: PlanetId;
    travel: PlanetId | null;
    memories: number;
    foxMemories: number;
  } {
    return {
      phase: this.phase,
      progress: this.state.progress,
      fps: this.fps,
      quality: this.quality,
      planet: this.activePlanet,
      travel: this.travel?.target ?? null,
      memories: this.state.progress.roseMemories.length,
      foxMemories: this.state.progress.foxMemories.length,
    };
  }
}

const audioSuccess = (audio: AudioDirector): void => audio.chime(740, 0.045, 2.4);
