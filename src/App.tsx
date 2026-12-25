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
import { PreviewStage } from './components/PreviewStage';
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
import { generatePresetImageBlobUrl, generateSceneTtsBlobUrl } from './services/mediaClient';
import { renderComicSheetBlobUrl, renderStoryVideoBlobUrl } from './services/videoRenderer';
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
    sceneImages: {},
    sceneAudios: {},
    comicPanels: {},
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

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [apiKey, setApiKey] = useState('');
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);

  const [profiles, setProfiles] = useState<PageProfile[]>(() => loadPageProfiles());
  const [draft, setDraft] = useState<StoryDraft>(() => loadDraft());

  // Media assets (Blob object URLs) live ONLY in memory state, never in localStorage
  const [mediaState, setMediaState] = useState<PresetMediaState>(() => createInitialMediaState());
  const stepOutputsRef = useRef<HTMLDivElement | null>(null);

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('builder');
  const [outputTab, setOutputTab] = useState<RunnerStepNumber>(1);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);

  const [runningStep, setRunningStep] = useState<RunnerStepNumber | null>(null);
  const [rateLimitAlert, setRateLimitAlert] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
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
    saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    savePageProfiles(profiles);
  }, [profiles]);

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

  const activeProfile =
    profiles.find((p) => p.id === draft.selectedProfileId) || profiles[0];
  const activeMediaRule = getPresetMediaRule(activeProfile);
  const allScenes = [...(draft.step2 || []), ...(draft.step3 || [])];

  function handleSaveApiKey(nextKey: string) {
    if (!user) return;
    setUserApiKey(user.uid, nextKey);
    setApiKey(nextKey);
    setShowApiKeyModal(false);
    setErrorBanner(null);
  }

  async function handleSwitchAccount() {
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
        setDraft((d) => ({ ...d, selectedProfileId: filtered[0].id }));
      }
      return filtered;
    });
  }

  function handleResetDraft() {
    setDraft((prev) => ({
      ...createEmptyDraft(prev.selectedProfileId),
      selectedModel: prev.selectedModel,
    }));
    setMediaState(createInitialMediaState());
    setOutputTab(1);
    setActiveSceneIndex(0);
    setRateLimitAlert(null);
    setErrorBanner(null);
  }

  const BATCH_THROTTLE_MS = 1200;

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function handleMediaError(error: unknown, fallbackMessage: string): {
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
        setMediaState(createInitialMediaState());
        setOutputTab(1);
        setActiveSceneIndex(0);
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
        setActiveSceneIndex(0);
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

  async function handleGenerateSceneImage(
    scene: SceneBreakdown
  ): Promise<{ ok: boolean; fatalBatchError: boolean }> {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return { ok: false, fatalBatchError: true };
    }

    setMediaState((prev) => ({
      ...prev,
      sceneImages: {
        ...prev.sceneImages,
        [scene.sceneNumber]: {
          status: 'generating',
          objectUrl: prev.sceneImages[scene.sceneNumber]?.objectUrl || null,
        },
      },
    }));

    const fullPrompt = `${activeMediaRule.promptStyleDirective}
Scene Action: ${scene.visualAction}
Character Consistency: ${scene.characterBibleRef}
Framing: 9:16 vertical composition, clean negative space at bottom for lower-third captions, no embedded text or watermarks.`;

    try {
      const objectUrl = await generatePresetImageBlobUrl({
        apiKey,
        prompt: fullPrompt,
        aspectRatio: activeMediaRule.videoAspectRatio,
        model: activeMediaRule.imageModel,
      });

      setMediaState((prev) => {
        const previousUrl = prev.sceneImages[scene.sceneNumber]?.objectUrl;
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        return {
          ...prev,
          sceneImages: {
            ...prev.sceneImages,
            [scene.sceneNumber]: { status: 'done', objectUrl },
          },
        };
      });
      return { ok: true, fatalBatchError: false };
    } catch (error) {
      const { message, fatalBatchError } = handleMediaError(
        error,
        `Scene ${scene.sceneNumber} image failed.`
      );
      setMediaState((prev) => ({
        ...prev,
        sceneImages: {
          ...prev.sceneImages,
          [scene.sceneNumber]: {
            status: 'error',
            objectUrl: prev.sceneImages[scene.sceneNumber]?.objectUrl || null,
            error: message,
          },
        },
      }));
      return { ok: false, fatalBatchError };
    }
  }

  async function handleGenerateAllSceneImages() {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return;
    }
    const missingScenes = allScenes.filter(
      (s) => mediaState.sceneImages[s.sceneNumber]?.status !== 'done'
    );
    if (missingScenes.length === 0) return;

    setMediaState((prev) => {
      const next = { ...prev.sceneImages };
      for (const s of missingScenes) {
        next[s.sceneNumber] = {
          status: 'queued',
          objectUrl: next[s.sceneNumber]?.objectUrl || null,
        };
      }
      return { ...prev, sceneImages: next };
    });

    for (let i = 0; i < missingScenes.length; i++) {
      const scene = missingScenes[i];
      const result = await handleGenerateSceneImage(scene);
      if (result.fatalBatchError) {
        const remaining = missingScenes.slice(i + 1);
        if (remaining.length > 0) {
          setMediaState((prev) => {
            const next = { ...prev.sceneImages };
            for (const rem of remaining) {
              if (next[rem.sceneNumber]?.status === 'queued') {
                next[rem.sceneNumber] = {
                  status: 'idle',
                  objectUrl: next[rem.sceneNumber]?.objectUrl || null,
                };
              }
            }
            return { ...prev, sceneImages: next };
          });
        }
        break;
      }
      if (i < missingScenes.length - 1) {
        await sleep(BATCH_THROTTLE_MS);
      }
    }
  }

  async function handleGenerateSceneAudio(
    scene: SceneBreakdown
  ): Promise<{ ok: boolean; fatalBatchError: boolean }> {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return { ok: false, fatalBatchError: true };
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
      });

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

  async function handleGenerateAllSceneAudios() {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return;
    }
    const missing = allScenes.filter(
      (s) => mediaState.sceneAudios[s.sceneNumber]?.status !== 'done'
    );
    if (missing.length === 0) return;

    setMediaState((prev) => {
      const next = { ...prev.sceneAudios };
      for (const s of missing) {
        next[s.sceneNumber] = {
          status: 'queued',
          objectUrl: next[s.sceneNumber]?.objectUrl || null,
        };
      }
      return { ...prev, sceneAudios: next };
    });

    for (let i = 0; i < missing.length; i++) {
      const scene = missing[i];
      const result = await handleGenerateSceneAudio(scene);
      if (result.fatalBatchError) {
        const remaining = missing.slice(i + 1);
        if (remaining.length > 0) {
          setMediaState((prev) => {
            const next = { ...prev.sceneAudios };
            for (const rem of remaining) {
              if (next[rem.sceneNumber]?.status === 'queued') {
                next[rem.sceneNumber] = {
                  status: 'idle',
                  objectUrl: next[rem.sceneNumber]?.objectUrl || null,
                };
              }
            }
            return { ...prev, sceneAudios: next };
          });
        }
        break;
      }
      if (i < missing.length - 1) {
        await sleep(BATCH_THROTTLE_MS);
      }
    }
  }

  async function handleGenerateComicPanel(
    panelNumber: number
  ): Promise<{ ok: boolean; fatalBatchError: boolean }> {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return { ok: false, fatalBatchError: true };
    }
    const panel = draft.step4?.panels.find((p) => p.panelNumber === panelNumber);
    if (!panel) return { ok: false, fatalBatchError: false };

    setMediaState((prev) => ({
      ...prev,
      comicPanels: {
        ...prev.comicPanels,
        [panelNumber]: {
          status: 'generating',
          objectUrl: prev.comicPanels[panelNumber]?.objectUrl || null,
        },
      },
    }));

    const characterRef =
      draft.step1?.characterBible.map((c) => `${c.name}: ${c.lockedPromptBlock}`).join(' | ') ||
      '';

    const fullPrompt = `${activeMediaRule.promptStyleDirective}
Comic Panel ${panel.panelNumber} (4:5 vertical framing): ${panel.visualPrompt}
Character Consistency: ${characterRef}
Clean comic artwork without embedded speech bubbles or watermarks.`;

    try {
      const objectUrl = await generatePresetImageBlobUrl({
        apiKey,
        prompt: fullPrompt,
        aspectRatio: activeMediaRule.comicAspectRatio,
        model: activeMediaRule.imageModel,
      });

      setMediaState((prev) => {
        const previousUrl = prev.comicPanels[panelNumber]?.objectUrl;
        if (previousUrl) URL.revokeObjectURL(previousUrl);
        return {
          ...prev,
          comicPanels: {
            ...prev.comicPanels,
            [panelNumber]: { status: 'done', objectUrl },
          },
        };
      });
      return { ok: true, fatalBatchError: false };
    } catch (error) {
      const { message, fatalBatchError } = handleMediaError(
        error,
        `Panel ${panelNumber} generation failed.`
      );
      setMediaState((prev) => ({
        ...prev,
        comicPanels: {
          ...prev.comicPanels,
          [panelNumber]: {
            status: 'error',
            objectUrl: prev.comicPanels[panelNumber]?.objectUrl || null,
            error: message,
          },
        },
      }));
      return { ok: false, fatalBatchError };
    }
  }

  async function handleGenerateAllComicPanels() {
    if (!apiKey.trim()) {
      setShowApiKeyModal(true);
      return;
    }
    const panels = draft.step4?.panels || [];
    const missing = panels.filter(
      (p) => mediaState.comicPanels[p.panelNumber]?.status !== 'done'
    );
    if (missing.length === 0) return;

    setMediaState((prev) => {
      const next = { ...prev.comicPanels };
      for (const p of missing) {
        next[p.panelNumber] = {
          status: 'queued',
          objectUrl: next[p.panelNumber]?.objectUrl || null,
        };
      }
      return { ...prev, comicPanels: next };
    });

    for (let i = 0; i < missing.length; i++) {
      const panel = missing[i];
      const result = await handleGenerateComicPanel(panel.panelNumber);
      if (result.fatalBatchError) {
        const remaining = missing.slice(i + 1);
        if (remaining.length > 0) {
          setMediaState((prev) => {
            const next = { ...prev.comicPanels };
            for (const rem of remaining) {
              if (next[rem.panelNumber]?.status === 'queued') {
                next[rem.panelNumber] = {
                  status: 'idle',
                  objectUrl: next[rem.panelNumber]?.objectUrl || null,
                };
              }
            }
            return { ...prev, comicPanels: next };
          });
        }
        break;
      }
      if (i < missing.length - 1) {
        await sleep(BATCH_THROTTLE_MS);
      }
    }
  }

  async function handleRenderVideo() {
    setMediaState((prev) => ({
      ...prev,
      renderedVideo: {
        ...prev.renderedVideo,
        status: 'generating',
        progressPct: 1,
        error: undefined,
      },
    }));

    try {
      const result = await renderStoryVideoBlobUrl({
        scenes: allScenes,
        sceneImages: mediaState.sceneImages,
        sceneAudios: mediaState.sceneAudios,
        rule: activeMediaRule,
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
        comicPanels: mediaState.comicPanels,
        rule: activeMediaRule,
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

  function handlePreviewScene(sceneNumber: number) {
    const idx = allScenes.findIndex((s) => s.sceneNumber === sceneNumber);
    if (idx >= 0) {
      setActiveSceneIndex(idx);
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
      subtitle: 'Characters (1–3), Voice & 16 scenes',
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

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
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
              setDraft((prev) => ({ ...prev, selectedProfileId: id }));
              setWorkspaceTab('builder');
            }}
            onSaveProfile={handleSaveProfile}
            onDeleteProfile={handleDeleteProfile}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Workspace Column */}
            <div className="lg:col-span-8 space-y-6">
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
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, selectedProfileId: e.target.value }))
                      }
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
                    Style:{' '}
                    <strong className="text-slate-200">{activeMediaRule.styleName}</strong>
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
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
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

              {/* Preset-Scoped Media & Render Section */}
              <MediaRenderStudio
                profile={activeProfile}
                mediaRule={activeMediaRule}
                draft={draft}
                mediaState={mediaState}
                onGenerateSceneImage={handleGenerateSceneImage}
                onGenerateAllSceneImages={handleGenerateAllSceneImages}
                onGenerateSceneAudio={handleGenerateSceneAudio}
                onGenerateAllSceneAudios={handleGenerateAllSceneAudios}
                onGenerateComicPanel={handleGenerateComicPanel}
                onGenerateAllComicPanels={handleGenerateAllComicPanels}
                onRenderVideo={handleRenderVideo}
                onRenderComicSheet={handleRenderComicSheet}
                onPreviewScene={handlePreviewScene}
                onOpenRawJsonFallback={handleOpenRawJsonFallback}
              />

              {/* Step Output Inspector & Raw JSON Fallback */}
              <div ref={stepOutputsRef}>
                <StepOutputs
                  draft={draft}
                  activeTab={outputTab}
                  onSelectTab={setOutputTab}
                  onPreviewScene={handlePreviewScene}
                />
              </div>
            </div>

            {/* Right Sticky 9:16 / 4:5 Preview Column */}
            <div className="lg:col-span-4 lg:sticky lg:top-22">
              <PreviewStage
                profile={activeProfile}
                storyTitle={draft.step1?.storyTitle}
                scenes={allScenes}
                activeSceneIndex={activeSceneIndex}
                onSelectSceneIndex={setActiveSceneIndex}
                panels={draft.step4?.panels || []}
                sceneImages={mediaState.sceneImages}
                comicPanels={mediaState.comicPanels}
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
