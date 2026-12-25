import type { PresetMediaRule } from '../config/presetMediaRules';
import type { ComicPanel, MediaAssetState, SceneBreakdown } from '../types/studio';

interface CartoonPalette {
  skyTop: string;
  skyBottom: string;
  midground: string;
  foreground: string;
  accent: string;
  shirt: string;
  skin: string;
  hair: string;
}

const CARTOON_PALETTES: CartoonPalette[] = [
  {
    skyTop: '#1D4ED8',
    skyBottom: '#60A5FA',
    midground: '#1E3A8A',
    foreground: '#0F172A',
    accent: '#FACC15',
    shirt: '#EF4444',
    skin: '#FDBA74',
    hair: '#1E293B',
  },
  {
    skyTop: '#0F766E',
    skyBottom: '#2DD4BF',
    midground: '#115E59',
    foreground: '#134E4A',
    accent: '#FDE047',
    shirt: '#3B82F6',
    skin: '#FED7AA',
    hair: '#0F172A',
  },
  {
    skyTop: '#7C2D12',
    skyBottom: '#FB923C',
    midground: '#431407',
    foreground: '#1C1917',
    accent: '#38BDF8',
    shirt: '#F59E0B',
    skin: '#FDBA74',
    hair: '#292524',
  },
  {
    skyTop: '#1E1B4B',
    skyBottom: '#4338CA',
    midground: '#312E81',
    foreground: '#0F172A',
    accent: '#F43F5E',
    shirt: '#10B981',
    skin: '#FED7AA',
    hair: '#111827',
  },
];

function getPaletteForIndex(index: number): CartoonPalette {
  return CARTOON_PALETTES[Math.abs(index) % CARTOON_PALETTES.length];
}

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
 * Supports subtle parallax pan/zoom/drift via `segProgress` (0..1).
 */
export function drawVectorCartoonSceneFrame(params: {
  ctx: CanvasRenderingContext2D;
  scene: SceneBreakdown;
  rule: PresetMediaRule;
  width: number;
  height: number;
  segProgress: number;
  storyTitle?: string;
}): void {
  const { ctx, scene, width: w, height: h, segProgress, storyTitle } = params;
  const palette = getPaletteForIndex(scene.sceneNumber - 1);

  const zoom = 1 + segProgress * 0.04;
  const panX = (segProgress - 0.5) * 18;
  const bobY = Math.sin(segProgress * Math.PI * 2) * 5;

  // 1. Flat vector gradient sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, palette.skyTop);
  skyGrad.addColorStop(0.68, palette.skyBottom);
  skyGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2 + panX * 0.4, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-w / 2, -h / 2);

  // 2. Flat cartoon sun / moon disc + crisp cel-shaded clouds
  ctx.fillStyle = palette.accent;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.2, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Flat geometric vector cloud silhouettes
  const cloudPositions = [
    { x: w * 0.16, y: h * 0.18, s: 1 },
    { x: w * 0.62, y: h * 0.29, s: 0.78 },
  ];
  for (const cp of cloudPositions) {
    ctx.save();
    ctx.translate(cp.x - panX * 0.3, cp.y);
    ctx.scale(cp.s, cp.s);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-65, -18, 130, 36, 18);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-22, -16, 26, Math.PI, 0);
    ctx.arc(16, -20, 30, Math.PI, 0);
    ctx.fill();
    ctx.restore();
  }

  // 3. Midground flat vector city / landscape skyline with crisp 2D outlines
  ctx.fillStyle = palette.midground;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 5;
  const horizonY = h * 0.57;
  const buildings = [
    { x: -20, bw: 130, bh: 210 },
    { x: 100, bw: 115, bh: 270 },
    { x: 205, bw: 140, bh: 185 },
    { x: 335, bw: 135, bh: 295 },
    { x: 460, bw: 120, bh: 225 },
    { x: 570, bw: 170, bh: 255 },
  ];
  for (const b of buildings) {
    ctx.fillRect(b.x, horizonY - b.bh, b.bw, b.bh + 80);
    ctx.strokeRect(b.x, horizonY - b.bh, b.bw, b.bh + 80);
    // Flat vector window grid
    ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
    for (let wy = horizonY - b.bh + 24; wy < horizonY - 30; wy += 42) {
      for (let wx = b.x + 20; wx < b.x + b.bw - 32; wx += 36) {
        ctx.fillRect(wx, wy, 18, 24);
      }
    }
    ctx.fillStyle = palette.midground;
  }

  // 4. Foreground flat stage ground
  ctx.fillStyle = palette.foreground;
  ctx.fillRect(-40, horizonY, w + 80, h - horizonY + 80);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-40, horizonY);
  ctx.lineTo(w + 40, horizonY);
  ctx.stroke();

  // 5. Expressive Flat-Style 2D Vector Cartoon Character bust/figure
  const charX = w * 0.5 + panX * 0.55;
  const charY = h * 0.58 + bobY;
  ctx.save();
  ctx.translate(charX, charY);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 6;

  // Shoulders / torso
  ctx.fillStyle = palette.shirt;
  ctx.beginPath();
  ctx.roundRect(-105, 16, 210, 175, 52);
  ctx.fill();
  ctx.stroke();

  // Flat cel-shaded jacket lapel / collar highlight
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(-36, 16);
  ctx.lineTo(0, 68);
  ctx.lineTo(36, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Neck
  ctx.fillStyle = palette.skin;
  ctx.fillRect(-24, -18, 48, 44);
  ctx.strokeRect(-24, -18, 48, 44);

  // Cartoon head
  ctx.fillStyle = palette.skin;
  ctx.beginPath();
  ctx.arc(0, -82, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Stylized flat vector hair cap
  ctx.fillStyle = palette.hair;
  ctx.beginPath();
  ctx.arc(0, -96, 74, Math.PI * 0.96, Math.PI * 2.04);
  ctx.lineTo(54, -84);
  ctx.lineTo(14, -106);
  ctx.lineTo(-22, -88);
  ctx.lineTo(-68, -90);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Expressive eyes & mouth (alternates expression per scene)
  ctx.fillStyle = '#0F172A';
  const lookOffset = scene.sceneNumber % 2 === 0 ? 4 : -4;
  ctx.beginPath();
  ctx.arc(-24 + lookOffset, -76, 8, 0, Math.PI * 2);
  ctx.arc(24 + lookOffset, -76, 8, 0, Math.PI * 2);
  ctx.fill();

  // Brows
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-38, -96);
  ctx.lineTo(-10, scene.sceneNumber % 3 === 0 ? -92 : -100);
  ctx.moveTo(10, scene.sceneNumber % 3 === 0 ? -92 : -100);
  ctx.lineTo(38, -96);
  ctx.stroke();

  // Mouth
  ctx.beginPath();
  if (scene.sceneNumber % 3 === 1) {
    ctx.arc(0, -48, 16, 0.1 * Math.PI, 0.9 * Math.PI);
  } else if (scene.sceneNumber % 3 === 2) {
    ctx.ellipse(0, -46, 12, 10, 0, 0, Math.PI * 2);
  } else {
    ctx.moveTo(-16, -46);
    ctx.lineTo(16, -48);
  }
  ctx.stroke();

  ctx.restore();
  ctx.restore();

  // 6. Top Scene Visual Beat Banner (clean cartoon title card)
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(36, 44, w - 72, 148, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = palette.accent;
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  const headerLabel = storyTitle
    ? `SCENE ${scene.sceneNumber} · ${storyTitle.slice(0, 28)}`
    : `SCENE ${scene.sceneNumber} · ${scene.durationSeconds}S`;
  ctx.fillText(headerLabel.toUpperCase(), 60, 82);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 23px "Plus Jakarta Sans", sans-serif';
  const actionLines = wrapLines(ctx, scene.visualAction, w - 120).slice(0, 3);
  actionLines.forEach((line, idx) => {
    ctx.fillText(line, 60, 118 + idx * 30);
  });
  ctx.restore();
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
  const lineHeight = 40;
  const boxHeight = lines.length * lineHeight + 34;
  const boxWidth = Math.min(
    maxBoxWidth,
    Math.max(...lines.map((l) => ctx.measureText(l).width)) + 56
  );

  const boxX = (w - boxWidth) / 2;
  const boxY = h - 190 - boxHeight / 2;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 16);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  lines.forEach((line, idx) => {
    const lineY = boxY + 28 + idx * lineHeight + 8;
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
    segProgress: 0.35,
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
    const palette = getPaletteForIndex(i);
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = padding + col * (cellW + gap);
    const y = padding + row * (cellH + gap);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cellW, cellH, 12);
    ctx.clip();

    // Flat-style 2D cartoon panel backdrop
    const grad = ctx.createLinearGradient(x, y, x, y + cellH);
    grad.addColorStop(0, palette.skyTop);
    grad.addColorStop(0.7, palette.skyBottom);
    grad.addColorStop(1, palette.foreground);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, cellW, cellH);

    // Simple vector horizon + character silhouette inside panel
    ctx.fillStyle = palette.midground;
    ctx.fillRect(x, y + cellH * 0.56, cellW, cellH * 0.44);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;

    const cx = x + cellW * 0.5;
    const cy = y + cellH * 0.54;
    ctx.fillStyle = palette.shirt;
    ctx.beginPath();
    ctx.roundRect(cx - 54, cy + 8, 108, 92, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = palette.skin;
    ctx.beginPath();
    ctx.arc(cx, cy - 32, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = palette.hair;
    ctx.beginPath();
    ctx.arc(cx, cy - 40, 39, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Panel badge
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(x + 12, y + 12, 58, 28);
    ctx.fillStyle = palette.accent;
    ctx.font = '700 16px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`P${panel.panelNumber}`, x + 41, y + 31);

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
