import type { PresetMediaRule } from '../config/presetMediaRules';
import type { ComicPanel, MediaAssetState, SceneBreakdown } from '../types/studio';
import { renderSceneVectorComposition } from './vectorSceneEngine';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Draws a Flat-Style 2D Vector Cartoon scene directly onto a 2D Canvas.
 * Clean vector artwork only — zero prompt/debug text overlays.
 */
export function drawVectorCartoonSceneFrame(params: {
  ctx: CanvasRenderingContext2D;
  scene: SceneBreakdown;
  rule: PresetMediaRule;
  width: number;
  height: number;
  segProgress: number;
  elapsedSeconds?: number;
  storyTitle?: string;
}): void {
  renderSceneVectorComposition({
    ctx: params.ctx,
    scene: params.scene,
    rule: params.rule,
    width: params.width,
    height: params.height,
    segProgress: params.segProgress,
    elapsedSeconds: params.elapsedSeconds,
  });
}

function drawLowerThirdSubtitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  w: number,
  h: number
) {
  if (!text.trim()) return;
  ctx.save();
  ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxBoxWidth = w - 88;
  const lines = wrapLines(ctx, text, maxBoxWidth - 48).slice(0, 3);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }
  const lineHeight = 40;
  const padY = 18;
  const boxHeight = lines.length * lineHeight + padY * 2;
  const boxWidth = Math.min(
    maxBoxWidth,
    Math.max(...lines.map((l) => ctx.measureText(l).width)) + 56
  );

  const boxX = (w - boxWidth) / 2;
  const maxSafeBottom = h - 76;
  const boxY = Math.min(maxSafeBottom - boxHeight, h - 185 - boxHeight / 2);

  ctx.fillStyle = 'rgba(9, 13, 24, 0.88)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 16);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  lines.forEach((line, idx) => {
    const lineY = boxY + padY + lineHeight * (idx + 0.5);
    ctx.fillText(line, w / 2, lineY);
  });
  ctx.restore();
}

function drawPresetWatermark(
  ctx: CanvasRenderingContext2D,
  rule: PresetMediaRule,
  w: number,
  h: number,
  elapsedSeconds: number
) {
  const text = rule.watermark.text.trim();
  if (!text || rule.watermark.videoMode === 'none') return;

  ctx.save();
  ctx.globalAlpha = rule.watermark.opacity;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (rule.watermark.videoMode === 'vertical-loop') {
    const cycleDuration = 10;
    const progress = (elapsedSeconds % cycleDuration) / cycleDuration;
    const yPrimary = h + 80 - progress * (h + 160);
    const ySecondary = yPrimary + (h + 160) * 0.5;

    for (const yPos of [
      yPrimary,
      ySecondary > h + 80 ? ySecondary - (h + 160) : ySecondary,
    ]) {
      ctx.save();
      ctx.translate(w / 2, yPos);
      ctx.rotate((-12 * Math.PI) / 180);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
  } else {
    ctx.fillText(text, w / 2, h - 54);
  }
  ctx.restore();
}

/**
 * Generates a memory-only PNG Blob URL representing a single 9:16 vector scene frame
 * for display inside the compilation queue (zero network or AI image API calls).
 */
export async function renderVectorSceneFrameBlobUrl(params: {
  scene: SceneBreakdown;
  rule: PresetMediaRule;
  storyTitle?: string;
}): Promise<string> {
  const { scene, rule, storyTitle } = params;
  const w = 360;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.save();
  ctx.scale(0.5, 0.5);
  drawVectorCartoonSceneFrame({
    ctx,
    scene,
    rule,
    width: 720,
    height: 1280,
    segProgress: 0.42,
    elapsedSeconds: scene.sceneNumber * 2.5,
    storyTitle,
  });
  if (rule.subtitleRule.enabled) {
    drawLowerThirdSubtitle(ctx, scene.subtitles || scene.narration, 720, 1280);
  }
  drawPresetWatermark(ctx, rule, 720, 1280, 2.5);
  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode scene thumbnail.'))),
      'image/png'
    );
  });
  return URL.createObjectURL(blob);
}

function pickRecorderMimeType(): { mimeType: string; fileExtension: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];

  for (const item of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(item.mimeType)) {
      return { mimeType: item.mimeType, fileExtension: item.ext };
    }
  }
  return { mimeType: 'video/webm', fileExtension: 'webm' };
}

export async function renderStoryVideoBlobUrl(params: {
  scenes: SceneBreakdown[];
  sceneAudios: Record<number, MediaAssetState>;
  sceneLocalAudioFallbacks?: Record<number, string>;
  rule: PresetMediaRule;
  storyTitle?: string;
  onProgress: (pct: number) => void;
}): Promise<{
  objectUrl: string;
  mimeType: string;
  fileExtension: 'mp4' | 'webm';
}> {
  const {
    scenes,
    sceneAudios,
    sceneLocalAudioFallbacks = {},
    rule,
    storyTitle,
    onProgress,
  } = params;
  if (scenes.length === 0) {
    throw new Error('Generate Scenes 1–8 or 9–16 before rendering the video.');
  }

  const width = rule.videoResolution.width;
  const height = rule.videoResolution.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  onProgress(5);

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0;
  const keepAliveOsc = audioCtx.createOscillator();
  keepAliveOsc.connect(silentGain);
  silentGain.connect(dest);
  keepAliveOsc.start();

  const decodedBuffers = new Map<number, AudioBuffer>();
  for (const scene of scenes) {
    const audioUrl =
      sceneAudios[scene.sceneNumber]?.objectUrl ||
      sceneLocalAudioFallbacks[scene.sceneNumber] ||
      null;
    if (audioUrl) {
      try {
        const resp = await fetch(audioUrl);
        const arrayBuf = await resp.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(arrayBuf);
        decodedBuffers.set(scene.sceneNumber, decoded);
      } catch {
        // Continue cleanly using scene.durationSeconds if an audio clip cannot decode
      }
    }
  }

  onProgress(12);

  const segments = scenes.map((scene) => {
    const audioBuf = decodedBuffers.get(scene.sceneNumber);
    const dur = Math.max(
      scene.durationSeconds || 4,
      audioBuf ? audioBuf.duration + 0.35 : 0
    );
    return {
      scene,
      durationSec: dur,
      audioBuffer: audioBuf || null,
    };
  });

  const totalDurationSec = segments.reduce((acc, s) => acc + s.durationSec, 0);

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const { mimeType, fileExtension } = pickRecorderMimeType();
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 3_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  const recordingPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => {
      reject(new Error('MediaRecorder failed during video encoding.'));
    };
  });

  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  recorder.start(250);

  let audioOffset = audioCtx.currentTime + 0.08;
  for (const seg of segments) {
    if (seg.audioBuffer) {
      const src = audioCtx.createBufferSource();
      src.buffer = seg.audioBuffer;
      src.connect(dest);
      src.start(audioOffset);
    }
    audioOffset += seg.durationSec;
  }

  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsedSec = (performance.now() - startMs) / 1000;
      if (elapsedSec >= totalDurationSec) {
        resolve();
        return;
      }

      let acc = 0;
      let currentSeg = segments[segments.length - 1];
      let segLocalSec = 0;
      for (const seg of segments) {
        if (elapsedSec <= acc + seg.durationSec) {
          currentSeg = seg;
          segLocalSec = Math.max(0, elapsedSec - acc);
          break;
        }
        acc += seg.durationSec;
      }

      const segProgress = Math.min(
        1,
        segLocalSec / Math.max(0.1, currentSeg.durationSec)
      );
      ctx.clearRect(0, 0, width, height);

      drawVectorCartoonSceneFrame({
        ctx,
        scene: currentSeg.scene,
        rule,
        width,
        height,
        segProgress,
        elapsedSeconds: elapsedSec,
        storyTitle,
      });

      if (rule.subtitleRule.enabled) {
        const subText = currentSeg.scene.subtitles || currentSeg.scene.narration;
        drawLowerThirdSubtitle(ctx, subText, width, height);
      }

      drawPresetWatermark(ctx, rule, width, height, elapsedSec);

      onProgress(
        Math.min(98, Math.round(15 + (elapsedSec / totalDurationSec) * 83))
      );
      requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  });

  recorder.stop();
  const videoBlob = await recordingPromise;
  keepAliveOsc.stop();
  await audioCtx.close();
  onProgress(100);

  return {
    objectUrl: URL.createObjectURL(videoBlob),
    mimeType,
    fileExtension,
  };
}

/**
 * Renders a 4:5 6-panel Flat-Style 2D Vector Cartoon comic sheet locally on 2D Canvas
 * with static 20% FB HIDEKI TAKERU watermark and returns a memory-only PNG Blob URL.
 */
export async function renderComicSheetBlobUrl(params: {
  panels: ComicPanel[];
  rule: PresetMediaRule;
}): Promise<string> {
  const { panels, rule } = params;
  const w = rule.comicResolution.width; // 1080
  const h = rule.comicResolution.height; // 1350

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 0, w, h);

  const padding = 28;
  const gap = 18;
  const cols = 2;
  const rows = 3;
  const cellW = (w - padding * 2 - gap * (cols - 1)) / cols;
  const cellH = (h - padding * 2 - gap * (rows - 1)) / rows;

  for (let i = 0; i < 6; i++) {
    const panel = panels[i] || {
      panelNumber: i + 1,
      visualPrompt: `Panel ${i + 1}`,
      captionOrDialogue: '',
    };
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padding + col * (cellW + gap);
    const y = padding + row * (cellH + gap);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cellW, cellH, 12);
    ctx.clip();

    // Render scene-aware 2D vector composition scaled into the comic panel viewport
    const scale = cellW / 720;
    const syntheticScene: SceneBreakdown = {
      sceneNumber: panel.panelNumber,
      durationSeconds: 4,
      visualAction: panel.visualPrompt,
      characterBibleRef: panel.visualPrompt,
      voiceBibleRef: '',
      cameraMotion: i % 3 === 1 ? 'close-up' : i % 3 === 2 ? 'low-angle dynamic' : 'wide room',
      parallaxCue: '',
      bgmCue: '',
      sfxCue: '',
      narration: panel.captionOrDialogue,
      subtitles: panel.captionOrDialogue,
    };

    ctx.save();
    ctx.translate(x, y - 240 * scale);
    ctx.scale(scale, scale);
    renderSceneVectorComposition({
      ctx,
      scene: syntheticScene,
      rule,
      width: 720,
      height: 1280,
      segProgress: 0.35,
    });
    ctx.restore();

    // Panel badge
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.fillRect(x + 12, y + 12, 54, 26);
    ctx.fillStyle = '#FACC15';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`P${panel.panelNumber}`, x + 39, y + 30);

    // Speech / caption banner
    if (panel.captionOrDialogue) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.fillRect(x + 12, y + cellH - 82, cellW - 24, 70);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 12, y + cellH - 82, cellW - 24, 70);

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      const lines = wrapLines(ctx, panel.captionOrDialogue, cellW - 44).slice(0, 2);
      lines.forEach((line, lIdx) => {
        ctx.fillText(line, x + 22, y + cellH - 52 + lIdx * 24);
      });
    }

    ctx.restore();

    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, cellW, cellH, 12);
    ctx.stroke();
  }

  // Static diagonal center watermark
  if (rule.watermark.text && rule.watermark.comicMode !== 'none') {
    ctx.save();
    ctx.globalAlpha = rule.watermark.opacity;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 58px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(w / 2, h / 2);
    if (rule.watermark.comicMode === 'diagonal-center') {
      ctx.rotate((-30 * Math.PI) / 180);
    }
    ctx.fillText(rule.watermark.text, 0, 0);
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export comic PNG.'))),
      'image/png'
    );
  });
  return URL.createObjectURL(blob);
}
