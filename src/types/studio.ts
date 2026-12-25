export type GeminiModelId = 'gemini-helium' | 'gemini-4-neon' | 'gemini-2.5-flash';

export interface PageProfile {
  id: string;
  name: string;
  watermarkText: string;
  videoWatermarkStyle: string;
  comicWatermarkStyle: string;
  watermarkOpacity: number; // 0 to 100
  visualStyle: string;
  toneDefault: string;
  isDefault?: boolean;
}

export interface CharacterProfile {
  id: string;
  name: string;
  role: string;
  visualDescription: string;
  outfit: string;
  colorPalette: string;
  lockedPromptBlock: string;
}

export interface VoiceBible {
  personaName: string;
  pace: string;
  tone: string;
  pitch: string;
  deliveryRules: string;
  lockedVoiceBlock: string;
}

export interface SceneOutlineItem {
  sceneNumber: number;
  durationSeconds: number;
  beatTitle: string;
  summary: string;
}

export interface Step1Output {
  storyTitle: string;
  totalDurationSeconds: number;
  characterBible: CharacterProfile[];
  voiceBible: VoiceBible;
  sceneOutline: SceneOutlineItem[];
}

export interface SceneBreakdown {
  sceneNumber: number;
  durationSeconds: number;
  visualAction: string;
  characterBibleRef: string;
  voiceBibleRef: string;
  cameraMotion: string;
  parallaxCue: string;
  bgmCue: string;
  sfxCue: string;
  narration: string;
  subtitles: string;
}

export interface ComicPanel {
  panelNumber: number;
  visualPrompt: string;
  captionOrDialogue: string;
}

export interface Step4Output {
  comicPrompt: string;
  panels: ComicPanel[];
  socialCaption: string;
  hashtags: string[];
}

export interface StoryDraft {
  id: string;
  updatedAt: string;
  selectedProfileId: string;
  selectedModel: GeminiModelId;
  topic: string;
  genre: string;
  step1: Step1Output | null;
  step2: SceneBreakdown[] | null;
  step3: SceneBreakdown[] | null;
  step4: Step4Output | null;
}

export type RunnerStepNumber = 1 | 2 | 3 | 4;

export type MediaJobStatus = 'idle' | 'queued' | 'generating' | 'done' | 'error';

export interface MediaAssetState {
  status: MediaJobStatus;
  objectUrl: string | null;
  error?: string;
}

export type VoiceSourceKind =
  | 'tts-override'
  | 'uploaded-batch'
  | 'local-wav'
  | 'synth-proxy';

export interface VideoVoiceDiagnostics {
  voiceBuffersLoaded: number;
  totalScenes: number;
  activeVoiceSource: VoiceSourceKind | null;
  voiceBusGainVerified: boolean;
  sourceCounts: {
    ttsOverride: number;
    uploadedBatch: number;
    localWav: number;
    synthProxy: number;
  };
  sceneSources: Record<number, VoiceSourceKind>;
}

export interface UploadedSceneAudio {
  objectUrl: string;
  durationSec: number;
  sourceLabel: string;
  batchIndex: number;
}

export interface BatchAudioMeta {
  batchIndex: number;
  mode: 'combined-sliced' | 'multi-file';
  sourceLabel: string;
  mappedCount: number;
  totalCount: number;
  sceneNumbers: number[];
}

export interface PresetMediaState {
  sceneVectorFrames: Record<number, string>;
  sceneLocalAudioFallbacks: Record<number, string>;
  sceneUploadedAudios: Record<number, UploadedSceneAudio>;
  batchAudioMeta: Record<number, BatchAudioMeta>;
  sceneAudios: Record<number, MediaAssetState>;
  renderedVideo: {
    status: MediaJobStatus;
    objectUrl: string | null;
    mimeType: string | null;
    fileExtension: 'mp4' | 'webm';
    progressPct: number;
    hasAudioTrack?: boolean;
    audioWarning?: string;
    voiceDiagnostics?: VideoVoiceDiagnostics;
    error?: string;
  };
  renderedComicSheet: {
    status: MediaJobStatus;
    objectUrl: string | null;
    error?: string;
  };
}
