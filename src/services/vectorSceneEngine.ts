import type { PresetMediaRule } from '../config/presetMediaRules';
import type { CharacterProfile, SceneBreakdown } from '../types/studio';

export type CameraShot = 'wide-perspective' | 'low-angle-action' | 'dramatic-closeup';

export type MoodTheme =
  | 'warm-wonder'
  | 'mystic-violet'
  | 'urgent-crimson'
  | 'noir-teal'
  | 'sunset-pop';

export type CharacterPose =
  | 'reaching-wonder'
  | 'carrying-action'
  | 'shocked-recoil'
  | 'closeup-expressive'
  | 'duo-conversation';

export type HairStyle = 'spiky' | 'bob' | 'parted' | 'curly' | 'ponytail';

export interface SceneMotifs {
  magicGlow: boolean;
  boxesMoving: boolean;
  doorMap: boolean;
  floatingAlert: boolean;
  dialogueReaction: boolean;
  exteriorStreet: boolean;
  interiorRoom: boolean;
  crowdPresent: boolean;
}

export interface MoodPalette {
  theme: MoodTheme;
  bgTop: string;
  bgMid: string;
  bgBottom: string;
  wallMain: string;
  wallShade: string;
  floorLight: string;
  floorDark: string;
  outline: string;
  shadow: string;
  rimLight: string;
  rimAlpha: number;
  beamColor: string;
  glowCore: string;
  glowOuter: string;
  propPrimary: string;
  propSecondary: string;
  propAccent: string;
  fgSilhouette: string;
}

export interface CharacterLook {
  jacket: string;
  jacketShade: string;
  shirt: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  pants: string;
  hasGlasses: boolean;
  hasCap: boolean;
  capColor: string;
  hasBackpackOrStrap: boolean;
  heightScale: number;
  shoulderScale: number;
}

export interface VectorCharacterTrait {
  key: string;
  id: string;
  name: string;
  role: string;
  look: CharacterLook;
}

export interface SceneCompositionPlan {
  motifs: SceneMotifs;
  camera: CameraShot;
  mood: MoodPalette;
  pose: CharacterPose;
  characterSide: -1 | 0 | 1;
  expression: 'curious' | 'amazed' | 'alert' | 'determined' | 'smiling';
  cast: VectorCharacterTrait[];
  vanishingXRatio: number;
  horizonRatio: number;
  cameraTiltRad: number;
  enterFromEdge: boolean;
  hasTensionBeat: boolean;
  zoomPullBack: boolean;
  panDirection: 1 | -1;
}

interface SceneMotionState {
  t: number;
  elapsedSeconds: number;
  enterP: number;
  actionRaw: number;
  actionBell: number;
  settleP: number;
  cameraZoom: number;
  panX: number;
  shakeX: number;
  shakeY: number;
  entryOffsetX: number;
  walkPhase: number;
  walkAmp: number;
  breatheY: number;
  floatBob: number;
  magicPulse: number;
  blinkAmount: number;
}

const MOOD_PALETTES: Record<MoodTheme, MoodPalette> = {
  'warm-wonder': {
    theme: 'warm-wonder',
    bgTop: '#1E293B',
    bgMid: '#334155',
    bgBottom: '#0F172A',
    wallMain: '#2E3A52',
    wallShade: '#1E273B',
    floorLight: '#475569',
    floorDark: '#1E293B',
    outline: '#0B0F17',
    shadow: 'rgba(9, 13, 24, 0.45)',
    rimLight: '#FDE047',
    rimAlpha: 0.85,
    beamColor: 'rgba(253, 224, 71, 0.16)',
    glowCore: '#FEF08A',
    glowOuter: 'rgba(251, 191, 36, 0.35)',
    propPrimary: '#D97706',
    propSecondary: '#92400E',
    propAccent: '#FDE047',
    fgSilhouette: '#080C16',
  },
  'mystic-violet': {
    theme: 'mystic-violet',
    bgTop: '#17113A',
    bgMid: '#312E81',
    bgBottom: '#0B0D24',
    wallMain: '#27205E',
    wallShade: '#1B1645',
    floorLight: '#3730A3',
    floorDark: '#1E1B4B',
    outline: '#09091A',
    shadow: 'rgba(9, 9, 26, 0.5)',
    rimLight: '#38BDF8',
    rimAlpha: 0.92,
    beamColor: 'rgba(56, 189, 248, 0.18)',
    glowCore: '#E0F2FE',
    glowOuter: 'rgba(168, 85, 247, 0.42)',
    propPrimary: '#6366F1',
    propSecondary: '#4338CA',
    propAccent: '#38BDF8',
    fgSilhouette: '#070618',
  },
  'urgent-crimson': {
    theme: 'urgent-crimson',
    bgTop: '#3B0D16',
    bgMid: '#7F1D1D',
    bgBottom: '#13070C',
    wallMain: '#45121B',
    wallShade: '#2B0B11',
    floorLight: '#5C1B24',
    floorDark: '#26090E',
    outline: '#0D0508',
    shadow: 'rgba(13, 5, 8, 0.55)',
    rimLight: '#FB7185',
    rimAlpha: 0.9,
    beamColor: 'rgba(251, 113, 133, 0.18)',
    glowCore: '#FFE4E6',
    glowOuter: 'rgba(244, 63, 94, 0.42)',
    propPrimary: '#DC2626',
    propSecondary: '#991B1B',
    propAccent: '#FACC15',
    fgSilhouette: '#100408',
  },
  'noir-teal': {
    theme: 'noir-teal',
    bgTop: '#082F49',
    bgMid: '#0F766E',
    bgBottom: '#06131F',
    wallMain: '#11424E',
    wallShade: '#0B2B36',
    floorLight: '#155E75',
    floorDark: '#0C2D3D',
    outline: '#040D14',
    shadow: 'rgba(4, 13, 20, 0.5)',
    rimLight: '#2DD4BF',
    rimAlpha: 0.88,
    beamColor: 'rgba(45, 212, 191, 0.16)',
    glowCore: '#CCFBF1',
    glowOuter: 'rgba(45, 212, 191, 0.35)',
    propPrimary: '#0D9488',
    propSecondary: '#115E59',
    propAccent: '#FDE047',
    fgSilhouette: '#040B12',
  },
  'sunset-pop': {
    theme: 'sunset-pop',
    bgTop: '#581C87',
    bgMid: '#C2410C',
    bgBottom: '#1C102B',
    wallMain: '#4A1D5E',
    wallShade: '#2F113D',
    floorLight: '#7C2D12',
    floorDark: '#2E1025',
    outline: '#12081C',
    shadow: 'rgba(18, 8, 28, 0.48)',
    rimLight: '#FBBF24',
    rimAlpha: 0.88,
    beamColor: 'rgba(251, 191, 36, 0.17)',
    glowCore: '#FEF3C7',
    glowOuter: 'rgba(249, 115, 22, 0.38)',
    propPrimary: '#EA580C',
    propSecondary: '#9A3412',
    propAccent: '#38BDF8',
    fgSilhouette: '#0E0616',
  },
};

const JACKET_SWATCHES: Array<{ main: string; shade: string; cap: string }> = [
  { main: '#EF4444', shade: '#B91C1C', cap: '#FACC15' },
  { main: '#3B82F6', shade: '#1D4ED8', cap: '#38BDF8' },
  { main: '#10B981', shade: '#047857', cap: '#FDE047' },
  { main: '#F59E0B', shade: '#B45309', cap: '#0EA5E9' },
  { main: '#8B5CF6', shade: '#6D28D9', cap: '#F472B6' },
  { main: '#EC4899', shade: '#BE185D', cap: '#A78BFA' },
  { main: '#06B6D4', shade: '#0E7490', cap: '#FBBF24' },
  { main: '#334155', shade: '#1E293B', cap: '#FB923C' },
];

const HAIR_SWATCHES = ['#1E293B', '#5C3A21', '#0F172A', '#C2410C', '#D97706', '#64748B', '#4C1D95'];
const SKIN_SWATCHES = ['#FDBA74', '#FED7AA', '#E5A97C', '#D99364', '#F6C6A4'];
const PANTS_SWATCHES = ['#1E293B', '#0F172A', '#312E81', '#1F2937', '#3F3F46'];
const HAIR_STYLES: HairStyle[] = ['spiky', 'bob', 'parted', 'curly', 'ponytail'];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x: number): number {
  const c = clamp01(x);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(x: number): number {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function hasCue(haystack: string, pattern: RegExp): boolean {
  return pattern.test(haystack);
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function deriveCharacterLook(seedText: string, descriptorText: string): CharacterLook {
  const hash = hashString(seedText);
  const t = descriptorText.toLowerCase();

  const swatch = JACKET_SWATCHES[hash % JACKET_SWATCHES.length];
  let jacket = swatch.main;
  let jacketShade = swatch.shade;
  let capColor = swatch.cap;

  if (hasCue(t, /blue|navy|denim|cobalt|cyan/)) {
    jacket = '#3B82F6';
    jacketShade = '#1D4ED8';
  } else if (hasCue(t, /green|olive|emerald|teal/)) {
    jacket = '#10B981';
    jacketShade = '#047857';
  } else if (hasCue(t, /yellow|amber|gold|mustard|orange/)) {
    jacket = '#F59E0B';
    jacketShade = '#B45309';
  } else if (hasCue(t, /purple|violet|lavender|indigo/)) {
    jacket = '#8B5CF6';
    jacketShade = '#6D28D9';
  } else if (hasCue(t, /pink|rose|magenta/)) {
    jacket = '#EC4899';
    jacketShade = '#BE185D';
  } else if (hasCue(t, /red|crimson|scarlet/)) {
    jacket = '#EF4444';
    jacketShade = '#B91C1C';
  } else if (hasCue(t, /black|dark|charcoal|leather|trench/)) {
    jacket = '#334155';
    jacketShade = '#1E293B';
  }

  let hair = HAIR_SWATCHES[(hash >>> 3) % HAIR_SWATCHES.length];
  if (hasCue(t, /blonde|golden hair|yellow hair/)) hair = '#FBBF24';
  else if (hasCue(t, /brown|chestnut|brunette/)) hair = '#5C3A21';
  else if (hasCue(t, /silver|white hair|grey|gray/)) hair = '#CBD5E1';
  else if (hasCue(t, /ginger|red hair|auburn/)) hair = '#C2410C';
  else if (hasCue(t, /black hair|jet black/)) hair = '#0F172A';

  let hairStyle = HAIR_STYLES[(hash >>> 6) % HAIR_STYLES.length];
  if (hasCue(t, /ponytail|bun|tied hair/)) hairStyle = 'ponytail';
  else if (hasCue(t, /curly|afro|wavy/)) hairStyle = 'curly';
  else if (hasCue(t, /bob|short hair|shoulder-length/)) hairStyle = 'bob';
  else if (hasCue(t, /spiky|messy/)) hairStyle = 'spiky';

  const skin = hasCue(t, /dark skin|deep brown/)
    ? '#B97852'
    : hasCue(t, /tan|warm skin|olive skin|brown skin/)
    ? '#E5A97C'
    : SKIN_SWATCHES[(hash >>> 9) % SKIN_SWATCHES.length];

  const pants = PANTS_SWATCHES[(hash >>> 12) % PANTS_SWATCHES.length];
  const hasGlasses = hasCue(t, /glass|spectacle|goggle/) || (hash >>> 15) % 5 === 0;
  const hasCap = hasCue(t, /cap|hat|beanie|hood/) || (hash >>> 17) % 6 === 0;
  const hasBackpackOrStrap =
    hasCue(t, /bag|satchel|backpack|strap|courier|delivery/) || (hash >>> 19) % 4 === 0;

  const heightScale = 0.91 + ((hash >>> 21) % 21) * 0.01; // 0.91 .. 1.11
  const shoulderScale = 0.92 + ((hash >>> 25) % 18) * 0.01; // 0.92 .. 1.09

  return {
    jacket,
    jacketShade,
    shirt: '#F8FAFC',
    skin,
    hair,
    hairStyle,
    pants,
    hasGlasses,
    hasCap,
    capColor,
    hasBackpackOrStrap,
    heightScale,
    shoulderScale,
  };
}

/**
 * Builds a dynamic, deterministic character registry keyed by character id/name
 * supporting any cast size (1, 2, 4, 6+ characters) without hardcoded slots.
 */
export function buildCharacterRegistry(
  characterBible?: CharacterProfile[]
): Record<string, VectorCharacterTrait> {
  const registry: Record<string, VectorCharacterTrait> = {};
  if (!Array.isArray(characterBible)) return registry;

  for (const profile of characterBible) {
    const key = (profile.id || profile.name || `char-${Object.keys(registry).length}`).trim();
    const seed = `${profile.id}|${profile.name}|${profile.role}`;
    const desc = [
      profile.visualDescription,
      profile.outfit,
      profile.colorPalette,
      profile.lockedPromptBlock,
    ]
      .filter(Boolean)
      .join(' ');

    registry[key] = {
      key,
      id: profile.id,
      name: profile.name,
      role: profile.role,
      look: deriveCharacterLook(seed, desc),
    };
  }

  return registry;
}

function matchesCharacter(text: string, profile: CharacterProfile): boolean {
  const lower = text.toLowerCase();
  const candidates = [profile.name, profile.id].filter((v) => v && v.trim().length >= 2);

  for (const raw of candidates) {
    const trimmed = raw.trim().toLowerCase();
    // Match full name or first name token safely
    if (lower.includes(trimmed)) return true;
    const firstToken = trimmed.split(/\s+/)[0];
    if (firstToken && firstToken.length >= 3) {
      const rx = new RegExp(`\\b${escapeRegex(firstToken)}\\b`, 'i');
      if (rx.test(lower)) return true;
    }
  }
  return false;
}

/**
 * Dynamically casts only characters actually participating in this scene.
 * Older drafts without `characterBible` fall back seamlessly to a deterministic trait.
 */
export function castCharactersForScene(
  scene: SceneBreakdown,
  characterBible?: CharacterProfile[]
): VectorCharacterTrait[] {
  const registry = buildCharacterRegistry(characterBible);
  const allEntries = Object.values(registry);

  if (!Array.isArray(characterBible) || characterBible.length === 0) {
    return [
      {
        key: `fallback-${scene.sceneNumber}`,
        id: 'lead',
        name: 'Lead',
        role: 'protagonist',
        look: deriveCharacterLook(
          scene.characterBibleRef || `scene-${scene.sceneNumber}`,
          `${scene.characterBibleRef} ${scene.visualAction}`
        ),
      },
    ];
  }

  // Prefer explicit mentions in action/narration/subtitles so legacy drafts that copied
  // the full bible into every scene's characterBibleRef don't overcrowd every shot.
  const activeText = `${scene.visualAction} ${scene.narration} ${scene.subtitles}`;
  const explicitMatches: VectorCharacterTrait[] = [];
  for (const profile of characterBible) {
    if (matchesCharacter(activeText, profile)) {
      const trait = registry[(profile.id || profile.name).trim()];
      if (trait && !explicitMatches.some((e) => e.key === trait.key)) {
        explicitMatches.push(trait);
      }
    }
  }

  if (explicitMatches.length > 0) {
    return explicitMatches.slice(0, 4);
  }

  // Secondary check against characterBibleRef (if shorter/scoped to this scene)
  const refMatches: VectorCharacterTrait[] = [];
  if (scene.characterBibleRef) {
    for (const profile of characterBible) {
      if (matchesCharacter(scene.characterBibleRef, profile)) {
        const trait = registry[(profile.id || profile.name).trim()];
        if (trait && !refMatches.some((e) => e.key === trait.key)) {
          refMatches.push(trait);
        }
      }
    }
  }

  if (refMatches.length > 0 && refMatches.length < characterBible.length) {
    return refMatches.slice(0, 4);
  }

  // Fallback: single lead character deterministically rotated/kept anchored
  return allEntries.slice(0, 1);
}

export function analyzeSceneComposition(
  scene: SceneBreakdown,
  characterBible?: CharacterProfile[]
): SceneCompositionPlan {
  const combined = [
    scene.visualAction,
    scene.cameraMotion,
    scene.parallaxCue,
    scene.narration,
    scene.subtitles,
    scene.sfxCue,
    scene.bgmCue,
  ]
    .join(' ')
    .toLowerCase();

  const cam = scene.cameraMotion.toLowerCase();

  const motifs: SceneMotifs = {
    magicGlow: hasCue(
      combined,
      /magic|glow|spark|shimmer|portal|orb|enchant|mystic|beam|neon|crystal|aura|lantern|spell|radiant|luminesc|light up|pulse/
    ),
    boxesMoving: hasCue(
      combined,
      /box|boxes|crate|carton|pack|packing|unpack|moving|carry|stack|luggage|package|parcel|delivery|attic|storage|cardboard|truck/
    ),
    doorMap: hasCue(
      combined,
      /door|doorway|hallway|corridor|threshold|key|lock|gate|map|blueprint|scroll|note|letter|clue|compass|stairs|entrance|ajar/
    ),
    floatingAlert: hasCue(
      combined,
      /float|hover|levitat|rise|flying|gravity|alert|shock|gasp|alarm|siren|sudden|flash|bolt|warning|freeze|tremble|bang|crash|jolt|startl/
    ),
    dialogueReaction: hasCue(
      combined,
      /say|ask|whisper|shout|talk|convers|laugh|smile|frown|stare|glance|look|react|turn|point|nod|eyebrow|face|expression|friend|pair|two|reply/
    ),
    exteriorStreet: hasCue(
      combined,
      /street|alley|sidewalk|city|outside|outdoor|sky|rooftop|porch|rain|road|car|storefront|avenue|pavement|night air/
    ),
    interiorRoom: hasCue(
      combined,
      /room|bedroom|living|kitchen|basement|attic|hall|office|desk|table|floor|wall|couch|chair|lamp|indoor|inside|apartment/
    ),
    crowdPresent: hasCue(
      combined,
      /crowd|queue|line|audience|bystander|passengers|students|neighbors|group|everyone|townspeople|shoppers/
    ),
  };

  const cast = castCharactersForScene(scene, characterBible);

  let camera: CameraShot;
  if (hasCue(cam, /close|tight|macro|face|portrait|zoom in on face|reaction/)) {
    camera = cast.length > 2 ? 'wide-perspective' : 'dramatic-closeup';
  } else if (hasCue(cam, /low angle|low-angle|tilt|dutch|upward|rush|whip|dynamic/)) {
    camera = 'low-angle-action';
  } else if (hasCue(cam, /wide|establish|pan|track|pull back|overview|corridor|street/)) {
    camera = 'wide-perspective';
  } else if (cast.length >= 3 || motifs.crowdPresent) {
    camera = 'wide-perspective';
  } else if (motifs.floatingAlert) {
    camera = 'low-angle-action';
  } else if (motifs.dialogueReaction && !motifs.boxesMoving && scene.sceneNumber % 2 === 0) {
    camera = 'dramatic-closeup';
  } else if (motifs.boxesMoving || motifs.doorMap || motifs.exteriorStreet) {
    camera = scene.sceneNumber % 3 === 0 ? 'low-angle-action' : 'wide-perspective';
  } else {
    const cycle: CameraShot[] = ['wide-perspective', 'dramatic-closeup', 'low-angle-action'];
    camera = cycle[(scene.sceneNumber - 1) % cycle.length];
  }

  let theme: MoodTheme = 'warm-wonder';
  if (motifs.floatingAlert && !motifs.magicGlow) {
    theme = 'urgent-crimson';
  } else if (motifs.magicGlow) {
    theme = scene.sceneNumber % 2 === 0 ? 'mystic-violet' : 'noir-teal';
  } else if (motifs.doorMap && !motifs.boxesMoving) {
    theme = 'noir-teal';
  } else if (motifs.exteriorStreet) {
    theme = scene.sceneNumber % 2 === 1 ? 'sunset-pop' : 'noir-teal';
  } else if (motifs.boxesMoving) {
    theme = scene.sceneNumber % 3 === 0 ? 'sunset-pop' : 'warm-wonder';
  } else {
    const themes: MoodTheme[] = [
      'warm-wonder',
      'noir-teal',
      'mystic-violet',
      'sunset-pop',
      'urgent-crimson',
    ];
    theme = themes[(scene.sceneNumber - 1) % themes.length];
  }

  let pose: CharacterPose = 'reaching-wonder';
  if (camera === 'dramatic-closeup') {
    pose = 'closeup-expressive';
  } else if (motifs.floatingAlert) {
    pose = 'shocked-recoil';
  } else if (motifs.boxesMoving) {
    pose = 'carrying-action';
  } else if (cast.length >= 2 || (motifs.dialogueReaction && scene.sceneNumber % 2 === 1)) {
    pose = 'duo-conversation';
  } else if (motifs.magicGlow || motifs.doorMap) {
    pose = 'reaching-wonder';
  } else {
    const poses: CharacterPose[] = [
      'reaching-wonder',
      'carrying-action',
      'duo-conversation',
      'shocked-recoil',
    ];
    pose = poses[(scene.sceneNumber - 1) % poses.length];
  }

  const expression: SceneCompositionPlan['expression'] = motifs.floatingAlert
    ? 'alert'
    : motifs.magicGlow
    ? 'amazed'
    : motifs.doorMap
    ? 'curious'
    : motifs.boxesMoving
    ? 'determined'
    : scene.sceneNumber % 2 === 0
    ? 'smiling'
    : 'curious';

  const sideCycle: Array<-1 | 0 | 1> = [-1, 1, 0];
  const characterSide =
    cast.length >= 2 ? -1 : sideCycle[(scene.sceneNumber - 1) % sideCycle.length];

  const vanishingXRatio = characterSide === -1 ? 0.66 : characterSide === 1 ? 0.34 : 0.5;
  const horizonRatio =
    camera === 'low-angle-action' ? 0.69 : camera === 'dramatic-closeup' ? 0.62 : 0.52;
  const cameraTiltRad =
    camera === 'low-angle-action'
      ? ((scene.sceneNumber % 2 === 0 ? 1 : -1) * 3.5 * Math.PI) / 180
      : 0;

  const enterFromEdge =
    camera !== 'dramatic-closeup' &&
    cast.length <= 2 &&
    (hasCue(combined, /enter|step|walk|arrive|rush|run|open|approach|burst/) ||
      scene.sceneNumber % 3 === 1);

  const hasTensionBeat =
    motifs.floatingAlert ||
    hasCue(combined, /sudden|shock|bang|crash|snap|jolt|gasp|warning|alert|freeze/);

  const zoomPullBack = hasCue(cam, /pull back|zoom out|wide reveal/);
  const panDirection: 1 | -1 = scene.sceneNumber % 2 === 0 ? -1 : 1;

  return {
    motifs,
    camera,
    mood: MOOD_PALETTES[theme],
    pose,
    characterSide,
    expression,
    cast,
    vanishingXRatio,
    horizonRatio,
    cameraTiltRad,
    enterFromEdge,
    hasTensionBeat,
    zoomPullBack,
    panDirection,
  };
}

function computeSceneMotion(
  segProgress: number,
  elapsedSeconds: number,
  plan: SceneCompositionPlan
): SceneMotionState {
  const t = clamp01(segProgress);

  const enterP = easeOutCubic(t / 0.25);
  const actionRaw = clamp01((t - 0.25) / 0.5);
  const actionBell = Math.sin(actionRaw * Math.PI);
  const settleP = easeInOutCubic((t - 0.75) / 0.25);

  const baseZoom = plan.zoomPullBack
    ? 1.08 - easeInOutCubic(t) * 0.08
    : (plan.camera === 'dramatic-closeup' ? 1.03 : 1.0) + easeInOutCubic(t) * 0.065;

  let snapZoom = 0;
  let shakeX = 0;
  let shakeY = 0;
  if (plan.hasTensionBeat && t >= 0.22 && t <= 0.55) {
    const beatP = clamp01((t - 0.22) / 0.33);
    const decay = 1 - beatP;
    snapZoom = 0.055 * Math.sin(beatP * Math.PI);
    shakeX = Math.sin(beatP * Math.PI * 10) * 11 * decay;
    shakeY = Math.cos(beatP * Math.PI * 8) * 7 * decay;
  }

  const panX = (easeInOutCubic(t) - 0.5) * 44 * plan.panDirection;

  const facingDir = plan.characterSide === 1 ? -1 : 1;
  const entryOffsetX = plan.enterFromEdge ? -facingDir * 170 * (1 - enterP) : 0;
  const walkAmp = plan.enterFromEdge && t < 0.28 ? 1 - t / 0.28 : 0;
  const walkPhase = t * Math.PI * 12;

  const breatheY = Math.sin(elapsedSeconds * 3.1 + t * Math.PI * 2) * (4.5 - settleP * 1.5);
  const floatBob = Math.sin(elapsedSeconds * 2.6 + t * Math.PI * 2) * 12;
  const magicPulse = 1 + 0.24 * actionBell + 0.06 * Math.sin(elapsedSeconds * 5);

  const blinkAmount = t > 0.63 && t < 0.69 ? Math.sin(((t - 0.63) / 0.06) * Math.PI) : 0;

  return {
    t,
    elapsedSeconds,
    enterP,
    actionRaw,
    actionBell,
    settleP,
    cameraZoom: baseZoom + snapZoom,
    panX,
    shakeX,
    shakeY,
    entryOffsetX,
    walkPhase,
    walkAmp,
    breatheY,
    floatBob,
    magicPulse,
    blinkAmount,
  };
}

function drawBackdropAndEnvironment(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: SceneCompositionPlan,
  motion: SceneMotionState
) {
  const { mood, motifs, camera, vanishingXRatio, horizonRatio } = plan;
  const horizonY = h * horizonRatio;
  const bgPanX = motion.panX * 0.22;
  const vpX = w * vanishingXRatio + motion.panX * 0.35;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, mood.bgTop);
  grad.addColorStop(0.55, mood.bgMid);
  grad.addColorStop(1, mood.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(-80, -80, w + 160, h + 160);

  if (motifs.exteriorStreet && !motifs.interiorRoom) {
    ctx.save();
    const orbX = w * (vanishingXRatio > 0.5 ? 0.25 : 0.78) - bgPanX * 0.4;
    ctx.fillStyle = mood.glowOuter;
    ctx.beginPath();
    ctx.arc(orbX, h * 0.19, 96 * motion.magicPulse * 0.92, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = mood.glowCore;
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(orbX, h * 0.19, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mood.wallShade;
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 4;
    const skyline = [
      { x: -40, bw: 160, bh: 260 },
      { x: 100, bw: 130, bh: 340 },
      { x: 210, bw: 170, bh: 210 },
      { x: 360, bw: 150, bh: 310 },
      { x: 490, bw: 130, bh: 240 },
      { x: 600, bw: 170, bh: 330 },
    ];
    for (const b of skyline) {
      const topY = horizonY - b.bh * (camera === 'low-angle-action' ? 1.18 : 0.92);
      const bx = b.x - bgPanX;
      ctx.fillRect(bx, topY, b.bw, horizonY - topY + 20);
      ctx.strokeRect(bx, topY, b.bw, horizonY - topY + 20);

      ctx.fillStyle = mood.beamColor;
      for (let wy = topY + 28; wy < horizonY - 40; wy += 48) {
        for (let wx = bx + 24; wx < bx + b.bw - 34; wx += 42) {
          if (Math.round(wx + wy) % 3 !== 0) {
            ctx.fillRect(wx, wy, 20, 26);
          }
        }
      }
      ctx.fillStyle = mood.wallShade;
    }

    for (const poleX of [w * 0.14 - motion.panX * 0.4, w * 0.86 - motion.panX * 0.4]) {
      ctx.strokeStyle = mood.outline;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(poleX, horizonY + 12);
      ctx.lineTo(poleX + (vpX - poleX) * 0.08, h * 0.15);
      ctx.stroke();

      ctx.fillStyle = mood.rimLight;
      ctx.beginPath();
      ctx.arc(poleX + (vpX - poleX) * 0.1, h * 0.16, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  ctx.save();
  const leftWallEnd = vpX - w * 0.24;
  const rightWallStart = vpX + w * 0.24;

  ctx.fillStyle = mood.wallMain;
  ctx.beginPath();
  ctx.moveTo(-60, -60);
  ctx.lineTo(leftWallEnd, h * 0.14);
  ctx.lineTo(leftWallEnd, horizonY);
  ctx.lineTo(-60, horizonY + 75);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = mood.wallShade;
  ctx.beginPath();
  ctx.moveTo(w + 60, -60);
  ctx.lineTo(rightWallStart, h * 0.14);
  ctx.lineTo(rightWallStart, horizonY);
  ctx.lineTo(w + 60, horizonY + 75);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = mood.bgMid;
  ctx.fillRect(leftWallEnd, h * 0.14, rightWallStart - leftWallEnd, horizonY - h * 0.14);

  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(leftWallEnd, h * 0.14);
  ctx.lineTo(leftWallEnd, horizonY);
  ctx.moveTo(rightWallStart, h * 0.14);
  ctx.lineTo(rightWallStart, horizonY);
  ctx.moveTo(-60, -20);
  ctx.lineTo(leftWallEnd, h * 0.14);
  ctx.lineTo(rightWallStart, h * 0.14);
  ctx.lineTo(w + 60, -20);
  ctx.stroke();

  ctx.fillStyle = mood.outline;
  ctx.fillRect(leftWallEnd, horizonY - 12, rightWallStart - leftWallEnd, 12);

  const winX = leftWallEnd + (rightWallStart - leftWallEnd) * 0.18;
  const winY = h * 0.21;
  const winW = (rightWallStart - leftWallEnd) * 0.56;
  const winH = (horizonY - winY) * 0.62;

  ctx.fillStyle = mood.bgTop;
  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 5;
  ctx.fillRect(winX, winY, winW, winH);
  ctx.strokeRect(winX, winY, winW, winH);

  const winGrad = ctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
  winGrad.addColorStop(0, mood.glowOuter);
  winGrad.addColorStop(1, 'rgba(255,255,255,0.04)');
  ctx.fillStyle = winGrad;
  ctx.fillRect(winX + 4, winY + 4, winW - 8, winH - 8);

  ctx.beginPath();
  ctx.moveTo(winX + winW / 2, winY);
  ctx.lineTo(winX + winW / 2, winY + winH);
  ctx.moveTo(winX, winY + winH / 2);
  ctx.lineTo(winX + winW, winY + winH / 2);
  ctx.stroke();

  if (camera !== 'dramatic-closeup') {
    ctx.fillStyle = mood.wallShade;
    ctx.beginPath();
    ctx.moveTo(20, h * 0.25);
    ctx.lineTo(leftWallEnd - 30, h * 0.29);
    ctx.lineTo(leftWallEnd - 30, h * 0.42);
    ctx.lineTo(20, h * 0.41);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawPerspectiveFloor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: SceneCompositionPlan,
  motion: SceneMotionState
) {
  const { mood, vanishingXRatio, horizonRatio, motifs } = plan;
  const horizonY = h * horizonRatio;
  const vpX = w * vanishingXRatio + motion.panX * 0.35;

  ctx.save();
  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  floorGrad.addColorStop(0, mood.floorDark);
  floorGrad.addColorStop(1, mood.floorLight);
  ctx.fillStyle = floorGrad;
  ctx.fillRect(-80, horizonY, w + 160, h - horizonY + 90);

  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.52;

  const rayCount = 9;
  for (let i = -2; i <= rayCount + 2; i++) {
    const bottomX = (i / rayCount) * w - motion.panX * 0.5;
    ctx.beginPath();
    ctx.moveTo(vpX, horizonY);
    ctx.lineTo(bottomX, h + 70);
    ctx.stroke();
  }

  const depthSteps = [0.06, 0.15, 0.28, 0.46, 0.68, 0.92];
  for (const d of depthSteps) {
    const y = horizonY + (h - horizonY) * d;
    ctx.beginPath();
    ctx.moveTo(-60, y);
    ctx.lineTo(w + 60, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-60, horizonY);
  ctx.lineTo(w + 60, horizonY);
  ctx.stroke();

  if (motifs.magicGlow || motifs.doorMap) {
    const poolGrad = ctx.createRadialGradient(
      w * 0.52,
      horizonY + (h - horizonY) * 0.35,
      10,
      w * 0.52,
      horizonY + (h - horizonY) * 0.35,
      250 * motion.magicPulse
    );
    poolGrad.addColorStop(0, mood.glowOuter);
    poolGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = poolGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);
  }

  ctx.restore();
}

function drawCrowdSilhouettes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: SceneCompositionPlan,
  motion: SceneMotionState
) {
  if (!plan.motifs.crowdPresent || plan.camera === 'dramatic-closeup') return;

  const horizonY = h * plan.horizonRatio;
  const positions = [0.12, 0.27, 0.74, 0.89];

  ctx.save();
  ctx.fillStyle = plan.mood.wallShade;
  ctx.globalAlpha = 0.68;
  for (let i = 0; i < positions.length; i++) {
    const x = w * positions[i] - motion.panX * 0.32;
    const y = horizonY + 46 + (i % 2) * 14;
    ctx.beginPath();
    ctx.arc(x, y - 56, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x - 24, y - 34, 48, 72, 16);
    ctx.fill();
  }
  ctx.restore();
}

function drawCardboardBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bw: number,
  bh: number,
  tiltRad: number,
  mood: MoodPalette,
  openFlaps = false
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 4.5;

  ctx.fillStyle = mood.shadow;
  ctx.beginPath();
  ctx.ellipse(0, bh * 0.52, bw * 0.58, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#D97706';
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

  const sideW = bw * 0.24;
  ctx.fillStyle = '#92400E';
  ctx.beginPath();
  ctx.moveTo(bw / 2, -bh / 2);
  ctx.lineTo(bw / 2 + sideW, -bh / 2 - bh * 0.14);
  ctx.lineTo(bw / 2 + sideW, bh / 2 - bh * 0.14);
  ctx.lineTo(bw / 2, bh / 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (openFlaps) {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-bw / 2, -bh / 2);
    ctx.lineTo(-bw * 0.68, -bh * 0.72);
    ctx.lineTo(bw * 0.32, -bh * 0.72);
    ctx.lineTo(bw / 2, -bh / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.moveTo(bw / 2, -bh / 2);
    ctx.lineTo(bw / 2 + sideW + 14, -bh * 0.76);
    ctx.lineTo(bw / 2 + sideW, -bh / 2 - bh * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-bw / 2, -bh / 2);
    ctx.lineTo(-bw / 2 + sideW, -bh / 2 - bh * 0.14);
    ctx.lineTo(bw / 2 + sideW, -bh / 2 - bh * 0.14);
    ctx.lineTo(bw / 2, -bh / 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(-bw * 0.12, -bh / 2, bw * 0.24, bh * 0.28);
  ctx.strokeRect(-bw * 0.12, -bh / 2, bw * 0.24, bh * 0.28);

  ctx.fillStyle = mood.outline;
  ctx.beginPath();
  ctx.moveTo(-bw * 0.26, bh * 0.08);
  ctx.lineTo(-bw * 0.2, 0);
  ctx.lineTo(-bw * 0.14, bh * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawStorytellingProps(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: SceneCompositionPlan,
  motion: SceneMotionState
) {
  const { mood, motifs, camera, characterSide } = plan;
  const horizonY = h * plan.horizonRatio;
  const midPanX = motion.panX * 0.45;
  const propSideX = (characterSide === 1 ? w * 0.22 : w * 0.77) - midPanX;
  const propPop = 0.88 + 0.12 * motion.enterP;

  if (motifs.doorMap && camera !== 'dramatic-closeup') {
    const doorX = propSideX;
    const doorW = 112;
    const doorH = 265;
    const doorTop = horizonY - doorH + 14;
    const ajarSpread = 0.08 + 0.06 * motion.actionBell;

    ctx.save();
    ctx.fillStyle = mood.glowCore;
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 5;
    ctx.fillRect(doorX - doorW / 2, doorTop, doorW, doorH);
    ctx.strokeRect(doorX - doorW / 2, doorTop, doorW, doorH);

    ctx.fillStyle = mood.beamColor;
    ctx.beginPath();
    ctx.moveTo(doorX - doorW / 2, horizonY + 10);
    ctx.lineTo(doorX + doorW / 2, horizonY + 10);
    ctx.lineTo(doorX + doorW * (1.35 + ajarSpread), horizonY + 230);
    ctx.lineTo(doorX - doorW * 0.9, horizonY + 230);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = mood.propSecondary;
    ctx.beginPath();
    ctx.moveTo(doorX - doorW / 2, doorTop);
    ctx.lineTo(doorX - doorW * ajarSpread, doorTop + 18);
    ctx.lineTo(doorX - doorW * ajarSpread, horizonY + 26);
    ctx.lineTo(doorX - doorW / 2, horizonY + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mood.propAccent;
    ctx.beginPath();
    ctx.arc(doorX - doorW * (ajarSpread + 0.08), doorTop + doorH * 0.54, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    const mapX = (characterSide === 1 ? w * 0.78 : w * 0.22) - midPanX * 0.6;
    const mapY = horizonY - 125;
    ctx.save();
    ctx.translate(mapX, mapY);
    ctx.rotate(-0.07);
    ctx.scale(propPop, propPop);
    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-52, -38, 104, 76, 8);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(-34, 18);
    ctx.quadraticCurveTo(-5, -18, 28, -8);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(28, -8, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (motifs.boxesMoving) {
    const baseY = horizonY + 42;
    const stackX = camera === 'dramatic-closeup' ? w * 0.8 : propSideX;
    drawCardboardBox(ctx, stackX, baseY, 108 * propPop, 84 * propPop, 0, mood, false);
    drawCardboardBox(
      ctx,
      stackX - 18,
      baseY - 78,
      86 * propPop,
      68 * propPop,
      -0.05 + 0.03 * motion.actionBell,
      mood,
      true
    );
    if (camera === 'wide-perspective') {
      drawCardboardBox(ctx, stackX - 96, baseY + 34, 76 * propPop, 58 * propPop, 0.04, mood, false);
    }
  }

  if (motifs.floatingAlert) {
    const floatLift = 22 * motion.actionBell;
    const floatProps = [
      {
        x: w * 0.2 - midPanX,
        y: horizonY - 170 - floatLift + motion.floatBob,
        size: 42,
        tilt: -0.22,
      },
      {
        x: w * 0.8 - midPanX,
        y: horizonY - 210 - floatLift - motion.floatBob * 0.8,
        size: 36,
        tilt: 0.28,
      },
    ];
    for (const fp of floatProps) {
      ctx.fillStyle = mood.shadow;
      ctx.beginPath();
      ctx.ellipse(fp.x, horizonY + 46, fp.size * 0.65, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      drawCardboardBox(ctx, fp.x, fp.y, fp.size, fp.size * 0.8, fp.tilt, mood, false);
    }

    ctx.save();
    ctx.translate(w * 0.5 + characterSide * 90 - midPanX, h * 0.26);
    const pulseScale = 0.85 + 0.3 * motion.actionBell;
    ctx.scale(pulseScale, pulseScale);
    ctx.fillStyle = mood.propAccent;
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5 + motion.actionRaw * 0.4;
      const r = i % 2 === 0 ? 34 : 16;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (motifs.magicGlow) {
    const orbX = characterSide === 0 ? w * 0.72 : propSideX;
    const orbY =
      (camera === 'dramatic-closeup' ? h * 0.55 : horizonY - 95) + motion.floatBob * 0.75;

    ctx.save();
    const glowGrad = ctx.createRadialGradient(orbX, orbY, 8, orbX, orbY, 130 * motion.magicPulse);
    glowGrad.addColorStop(0, mood.glowCore);
    glowGrad.addColorStop(0.35, mood.glowOuter);
    glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 130 * motion.magicPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = mood.rimLight;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(
      orbX,
      orbY,
      54 * motion.magicPulse,
      18,
      -0.35 + motion.elapsedSeconds * 0.8,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(
      orbX,
      orbY,
      44 * motion.magicPulse,
      14,
      0.55 - motion.elapsedSeconds * 0.65,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    ctx.fillStyle = mood.glowCore;
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(orbX, orbY - 26);
    ctx.lineTo(orbX + 20, orbY);
    ctx.lineTo(orbX, orbY + 26);
    ctx.lineTo(orbX - 20, orbY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (
    !motifs.boxesMoving &&
    !motifs.doorMap &&
    !motifs.magicGlow &&
    plan.cast.length < 3 &&
    camera !== 'dramatic-closeup'
  ) {
    const tableX = propSideX;
    const tableY = horizonY + 12;
    ctx.save();
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 4.5;
    ctx.fillStyle = mood.propSecondary;
    ctx.fillRect(tableX - 65, tableY, 130, 18);
    ctx.strokeRect(tableX - 65, tableY, 130, 18);
    ctx.fillRect(tableX - 50, tableY + 18, 12, 58);
    ctx.strokeRect(tableX - 50, tableY + 18, 12, 58);
    ctx.fillRect(tableX + 38, tableY + 18, 12, 58);
    ctx.strokeRect(tableX + 38, tableY + 18, 12, 58);

    ctx.fillStyle = mood.propAccent;
    ctx.beginPath();
    ctx.moveTo(tableX - 20, tableY - 46);
    ctx.lineTo(tableX + 20, tableY - 46);
    ctx.lineTo(tableX + 30, tableY - 24);
    ctx.lineTo(tableX - 30, tableY - 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = mood.outline;
    ctx.fillRect(tableX - 4, tableY - 24, 8, 24);
    ctx.restore();
  }
}

function drawModularHead(
  ctx: CanvasRenderingContext2D,
  look: CharacterLook,
  mood: MoodPalette,
  expression: SceneCompositionPlan['expression'],
  facingDir: 1 | -1,
  blinkAmount: number
) {
  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 5.5;

  // Neck
  ctx.fillStyle = look.skin;
  ctx.fillRect(-18, -16, 36, 34);
  ctx.strokeRect(-18, -16, 36, 34);

  // Back ear
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.arc(-facingDir * 54, -66, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Optional ponytail back volume
  if (look.hairStyle === 'ponytail') {
    ctx.fillStyle = look.hair;
    ctx.beginPath();
    ctx.ellipse(-facingDir * 60, -76, 18, 34, facingDir * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.arc(0, -72, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cel-shaded rim light arc
  ctx.save();
  ctx.strokeStyle = mood.rimLight;
  ctx.globalAlpha = mood.rimAlpha;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(
    0,
    -72,
    53,
    facingDir === 1 ? -0.45 : Math.PI - 0.5,
    facingDir === 1 ? 0.65 : Math.PI + 0.55
  );
  ctx.stroke();
  ctx.restore();

  // Distinct hair style module per registry hash/trait
  ctx.fillStyle = look.hair;
  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (look.hairStyle === 'bob') {
    ctx.arc(0, -82, 62, Math.PI * 0.88, Math.PI * 2.12);
    ctx.lineTo(58, -42);
    ctx.lineTo(38, -78);
    ctx.lineTo(-38, -78);
    ctx.lineTo(-58, -42);
    ctx.closePath();
  } else if (look.hairStyle === 'curly') {
    ctx.arc(-34, -104, 24, 0, Math.PI * 2);
    ctx.arc(0, -116, 28, 0, Math.PI * 2);
    ctx.arc(34, -104, 24, 0, Math.PI * 2);
    ctx.arc(-50, -80, 18, 0, Math.PI * 2);
    ctx.arc(50, -80, 18, 0, Math.PI * 2);
  } else if (look.hairStyle === 'parted') {
    ctx.arc(0, -86, 61, Math.PI * 0.96, Math.PI * 2.04);
    ctx.lineTo(56, -72);
    ctx.quadraticCurveTo(10 * facingDir, -98, -56, -68);
    ctx.closePath();
  } else {
    // spiky or ponytail crown
    ctx.arc(0, -86, 61, Math.PI * 0.94, Math.PI * 2.06);
    ctx.lineTo(54, -74);
    ctx.lineTo(24 * facingDir, -98);
    ctx.lineTo(2, -78);
    ctx.lineTo(-24 * facingDir, -96);
    ctx.lineTo(-56, -74);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  if (look.hasCap) {
    ctx.fillStyle = look.capColor;
    ctx.beginPath();
    ctx.arc(0, -98, 56, Math.PI, Math.PI * 2);
    ctx.lineTo(74 * facingDir, -96);
    ctx.lineTo(-56 * facingDir, -96);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Eyes with natural blink support
  const eyeShift = facingDir * 10;
  const eyeOpenRatio = Math.max(0.12, 1 - blinkAmount);
  const eyeRadius = expression === 'alert' || expression === 'amazed' ? 11 : 8.5;

  for (const ex of [-19 + eyeShift, 19 + eyeShift]) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(ex, -68, eyeRadius, eyeRadius * 1.12 * eyeOpenRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (eyeOpenRatio > 0.35) {
      ctx.fillStyle = mood.outline;
      ctx.beginPath();
      ctx.arc(ex + facingDir * 2.5, -68, expression === 'alert' ? 4 : 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex + facingDir * 4, -71, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (look.hasGlasses) {
    ctx.strokeStyle = mood.outline;
    ctx.lineWidth = 3.5;
    ctx.strokeRect(-33 + eyeShift, -80, 28, 22);
    ctx.strokeRect(5 + eyeShift, -80, 28, 22);
    ctx.beginPath();
    ctx.moveTo(-5 + eyeShift, -70);
    ctx.lineTo(5 + eyeShift, -70);
    ctx.stroke();
  }

  // Eyebrows
  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  if (expression === 'alert' || expression === 'amazed') {
    ctx.moveTo(-30 + eyeShift, -90);
    ctx.lineTo(-9 + eyeShift, -95);
    ctx.moveTo(9 + eyeShift, -95);
    ctx.lineTo(30 + eyeShift, -90);
  } else if (expression === 'determined') {
    ctx.moveTo(-30 + eyeShift, -91);
    ctx.lineTo(-8 + eyeShift, -84);
    ctx.moveTo(8 + eyeShift, -84);
    ctx.lineTo(30 + eyeShift, -91);
  } else {
    ctx.moveTo(-29 + eyeShift, -87);
    ctx.lineTo(-9 + eyeShift, -89);
    ctx.moveTo(9 + eyeShift, -89);
    ctx.lineTo(29 + eyeShift, -87);
  }
  ctx.stroke();

  // Mouth
  ctx.beginPath();
  if (expression === 'amazed' || expression === 'alert') {
    ctx.fillStyle = '#7F1D1D';
    ctx.ellipse(eyeShift * 0.9, -40, 10, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'smiling') {
    ctx.arc(eyeShift * 0.9, -44, 14, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else if (expression === 'curious') {
    ctx.moveTo(-8 + eyeShift * 0.9, -40);
    ctx.quadraticCurveTo(2 + eyeShift * 0.9, -43, 12 + eyeShift * 0.9, -39);
    ctx.stroke();
  } else {
    ctx.moveTo(-12 + eyeShift * 0.9, -40);
    ctx.lineTo(12 + eyeShift * 0.9, -42);
    ctx.stroke();
  }
}

function drawSingleCharacterRigInstance(params: {
  ctx: CanvasRenderingContext2D;
  trait: VectorCharacterTrait;
  x: number;
  y: number;
  scale: number;
  facingDir: 1 | -1;
  pose: CharacterPose;
  expression: SceneCompositionPlan['expression'];
  showLegs: boolean;
  torsoLean: number;
  walkSwing: number;
  blinkAmount: number;
  mood: MoodPalette;
  motion: SceneMotionState;
  isLead: boolean;
}) {
  const {
    ctx,
    trait,
    x,
    y,
    scale,
    facingDir,
    pose,
    expression,
    showLegs,
    torsoLean,
    walkSwing,
    blinkAmount,
    mood,
    motion,
    isLead,
  } = params;
  const look = trait.look;
  const torsoHalfW = 62 * look.shoulderScale;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * look.heightScale, scale * look.heightScale);
  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 5.5;

  if (showLegs) {
    ctx.fillStyle = mood.shadow;
    ctx.beginPath();
    ctx.ellipse(0, 156, 78 * look.shoulderScale, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    const strideShift = walkSwing * 22;
    ctx.fillStyle = look.pants;
    ctx.beginPath();
    ctx.roundRect(-42 - strideShift * 0.4, 46, 34, 108, 12);
    ctx.fill();
    ctx.stroke();

    const restingStride =
      isLead && pose === 'carrying-action'
        ? 16
        : isLead && pose === 'shocked-recoil'
        ? -12
        : 8;
    ctx.beginPath();
    ctx.roundRect(8 + restingStride * 0.3 + strideShift * 0.4, 46, 34, 108, 12);
    ctx.fill();
    ctx.stroke();
  }

  ctx.rotate(torsoLean);

  // Back arm module
  ctx.save();
  ctx.translate(-(torsoHalfW - 4) * facingDir, -4);
  ctx.rotate(
    -walkSwing * 0.45 + (isLead && pose === 'shocked-recoil' ? -0.55 * motion.actionBell : 0)
  );
  ctx.fillStyle = look.jacketShade;
  ctx.beginPath();
  ctx.roundRect(-14, 0, 28, 78, 14);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Torso module
  ctx.fillStyle = look.jacket;
  ctx.beginPath();
  ctx.roundRect(-torsoHalfW, -16, torsoHalfW * 2, 96, 30);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = look.jacketShade;
  ctx.beginPath();
  ctx.roundRect(facingDir === 1 ? -(torsoHalfW - 2) : 12, -10, 46 * look.shoulderScale, 84, 20);
  ctx.fill();

  // Cel-shaded rim light highlight
  ctx.save();
  ctx.strokeStyle = mood.rimLight;
  ctx.globalAlpha = mood.rimAlpha;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(facingDir === 1 ? torsoHalfW - 4 : -(torsoHalfW - 4), -6);
  ctx.lineTo(facingDir === 1 ? torsoHalfW - 4 : -(torsoHalfW - 4), 66);
  ctx.stroke();
  ctx.restore();

  // Collar
  ctx.fillStyle = look.shirt;
  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-24, -16);
  ctx.lineTo(0, 32);
  ctx.lineTo(24, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (look.hasBackpackOrStrap) {
    ctx.fillStyle = mood.propSecondary;
    ctx.beginPath();
    ctx.moveTo(-36, -16);
    ctx.lineTo(40, 74);
    ctx.lineTo(24, 78);
    ctx.lineTo(-48, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Head module
  ctx.save();
  ctx.translate(0, -14);
  ctx.rotate(facingDir * 0.04 * motion.actionBell);
  drawModularHead(ctx, look, mood, expression, facingDir, blinkAmount);
  ctx.restore();

  // Front arm & prop interaction module
  ctx.save();
  ctx.strokeStyle = mood.outline;
  ctx.lineWidth = 5;
  if (isLead && pose === 'reaching-wonder') {
    ctx.translate(facingDir * (torsoHalfW - 18), 6);
    ctx.rotate(facingDir * (-0.42 - 0.34 * motion.actionBell) + walkSwing * 0.35);
    ctx.fillStyle = look.jacket;
    ctx.beginPath();
    ctx.roundRect(-14, -8, 92, 30, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = look.skin;
    ctx.beginPath();
    ctx.arc(82, 7, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isLead && pose === 'carrying-action') {
    ctx.translate(facingDir * (torsoHalfW - 26), 12 - 8 * motion.actionBell);
    ctx.rotate(walkSwing * 0.15);
    ctx.fillStyle = look.jacket;
    ctx.beginPath();
    ctx.roundRect(-14, -10, 68, 28, 13);
    ctx.fill();
    ctx.stroke();

    drawCardboardBox(ctx, facingDir * 46, -12, 62, 48, -0.06 * facingDir, mood, false);
  } else if (isLead && pose === 'shocked-recoil') {
    ctx.translate(facingDir * (torsoHalfW - 8), -18);
    ctx.rotate(facingDir * (-0.85 - 0.35 * motion.actionBell));
    ctx.fillStyle = look.jacket;
    ctx.beginPath();
    ctx.roundRect(-12, -10, 72, 28, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = look.skin;
    ctx.beginPath();
    ctx.arc(64, 4, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.translate(facingDir * (torsoHalfW - 24), 16);
    ctx.rotate(facingDir * (-0.38 - 0.25 * motion.actionBell) + walkSwing * 0.3);
    ctx.fillStyle = look.jacket;
    ctx.beginPath();
    ctx.roundRect(-12, -10, 66, 26, 12);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}

function drawDynamicCast(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: SceneCompositionPlan,
  motion: SceneMotionState
) {
  const { cast, pose, mood, characterSide, camera, expression } = plan;
  const horizonY = h * plan.horizonRatio;
  const charPanX = motion.panX * 0.72;
  const walkSwing = Math.sin(motion.walkPhase) * motion.walkAmp;

  // Render supporting midground cast members (indices 2..3) behind lead duo
  if (cast.length >= 3 && camera !== 'dramatic-closeup') {
    const midSlots = [
      { x: w * 0.5, y: horizonY + 84, scale: 0.7, dir: 1 as const },
      { x: w * 0.84, y: horizonY + 96, scale: 0.66, dir: -1 as const },
    ];
    for (let i = 2; i < cast.length && i - 2 < midSlots.length; i++) {
      const slot = midSlots[i - 2];
      drawSingleCharacterRigInstance({
        ctx,
        trait: cast[i],
        x: slot.x - charPanX * 0.35,
        y: slot.y + motion.breatheY * 0.45,
        scale: slot.scale,
        facingDir: slot.dir,
        pose: 'duo-conversation',
        expression: 'curious',
        showLegs: true,
        torsoLean: 0,
        walkSwing: 0,
        blinkAmount: 0,
        mood,
        motion,
        isLead: false,
      });
    }
  }

  // Secondary character slot (index 1) when actually cast in this scene
  if (cast.length >= 2) {
    const compX = w * (cast.length >= 3 ? 0.72 : 0.71) - charPanX * 0.48;
    const compY = horizonY + 126 + motion.breatheY * 0.55;
    drawSingleCharacterRigInstance({
      ctx,
      trait: cast[1],
      x: compX,
      y: compY,
      scale: camera === 'dramatic-closeup' ? 1.15 : 0.84,
      facingDir: -1,
      pose: 'duo-conversation',
      expression: expression === 'alert' ? 'alert' : 'curious',
      showLegs: camera !== 'dramatic-closeup',
      torsoLean: -0.02 * motion.actionBell,
      walkSwing: 0,
      blinkAmount: 0,
      mood,
      motion,
      isLead: false,
    });
  }

  // Primary lead character (index 0)
  const lead = cast[0];
  if (!lead) return;

  const facingDir: 1 | -1 = characterSide === 1 ? -1 : 1;
  let charX = w * 0.5 + characterSide * (w * 0.16) + charPanX + motion.entryOffsetX;
  let charY = horizonY + 125 + motion.breatheY;
  let scale = 1.0;
  let torsoLean = facingDir * 0.04 * motion.walkAmp;

  if (camera === 'dramatic-closeup') {
    charX = w * (characterSide === 1 ? 0.6 : 0.36) + charPanX * 0.6;
    charY = h * 0.67 + motion.breatheY * 0.8;
    scale = cast.length >= 2 ? 1.32 : 1.52;
    torsoLean = facingDir * (0.04 + 0.04 * motion.actionBell);
  } else if (camera === 'low-angle-action') {
    charX =
      w * (characterSide === 0 ? 0.48 : characterSide === -1 ? 0.34 : 0.64) +
      charPanX +
      motion.entryOffsetX;
    charY =
      horizonY + 86 + motion.breatheY - (pose === 'shocked-recoil' ? 14 * motion.actionBell : 0);
    scale = 1.16;
    torsoLean = facingDir * (-0.08 - 0.06 * motion.actionBell);
  } else {
    charX =
      w * (cast.length >= 3 ? 0.25 : characterSide === -1 ? 0.32 : characterSide === 1 ? 0.66 : 0.48) +
      charPanX +
      motion.entryOffsetX;
    charY = horizonY + 132 + motion.breatheY;
    scale = cast.length >= 3 ? 0.88 : 0.94;
  }

  drawSingleCharacterRigInstance({
    ctx,
    trait: lead,
    x: charX,
    y: charY,
    scale,
    facingDir,
    pose,
    expression,
    showLegs: camera !== 'dramatic-closeup',
    torsoLean,
    walkSwing,
    blinkAmount: motion.blinkAmount,
    mood,
    motion,
    isLead: true,
  });
}

function drawLightingAndMotionFX(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: SceneCompositionPlan,
  motion: SceneMotionState
) {
  const { mood, motifs, camera, characterSide } = plan;

  ctx.save();
  const beamShift = Math.sin(motion.elapsedSeconds * 1.4 + motion.t * Math.PI) * 20;
  ctx.fillStyle = mood.beamColor;
  ctx.beginPath();
  ctx.moveTo(w * 0.1 + beamShift, -30);
  ctx.lineTo(w * 0.42 + beamShift, -30);
  ctx.lineTo(w * 0.92 + beamShift, h * 0.85);
  ctx.lineTo(w * 0.44 + beamShift, h * 0.85);
  ctx.closePath();
  ctx.fill();

  if (motifs.floatingAlert || motifs.magicGlow || camera === 'low-angle-action') {
    ctx.strokeStyle = mood.rimLight;
    ctx.globalAlpha = 0.35 + 0.45 * motion.actionBell;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.45);
    ctx.quadraticCurveTo(w * 0.34, h * 0.24 - motion.actionBell * 28, w * 0.74, h * 0.32);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.56);
    ctx.quadraticCurveTo(w * 0.55, h * 0.64, w * 0.88, h * 0.42);
    ctx.stroke();
  }

  const particleCount = motifs.magicGlow ? 16 : 8;
  for (let i = 0; i < particleCount; i++) {
    const px = ((i * 137 + characterSide * 60 + w + motion.elapsedSeconds * 12) % (w - 80)) + 40;
    const basePy = ((i * 193) % Math.round(h * 0.68)) + 80;
    const py = basePy - ((motion.elapsedSeconds * 34 + i * 22) % 110);
    const radius = i % 3 === 0 ? 5.5 : 3.2;

    ctx.globalAlpha = 0.35 + 0.5 * Math.sin(motion.elapsedSeconds * 3 + i);
    ctx.fillStyle = motifs.magicGlow ? mood.glowCore : mood.rimLight;
    ctx.beginPath();
    if (i % 4 === 0) {
      ctx.moveTo(px, py - radius * 2);
      ctx.lineTo(px + radius * 0.7, py);
      ctx.lineTo(px, py + radius * 2);
      ctx.lineTo(px - radius * 0.7, py);
      ctx.closePath();
    } else {
      ctx.arc(px, py, radius, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  ctx.restore();
}

function drawForegroundSilhouetteLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  plan: SceneCompositionPlan,
  motion: SceneMotionState
) {
  const { mood, camera, characterSide } = plan;
  const fgPanX = motion.panX * 1.35;

  ctx.save();
  ctx.fillStyle = mood.fgSilhouette;

  if (camera === 'dramatic-closeup') {
    const rad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.45,
      w * 0.25,
      w * 0.5,
      h * 0.45,
      h * 0.68
    );
    rad.addColorStop(0, 'rgba(0,0,0,0)');
    rad.addColorStop(1, 'rgba(4, 7, 15, 0.65)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);
  } else {
    const silSide = characterSide === -1 ? 1 : -1;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    if (silSide === 1) {
      ctx.moveTo(w + 40 - fgPanX, h * 0.58);
      ctx.lineTo(w - 78 - fgPanX, h * 0.64);
      ctx.lineTo(w - 94 - fgPanX, h);
      ctx.lineTo(w + 40 - fgPanX, h);
    } else {
      ctx.moveTo(-40 - fgPanX, h * 0.58);
      ctx.lineTo(78 - fgPanX, h * 0.64);
      ctx.lineTo(94 - fgPanX, h);
      ctx.lineTo(-40 - fgPanX, h);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  const edgeGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
  edgeGrad.addColorStop(0, 'rgba(9, 13, 24, 0)');
  edgeGrad.addColorStop(1, 'rgba(9, 13, 24, 0.78)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  ctx.restore();
}

/**
 * Renders a complete time-animated Flat-Style 2D Vector Cartoon scene (720x1280)
 * using a dynamic character registry cast strictly per scene.
 * Zero debug, prompt, or metadata text overlays are drawn onto the canvas artwork.
 */
export function renderSceneVectorComposition(params: {
  ctx: CanvasRenderingContext2D;
  scene: SceneBreakdown;
  rule: PresetMediaRule;
  width: number;
  height: number;
  segProgress: number;
  elapsedSeconds?: number;
  characterBible?: CharacterProfile[];
}): void {
  const {
    ctx,
    scene,
    width: w,
    height: h,
    segProgress,
    elapsedSeconds = 0,
    characterBible,
  } = params;
  const plan = analyzeSceneComposition(scene, characterBible);
  const motion = computeSceneMotion(segProgress, elapsedSeconds, plan);

  ctx.save();
  ctx.translate(w / 2 + motion.shakeX, h / 2 + motion.shakeY);
  ctx.rotate(plan.cameraTiltRad);
  ctx.scale(motion.cameraZoom, motion.cameraZoom);
  ctx.translate(-w / 2, -h / 2);

  drawBackdropAndEnvironment(ctx, w, h, plan, motion);
  drawPerspectiveFloor(ctx, w, h, plan, motion);
  drawCrowdSilhouettes(ctx, w, h, plan, motion);
  drawStorytellingProps(ctx, w, h, plan, motion);
  drawDynamicCast(ctx, w, h, plan, motion);
  drawLightingAndMotionFX(ctx, w, h, plan, motion);
  drawForegroundSilhouetteLayer(ctx, w, h, plan, motion);

  ctx.restore();
}
