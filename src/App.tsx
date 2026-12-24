import { useEffect, useState } from 'react';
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
import { PagePresetManager } from './components/PagePresetManager';
import { PreviewStage } from './components/PreviewStage';
import { StepOutputs } from './components/StepOutputs';
import { WorkspaceHeader, type WorkspaceTab } from './components/WorkspaceHeader';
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
import type {
  GeminiModelId,
  PageProfile,
  RunnerStepNumber,
  StoryDraft,
} from './types/studio';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [apiKey, setApiKey] = useState('');
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);

  const [profiles, setProfiles] = useState<PageProfile[]>(() => loadPageProfiles());
  const [draft, setDraft] = useState<StoryDraft>(() => loadDraft());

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
    setOutputTab(1);
    setActiveSceneIndex(0);
    setRateLimitAlert(null);
    setErrorBanner(null);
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
      if (error instanceof GeminiRateLimitError) {
        setRateLimitAlert(
          `${error.message} — Completed steps are preserved in your draft. Switch Google Accounts to continue with another saved Gemini API key.`
        );
      } else if (error instanceof GeminiAuthError) {
        setErrorBanner(error.message);
        setShowApiKeyModal(true);
      } else {
        setErrorBanner(
          error instanceof Error ? error.message : 'Failed to execute Gemini step.'
        );
      }
    } finally {
      setRunningStep(null);
    }
  }

  function handlePreviewScene(sceneNumber: number) {
    const idx = allScenes.findIndex((s) => s.sceneNumber === sceneNumber);
    if (idx >= 0) {
      setActiveSceneIndex(idx);
    }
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
            className="mb-6 bg-red-500/10 border border-red-500/40 rounded-xl px-4 py-3 text-xs text-red-200 flex items-center justify-between gap-4"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-red-300 hover:text-white cursor-pointer shrink-0"
            >
              Dismiss
            </button>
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
                    Style: <strong className="text-slate-200">{activeProfile.visualStyle}</strong>
                  </span>
                  <span>
                    Watermark:{' '}
                    <strong className="font-mono text-slate-200">
                      {activeProfile.watermarkText}
                    </strong>{' '}
                    ({activeProfile.watermarkOpacity}%)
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
                            <span>{cfg.done ? `Re-run Step ${cfg.step}` : `Run Step ${cfg.step}`}</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </section>

              {/* Step Output Inspector */}
              <StepOutputs
                draft={draft}
                activeTab={outputTab}
                onSelectTab={setOutputTab}
                onPreviewScene={handlePreviewScene}
              />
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
