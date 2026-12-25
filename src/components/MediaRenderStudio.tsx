import {
  Code2,
  Download,
  Film,
  LayoutGrid,
  Loader2,
  Mic,
} from 'lucide-react';
import type { PresetMediaRule } from '../config/presetMediaRules';
import type {
  MediaJobStatus,
  PageProfile,
  PresetMediaState,
  SceneBreakdown,
  StoryDraft,
} from '../types/studio';

interface MediaRenderStudioProps {
  profile: PageProfile;
  mediaRule: PresetMediaRule;
  draft: StoryDraft;
  mediaState: PresetMediaState;
  onGenerateSceneAudio: (scene: SceneBreakdown) => Promise<unknown>;
  onGenerateAllSceneAudios: () => Promise<unknown>;
  onRenderVideo: () => Promise<unknown>;
  onRenderComicSheet: () => Promise<unknown>;
  onOpenRawJsonFallback: () => void;
}

function JobStatusLabel({ status }: { status: MediaJobStatus }) {
  const styles: Record<MediaJobStatus, { text: string; cls: string }> = {
    idle: { text: 'Vector Ready', cls: 'text-slate-400' },
    queued: { text: 'Queued', cls: 'text-amber-300' },
    generating: { text: 'Voicing', cls: 'text-blue-300' },
    done: { text: 'Voiced', cls: 'text-emerald-300' },
    error: { text: 'Error', cls: 'text-red-300' },
  };
  const cfg = styles[status];
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-mono ${cfg.cls}`}>
      {status === 'generating' && <Loader2 className="w-3 h-3 animate-spin" />}
      <span>{cfg.text}</span>
    </span>
  );
}

export function MediaRenderStudio({
  profile,
  mediaRule,
  draft,
  mediaState,
  onGenerateSceneAudio,
  onGenerateAllSceneAudios,
  onRenderVideo,
  onRenderComicSheet,
  onOpenRawJsonFallback,
}: MediaRenderStudioProps) {
  const allScenes = [...(draft.step2 || []), ...(draft.step3 || [])];
  const panels = draft.step4?.panels || [];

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

  const isAnyAudioRunning = Object.values(mediaState.sceneAudios).some(
    (s) => s.status === 'generating' || s.status === 'queued'
  );
  const isRenderingVideo = mediaState.renderedVideo.status === 'generating';
  const generatedAudioCount = allScenes.filter(
    (s) => mediaState.sceneAudios[s.sceneNumber]?.status === 'done'
  ).length;
  const totalRuntimeSeconds = allScenes.reduce(
    (sum, s) => sum + (s.durationSeconds || 4),
    0
  );

  return (
    <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-semibold text-white">
            Video Compilation Queue &amp; Render &middot; {profile.name}
          </h2>
          <p className="text-xs text-slate-400 tabular-nums">
            2D Canvas {mediaRule.styleName} &middot; {mediaRule.videoAspectRatio} (720×1280)
            &middot; Lower-third subtitles &middot; {Math.round(mediaRule.watermark.opacity * 100)}%{' '}
            {mediaRule.watermark.text} watermark
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={allScenes.length === 0 || isAnyAudioRunning}
            onClick={onGenerateAllSceneAudios}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
          >
            <Mic className="w-3.5 h-3.5 text-blue-400" />
            <span>Generate All Voiceovers</span>
          </button>

          <button
            type="button"
            disabled={allScenes.length === 0 || isRenderingVideo}
            onClick={onRenderVideo}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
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
                <span>Render Video</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={
              panels.length === 0 || mediaState.renderedComicSheet.status === 'generating'
            }
            onClick={onRenderComicSheet}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-blue-400" />
            <span>Render 4:5 Comic Sheet</span>
          </button>

          <button
            type="button"
            onClick={onOpenRawJsonFallback}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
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
                      subtitles, voiceover track, and {Math.round(mediaRule.watermark.opacity * 100)}
                      % {mediaRule.watermark.text} looping watermark.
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

        {/* Scene Compilation Queue */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              Scene Compilation Queue ({allScenes.length} scenes)
            </h3>
            <p className="text-xs text-slate-400 tabular-nums">
              ~{totalRuntimeSeconds}s runtime &middot; {generatedAudioCount}/{allScenes.length}{' '}
              TTS voice clips ready
            </p>
          </div>

          {allScenes.length === 0 ? (
            <div className="p-6 rounded-lg bg-[#0B0F17] border border-slate-800 text-center text-xs text-slate-400">
              Complete Step 2 (Scenes 1–8) or Step 3 (Scenes 9–16) to queue local 9:16 2D vector
              scenes, generate TTS voiceovers, and render the final video.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[520px] overflow-y-auto pr-1">
              {allScenes.map((scene) => {
                const frameUrl = mediaState.sceneVectorFrames[scene.sceneNumber] || null;
                const audioState = mediaState.sceneAudios[scene.sceneNumber] || {
                  status: 'idle',
                  objectUrl: null,
                };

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
                          <JobStatusLabel status={audioState.status} />
                        </div>

                        <p className="text-[11px] text-slate-200 line-clamp-2 leading-snug">
                          {scene.narration}
                        </p>

                        <p className="text-[11px] text-amber-300/90 line-clamp-1">
                          Sub: {scene.subtitles}
                        </p>

                        {audioState.error && (
                          <div className="p-2 rounded bg-red-500/10 border border-red-500/30 text-[11px] font-mono text-red-200 break-words leading-snug">
                            Voice: {audioState.error}
                          </div>
                        )}

                        {audioState.objectUrl && (
                          <audio
                            controls
                            src={audioState.objectUrl}
                            className="w-full h-7"
                          />
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={
                          audioState.status === 'generating' || audioState.status === 'queued'
                        }
                        onClick={() => onGenerateSceneAudio(scene)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <Mic className="w-3 h-3" />
                        <span>
                          {audioState.status === 'generating'
                            ? 'Voicing...'
                            : audioState.status === 'done'
                            ? 'Re-voice TTS'
                            : 'Generate Voice (TTS)'}
                        </span>
                      </button>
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
