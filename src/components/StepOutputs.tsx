import { useState } from 'react';
import { Code2, FileText, Play } from 'lucide-react';
import type { RunnerStepNumber, SceneBreakdown, StoryDraft } from '../types/studio';
import { CopyButton } from './CopyButton';

interface StepOutputsProps {
  draft: StoryDraft;
  activeTab: RunnerStepNumber;
  onSelectTab: (step: RunnerStepNumber) => void;
  onPreviewScene: (sceneNumber: number) => void;
}

export function StepOutputs({
  draft,
  activeTab,
  onSelectTab,
  onPreviewScene,
}: StepOutputsProps) {
  const [showRawJson, setShowRawJson] = useState(false);

  const allScenes: SceneBreakdown[] = [...(draft.step2 || []), ...(draft.step3 || [])];

  const captionWords = draft.step4?.socialCaption
    ? draft.step4.socialCaption.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800/90">
        <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg overflow-x-auto">
          {(
            [
              { step: 1, label: 'Step 1: Bibles & Outline', ready: Boolean(draft.step1) },
              { step: 2, label: 'Step 2: Scenes 1–8', ready: Boolean(draft.step2) },
              { step: 3, label: 'Step 3: Scenes 9–16', ready: Boolean(draft.step3) },
              { step: 4, label: 'Step 4: Comic & Social', ready: Boolean(draft.step4) },
            ] as const
          ).map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => onSelectTab(item.step)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === item.step
                  ? 'bg-blue-600 text-white'
                  : item.ready
                  ? 'text-slate-200 hover:bg-slate-800'
                  : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowRawJson((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700/80 bg-slate-800/70 text-slate-200 hover:bg-slate-700/80 cursor-pointer whitespace-nowrap shrink-0"
        >
          {showRawJson ? <FileText className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
          <span>{showRawJson ? 'Structured View' : 'Raw JSON'}</span>
        </button>
      </div>

      <div className="p-5">
        {activeTab === 1 && (
          <Step1View step1={draft.step1} showRawJson={showRawJson} />
        )}
        {activeTab === 2 && (
          <ScenesListView
            title="Scenes 1–8 JSON Breakdown"
            scenes={draft.step2}
            emptyMessage="Run Step 2 after Step 1 completes to generate Scenes 1–8."
            showRawJson={showRawJson}
            onPreviewScene={onPreviewScene}
          />
        )}
        {activeTab === 3 && (
          <ScenesListView
            title="Scenes 9–16 JSON Breakdown"
            scenes={draft.step3}
            emptyMessage="Run Step 3 after Step 2 completes to generate Scenes 9–16."
            showRawJson={showRawJson}
            onPreviewScene={onPreviewScene}
            fullExportPayload={allScenes.length > 0 ? allScenes : undefined}
          />
        )}
        {activeTab === 4 && (
          <Step4View
            step4={draft.step4}
            captionWords={captionWords}
            showRawJson={showRawJson}
          />
        )}
      </div>
    </section>
  );
}

function Step1View({
  step1,
  showRawJson,
}: {
  step1: StoryDraft['step1'];
  showRawJson: boolean;
}) {
  if (!step1) {
    return (
      <div className="py-10 text-center space-y-2">
        <p className="text-sm font-medium text-slate-300">No foundation generated yet</p>
        <p className="text-xs text-slate-400">
          Enter a story topic above and click Run Step 1 to lock your characters, narrator voice,
          and 16-scene outline.
        </p>
      </div>
    );
  }

  if (showRawJson) {
    const jsonText = JSON.stringify(step1, null, 2);
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-slate-400">Step 1 JSON</span>
          <CopyButton text={jsonText} label="Copy Step 1 JSON" />
        </div>
        <pre className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto max-h-[540px]">
          {jsonText}
        </pre>
      </div>
    );
  }

  const fullCharacterBibleText = step1.characterBible
    .map((c) => `${c.name} (${c.role}): ${c.lockedPromptBlock}`)
    .join('\n\n');

  const fullOutlineText = step1.sceneOutline
    .map((s) => `Scene ${s.sceneNumber} (${s.durationSeconds}s) — ${s.beatTitle}: ${s.summary}`)
    .join('\n');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-white">{step1.storyTitle}</h3>
          <p className="text-xs text-slate-400 tabular-nums mt-0.5">
            {step1.characterBible.length} locked characters &middot; {step1.sceneOutline.length}{' '}
            scenes &middot; {step1.totalDurationSeconds}s total runtime
          </p>
        </div>
        <CopyButton text={JSON.stringify(step1, null, 2)} label="Copy All Step 1 JSON" />
      </div>

      {/* Locked Character Bible */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Locked Character Bible
          </h4>
          <CopyButton text={fullCharacterBibleText} label="Copy Characters" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {step1.characterBible.map((char) => (
            <div
              key={char.id}
              className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-white">{char.name}</p>
                  <p className="text-xs text-blue-400">{char.role}</p>
                </div>
                <CopyButton text={char.lockedPromptBlock} label="Copy Prompt" />
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{char.visualDescription}</p>
              <p className="text-xs text-slate-400">
                Outfit: {char.outfit} &middot; Palette: {char.colorPalette}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Locked Voice Bible */}
      <div className="space-y-2.5 border-t border-slate-800/80 pt-5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Locked Voice Bible
          </h4>
          <CopyButton text={step1.voiceBible.lockedVoiceBlock} label="Copy Voice Bible" />
        </div>
        <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-1.5 text-xs">
          <p className="text-sm font-semibold text-white">{step1.voiceBible.personaName}</p>
          <p className="text-slate-300">
            Pace: {step1.voiceBible.pace} &middot; Tone: {step1.voiceBible.tone} &middot; Pitch:{' '}
            {step1.voiceBible.pitch}
          </p>
          <p className="text-slate-400">{step1.voiceBible.deliveryRules}</p>
        </div>
      </div>

      {/* Scene Outline */}
      <div className="space-y-3 border-t border-slate-800/80 pt-5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Scene Outline ({step1.sceneOutline.length} Scenes)
          </h4>
          <CopyButton text={fullOutlineText} label="Copy Outline" />
        </div>
        <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-[#0B0F17]">
          {step1.sceneOutline.map((item) => (
            <div
              key={item.sceneNumber}
              className="px-4 py-2.5 flex items-start justify-between gap-4 text-xs"
            >
              <div className="flex items-start gap-3">
                <span className="font-mono text-blue-400 tabular-nums shrink-0 w-10">
                  S{String(item.sceneNumber).padStart(2, '0')}
                </span>
                <div>
                  <p className="font-medium text-white">{item.beatTitle}</p>
                  <p className="text-slate-400 mt-0.5">{item.summary}</p>
                </div>
              </div>
              <span className="font-mono text-slate-400 tabular-nums shrink-0">
                {item.durationSeconds}s
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ScenesListView({
  title,
  scenes,
  emptyMessage,
  showRawJson,
  onPreviewScene,
  fullExportPayload,
}: {
  title: string;
  scenes: SceneBreakdown[] | null;
  emptyMessage: string;
  showRawJson: boolean;
  onPreviewScene: (sceneNumber: number) => void;
  fullExportPayload?: SceneBreakdown[];
}) {
  if (!scenes || scenes.length === 0) {
    return (
      <div className="py-10 text-center space-y-2">
        <p className="text-sm font-medium text-slate-300">{title}</p>
        <p className="text-xs text-slate-400">{emptyMessage}</p>
      </div>
    );
  }

  const jsonText = JSON.stringify(scenes, null, 2);

  if (showRawJson) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono text-slate-400">{title}</span>
          <div className="flex items-center gap-2">
            {fullExportPayload && (
              <CopyButton
                text={JSON.stringify(fullExportPayload, null, 2)}
                label="Copy All 16 Scenes JSON"
              />
            )}
            <CopyButton text={jsonText} label="Copy Batch JSON" />
          </div>
        </div>
        <pre className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto max-h-[540px]">
          {jsonText}
        </pre>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <h3 className="font-display text-sm font-semibold text-white">{title}</h3>
        <div className="flex items-center gap-2">
          {fullExportPayload && (
            <CopyButton
              text={JSON.stringify(fullExportPayload, null, 2)}
              label="Copy All 16 Scenes JSON"
            />
          )}
          <CopyButton text={jsonText} label="Copy Batch JSON" />
        </div>
      </div>

      <div className="space-y-3">
        {scenes.map((scene) => (
          <div
            key={scene.sceneNumber}
            className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="font-mono font-semibold text-blue-400 tabular-nums">
                  Scene {scene.sceneNumber}
                </span>
                <span className="text-slate-600">&middot;</span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {scene.durationSeconds}s
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPreviewScene(scene.sceneNumber)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-300 bg-blue-500/10 border border-blue-500/30 rounded-md hover:bg-blue-500/20 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Play className="w-3 h-3" />
                  <span>Preview</span>
                </button>
                <CopyButton text={JSON.stringify(scene, null, 2)} label="Copy Scene JSON" />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-400 font-medium">Visual Action: </span>
                <span className="text-slate-200">{scene.visualAction}</span>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Narration: </span>
                <span className="text-white font-medium">&ldquo;{scene.narration}&rdquo;</span>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Synced Subtitles: </span>
                <span className="text-amber-300">{scene.subtitles}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px] text-slate-400 border-t border-slate-800/70">
                <div>Camera: {scene.cameraMotion}</div>
                <div>Parallax: {scene.parallaxCue}</div>
                <div>BGM: {scene.bgmCue}</div>
                <div>SFX: {scene.sfxCue}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Step4View({
  step4,
  captionWords,
  showRawJson,
}: {
  step4: StoryDraft['step4'];
  captionWords: number;
  showRawJson: boolean;
}) {
  if (!step4) {
    return (
      <div className="py-10 text-center space-y-2">
        <p className="text-sm font-medium text-slate-300">No comic prompt or social copy yet</p>
        <p className="text-xs text-slate-400">
          Run Step 4 after completing Scenes 9–16 to build the 6-Panel 4:5 Comic Prompt and
          30–40 word English caption.
        </p>
      </div>
    );
  }

  if (showRawJson) {
    const jsonText = JSON.stringify(step4, null, 2);
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-slate-400">Step 4 JSON</span>
          <CopyButton text={jsonText} label="Copy Step 4 JSON" />
        </div>
        <pre className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono text-slate-200 overflow-x-auto max-h-[540px]">
          {jsonText}
        </pre>
      </div>
    );
  }

  const fullCaptionAndTags = `${step4.socialCaption}\n\n${step4.hashtags.join(' ')}`;

  return (
    <div className="space-y-6">
      {/* 6-Panel Comic Prompt */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              6-Panel Comic Prompt (4:5 Ratio)
            </h3>
            <p className="text-xs text-slate-400">
              Includes Page Profile style and static diagonal watermark spec.
            </p>
          </div>
          <CopyButton text={step4.comicPrompt} label="Copy Comic Prompt" />
        </div>
        <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">
          {step4.comicPrompt}
        </div>
      </div>

      {/* Individual Panels */}
      <div className="space-y-2.5 border-t border-slate-800/80 pt-5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          6-Panel Breakdown
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {step4.panels.map((panel) => (
            <div
              key={panel.panelNumber}
              className="p-3.5 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-blue-400 tabular-nums">
                  Panel {panel.panelNumber}
                </span>
                <CopyButton
                  text={`${panel.visualPrompt}\nCaption/Dialogue: ${panel.captionOrDialogue}`}
                  label="Copy"
                />
              </div>
              <p className="text-slate-300 leading-relaxed">{panel.visualPrompt}</p>
              <p className="text-amber-300 font-medium">
                &ldquo;{panel.captionOrDialogue}&rdquo;
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Social Media Caption */}
      <div className="space-y-2.5 border-t border-slate-800/80 pt-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Social Media Caption &amp; Hashtags
            </h3>
            <p className="text-xs text-slate-400 tabular-nums">
              {captionWords} words (target 30–40) &middot; {step4.hashtags.length} hashtags
            </p>
          </div>
          <CopyButton text={fullCaptionAndTags} label="Copy Caption + Hashtags" />
        </div>
        <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-3 text-sm text-slate-200 leading-relaxed">
          <p>{step4.socialCaption}</p>
          <p className="text-xs font-mono text-blue-400">{step4.hashtags.join(' ')}</p>
        </div>
      </div>
    </div>
  );
}
