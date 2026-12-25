import { ensureSharedAudioContext } from './localVoiceFallback';
import type { BatchAudioMeta, SceneBreakdown, UploadedSceneAudio } from '../types/studio';

function countWords(text: string): number {
  return Math.max(1, text.trim().split(/\s+/).filter(Boolean).length);
}

/**
 * Encodes a sample range of a decoded AudioBuffer as a mono 16-bit RIFF WAV Blob URL
 * strictly in memory (zero localStorage or network calls).
 */
function encodeAudioBufferSliceToWavBlobUrl(
  sourceBuffer: AudioBuffer,
  startSample: number,
  endSample: number
): string {
  const safeStart = Math.max(0, Math.min(sourceBuffer.length - 1, Math.floor(startSample)));
  const safeEnd = Math.max(safeStart + 1, Math.min(sourceBuffer.length, Math.floor(endSample)));
  const numSamples = safeEnd - safeStart;
  const numChannels = sourceBuffer.numberOfChannels;
  const sampleRate = sourceBuffer.sampleRate;
  const bytesPerSample = 2;
  const dataByteLength = numSamples * bytesPerSample;

  const wavBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(wavBuffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono mixdown keeps Blob memory light
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(sourceBuffer.getChannelData(c));
  }

  // Gentle 8ms anti-click fade on slice boundaries
  const fadeSamples = Math.min(Math.floor(numSamples * 0.08), Math.floor(sampleRate * 0.008));

  for (let i = 0; i < numSamples; i++) {
    let sum = 0;
    for (let c = 0; c < numChannels; c++) {
      sum += channels[c][safeStart + i];
    }
    let sample = sum / numChannels;

    if (i < fadeSamples) {
      sample *= i / Math.max(1, fadeSamples);
    } else if (i > numSamples - fadeSamples) {
      sample *= (numSamples - i) / Math.max(1, fadeSamples);
    }

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export interface BatchAudioUploadResult {
  meta: BatchAudioMeta;
  sceneAudios: Record<number, UploadedSceneAudio>;
  sceneDurations: Record<number, number>;
}

/**
 * Processes an uploaded narration batch (either 1 combined audio file proportionally
 * sliced across the batch scenes by narration word count, or multiple sequential files).
 */
export async function processBatchNarrationUpload(params: {
  batchIndex: number;
  batchScenes: SceneBreakdown[];
  files: File[];
}): Promise<BatchAudioUploadResult> {
  const { batchIndex, batchScenes, files } = params;
  if (batchScenes.length === 0) {
    throw new Error('No scenes are available in this batch yet.');
  }
  if (files.length === 0) {
    throw new Error('Select at least one MP3 or WAV audio file.');
  }

  const audioCtx = await ensureSharedAudioContext();
  const sceneAudios: Record<number, UploadedSceneAudio> = {};
  const sceneDurations: Record<number, number> = {};

  if (files.length === 1) {
    // Mode (a): Single combined audio file sliced proportionally by narration word count
    const file = files[0];
    const arrayBuf = await file.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));

    if (decoded.length === 0 || decoded.duration <= 0.1) {
      throw new Error(`"${file.name}" does not contain valid audio duration.`);
    }

    const weights = batchScenes.map((s) =>
      countWords(s.narration || s.subtitles || s.visualAction)
    );
    const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;

    let sampleCursor = 0;
    for (let i = 0; i < batchScenes.length; i++) {
      const scene = batchScenes[i];
      const isLast = i === batchScenes.length - 1;
      const sliceSamples = isLast
        ? decoded.length - sampleCursor
        : Math.max(1, Math.round((weights[i] / totalWeight) * decoded.length));
      const endSample = Math.min(decoded.length, sampleCursor + sliceSamples);
      const durationSec = Math.max(
        0.5,
        Math.round(((endSample - sampleCursor) / decoded.sampleRate) * 10) / 10
      );

      const objectUrl = encodeAudioBufferSliceToWavBlobUrl(decoded, sampleCursor, endSample);
      sceneAudios[scene.sceneNumber] = {
        objectUrl,
        durationSec,
        sourceLabel: `${file.name} (slice ${i + 1}/${batchScenes.length})`,
        batchIndex,
      };
      sceneDurations[scene.sceneNumber] = Math.max(1, Math.round(durationSec * 10) / 10);
      sampleCursor = endSample;
    }

    return {
      meta: {
        batchIndex,
        mode: 'combined-sliced',
        sourceLabel: file.name,
        mappedCount: batchScenes.length,
        totalCount: batchScenes.length,
        sceneNumbers: batchScenes.map((s) => s.sceneNumber),
      },
      sceneAudios,
      sceneDurations,
    };
  }

  // Mode (b): Multiple audio files sorted naturally and mapped sequentially to batch scenes
  const sorted = [...files].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );
  const mapCount = Math.min(sorted.length, batchScenes.length);
  const mappedSceneNumbers: number[] = [];

  for (let i = 0; i < mapCount; i++) {
    const file = sorted[i];
    const scene = batchScenes[i];
    const arrayBuf = await file.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
    const durationSec = Math.max(0.5, Math.round(decoded.duration * 10) / 10);

    const objectUrl = URL.createObjectURL(file);
    sceneAudios[scene.sceneNumber] = {
      objectUrl,
      durationSec,
      sourceLabel: file.name,
      batchIndex,
    };
    sceneDurations[scene.sceneNumber] = Math.max(1, Math.round(durationSec * 10) / 10);
    mappedSceneNumbers.push(scene.sceneNumber);
  }

  return {
    meta: {
      batchIndex,
      mode: 'multi-file',
      sourceLabel: `${mapCount} audio file${mapCount === 1 ? '' : 's'}`,
      mappedCount: mapCount,
      totalCount: batchScenes.length,
      sceneNumbers: mappedSceneNumbers,
    },
    sceneAudios,
    sceneDurations,
  };
}
