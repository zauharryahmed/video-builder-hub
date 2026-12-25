import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  Film,
  LayoutGrid,
  Loader2,
  Mic,
  RefreshCw,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { PresetMediaRule } from '../config/presetMediaRules';
import {
  isWebSpeechSupported,
  speakSceneWithWebSpeech,
  stopWebSpeech,
} from '../services/localVoiceFallback';
import type {
  MediaJobStatus,
  PageProfile,
  PresetMediaState,
  SceneBreakdown,
  StoryDraft,
} from '../types/studio';

interface ActiveTtsBatchInfo {
  batchIndex: number;
  completed: number;
  total: number;
  failed: number;
  currentSceneNumber: number | null;
}

interface MediaRenderStudioProps {
  profile: PageProfile;
  mediaRule: PresetMediaRule;
  draft: StoryDraft;
  mediaState: PresetMediaState;
  onGenerateSceneAudio: (scene: SceneBreakdown) => Promise<unknown>;
  onGenerateBatchTts: (
    batchIndex: number,
    batchScenes: SceneBreakdown[],
    options?: { forceRegenerate?: boolean; retryFailedOnly?: boolean }
  ) => Promise<void>;
  onCancelBatchTts: () => void;
  activeTtsBatch: ActiveTtsBatchInfo | null;
  onUploadBatchAudio: (
    batchIndex: number,
    batchScenes: SceneBreakdown[],
    files: File[]
  ) => Promise<void>;
  onClearBatchAudio: (batchIndex: number) => void;
  onRenderVideo: () => Promise<unknown>;
  onRenderComicSheet: () => Promise<unknown>;
  onOpenRawJsonFallback: () => void;
}

function AudioSourceBadge({
  ttsStatus,
  hasUploadedAudio,
  hasLocalTrack,
}: {
  ttsStatus: MediaJobStatus;
  hasUploadedAudio: boolean;
  hasLocalTrack: boolean;
}) {
  if (ttsStatus === 'generating') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-300">
        <Loader2 className="w-3 h-3 animate-spin" />
        <span>Gemini TTS...</span>
      </span>
    );
  }
  if (ttsStatus === 'queued') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-sky-300">
        <span>TTS Queued</span>
      </span>
    );
  }
  if (ttsStatus === 'done') {
    return <span className="text-[11px] font-mono text-emerald-300">Gemini TTS Active</span>;
  }
  if (hasUploadedAudio) {
    return <span className="text-[11px] font-mono text-emerald-300">Uploaded Audio</span>;
  }
  if (ttsStatus === 'error') {
    return (
      <span className="text-[11px] font-mono text-amber-300">
        Local Fallback Ready
      </span>
    );
  }
  return (
    <span className="text-[11px] font-mono text-slate-400">
      {hasLocalTrack ? 'Local Voice WAV' : 'Synth Proxy'}
    </span>
  );
}

const BATCH_SIZE = 8;

export function MediaRenderStudio({
  profile,
  mediaRule,
  draft,
  mediaState,
  onGenerateSceneAudio,
  onGenerateBatchTts,
  onCancelBatchTts,
  activeTtsBatch,
  onUploadBatchAudio,
  onClearBatchAudio,
  onRenderVideo,
  onRenderComicSheet,
  onOpenRawJsonFallback,
}: MediaRenderStudioProps) {
  const [speakingSceneNum, setSpeakingSceneNum] = useState<number | null>(null);
  const [uploadingBatchIdx, setUploadingBatchIdx] = useState<number | null>(null);
  const [batchErrors, setBatchErrors] = useState<Record<number, string>>({});
  const [forceRegenByBatch, setForceRegenByBatch] = useState<Record<number, boolean>>({});
  const batchInputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const webSpeechAvailable = isWebSpeechSupported();

  const allScenes = [...(draft.step2 || []), ...(draft.step3 || [])];
  const panels = draft.step4?.panels || [];

  const sceneBatches: Array<{ batchIndex: number; scenes: SceneBreakdown[] }> = [];
  for (let i = 0; i < allScenes.length; i += BATCH_SIZE) {
    sceneBatches.push({
      batchIndex: Math.floor(i / BATCH_SIZE),
      scenes: allScenes.slice(i, i + BATCH_SIZE),
    });
  }

  async function handleBatchFileSelect(
    batchIndex: number,
    batchScenes: SceneBreakdown[],
    fileList: FileList | null
  ) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setUploadingBatchIdx(batchIndex);
    setBatchErrors((prev) => {
      const next = { ...prev };
      delete next[batchIndex];
      return next;
    });

    try {
      await onUploadBatchAudio(batchIndex, batchScenes, files);
    } catch (error) {
      setBatchErrors((prev) => ({
        ...prev,
        [batchIndex]:
          error instanceof Error ? error.message : 'Failed to decode uploaded audio file(s).',
      }));
    } finally {
      setUploadingBatchIdx(null);
      const inputEl = batchInputRefs.current[batchIndex];
      if (inputEl) inputEl.value = '';
    }
  }

  if (!mediaRule.mediaPipelineEnabled) {
    return (
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-white">
              Video Compilation Queue &middot; {profile.name}
            </h2>
            <p className="text-xs text-slate-400">
              Preset-scoped rule slot &middot; {profile.visualStyle} &middot;{' '}
              {profile.watermarkText} ({profile.watermarkOpacity}%)
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRawJsonFallback}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>View Raw JSON &amp; Prompts</span>
          </button>
        </div>

        <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-300 leading-relaxed">
          {mediaRule.inactiveNotice}
        </div>
      </section>
    );
  }

  const isRenderingVideo = mediaState.renderedVideo.status === 'generating';
  const ttsOverrideCount = allScenes.filter(
    (s) => mediaState.sceneAudios[s.sceneNumber]?.status === 'done'
  ).length;
  const totalRuntimeSeconds = allScenes.reduce(
    (sum, s) => sum + (s.durationSeconds || 4),
    0
  );

  function handleToggleLocalSpeak(scene: SceneBreakdown) {
    if (speakingSceneNum === scene.sceneNumber) {
      stopWebSpeech();
      setSpeakingSceneNum(null);
      return;
    }

    speakSceneWithWebSpeech({
      text: scene.narration,
      onStart: () => setSpeakingSceneNum(scene.sceneNumber),
      onEnd: () => setSpeakingSceneNum(null),
      onError: () => setSpeakingSceneNum(null),
    });
  }

  return (
    <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-semibold text-white">
            Video Compilation Queue &amp; Render &middot; {profile.name}
          </h2>
          <p className="text-xs text-slate-400 tabular-nums">
            Zero-API local 2D Canvas + Web Audio track &middot; {mediaRule.videoAspectRatio}{' '}
            (720×1280) &middot; {Math.round(mediaRule.watermark.opacity * 100)}%{' '}
            {mediaRule.watermark.text} watermark
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={allScenes.length === 0 || isRenderingVideo}
            onClick={onRenderVideo}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
          >
            {isRenderingVideo ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="tabular-nums">
                  Compiling ({mediaState.renderedVideo.progressPct}%)
                </span>
              </>
            ) : (
              <>
                <Film className="w-3.5 h-3.5" />
                <span>Render 9:16 Video</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={
              panels.length === 0 || mediaState.renderedComicSheet.status === 'generating'
            }
            onClick={onRenderComicSheet}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-blue-400" />
            <span>Render 4:5 Comic Sheet</span>
          </button>

          <button
            type="button"
            onClick={onOpenRawJsonFallback}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Raw JSON</span>
          </button>
        </div>
      </div>

      <div className="p-5 space-y-6">
        {/* Rendered Outputs (Playable Video & 4:5 Comic Sheet) */}
        {mediaState.renderedVideo.error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-xs text-red-200">
            Video render error: {mediaState.renderedVideo.error}
          </div>
        )}

        {mediaState.renderedVideo.audioWarning && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 text-xs text-amber-200">
            Audio capture notice: {mediaState.renderedVideo.audioWarning}
          </div>
        )}

        {mediaState.renderedVideo.voiceDiagnostics && (
          <div className="px-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-[11px] font-mono text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
            <span>
              voiceBuffersLoaded:{' '}
              <strong className="text-emerald-300">
                {mediaState.renderedVideo.voiceDiagnostics.voiceBuffersLoaded}/
                {mediaState.renderedVideo.voiceDiagnostics.totalScenes}
              </strong>
            </span>
            <span>
              activeVoiceSource:{' '}
              <strong className="text-blue-300">
                {mediaState.renderedVideo.voiceDiagnostics.activeVoiceSource || 'none'}
              </strong>
            </span>
            <span>
              voiceBus:{' '}
              <strong
                className={
                  mediaState.renderedVideo.voiceDiagnostics.voiceBusGainVerified
                    ? 'text-emerald-300'
                    : 'text-amber-300'
                }
              >
                {mediaState.renderedVideo.voiceDiagnostics.voiceBusGainVerified
                  ? 'gain > 0'
                  : 'muted'}
              </strong>
            </span>
            <span className="text-slate-400">
              override:{mediaState.renderedVideo.voiceDiagnostics.sourceCounts.ttsOverride} ·
              uploaded:{mediaState.renderedVideo.voiceDiagnostics.sourceCounts.uploadedBatch} · wav:
              {mediaState.renderedVideo.voiceDiagnostics.sourceCounts.localWav} · proxy:
              {mediaState.renderedVideo.voiceDiagnostics.sourceCounts.synthProxy}
            </span>
          </div>
        )}

        {(mediaState.renderedVideo.objectUrl || mediaState.renderedComicSheet.objectUrl) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mediaState.renderedVideo.objectUrl && (
              <div className="p-4 rounded-lg bg-[#0B0F17] border border-emerald-500/40 flex flex-col sm:flex-row items-center gap-4">
                <video
                  controls
                  src={mediaState.renderedVideo.objectUrl}
                  className="w-36 aspect-[9/16] rounded-lg border border-slate-700 bg-black shrink-0"
                />
                <div className="space-y-3 flex-1">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      Compiled 9:16 Video Ready
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {allScenes.length} Flat-Style 2D Vector Cartoon scenes, synced lower-third
                      subtitles,{' '}
                      {mediaState.renderedVideo.hasAudioTrack === false
                        ? 'no audio track captured'
                        : 'guaranteed voiceBus narration & ducked BGM'}
                      , and {Math.round(mediaRule.watermark.opacity * 100)}%{' '}
                      {mediaRule.watermark.text} looping watermark.
                    </p>
                  </div>
                  <a
                    href={mediaState.renderedVideo.objectUrl}
                    download={`fb-hideki-takeru-story.${mediaState.renderedVideo.fileExtension}`}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Download Video (.{mediaState.renderedVideo.fileExtension.toUpperCase()})
                    </span>
                  </a>
                </div>
              </div>
            )}

            {mediaState.renderedComicSheet.objectUrl && (
              <div className="p-4 rounded-lg bg-[#0B0F17] border border-emerald-500/40 flex flex-col sm:flex-row items-center gap-4">
                <img
                  src={mediaState.renderedComicSheet.objectUrl}
                  alt="Compiled 4:5 6-panel vector comic sheet"
                  className="w-36 aspect-[4/5] rounded-lg border border-slate-700 object-cover shrink-0"
                />
                <div className="space-y-3 flex-1">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">
                      Compiled 4:5 Comic Sheet Ready
                    </h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      6-panel Flat-Style 2D Vector Cartoon layout with captions and static diagonal{' '}
                      {Math.round(mediaRule.watermark.opacity * 100)}% {mediaRule.watermark.text}{' '}
                      watermark.
                    </p>
                  </div>
                  <a
                    href={mediaState.renderedComicSheet.objectUrl}
                    download="fb-hideki-takeru-comic.png"
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Comic PNG</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Scene Compilation Queue (Grouped in 8-Scene Narration Batches) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              Scene Compilation Queue ({allScenes.length} scenes)
            </h3>
            <p className="text-xs text-slate-400 tabular-nums">
              ~{totalRuntimeSeconds.toFixed(1).replace(/\.0$/, '')}s timeline &middot;{' '}
              {Object.keys(mediaState.sceneUploadedAudios).length} uploaded narration clips &middot;{' '}
              {ttsOverrideCount} TTS overrides
            </p>
          </div>

          {allScenes.length === 0 ? (
            <div className="p-6 rounded-lg bg-[#0B0F17] border border-slate-800 text-center text-xs text-slate-400">
              Complete Step 2 (Scenes 1–8) or Step 3 (Scenes 9–16) to populate local 9:16 2D
              vector frames and compile your video immediately with zero API calls.
            </div>
          ) : (
            <div className="space-y-5 max-h-[680px] overflow-y-auto pr-1">
              {sceneBatches.map(({ batchIndex, scenes: batchScenes }) => {
                const firstNum = batchScenes[0]?.sceneNumber ?? batchIndex * BATCH_SIZE + 1;
                const lastNum =
                  batchScenes[batchScenes.length - 1]?.sceneNumber ?? firstNum + batchScenes.length - 1;
                const batchMeta = mediaState.batchAudioMeta[batchIndex];
                const isUploading = uploadingBatchIdx === batchIndex;
                const batchErr = batchErrors[batchIndex];

                const batchTtsReadyCount = batchScenes.filter((s) => {
                  const entry = mediaState.sceneAudios[s.sceneNumber];
                  return entry?.status === 'done' && Boolean(entry.objectUrl);
                }).length;
                const batchTtsFailedCount = batchScenes.filter(
                  (s) => mediaState.sceneAudios[s.sceneNumber]?.status === 'error'
                ).length;
                const isThisBatchRunning = activeTtsBatch?.batchIndex === batchIndex;
                const isAnyBatchRunning = activeTtsBatch !== null;
                const allTtsReady =
                  batchScenes.length > 0 && batchTtsReadyCount === batchScenes.length;
                const forceRegenChecked = Boolean(forceRegenByBatch[batchIndex]);

                return (
                  <div
                    key={batchIndex}
                    className="rounded-xl bg-[#0B0F17]/60 border border-slate-800 p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-800/80">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-white tabular-nums">
                            Batch {batchIndex + 1} &middot; Scenes {firstNum}&ndash;{lastNum}
                          </span>
                          {isThisBatchRunning && activeTtsBatch ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-blue-300 tabular-nums">
                              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                              <span>
                                TTS {activeTtsBatch.completed}/{activeTtsBatch.total}
                                {activeTtsBatch.currentSceneNumber !== null
                                  ? ` · S${activeTtsBatch.currentSceneNumber}`
                                  : ''}
                                {activeTtsBatch.failed > 0
                                  ? ` · ${activeTtsBatch.failed} failed`
                                  : ''}
                              </span>
                            </span>
                          ) : batchTtsFailedCount > 0 ? (
                            <span className="text-[11px] font-mono text-amber-300 tabular-nums">
                              TTS {batchTtsReadyCount}/{batchScenes.length} &middot;{' '}
                              {batchTtsFailedCount} failed
                            </span>
                          ) : allTtsReady ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-300 tabular-nums">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                TTS {batchTtsReadyCount}/{batchScenes.length} ready
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                              TTS {batchTtsReadyCount}/{batchScenes.length}
                            </span>
                          )}
                          {batchMeta && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Audio {batchMeta.mappedCount}/{batchMeta.totalCount} mapped
                              </span>
                            </span>
                          )}
                        </div>
                        {batchMeta ? (
                          <p className="text-[11px] text-slate-400 truncate">
                            Uploaded: {batchMeta.sourceLabel} (
                            {batchMeta.mode === 'combined-sliced'
                              ? 'auto-sliced by word count'
                              : 'sequential multi-file'}
                            )
                          </p>
                        ) : (
                          !allTtsReady && (
                            <p className="text-[11px] text-slate-400">
                              Sequential Gemini TTS overrides uploaded/local audio in export
                            </p>
                          )
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isThisBatchRunning ? (
                          <button
                            type="button"
                            onClick={onCancelBatchTts}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 cursor-pointer whitespace-nowrap"
                          >
                            <Square className="w-3 h-3 fill-current" />
                            <span>Stop TTS</span>
                          </button>
                        ) : (
                          <>
                            {batchTtsReadyCount > 0 && !allTtsReady && (
                              <label
                                className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer select-none whitespace-nowrap"
                                title="Force regenerate scenes that already have Gemini TTS overrides"
                              >
                                <input
                                  type="checkbox"
                                  checked={forceRegenChecked}
                                  onChange={(e) =>
                                    setForceRegenByBatch((prev) => ({
                                      ...prev,
                                      [batchIndex]: e.target.checked,
                                    }))
                                  }
                                  className="accent-blue-500 rounded cursor-pointer"
                                />
                                <span>Force</span>
                              </label>
                            )}

                            <button
                              type="button"
                              disabled={isAnyBatchRunning || isUploading}
                              onClick={() =>
                                onGenerateBatchTts(batchIndex, batchScenes, {
                                  forceRegenerate: allTtsReady || forceRegenChecked,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                            >
                              <Mic className="w-3.5 h-3.5" />
                              <span>
                                {allTtsReady || forceRegenChecked
                                  ? 'Regenerate Batch TTS'
                                  : 'Generate Batch TTS'}
                              </span>
                            </button>

                            {batchTtsFailedCount > 0 && (
                              <button
                                type="button"
                                disabled={isAnyBatchRunning || isUploading}
                                onClick={() =>
                                  onGenerateBatchTts(batchIndex, batchScenes, {
                                    retryFailedOnly: true,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/40 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Retry Failed ({batchTtsFailedCount})</span>
                              </button>
                            )}
                          </>
                        )}

                        <input
                          ref={(el) => {
                            batchInputRefs.current[batchIndex] = el;
                          }}
                          type="file"
                          accept="audio/mpeg,audio/wav,audio/mp3,audio/x-wav,audio/mp4,audio/ogg,audio/*"
                          multiple
                          className="hidden"
                          onChange={(e) =>
                            handleBatchFileSelect(batchIndex, batchScenes, e.target.files)
                          }
                        />
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => batchInputRefs.current[batchIndex]?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer disabled:opacity-40 whitespace-nowrap"
                        >
                          {isUploading ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Processing...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-3.5 h-3.5 text-blue-400" />
                              <span>
                                {batchMeta
                                  ? 'Replace Batch Audio'
                                  : 'Upload Narration (MP3/WAV)'}
                              </span>
                            </>
                          )}
                        </button>

                        {batchMeta && (
                          <button
                            type="button"
                            onClick={() => {
                              setBatchErrors((prev) => {
                                const next = { ...prev };
                                delete next[batchIndex];
                                return next;
                              });
                              onClearBatchAudio(batchIndex);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-200 border border-red-500/30 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Clear Batch Audio</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {batchErr && (
                      <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200">
                        {batchErr}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                      {batchScenes.map((scene) => {
                        const frameUrl = mediaState.sceneVectorFrames[scene.sceneNumber] || null;
                        const uploadedAudio =
                          mediaState.sceneUploadedAudios[scene.sceneNumber] || null;
                        const localAudioUrl =
                          mediaState.sceneLocalAudioFallbacks[scene.sceneNumber] || null;
                        const audioState = mediaState.sceneAudios[scene.sceneNumber] || {
                          status: 'idle',
                          objectUrl: null,
                        };
                        const activeClipUrl =
                          audioState.objectUrl || uploadedAudio?.objectUrl || localAudioUrl;
                        const isSpeaking = speakingSceneNum === scene.sceneNumber;

                        return (
                          <div
                            key={scene.sceneNumber}
                            className="p-3 rounded-lg bg-[#0B0F17] border border-slate-800 flex gap-3"
                          >
                            <div className="w-16 aspect-[9/16] rounded-md overflow-hidden border border-slate-700/80 bg-slate-900 shrink-0 flex items-center justify-center">
                              {frameUrl ? (
                                <img
                                  src={frameUrl}
                                  alt={`Scene ${scene.sceneNumber} vector frame`}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                                  S{scene.sceneNumber}
                                </span>
                              )}
                            </div>

                            <div className="flex-1 min-w-0 space-y-2 flex flex-col justify-between">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-mono font-semibold text-white tabular-nums">
                                    Scene {scene.sceneNumber} &middot; {scene.durationSeconds}s
                                  </span>
                                  <AudioSourceBadge
                                    ttsStatus={audioState.status}
                                    hasUploadedAudio={Boolean(uploadedAudio)}
                                    hasLocalTrack={Boolean(localAudioUrl)}
                                  />
                                </div>

                                {mediaState.renderedVideo.voiceDiagnostics?.sceneSources[
                                  scene.sceneNumber
                                ] && (
                                  <p className="text-[10px] font-mono text-slate-400">
                                    export voice:{' '}
                                    <span className="text-blue-300">
                                      {
                                        mediaState.renderedVideo.voiceDiagnostics.sceneSources[
                                          scene.sceneNumber
                                        ]
                                      }
                                    </span>
                                  </p>
                                )}

                                <p className="text-[11px] text-slate-200 line-clamp-2 leading-snug">
                                  {scene.narration}
                                </p>

                                <p className="text-[11px] text-amber-300/90 line-clamp-1">
                                  Sub: {scene.subtitles}
                                </p>

                                {audioState.error && (
                                  <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono text-amber-200 break-words leading-snug">
                                    Optional TTS skipped: {audioState.error}
                                  </div>
                                )}

                                {activeClipUrl && (
                                  <audio
                                    controls
                                    src={activeClipUrl}
                                    className="w-full h-7"
                                  />
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {webSpeechAvailable && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleLocalSpeak(scene)}
                                    className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap ${
                                      isSpeaking
                                        ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                                    }`}
                                  >
                                    {isSpeaking ? (
                                      <>
                                        <Square className="w-3 h-3" />
                                        <span>Stop</span>
                                      </>
                                    ) : (
                                      <>
                                        <Volume2 className="w-3 h-3 text-emerald-400" />
                                        <span>Speak (Local)</span>
                                      </>
                                    )}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={
                                    isAnyBatchRunning ||
                                    audioState.status === 'generating' ||
                                    audioState.status === 'queued'
                                  }
                                  onClick={() => onGenerateSceneAudio(scene)}
                                  title="Optional manual Gemini TTS override (takes precedence over batch upload)"
                                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md bg-slate-800/70 hover:bg-slate-700 text-slate-300 border border-slate-700/70 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                                >
                                  <Mic className="w-3 h-3" />
                                  <span>
                                    {audioState.status === 'generating'
                                      ? 'Voicing...'
                                      : audioState.status === 'queued'
                                      ? 'Queued...'
                                      : audioState.status === 'done'
                                      ? 'Re-voice TTS'
                                      : 'Gemini TTS'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
