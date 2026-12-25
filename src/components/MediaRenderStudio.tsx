import {
  Code2,
  Download,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Mic,
  Play,
  RefreshCw,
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
  onGenerateSceneImage: (scene: SceneBreakdown) => Promise<unknown>;
  onGenerateAllSceneImages: () => Promise<unknown>;
  onGenerateSceneAudio: (scene: SceneBreakdown) => Promise<unknown>;
  onGenerateAllSceneAudios: () => Promise<unknown>;
  onGenerateComicPanel: (panelNumber: number) => Promise<unknown>;
  onGenerateAllComicPanels: () => Promise<unknown>;
  onRenderVideo: () => Promise<unknown>;
  onRenderComicSheet: () => Promise<unknown>;
  onPreviewScene: (sceneNumber: number) => void;
  onOpenRawJsonFallback: () => void;
}

function JobStatusLabel({ status }: { status: MediaJobStatus }) {
  const styles: Record<MediaJobStatus, { text: string; cls: string }> = {
    idle: { text: 'Idle', cls: 'text-slate-400' },
    queued: { text: 'Queued', cls: 'text-amber-300' },
    generating: { text: 'Generating', cls: 'text-blue-300' },
    done: { text: 'Done', cls: 'text-emerald-300' },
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
  onGenerateSceneImage,
  onGenerateAllSceneImages,
  onGenerateSceneAudio,
  onGenerateAllSceneAudios,
  onGenerateComicPanel,
  onGenerateAllComicPanels,
  onRenderVideo,
  onRenderComicSheet,
  onPreviewScene,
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
              Media &amp; Render Pipeline &middot; {profile.name}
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

  const isAnySceneRunning =
    Object.values(mediaState.sceneImages).some(
      (s) => s.status === 'generating' || s.status === 'queued'
    ) ||
    Object.values(mediaState.sceneAudios).some(
      (s) => s.status === 'generating' || s.status === 'queued'
    );

  const isAnyPanelRunning = Object.values(mediaState.comicPanels).some(
    (p) => p.status === 'generating' || p.status === 'queued'
  );

  const isRenderingVideo = mediaState.renderedVideo.status === 'generating';
  const generatedSceneCount = allScenes.filter(
    (s) => mediaState.sceneImages[s.sceneNumber]?.status === 'done'
  ).length;
  const generatedAudioCount = allScenes.filter(
    (s) => mediaState.sceneAudios[s.sceneNumber]?.status === 'done'
  ).length;
  const generatedPanelCount = panels.filter(
    (p) => mediaState.comicPanels[p.panelNumber]?.status === 'done'
  ).length;

  return (
    <section className="bg-[#111827] border border-slate-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800/90 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-semibold text-white">
            Media &amp; Render Studio &middot; {profile.name}
          </h2>
          <p className="text-xs text-slate-400 tabular-nums">
            {mediaRule.styleName} &middot; {mediaRule.videoAspectRatio} Video (720×1280) &middot;{' '}
            {mediaRule.comicAspectRatio} Comic &middot;{' '}
            {Math.round(mediaRule.watermark.opacity * 100)}% Watermark
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenRawJsonFallback}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>Raw JSON Fallback</span>
        </button>
      </div>

      <div className="p-5 space-y-6">
        {/* Scene 9:16 Frames & Voiceover Controls */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Video Scenes (9:16 Frames &amp; Voiceover)
              </h3>
              <p className="text-xs text-slate-400 tabular-nums">
                {generatedSceneCount}/{allScenes.length} frames &middot; {generatedAudioCount}/
                {allScenes.length} voice clips ready
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={allScenes.length === 0 || isAnySceneRunning}
                onClick={onGenerateAllSceneImages}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
              >
                <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
                <span>Generate All 9:16 Images</span>
              </button>

              <button
                type="button"
                disabled={allScenes.length === 0 || isAnySceneRunning}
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
                      Rendering ({mediaState.renderedVideo.progressPct}%)
                    </span>
                  </>
                ) : (
                  <>
                    <Film className="w-3.5 h-3.5" />
                    <span>Render Video</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {allScenes.length === 0 ? (
            <div className="p-6 rounded-lg bg-[#0B0F17] border border-slate-800 text-center text-xs text-slate-400">
              Complete Step 2 (Scenes 1–8) or Step 3 (Scenes 9–16) to generate 9:16 scene images,
              voiceovers, and render the final video.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {allScenes.map((scene) => {
                const imgState = mediaState.sceneImages[scene.sceneNumber] || {
                  status: 'idle',
                  objectUrl: null,
                };
                const audioState = mediaState.sceneAudios[scene.sceneNumber] || {
                  status: 'idle',
                  objectUrl: null,
                };

                return (
                  <div
                    key={scene.sceneNumber}
                    className="p-3 rounded-lg bg-[#0B0F17] border border-slate-800 flex gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onPreviewScene(scene.sceneNumber)}
                      title="Load scene into 9:16 stage"
                      className="w-16 aspect-[9/16] rounded-md overflow-hidden border border-slate-700/80 bg-slate-900 shrink-0 flex items-center justify-center cursor-pointer"
                    >
                      {imgState.objectUrl ? (
                        <img
                          src={imgState.objectUrl}
                          alt={`Scene ${scene.sceneNumber}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                          S{scene.sceneNumber}
                        </span>
                      )}
                    </button>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-white tabular-nums">
                          Scene {scene.sceneNumber} &middot; {scene.durationSeconds}s
                        </span>
                        <JobStatusLabel status={imgState.status} />
                      </div>

                      <p className="text-[11px] text-slate-300 line-clamp-2 leading-snug">
                        {scene.narration}
                      </p>

                      {imgState.error && (
                        <div className="p-2 rounded bg-red-500/10 border border-red-500/30 text-[11px] font-mono text-red-200 break-words leading-snug">
                          Image: {imgState.error}
                        </div>
                      )}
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

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          disabled={
                            imgState.status === 'generating' || imgState.status === 'queued'
                          }
                          onClick={() => onGenerateSceneImage(scene)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          {imgState.status === 'done' ? (
                            <RefreshCw className="w-3 h-3" />
                          ) : (
                            <ImageIcon className="w-3 h-3" />
                          )}
                          <span>{imgState.status === 'done' ? 'Regenerate' : 'Generate Image'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={
                            audioState.status === 'generating' || audioState.status === 'queued'
                          }
                          onClick={() => onGenerateSceneAudio(scene)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          <Mic className="w-3 h-3" />
                          <span>
                            {audioState.status === 'generating'
                              ? 'Voicing...'
                              : audioState.status === 'done'
                              ? 'Re-voice'
                              : 'Voice'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onPreviewScene(scene.sceneNumber)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md text-blue-300 hover:bg-blue-500/10 cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3 h-3" />
                          <span>Stage</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Rendered Video Output Player */}
          {mediaState.renderedVideo.error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/40 text-xs text-red-200">
              Video render error: {mediaState.renderedVideo.error}
            </div>
          )}

          {mediaState.renderedVideo.objectUrl && (
            <div className="p-4 rounded-lg bg-[#0B0F17] border border-emerald-500/40 flex flex-col sm:flex-row items-center gap-5">
              <video
                controls
                src={mediaState.renderedVideo.objectUrl}
                className="w-40 aspect-[9/16] rounded-lg border border-slate-700 bg-black shrink-0"
              />
              <div className="space-y-3 flex-1">
                <div>
                  <h4 className="font-display text-sm font-semibold text-white">
                    Rendered 9:16 Video Ready
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Includes {allScenes.length} scenes, synced lower-third subtitles, voiceover
                    track, and {Math.round(mediaRule.watermark.opacity * 100)}%{' '}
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
        </div>

        {/* 6-Panel 4:5 Comic Panels */}
        <div className="space-y-4 border-t border-slate-800/80 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">
                6-Panel Comic Strip (4:5 Ratio)
              </h3>
              <p className="text-xs text-slate-400 tabular-nums">
                {generatedPanelCount}/6 panels generated &middot; Static 20% diagonal watermark on
                sheet export
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={panels.length === 0 || isAnyPanelRunning}
                onClick={onGenerateAllComicPanels}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-blue-400" />
                <span>Generate All 6 Panels</span>
              </button>

              <button
                type="button"
                disabled={
                  panels.length === 0 || mediaState.renderedComicSheet.status === 'generating'
                }
                onClick={onRenderComicSheet}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Compose 4:5 Comic Sheet</span>
              </button>
            </div>
          </div>

          {panels.length === 0 ? (
            <div className="p-6 rounded-lg bg-[#0B0F17] border border-slate-800 text-center text-xs text-slate-400">
              Complete Step 4 (Comic &amp; Caption) to generate individual 4:5 comic panels.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {panels.map((panel) => {
                const panelState = mediaState.comicPanels[panel.panelNumber] || {
                  status: 'idle',
                  objectUrl: null,
                };
                return (
                  <div
                    key={panel.panelNumber}
                    className="p-3 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-white tabular-nums">
                          Panel {panel.panelNumber}
                        </span>
                        <JobStatusLabel status={panelState.status} />
                      </div>

                      <div className="aspect-[4/5] rounded-md overflow-hidden border border-slate-800 bg-slate-900 flex items-center justify-center">
                        {panelState.objectUrl ? (
                          <img
                            src={panelState.objectUrl}
                            alt={`Comic panel ${panel.panelNumber}`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <p className="p-3 text-[11px] text-slate-400 text-center line-clamp-4">
                            {panel.visualPrompt}
                          </p>
                        )}
                      </div>

                      <p className="text-[11px] text-amber-300 line-clamp-2">
                        &ldquo;{panel.captionOrDialogue}&rdquo;
                      </p>

                      {panelState.error && (
                        <div className="p-2 rounded bg-red-500/10 border border-red-500/30 text-[11px] font-mono text-red-200 break-words leading-snug">
                          {panelState.error}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={
                        panelState.status === 'generating' || panelState.status === 'queued'
                      }
                      onClick={() => onGenerateComicPanel(panel.panelNumber)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>
                        {panelState.status === 'done'
                          ? 'Regenerate Panel'
                          : 'Generate Comic Panel'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {mediaState.renderedComicSheet.objectUrl && (
            <div className="p-4 rounded-lg bg-[#0B0F17] border border-emerald-500/40 flex flex-col sm:flex-row items-center gap-5">
              <img
                src={mediaState.renderedComicSheet.objectUrl}
                alt="Composed 4:5 6-panel comic sheet"
                className="w-40 aspect-[4/5] rounded-lg border border-slate-700 object-cover shrink-0"
              />
              <div className="space-y-3 flex-1">
                <div>
                  <h4 className="font-display text-sm font-semibold text-white">
                    Composed 4:5 Comic Sheet Ready
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Includes all 6 panels, captions, and the static diagonal{' '}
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
      </div>
    </section>
  );
}
