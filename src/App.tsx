import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  LogOut,
  Play,
  RotateCcw,
} from 'lucide-react';
import { ApiKeyModal } from './components/ApiKeyModal';
import { LoginGate } from './components/LoginGate';
import { MediaRenderStudio } from './components/MediaRenderStudio';
import { PagePresetManager } from './components/PagePresetManager';
import { StepOutputs } from './components/StepOutputs';
import { WorkspaceHeader, type WorkspaceTab } from './components/WorkspaceHeader';
import { getPresetMediaRule } from './config/presetMediaRules';
import { onAuthStateChanged, auth, signOutAccount, type User } from './lib/firebase';
import {
  createEmptyDraft,
  getUserApiKey,
  loadDraft,
  loadPageProfiles,
  saveDraft,
  savePageProfiles,
  setUserApiKey,
} from './lib/storage';
import {
  GeminiAuthError,
  GeminiRateLimitError,
  runStep1Foundation,
  runStep2Scenes1To8,
  runStep3Scenes9To16,
  runStep4ComicAndSocial,
} from './services/geminiRunner';
import { generateSceneTtsBlobUrl } from './services/mediaClient';
import { processBatchNarrationUpload } from './services/batchAudioSlicer';
import {
  buildLocalDurationWavBlobUrl,
  ensureSharedAudioContext,
  stopWebSpeech,
} from './services/localVoiceFallback';
import {
  renderComicSheetBlobUrl,
  renderStoryVideoBlobUrl,
  renderVectorSceneFrameBlobUrl,
} from './services/videoRenderer';
import type {
  GeminiModelId,
  PageProfile,
  PresetMediaState,
  RunnerStepNumber,
  SceneBreakdown,
  StoryDraft,
} from './types/studio';

function createInitialMediaState(): PresetMediaState {
  return {
    sceneVectorFrames: {},
    sceneLocalAudioFallbacks: {},
    sceneUploadedAudios: {},
    batchAudioMeta: {},
    sceneAudios: {},
    renderedVideo: {
      status: 'idle',
      objectUrl: null,
      mimeType: null,
      fileExtension: 'webm',
      progressPct: 0,
    },
    renderedComicSheet: {
      status: 'idle',
      objectUrl: null,
    },
  };
}

function revokeAllMediaUrls(state: PresetMediaState): void {
  Object.values(state.sceneVectorFrames).forEach((url) => URL.revokeObjectURL(url));
  Object.values(state.sceneLocalAudioFallbacks).forEach((url) => URL.revokeObjectURL(url));
  Object.values(state.sceneUploadedAudios).forEach((u) => URL.revokeObjectURL(u.objectUrl));
  Object.values(state.sceneAudios).forEach((a) => {
    if (a.objectUrl) URL.revokeObjectURL(a.objectUrl);
  });
  if (state.renderedVideo.objectUrl) {
    URL.revokeObjectURL(state.renderedVideo.objectUrl);
  }
  if (state.renderedComicSheet.objectUrl) {
    URL.revokeObjectURL(state.renderedComicSheet.objectUrl);
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [apiKey, setApiKey] = useState('');
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);

  const [profiles, setProfiles] = useState<PageProfile[]>(() => loadPageProfiles());
  const [draft, setDraft] = useState<StoryDraft>(() => loadDraft());

  // Media assets (Blob object URLs) live ONLY in memory state, never in localStorage
  const [mediaState, setMediaState] = useState<PresetMediaState>(() => createInitialMediaState());
  const mediaStateRef = useRef<PresetMediaState>(mediaState);
  mediaStateRef.current = mediaState;

  const [activeTtsBatch, setActiveTtsBatch] = useState<{
    batchIndex: number;
    completed: number;
    total: number;
    failed: number;
    currentSceneNumber: number | null;
  } | null>(null);
  const ttsBatchAbortRef = useRef<AbortController | null>(null);
  const ttsBatchRunIdRef = useRef(0);
  const prevUidRef = useRef<string | null>(null);

  const stepOutputsRef = useRef<HTMLDivElement | null>(null);

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('builder');
  const [outputTab, setOutputTab] = useState<RunnerStepNumber>(1);

  const [runningStep, setRunningStep] = useState<RunnerStepNumber | null>(null);
  const [rateLimitAlert, setRateLimitAlert] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      const nextUid = firebaseUser?.uid ?? null;
      if (prevUidRef.current !== null && prevUidRef.current !== nextUid) {
        stopWebSpeech();
        ttsBatchRunIdRef.current += 1;
        ttsBatchAbortRef.current?.abort();
        ttsBatchAbortRef.current = null;
        setActiveTtsBatch(null);
        setMediaState((prev) => {
          revokeAllMediaUrls(prev);
          return createInitialMediaState();
        });
      }
      prevUidRef.current = nextUid;

      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        const savedKey = getUserApiKey(firebaseUser.uid);
        setApiKey(savedKey);
        setShowApiKeyModal(!savedKey);
        setRateLimitAlert(null);
        setErrorBanner(null);
      } else {
        setApiKey('');
        setShowApiKeyModal(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    return () => {
      ttsBatchRunIdRef.current += 1;
      ttsBatchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    savePageProfiles(profiles);
  }, [profiles]);

  const activeProfile =
    profiles.find((p) => p.id === draft.selectedProfileId) || profiles[0];
  const activeMediaRule = getPresetMediaRule(activeProfile);
  const allScenes = [...(draft.step2 || []), ...(draft.step3 || [])];

  // Locally render Flat-Style 2D Vector Cartoon scene frames + local no-quota WAV duration tracks
  useEffect(() => {
    if (!activeMediaRule.mediaPipelineEnabled || activeMediaRule.frameRenderMode !== 'canvas-vector-2d') {
      return;
    }
    if (allScenes.length === 0) return;

    let cancelled = false;

    async function buildLocalSceneAssets() {
      const generatedFrames: Record<number, string> = {};
      const generatedAudioFallbacks: Record<number, string> = {};

      for (const scene of allScenes) {
        if (cancelled) break;
        generatedAudioFallbacks[scene.sceneNumber] = buildLocalDurationWavBlobUrl(
          scene.durationSeconds || 4,
          scene.sceneNumber,
          `${scene.bgmCue} ${scene.sfxCue} ${scene.visualAction}`,
          scene.narration || scene.subtitles || scene.visualAction
        );
        try {
          const url = await renderVectorSceneFrameBlobUrl({
            scene,
            rule: activeMediaRule,
            characterBible: draft.step1?.characterBible,
            storyTitle: draft.step1?.storyTitle,
          });
          if (cancelled) {
            URL.revokeObjectURL(url);
            Object.values(generatedAudioFallbacks).forEach((u) => URL.revokeObjectURL(u));
            return;
          }
          generatedFrames[scene.sceneNumber] = url;
        } catch {
          // Ignore single thumbnail failure
        }
      }

      if (!cancelled) {
        setMediaState((prev) => {
          Object.values(prev.sceneVectorFrames).forEach((oldUrl) => URL.revokeObjectURL(oldUrl));
          Object.values(prev.sceneLocalAudioFallbacks).forEach((oldUrl) =>
            URL.revokeObjectURL(oldUrl)
          );
          return {
            ...prev,
            sceneVectorFrames: generatedFrames,
            sceneLocalAudioFallbacks: generatedAudioFallbacks,
          };
        });
      }
    }

    buildLocalSceneAssets();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.step2, draft.step3, draft.step1?.storyTitle, draft.step1?.characterBible, activeProfile.id]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0F17] flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-blue-500 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <LoginGate />;
  }

  function handleSaveApiKey(nextKey: string) {
    if (!user) return;
    setUserApiKey(user.uid, nextKey);
    setApiKey(nextKey);
    setShowApiKeyModal(false);
    setErrorBanner(null);
  }

  function cancelBatchTts() {
    ttsBatchRunIdRef.current += 1;
    ttsBatchAbortRef.current?.abort();
    ttsBatchAbortRef.current = null;
    setActiveTtsBatch(null);
    setMediaState((prev) => {
      let changed = false;
      const nextSceneAudios = { ...prev.sceneAudios };
      for (const [key, entry] of Object.entries(nextSceneAudios)) {
        if (entry.status === 'queued' || entry.status === 'generating') {
          changed = true;
          nextSceneAudios[Number(key)] = {
            ...entry,
            status: entry.objectUrl ? 'done' : 'idle',
          };
        }
      }
      return changed ? { ...prev, sceneAudios: nextSceneAudios } : prev;
    });
  }

  function clearAllMediaAndCancelBatch() {
    stopWebSpeech();
    ttsBatchRunIdRef.current += 1;
    ttsBatchAbortRef.current?.abort();
    ttsBatchAbortRef.current = null;
    setActiveTtsBatch(null);
    setMediaState((prev) => {
      revokeAllMediaUrls(prev);
      return createInitialMediaState();
    });
  }

  function handleSelectProfile(nextProfileId: string) {
    if (nextProfileId === draft.selectedProfileId) return;
    clearAllMediaAndCancelBatch();
    setDraft((prev) => ({ ...prev, selectedProfileId: nextProfileId }));
    setRateLimitAlert(null);
    setErrorBanner(null);
  }

  async function handleSwitchAccount() {
    clearAllMediaAndCancelBatch();
    await signOutAccount();
  }

  function handleSaveProfile(saved: PageProfile) {
    setProfiles((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
    });
  }

  function handleDeleteProfile(id: string) {
    setProfiles((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((p) => p.id !== id);
      if (draft.selectedProfileId === id) {
        clearAllMediaAndCancelBatch();
        setDraft((d) => ({ ...d, selectedProfileId: filtered[0].id }));
      }
      return filtered;
    });
  }

  function handleResetDraft() {
    clearAllMediaAndCancelBatch();
    setDraft((prev) => ({
      ...createEmptyDraft(prev.selectedProfileId),
      selectedModel: prev.selectedModel,
    }));
    setOutputTab(1);
    setRateLimitAlert(null);
    setErrorBanner(null);
  }

  function handleMediaError(
    error: unknown,
    fallbackMessage: string
  ): {
    message: string;
    fatalBatchError: boolean;
  } {
    if (error instanceof GeminiRateLimitError) {
      setRateLimitAlert(
        `${error.message} — Completed steps and assets are preserved. Switch Google Accounts or use Raw JSON & prompt export below.`
      );
      return { message: error.message, fatalBatchError: true };
    }
    if (error instanceof GeminiAuthError) {
      setErrorBanner(error.message);
      return { message: error.message, fatalBatchError: true };
    }
    const msg = error instanceof Error ? error.message : fallbackMessage;
    setErrorBanner(msg);
    return { message: msg, fatalBatchError: false };
  }

  async function executeStep(step: RunnerStepNumber) {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return;
    }
    if (!draft.topic.trim()) {
      setErrorBanner('Enter a story topic or premise before running the pipeline.');
      return;
    }

    setRunningStep(step);
    setRateLimitAlert(null);
    setErrorBanner(null);

    try {
      if (step === 1) {
        const step1 = await runStep1Foundation({
          apiKey,
          model: draft.selectedModel,
          topic: draft.topic,
          genre: draft.genre,
          profile: activeProfile,
        });
        setDraft((prev) => ({
          ...prev,
          step1,
          step2: null,
          step3: null,
          step4: null,
        }));
        clearAllMediaAndCancelBatch();
        setOutputTab(1);
      } else if (step === 2) {
        if (!draft.step1) {
          throw new Error('Complete Step 1 before running Step 2.');
        }
        const step2 = await runStep2Scenes1To8({
          apiKey,
          model: draft.selectedModel,
          topic: draft.topic,
          profile: activeProfile,
          step1: draft.step1,
        });
        setDraft((prev) => ({
          ...prev,
          step2,
          step3: null,
          step4: null,
        }));
        setOutputTab(2);
      } else if (step === 3) {
        if (!draft.step1 || !draft.step2) {
          throw new Error('Complete Steps 1 and 2 before running Step 3.');
        }
        const step3 = await runStep3Scenes9To16({
          apiKey,
          model: draft.selectedModel,
          topic: draft.topic,
          profile: activeProfile,
          step1: draft.step1,
          step2: draft.step2,
        });
        setDraft((prev) => ({
          ...prev,
          step3,
          step4: null,
        }));
        setOutputTab(3);
      } else if (step === 4) {
        if (!draft.step1 || !draft.step2 || !draft.step3) {
          throw new Error('Complete Steps 1 through 3 before running Step 4.');
        }
        const step4 = await runStep4ComicAndSocial({
          apiKey,
          model: draft.selectedModel,
          topic: draft.topic,
          profile: activeProfile,
          step1: draft.step1,
          step2: draft.step2,
          step3: draft.step3,
        });
        setDraft((prev) => ({ ...prev, step4 }));
        setOutputTab(4);
      }
    } catch (error) {
      handleMediaError(error, 'Failed to execute Gemini step.');
    } finally {
      setRunningStep(null);
    }
  }

  function isAbortError(error: unknown): boolean {
    return (
      error instanceof DOMException
        ? error.name === 'AbortError'
        : error instanceof Error && error.name === 'AbortError'
    );
  }

  function sleepWithAbort(ms: number, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) return Promise.resolve(false);
    return new Promise((resolve) => {
      const onAbort = () => {
        clearTimeout(timer);
        resolve(false);
      };
      const timer = window.setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve(true);
      }, ms);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  async function handleGenerateSceneAudio(
    scene: SceneBreakdown,
    options?: { signal?: AbortSignal; runId?: number }
  ): Promise<{ ok: boolean; fatalBatchError: boolean; cancelled?: boolean }> {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return { ok: false, fatalBatchError: true };
    }

    const isStaleRun = () =>
      typeof options?.runId === 'number' && options.runId !== ttsBatchRunIdRef.current;

    if (options?.signal?.aborted || isStaleRun()) {
      return { ok: false, fatalBatchError: false, cancelled: true };
    }

    setMediaState((prev) => ({
      ...prev,
      sceneAudios: {
        ...prev.sceneAudios,
        [scene.sceneNumber]: {
          status: 'generating',
          objectUrl: prev.sceneAudios[scene.sceneNumber]?.objectUrl || null,
        },
      },
    }));

    try {
      const objectUrl = await generateSceneTtsBlobUrl({
        apiKey,
        text: scene.narration,
        style: scene.voiceBibleRef || activeProfile.toneDefault,
        voice: activeMediaRule.ttsVoice,
        signal: options?.signal,
      });

      if (options?.signal?.aborted || isStaleRun()) {
        URL.revokeObjectURL(objectUrl);
        return { ok: false, fatalBatchError: false, cancelled: true };
      }

      setMediaState((prev) => {
        const previousUrl = prev.sceneAudios[scene.sceneNumber]?.objectUrl;
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        return {
          ...prev,
          sceneAudios: {
            ...prev.sceneAudios,
            [scene.sceneNumber]: { status: 'done', objectUrl },
          },
        };
      });
      return { ok: true, fatalBatchError: false };
    } catch (error) {
      if (isAbortError(error) || options?.signal?.aborted || isStaleRun()) {
        if (!isStaleRun()) {
          setMediaState((prev) => {
            const existing = prev.sceneAudios[scene.sceneNumber];
            return {
              ...prev,
              sceneAudios: {
                ...prev.sceneAudios,
                [scene.sceneNumber]: {
                  ...existing,
                  status: existing?.objectUrl ? 'done' : 'idle',
                  objectUrl: existing?.objectUrl || null,
                },
              },
            };
          });
        }
        return { ok: false, fatalBatchError: false, cancelled: true };
      }

      const { message, fatalBatchError } = handleMediaError(
        error,
        `Scene ${scene.sceneNumber} voiceover failed.`
      );
      setMediaState((prev) => ({
        ...prev,
        sceneAudios: {
          ...prev.sceneAudios,
          [scene.sceneNumber]: {
            status: 'error',
            objectUrl: prev.sceneAudios[scene.sceneNumber]?.objectUrl || null,
            error: message,
          },
        },
      }));
      return { ok: false, fatalBatchError };
    }
  }

  async function handleGenerateBatchTts(
    batchIndex: number,
    batchScenes: SceneBreakdown[],
    options?: { forceRegenerate?: boolean; retryFailedOnly?: boolean }
  ): Promise<void> {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return;
    }
    if (activeTtsBatch !== null || batchScenes.length === 0) return;

    const currentAudios = mediaStateRef.current.sceneAudios;
    const targetScenes = batchScenes.filter((scene) => {
      const entry = currentAudios[scene.sceneNumber];
      const hasValidOverride = entry?.status === 'done' && Boolean(entry.objectUrl);
      if (options?.retryFailedOnly) {
        return entry?.status === 'error';
      }
      if (options?.forceRegenerate) {
        return true;
      }
      return !hasValidOverride;
    });

    if (targetScenes.length === 0) return;

    const runId = ttsBatchRunIdRef.current + 1;
    ttsBatchRunIdRef.current = runId;
    const controller = new AbortController();
    ttsBatchAbortRef.current = controller;

    setRateLimitAlert(null);
    setErrorBanner(null);

    const alreadyReadyCount = batchScenes.filter((scene) => {
      if (targetScenes.some((t) => t.sceneNumber === scene.sceneNumber)) return false;
      const entry = currentAudios[scene.sceneNumber];
      return entry?.status === 'done' && Boolean(entry.objectUrl);
    }).length;

    let completedInRun = 0;
    let failedInRun = 0;

    setActiveTtsBatch({
      batchIndex,
      completed: alreadyReadyCount,
      total: batchScenes.length,
      failed: 0,
      currentSceneNumber: targetScenes[0].sceneNumber,
    });

    // Queue all target scenes up front so UI immediately reflects pending sequence
    setMediaState((prev) => {
      const nextSceneAudios = { ...prev.sceneAudios };
      for (const scene of targetScenes) {
        const existing = nextSceneAudios[scene.sceneNumber];
        nextSceneAudios[scene.sceneNumber] = {
          status: 'queued',
          objectUrl: existing?.objectUrl || null,
        };
      }
      return {
        ...prev,
        sceneAudios: nextSceneAudios,
      };
    });

    const THROTTLE_DELAY_MS = 1200;

    try {
      for (let i = 0; i < targetScenes.length; i++) {
        if (controller.signal.aborted || ttsBatchRunIdRef.current !== runId) {
          break;
        }
        const scene = targetScenes[i];
        setActiveTtsBatch({
          batchIndex,
          completed: alreadyReadyCount + completedInRun,
          total: batchScenes.length,
          failed: failedInRun,
          currentSceneNumber: scene.sceneNumber,
        });

        const outcome = await handleGenerateSceneAudio(scene, {
          signal: controller.signal,
          runId,
        });

        if (outcome.cancelled || ttsBatchRunIdRef.current !== runId) {
          break;
        }

        if (outcome.ok) {
          completedInRun += 1;
        } else {
          failedInRun += 1;
        }

        setActiveTtsBatch({
          batchIndex,
          completed: alreadyReadyCount + completedInRun,
          total: batchScenes.length,
          failed: failedInRun,
          currentSceneNumber: null,
        });

        if (outcome.fatalBatchError) {
          break;
        }

        if (i < targetScenes.length - 1) {
          const canContinue = await sleepWithAbort(THROTTLE_DELAY_MS, controller.signal);
          if (!canContinue) break;
        }
      }
    } finally {
      if (ttsBatchRunIdRef.current === runId) {
        ttsBatchAbortRef.current = null;
        setActiveTtsBatch(null);
        // Revert any remaining queued scenes (e.g., stopped early on fatal error or cancel)
        setMediaState((prev) => {
          let changed = false;
          const nextSceneAudios = { ...prev.sceneAudios };
          for (const scene of targetScenes) {
            const entry = nextSceneAudios[scene.sceneNumber];
            if (entry?.status === 'queued') {
              changed = true;
              nextSceneAudios[scene.sceneNumber] = {
                ...entry,
                status: entry.objectUrl ? 'done' : 'idle',
              };
            }
          }
          return changed ? { ...prev, sceneAudios: nextSceneAudios } : prev;
        });
      }
    }
  }

  async function handleUploadBatchAudio(
    batchIndex: number,
    batchScenes: SceneBreakdown[],
    files: File[]
  ): Promise<void> {
    const result = await processBatchNarrationUpload({
      batchIndex,
      batchScenes,
      files,
    });

    setMediaState((prev) => {
      const nextUploaded = { ...prev.sceneUploadedAudios };
      // Revoke any previous uploaded Blob URLs belonging to this batch
      for (const [key, entry] of Object.entries(nextUploaded)) {
        if (entry.batchIndex === batchIndex) {
          URL.revokeObjectURL(entry.objectUrl);
          delete nextUploaded[Number(key)];
        }
      }
      Object.entries(result.sceneAudios).forEach(([sceneNum, entry]) => {
        nextUploaded[Number(sceneNum)] = entry;
      });
      return {
        ...prev,
        sceneUploadedAudios: nextUploaded,
        batchAudioMeta: {
          ...prev.batchAudioMeta,
          [batchIndex]: result.meta,
        },
      };
    });

    // Update mapped scene durations in the active draft so timeline/subtitles match real narration
    setDraft((prev) => ({
      ...prev,
      step2: prev.step2
        ? prev.step2.map((s) =>
            result.sceneDurations[s.sceneNumber]
              ? { ...s, durationSeconds: result.sceneDurations[s.sceneNumber] }
              : s
          )
        : null,
      step3: prev.step3
        ? prev.step3.map((s) =>
            result.sceneDurations[s.sceneNumber]
              ? { ...s, durationSeconds: result.sceneDurations[s.sceneNumber] }
              : s
          )
        : null,
    }));
  }

  function handleClearBatchAudio(batchIndex: number) {
    setMediaState((prev) => {
      const nextUploaded = { ...prev.sceneUploadedAudios };
      for (const [key, entry] of Object.entries(nextUploaded)) {
        if (entry.batchIndex === batchIndex) {
          URL.revokeObjectURL(entry.objectUrl);
          delete nextUploaded[Number(key)];
        }
      }
      const nextMeta = { ...prev.batchAudioMeta };
      delete nextMeta[batchIndex];
      return {
        ...prev,
        sceneUploadedAudios: nextUploaded,
        batchAudioMeta: nextMeta,
      };
    });
  }

  async function handleRenderVideo() {
    // Unlock shared AudioContext immediately within the user click gesture
    let sharedAudioCtx: AudioContext | undefined;
    try {
      sharedAudioCtx = await ensureSharedAudioContext();
    } catch {
      // renderStoryVideoBlobUrl will surface a clear fallback warning if Web Audio is unavailable
    }

    setMediaState((prev) => ({
      ...prev,
      renderedVideo: {
        ...prev.renderedVideo,
        status: 'generating',
        progressPct: 1,
        audioWarning: undefined,
        voiceDiagnostics: undefined,
        error: undefined,
      },
    }));

    try {
      const result = await renderStoryVideoBlobUrl({
        scenes: allScenes,
        sceneAudios: mediaState.sceneAudios,
        sceneUploadedAudios: mediaState.sceneUploadedAudios,
        sceneLocalAudioFallbacks: mediaState.sceneLocalAudioFallbacks,
        characterBible: draft.step1?.characterBible,
        rule: activeMediaRule,
        storyTitle: draft.step1?.storyTitle,
        audioCtx: sharedAudioCtx,
        onDiagnostic: (diag) => {
          setMediaState((prev) => ({
            ...prev,
            renderedVideo: {
              ...prev.renderedVideo,
              voiceDiagnostics: diag,
            },
          }));
        },
        onProgress: (pct) => {
          setMediaState((prev) => ({
            ...prev,
            renderedVideo: {
              ...prev.renderedVideo,
              progressPct: pct,
            },
          }));
        },
      });

      setMediaState((prev) => {
        if (prev.renderedVideo.objectUrl) {
          URL.revokeObjectURL(prev.renderedVideo.objectUrl);
        }
        return {
          ...prev,
          renderedVideo: {
            status: 'done',
            objectUrl: result.objectUrl,
            mimeType: result.mimeType,
            fileExtension: result.fileExtension,
            hasAudioTrack: result.hasAudioTrack,
            audioWarning: result.audioWarning,
            voiceDiagnostics: result.voiceDiagnostics,
            progressPct: 100,
          },
        };
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Video rendering failed.';
      setMediaState((prev) => ({
        ...prev,
        renderedVideo: {
          ...prev.renderedVideo,
          status: 'error',
          error: msg,
        },
      }));
    }
  }

  async function handleRenderComicSheet() {
    const panels = draft.step4?.panels || [];
    if (panels.length === 0) return;

    setMediaState((prev) => ({
      ...prev,
      renderedComicSheet: {
        ...prev.renderedComicSheet,
        status: 'generating',
        error: undefined,
      },
    }));

    try {
      const objectUrl = await renderComicSheetBlobUrl({
        panels,
        rule: activeMediaRule,
        characterBible: draft.step1?.characterBible,
      });

      setMediaState((prev) => {
        if (prev.renderedComicSheet.objectUrl) {
          URL.revokeObjectURL(prev.renderedComicSheet.objectUrl);
        }
        return {
          ...prev,
          renderedComicSheet: {
            status: 'done',
            objectUrl,
          },
        };
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Comic export failed.';
      setMediaState((prev) => ({
        ...prev,
        renderedComicSheet: {
          ...prev.renderedComicSheet,
          status: 'error',
          error: msg,
        },
      }));
    }
  }

  function handleOpenRawJsonFallback() {
    setOutputTab(allScenes.length > 0 ? 2 : 1);
    stepOutputsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const stepConfigs: Array<{
    step: RunnerStepNumber;
    title: string;
    subtitle: string;
    done: boolean;
    disabled: boolean;
  }> = [
    {
      step: 1,
      title: 'Step 1 · Bibles & Outline',
      subtitle: 'Dynamic Cast, Voice & 16 scenes',
      done: Boolean(draft.step1),
      disabled: runningStep !== null || !draft.topic.trim(),
    },
    {
      step: 2,
      title: 'Step 2 · Scenes 1–8',
      subtitle: 'Action, audio cues & narration',
      done: Boolean(draft.step2),
      disabled: runningStep !== null || !draft.step1,
    },
    {
      step: 3,
      title: 'Step 3 · Scenes 9–16',
      subtitle: 'Arc climax & payoff scenes',
      done: Boolean(draft.step3),
      disabled: runningStep !== null || !draft.step2,
    },
    {
      step: 4,
      title: 'Step 4 · Comic & Caption',
      subtitle: '6-panel 4:5 prompt & 30–40w copy',
      done: Boolean(draft.step4),
      disabled: runningStep !== null || !draft.step3,
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <WorkspaceHeader
        user={user}
        hasApiKey={Boolean(apiKey)}
        activeTab={workspaceTab}
        onSelectTab={setWorkspaceTab}
        onOpenApiKeyModal={() => setShowApiKeyModal(true)}
        onSwitchAccount={handleSwitchAccount}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {rateLimitAlert && (
          <div
            role="alert"
            className="mb-6 bg-amber-500/10 border border-amber-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-amber-200">
                  Gemini Quota / Rate Limit Reached (HTTP 429)
                </p>
                <p className="text-xs text-amber-100/80 leading-relaxed">{rateLimitAlert}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Google Account</span>
            </button>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="mb-6 bg-red-500/10 border border-red-500/40 rounded-xl px-4 py-3 text-xs text-red-200 flex flex-wrap items-center justify-between gap-3"
          >
            <span className="flex-1 min-w-[240px]">{errorBanner}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowApiKeyModal(true)}
                className="px-2.5 py-1 rounded-md bg-red-500/20 hover:bg-red-500/30 text-red-100 font-medium cursor-pointer whitespace-nowrap"
              >
                Update API Key
              </button>
              <button
                type="button"
                onClick={handleOpenRawJsonFallback}
                className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer whitespace-nowrap"
              >
                Raw JSON Export
              </button>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="text-red-300 hover:text-white cursor-pointer px-1"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {workspaceTab === 'presets' ? (
          <PagePresetManager
            profiles={profiles}
            selectedProfileId={activeProfile.id}
            onSelectProfile={(id) => {
              handleSelectProfile(id);
              setWorkspaceTab('builder');
            }}
            onSaveProfile={handleSaveProfile}
            onDeleteProfile={handleDeleteProfile}
          />
        ) : (
          <div className="space-y-6">
            {/* Story Brief & Page Profile Bar */}
            <section className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
                <div>
                  <h1 className="font-display text-lg font-bold text-white">
                    Story Brief &amp; Active Page
                  </h1>
                  <p className="text-xs text-slate-400">
                    Draft auto-saves globally so switching Google accounts keeps all progress.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleResetDraft}
                  disabled={runningStep !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>New Draft</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="page-profile-select"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Page Profile Preset
                  </label>
                  <select
                    id="page-profile-select"
                    value={activeProfile.id}
                    onChange={(e) => handleSelectProfile(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.watermarkOpacity}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="story-genre-input"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Genre / Narrative Angle
                  </label>
                  <input
                    id="story-genre-input"
                    type="text"
                    value={draft.genre}
                    onChange={(e) => setDraft((prev) => ({ ...prev, genre: e.target.value }))}
                    placeholder="Mystery & Everyday Twist"
                    className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="gemini-model-select"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Gemini Model
                  </label>
                  <select
                    id="gemini-model-select"
                    value={draft.selectedModel}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        selectedModel: e.target.value as GeminiModelId,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-700 rounded-lg text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="gemini-helium">Gemini Flash (gemini-helium)</option>
                    <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                    <option value="gemini-4-neon">Gemini Pro (gemini-4-neon)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="story-topic-input"
                  className="block text-xs font-medium text-slate-300"
                >
                  Story Concept or Premise
                </label>
                <textarea
                  id="story-topic-input"
                  rows={3}
                  value={draft.topic}
                  onChange={(e) => setDraft((prev) => ({ ...prev, topic: e.target.value }))}
                  placeholder="Example: A quiet convenience store clerk notices the exact same customer buying one single matchstick every midnight at 11:59 PM—until the night the clock stops."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0F17] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-1">
                <span>
                  Style: <strong className="text-slate-200">{activeMediaRule.styleName}</strong>
                </span>
                <span>
                  Watermark:{' '}
                  <strong className="font-mono text-slate-200">
                    {activeMediaRule.watermark.text}
                  </strong>{' '}
                  ({Math.round(activeMediaRule.watermark.opacity * 100)}%)
                </span>
              </div>
            </section>

            {/* 4-Step Gemini Task Runner */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {stepConfigs.map((cfg) => {
                const isRunning = runningStep === cfg.step;
                return (
                  <div
                    key={cfg.step}
                    className={`bg-[#111827] border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                      cfg.done ? 'border-emerald-500/40' : 'border-slate-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{cfg.title}</span>
                        {cfg.done && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">{cfg.subtitle}</p>
                    </div>

                    <button
                      type="button"
                      disabled={cfg.disabled}
                      onClick={() => executeStep(cfg.step)}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                        cfg.done
                          ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'bg-blue-600 text-white hover:bg-blue-500'
                      }`}
                    >
                      {isRunning ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Running&hellip;</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>
                            {cfg.done ? `Re-run Step ${cfg.step}` : `Run Step ${cfg.step}`}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </section>

            {/* Preset-Scoped Video Compilation Queue & Render */}
            <MediaRenderStudio
              profile={activeProfile}
              mediaRule={activeMediaRule}
              draft={draft}
              mediaState={mediaState}
              onGenerateSceneAudio={handleGenerateSceneAudio}
              onGenerateBatchTts={handleGenerateBatchTts}
              onCancelBatchTts={cancelBatchTts}
              activeTtsBatch={activeTtsBatch}
              onUploadBatchAudio={handleUploadBatchAudio}
              onClearBatchAudio={handleClearBatchAudio}
              onRenderVideo={handleRenderVideo}
              onRenderComicSheet={handleRenderComicSheet}
              onOpenRawJsonFallback={handleOpenRawJsonFallback}
            />

            {/* Step Output Inspector & Raw JSON Fallback */}
            <div ref={stepOutputsRef}>
              <StepOutputs
                draft={draft}
                activeTab={outputTab}
                onSelectTab={setOutputTab}
              />
            </div>
          </div>
        )}
      </main>

      {showApiKeyModal && (
        <ApiKeyModal
          user={user}
          currentKey={apiKey}
          isMandatory={!apiKey}
          onSave={handleSaveApiKey}
          onClose={() => setShowApiKeyModal(false)}
          onSwitchAccount={handleSwitchAccount}
        />
      )}
    </div>
  );
}
