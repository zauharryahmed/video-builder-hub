import { useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, Video } from 'lucide-react';
import { getPresetMediaRule } from '../config/presetMediaRules';
import type {
  ComicPanel,
  MediaAssetState,
  PageProfile,
  SceneBreakdown,
} from '../types/studio';

interface PreviewStageProps {
  profile: PageProfile;
  storyTitle?: string;
  scenes: SceneBreakdown[];
  activeSceneIndex: number;
  onSelectSceneIndex: (index: number) => void;
  panels: ComicPanel[];
  sceneImages?: Record<number, MediaAssetState>;
  comicPanels?: Record<number, MediaAssetState>;
}

export function PreviewStage({
  profile,
  storyTitle,
  scenes,
  activeSceneIndex,
  onSelectSceneIndex,
  panels,
  sceneImages = {},
  comicPanels = {},
}: PreviewStageProps) {
  const [mode, setMode] = useState<'video' | 'comic'>('video');
  const [isPlaying, setIsPlaying] = useState(true);

  const mediaRule = getPresetMediaRule(profile);
  const activeScene = scenes[activeSceneIndex] || null;
  const activeSceneImageUrl = activeScene
    ? sceneImages[activeScene.sceneNumber]?.objectUrl || null
    : null;
  const watermarkOpacity = mediaRule.watermark.opacity;

  const fallbackPanels: ComicPanel[] = Array.from({ length: 6 }, (_, i) => ({
    panelNumber: i + 1,
    visualPrompt: panels[i]?.visualPrompt || `Panel ${i + 1} (${mediaRule.styleName})`,
    captionOrDialogue:
      panels[i]?.captionOrDialogue ||
      (scenes[i * 2]?.subtitles ? scenes[i * 2].subtitles : `Beat ${i + 1} preview`),
  }));

  const displayPanels = panels.length === 6 ? panels : fallbackPanels;

  return (
    <aside className="bg-[#111827] border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-semibold text-white">Layer Preview</h2>
          <p className="text-xs text-slate-400 tabular-nums">
            {mode === 'video'
              ? `${mediaRule.videoAspectRatio} Vertical (${mediaRule.videoResolution.width}×${mediaRule.videoResolution.height})`
              : `${mediaRule.comicAspectRatio} Comic Sheet (6-Panel)`}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('video')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'video'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            9:16 Video
          </button>
          <button
            type="button"
            onClick={() => setMode('comic')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'comic'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            4:5 Comic
          </button>
        </div>
      </div>

      {mode === 'video' ? (
        <div className="space-y-3">
          <div className="relative mx-auto w-full max-w-[310px] aspect-[9/16] rounded-xl overflow-hidden border border-slate-700/80 bg-[#080C14]">
            {/* Layer 1: Generated Scene Image OR Static Scene Placeholder + Pan/Zoom/Drift */}
            <div className={`absolute inset-0 ${isPlaying ? 'animate-scene-drift' : ''}`}>
              {activeSceneImageUrl ? (
                <img
                  src={activeSceneImageUrl}
                  alt={`Scene ${activeScene?.sceneNumber || 1}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <>
                  <div className="absolute inset-0 bg-gradient-to-b from-slate-800/70 via-[#0E1726] to-[#070B12]" />
                  <svg
                    viewBox="0 0 360 640"
                    className="w-full h-full opacity-35"
                    aria-hidden="true"
                  >
                    <circle
                      cx="180"
                      cy="210"
                      r="96"
                      fill="none"
                      stroke="#60A5FA"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx="180"
                      cy="210"
                      r="56"
                      fill="none"
                      stroke="#94A3B8"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <path d="M0 440 Q180 390 360 440 L360 640 L0 640 Z" fill="#1E293B" />
                    <line x1="24" y1="90" x2="336" y2="90" stroke="#334155" strokeWidth="1" />
                    <line x1="24" y1="530" x2="336" y2="530" stroke="#334155" strokeWidth="1" />
                  </svg>

                  <div className="absolute inset-x-5 top-10 space-y-2">
                    <p className="text-[11px] font-mono text-blue-300/90 tabular-nums">
                      {activeScene
                        ? `Scene ${activeScene.sceneNumber} / ${scenes.length} · ${activeScene.durationSeconds}s`
                        : `Scene 1 · ${mediaRule.styleName}`}
                    </p>
                    <h3 className="font-display text-sm font-semibold text-white leading-snug">
                      {storyTitle || profile.name}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-5">
                      {activeScene
                        ? activeScene.visualAction
                        : 'Run Step 1 and Step 2 to populate live scene visual cues, narration, and motion prompts inside this 9:16 stage.'}
                    </p>
                  </div>
                </>
              )}
            </div>

            {/* Layer 2: Preset-Scoped Watermark Overlay */}
            {mediaRule.watermark.videoMode !== 'none' && mediaRule.watermark.text && (
              <div
                className={`pointer-events-none absolute inset-0 overflow-hidden flex ${
                  mediaRule.watermark.videoMode === 'vertical-loop'
                    ? 'items-center justify-center'
                    : 'items-end justify-center pb-24'
                }`}
                aria-hidden="true"
              >
                {mediaRule.watermark.videoMode === 'vertical-loop' ? (
                  <div
                    className={`w-full h-full flex flex-col items-center justify-around ${
                      isPlaying ? 'animate-watermark-loop' : ''
                    }`}
                    style={{ opacity: watermarkOpacity }}
                  >
                    <span className="font-display text-xl font-bold tracking-[0.22em] text-white uppercase -rotate-12 whitespace-nowrap">
                      {mediaRule.watermark.text}
                    </span>
                    <span className="font-display text-xl font-bold tracking-[0.22em] text-white uppercase -rotate-12 whitespace-nowrap">
                      {mediaRule.watermark.text}
                    </span>
                  </div>
                ) : (
                  <span
                    className="font-display text-xs font-semibold tracking-widest text-white uppercase"
                    style={{ opacity: watermarkOpacity }}
                  >
                    {mediaRule.watermark.text}
                  </span>
                )}
              </div>
            )}

            {/* Layer 3: Safe Lower-Third Subtitle Pill */}
            {mediaRule.subtitleRule.enabled && (
              <div className="absolute inset-x-4 bottom-12 flex justify-center pointer-events-none">
                <div className="bg-black/80 backdrop-blur-xs border border-white/15 rounded-lg px-3.5 py-2 text-center max-w-[92%]">
                  <p className="text-xs font-semibold text-white leading-snug">
                    {activeScene
                      ? activeScene.subtitles || activeScene.narration
                      : 'Synced lower-third subtitle preview appears here.'}
                  </p>
                </div>
              </div>
            )}

            {/* Safe Margin Bottom Label */}
            <div className="absolute inset-x-0 bottom-3 text-center pointer-events-none">
              <span className="text-[10px] font-mono text-slate-400/80">
                {mediaRule.videoResolution.width}×{mediaRule.videoResolution.height} Safe Zone
                &middot; {Math.round(watermarkOpacity * 100)}%
              </span>
            </div>
          </div>

          {/* Preview Controls */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsPlaying((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause Motion' : 'Play Motion'}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={scenes.length === 0 || activeSceneIndex <= 0}
                onClick={() => onSelectSceneIndex(Math.max(0, activeSceneIndex - 1))}
                aria-label="Previous scene"
                className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono text-slate-300 px-1.5 tabular-nums">
                {scenes.length > 0 ? `${activeSceneIndex + 1}/${scenes.length}` : '0/0'}
              </span>
              <button
                type="button"
                disabled={scenes.length === 0 || activeSceneIndex >= scenes.length - 1}
                onClick={() =>
                  onSelectSceneIndex(Math.min(scenes.length - 1, activeSceneIndex + 1))
                }
                aria-label="Next scene"
                className="p-1.5 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {activeScene && (
            <div className="border-t border-slate-800/80 pt-3 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-slate-300">
                <Video className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <span>{activeScene.cameraMotion}</span>
              </div>
              <div className="flex items-start gap-2 text-slate-400">
                <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  {activeScene.bgmCue} &middot; {activeScene.sfxCue}
                </span>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* 4:5 6-Panel Comic Preview with Preset-Scoped Watermark */}
          <div className="relative mx-auto w-full max-w-[310px] aspect-[4/5] rounded-xl overflow-hidden border border-slate-700/80 bg-[#080C14] p-2.5">
            <div className="grid grid-cols-2 grid-rows-3 gap-2 w-full h-full">
              {displayPanels.map((panel) => {
                const panelImgUrl = comicPanels[panel.panelNumber]?.objectUrl || null;
                return (
                  <div
                    key={panel.panelNumber}
                    className="relative bg-[#131B2B] border border-slate-700/70 rounded-md p-2 flex flex-col justify-between overflow-hidden"
                  >
                    {panelImgUrl && (
                      <img
                        src={panelImgUrl}
                        alt={`Panel ${panel.panelNumber}`}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    <span className="relative z-10 text-[10px] font-mono text-blue-300 bg-black/60 px-1 rounded w-fit tabular-nums">
                      P{panel.panelNumber}
                    </span>
                    {!panelImgUrl && (
                      <p className="relative z-10 text-[10px] text-slate-300 line-clamp-2 leading-tight">
                        {panel.visualPrompt}
                      </p>
                    )}
                    <div className="relative z-10 bg-white/95 text-slate-900 rounded px-1.5 py-0.5 text-[10px] font-medium leading-tight line-clamp-2">
                      {panel.captionOrDialogue}
                    </div>
                  </div>
                );
              })}
            </div>

            {mediaRule.watermark.comicMode !== 'none' && mediaRule.watermark.text && (
              <div
                className={`pointer-events-none absolute inset-0 flex ${
                  mediaRule.watermark.comicMode === 'diagonal-center'
                    ? 'items-center justify-center'
                    : 'items-end justify-end p-3'
                }`}
                style={{ opacity: watermarkOpacity }}
                aria-hidden="true"
              >
                <span
                  className={`font-display font-bold tracking-[0.2em] text-white uppercase whitespace-nowrap ${
                    mediaRule.watermark.comicMode === 'diagonal-center'
                      ? 'text-2xl -rotate-30'
                      : 'text-xs'
                  }`}
                >
                  {mediaRule.watermark.text}
                </span>
              </div>
            )}
          </div>

          <p className="text-xs text-slate-400 text-center">
            {profile.comicWatermarkStyle} &middot; {Math.round(watermarkOpacity * 100)}% opacity
            &middot; {mediaRule.styleName}
          </p>
        </div>
      )}
    </aside>
  );
}
