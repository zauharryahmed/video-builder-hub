import type { PresetMediaRule } from '../config/presetMediaRules';
import type { ComicPanel, MediaAssetState, SceneBreakdown } from '../types/studio';

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load generated image asset.'));
    img.src = src;
  });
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

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  scaleFactor = 1,
  offsetX = 0,
  offsetY = 0
) {
  const imgRatio = img.width / img.height;
  const targetRatio = targetW / targetH;
  let drawW = targetW;
  let drawH = targetH;

  if (imgRatio > targetRatio) {
    drawH = targetH * scaleFactor;
    drawW = drawH * imgRatio;
  } else {
    drawW = targetW * scaleFactor;
    drawH = drawW / imgRatio;
  }

  const dx = (targetW - drawW) / 2 + offsetX;
  const dy = (targetH - drawH) / 2 + offsetY;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function drawFallbackSceneCard(
  ctx: CanvasRenderingContext2D,
  scene: SceneBreakdown,
  rule: PresetMediaRule,
  w: number,
  h: number
) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#132038');
  grad.addColorStop(0.55, '#0F172A');
  grad.addColorStop(1, '#070B12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle vector geometric framing
  ctx.strokeStyle = 'rgba(96, 165, 250, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.34, 150, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#60A5FA';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`SCENE ${scene.sceneNumber} · ${rule.styleName.toUpperCase()}`, w / 2, 140);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  const lines = wrapLines(ctx, scene.visualAction, w - 120).slice(0, 6);
  lines.forEach((line, idx) => {
    ctx.fillText(line, w / 2, h * 0.36 + idx * 42);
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

  const maxBoxWidth = w - 96;
  const lines = wrapLines(ctx, text, maxBoxWidth - 48).slice(0, 3);
  const lineHeight = 40;
  const boxHeight = lines.length * lineHeight + 34;
  const boxWidth = Math.min(
    maxBoxWidth,
    Math.max(...lines.map((l) => ctx.measureText(l).width)) + 56
  );

  const boxX = (w - boxWidth) / 2;
  const boxY = h - 190 - boxHeight / 2;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 16);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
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
    const cycleDuration = 10; // smooth 10s bottom-to-top loop
    const progress = (elapsedSeconds % cycleDuration) / cycleDuration;
    const yPrimary = h + 80 - progress * (h + 160);
    const ySecondary = yPrimary + (h + 160) * 0.5;

    for (const yPos of [yPrimary, ySecondary > h + 80 ? ySecondary - (h + 160) : ySecondary]) {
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
  sceneImages: Record<number, MediaAssetState>;
  sceneAudios: Record<number, MediaAssetState>;
  rule: PresetMediaRule;
  onProgress: (pct: number) => void;
}): Promise<{
  objectUrl: string;
  mimeType: string;
  fileExtension: 'mp4' | 'webm';
}> {
  const { scenes, sceneImages, sceneAudios, rule, onProgress } = params;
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

  // Preload images
  const loadedImages = new Map<number, HTMLImageElement>();
  for (const scene of scenes) {
    const asset = sceneImages[scene.sceneNumber];
    if (asset?.objectUrl) {
      try {
        const img = await loadImageElement(asset.objectUrl);
        loadedImages.set(scene.sceneNumber, img);
      } catch {
        // Fallback to styled card if an individual image fails
      }
    }
  }

  onProgress(12);

  // Setup AudioContext + silent bed + decoded scene TTS buffers
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  // Keep audio track alive throughout recording
  const silentGain = audioCtx.createGain();
  silentGain.gain.value = 0;
  const keepAliveOsc = audioCtx.createOscillator();
  keepAliveOsc.connect(silentGain);
  silentGain.connect(dest);
  keepAliveOsc.start();

  const decodedBuffers = new Map<number, AudioBuffer>();
  for (const scene of scenes) {
    const audioAsset = sceneAudios[scene.sceneNumber];
    if (audioAsset?.objectUrl) {
      try {
        const resp = await fetch(audioAsset.objectUrl);
        const arrayBuf = await resp.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(arrayBuf);
        decodedBuffers.set(scene.sceneNumber, decoded);
      } catch {
        // Ignore broken audio clip and continue silently for this scene
      }
    }
  }

  // Compute timeline segments synced to audio duration when longer
  const segments = scenes.map((scene) => {
    const audioBuf = decodedBuffers.get(scene.sceneNumber);
    const dur = Math.max(scene.durationSeconds || 4, audioBuf ? audioBuf.duration + 0.35 : 0);
    return {
      scene,
      durationSec: dur,
      image: loadedImages.get(scene.sceneNumber) || null,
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

  // Schedule TTS audio clips on exact AudioContext timeline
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

  // Render frames in real time at ~30fps
  const startMs = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsedSec = (performance.now() - startMs) / 1000;
      if (elapsedSec >= totalDurationSec) {
        resolve();
        return;
      }

      // Find active segment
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

      const segProgress = Math.min(1, segLocalSec / Math.max(0.1, currentSeg.durationSec));
      ctx.clearRect(0, 0, width, height);

      if (currentSeg.image) {
        const scale = 1.0 + segProgress * 0.06;
        const driftX = (segProgress - 0.5) * 18;
        drawCoverImage(ctx, currentSeg.image, width, height, scale, driftX, 0);
      } else {
        drawFallbackSceneCard(ctx, currentSeg.scene, rule, width, height);
      }

      if (rule.subtitleRule.enabled) {
        const subText = currentSeg.scene.subtitles || currentSeg.scene.narration;
        drawLowerThirdSubtitle(ctx, subText, width, height);
      }

      drawPresetWatermark(ctx, rule, width, height, elapsedSec);

      onProgress(Math.min(98, Math.round(15 + (elapsedSec / totalDurationSec) * 83)));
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

export async function renderComicSheetBlobUrl(params: {
  panels: ComicPanel[];
  comicPanels: Record<number, MediaAssetState>;
  rule: PresetMediaRule;
}): Promise<string> {
  const { panels, comicPanels, rule } = params;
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

    const asset = comicPanels[panel.panelNumber];
    if (asset?.objectUrl) {
      try {
        const img = await loadImageElement(asset.objectUrl);
        ctx.save();
        ctx.translate(x, y);
        drawCoverImage(ctx, img, cellW, cellH, 1, 0, 0);
        ctx.restore();
      } catch {
        ctx.fillStyle = '#162033';
        ctx.fillRect(x, y, cellW, cellH);
      }
    } else {
      ctx.fillStyle = '#162033';
      ctx.fillRect(x, y, cellW, cellH);
    }

    // Speech / caption banner at bottom of panel
    if (panel.captionOrDialogue) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fillRect(x + 12, y + cellH - 74, cellW - 24, 62);
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      const lines = wrapLines(ctx, panel.captionOrDialogue, cellW - 44).slice(0, 2);
      lines.forEach((line, lIdx) => {
        ctx.fillText(line, x + 22, y + cellH - 48 + lIdx * 22);
      });
    }

    ctx.restore();

    ctx.strokeStyle = '#334155';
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
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to export comic PNG.'))), 'image/png');
  });
  return URL.createObjectURL(blob);
}
