import { useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, Video } from 'lucide-react';
import type { ComicPanel, PageProfile, SceneBreakdown } from '../types/studio';

interface PreviewStageProps {
  profile: PageProfile;
  storyTitle?: string;
  scenes: SceneBreakdown[];
  activeSceneIndex: number;
  onSelectSceneIndex: (index: number) => void;
  panels: ComicPanel[];
}

export function PreviewStage({
  profile,
  storyTitle,
  scenes,
  activeSceneIndex,
  onSelectSceneIndex,
  panels,
}: PreviewStageProps) {
  const [mode, setMode] = useState<'video' | 'comic'>('video');
  const [isPlaying, setIsPlaying] = useState(true);

  const activeScene = scenes[activeSceneIndex] || null;
  const watermarkOpacity = Math.min(1, Math.max(0.05, profile.watermarkOpacity / 100));

  const fallbackPanels: ComicPanel[] = Array.from({ length: 6 }, (_, i) => ({
    panelNumber: i + 1,
    visualPrompt: `Panel ${i + 1} (${profile.visualStyle})`,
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
            {mode === 'video' ? '9:16 Vertical (720×1280)' : '4:5 Comic Sheet (6-Panel)'}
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
            {/* Layer 1: Static Scene Placeholder + Subtle Pan/Zoom/Drift */}
            <div
              className={`absolute inset-0 ${
                isPlaying ? 'animate-scene-drift' : ''
              }`}
            >
              <div className="absolute inset-0 bg-gradient-to-b from-slate-800/70 via-[#0E1726] to-[#070B12]" />
              {/* Vector-styled compositional stage lines */}
              <svg
                viewBox="0 0 360 640"
                className="w-full h-full opacity-35"
                aria-hidden="true"
              >
                <circle cx="180" cy="210" r="96" fill="none" stroke="#60A5FA" strokeWidth="1.5" />
                <circle cx="180" cy="210" r="56" fill="none" stroke="#94A3B8" strokeWidth="1" strokeDasharray="4 4" />
                <path d="M0 440 Q180 390 360 440 L360 640 L0 640 Z" fill="#1E293B" />
                <line x1="24" y1="90" x2="336" y2="90" stroke="#334155" strokeWidth="1" />
                <line x1="24" y1="530" x2="336" y2="530" stroke="#334155" strokeWidth="1" />
              </svg>

              <div className="absolute inset-x-5 top-10 space-y-2">
                <p className="text-[11px] font-mono text-blue-300/90 tabular-nums">
                  {activeScene
                    ? `Scene ${activeScene.sceneNumber} / ${scenes.length} · ${activeScene.durationSeconds}s`
                    : `Scene 1 · ${profile.visualStyle}`}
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
            </div>

            {/* Layer 2: Animated Continuous Vertical Looping Watermark (Bottom-to-Top) */}
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden flex items-center justify-center"
              aria-hidden="true"
            >
              <div
                className={`w-full h-full flex flex-col items-center justify-around ${
                  isPlaying ? 'animate-watermark-loop' : ''
                }`}
                style={{ opacity: watermarkOpacity }}
              >
                <span className="font-display text-xl font-bold tracking-[0.22em] text-white uppercase -rotate-12 whitespace-nowrap">
                  {profile.watermarkText}
                </span>
                <span className="font-display text-xl font-bold tracking-[0.22em] text-white uppercase -rotate-12 whitespace-nowrap">
                  {profile.watermarkText}
                </span>
              </div>
            </div>

            {/* Layer 3: Safe Lower-Third Subtitle Pill */}
            <div className="absolute inset-x-4 bottom-12 flex justify-center pointer-events-none">
              <div className="bg-black/80 backdrop-blur-xs border border-white/15 rounded-lg px-3.5 py-2 text-center max-w-[92%]">
                <p className="text-xs font-semibold text-white leading-snug">
                  {activeScene
                    ? activeScene.subtitles || activeScene.narration
                    : 'Synced lower-third subtitle preview appears here.'}
                </p>
              </div>
            </div>

            {/* Safe Margin Bottom Label */}
            <div className="absolute inset-x-0 bottom-3 text-center pointer-events-none">
              <span className="text-[10px] font-mono text-slate-400/80">
                720×1280 Safe Zone &middot; {profile.watermarkOpacity}% Loop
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
          {/* 4:5 6-Panel Comic Preview with Static Diagonal Center Watermark */}
          <div className="relative mx-auto w-full max-w-[310px] aspect-[4/5] rounded-xl overflow-hidden border border-slate-700/80 bg-[#080C14] p-2.5">
            <div className="grid grid-cols-2 grid-rows-3 gap-2 w-full h-full">
              {displayPanels.map((panel) => (
                <div
                  key={panel.panelNumber}
                  className="relative bg-[#131B2B] border border-slate-700/70 rounded-md p-2 flex flex-col justify-between overflow-hidden"
                >
                  <span className="text-[10px] font-mono text-blue-400 tabular-nums">
                    P{panel.panelNumber}
                  </span>
                  <p className="text-[10px] text-slate-300 line-clamp-2 leading-tight">
                    {panel.visualPrompt}
                  </p>
                  <div className="bg-white/95 text-slate-900 rounded px-1.5 py-0.5 text-[10px] font-medium leading-tight line-clamp-2">
                    {panel.captionOrDialogue}
                  </div>
                </div>
              ))}
            </div>

            {/* Static Diagonal Center Watermark */}
            <div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              style={{ opacity: watermarkOpacity }}
              aria-hidden="true"
            >
              <span className="font-display text-2xl font-bold tracking-[0.2em] text-white uppercase -rotate-30 whitespace-nowrap">
                {profile.watermarkText}
              </span>
            </div>
          </div>

          <p className="text-xs text-slate-400 text-center">
            {profile.comicWatermarkStyle} &middot; {profile.watermarkOpacity}% opacity &middot;{' '}
            {profile.visualStyle}
          </p>
        </div>
      )}
    </aside>
  );
}
