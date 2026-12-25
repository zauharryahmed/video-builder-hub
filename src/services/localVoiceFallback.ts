export function isWebSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopWebSpeech(): void {
  if (!isWebSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakSceneWithWebSpeech(params: {
  text: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}): void {
  if (!isWebSpeechSupported()) {
    params.onError?.();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(params.text);
  utterance.lang = 'en-US';
  utterance.rate = 1.04;
  utterance.pitch = 1.0;

  utterance.onstart = () => params.onStart?.();
  utterance.onend = () => params.onEnd?.();
  utterance.onerror = () => params.onError?.();

  window.speechSynthesis.speak(utterance);
}

let sharedExportAudioCtx: AudioContext | null = null;

/**
 * Returns a shared AudioContext unlocked on user gesture so MediaRecorder
 * captures live Web Audio tracks reliably across browsers.
 */
export async function ensureSharedAudioContext(): Promise<AudioContext> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable in this browser.');
  }

  if (!sharedExportAudioCtx || sharedExportAudioCtx.state === 'closed') {
    sharedExportAudioCtx = new AudioCtx();
  }

  if (sharedExportAudioCtx.state === 'suspended') {
    await sharedExportAudioCtx.resume();
  }

  return sharedExportAudioCtx;
}

const SCENE_CHORD_ROOTS = [
  [220.0, 261.63, 329.63], // A minor warm mystery
  [196.0, 246.94, 293.66], // G major lift
  [174.61, 220.0, 261.63], // F major wonder
  [164.81, 196.0, 246.94], // E minor tension
  [261.63, 329.63, 392.0], // C major clarity
];

function pickSceneChord(sceneNumber: number, cueText?: string): number[] {
  const lower = (cueText || '').toLowerCase();
  if (/alert|shock|urgent|danger|alarm|crash|bang|sudden/.test(lower)) {
    return [164.81, 233.08, 329.63]; // Tense diminished flavor
  }
  if (/magic|glow|spark|portal|wonder|enchant|mystic/.test(lower)) {
    return [261.63, 311.13, 392.0, 466.16]; // Shimmering minor 7th
  }
  return SCENE_CHORD_ROOTS[Math.abs(sceneNumber - 1) % SCENE_CHORD_ROOTS.length];
}

/**
 * Generates a valid, memory-only RIFF WAV Blob URL matching the exact scene duration
 * containing a soft, audible ambient chord bed + gentle scene-start chime so exported
 * videos are never silent even when zero Gemini TTS calls are used.
 */
export function buildLocalDurationWavBlobUrl(
  durationSeconds: number,
  sceneNumber = 1,
  cueText = ''
): string {
  const safeSeconds = Math.max(1, Math.min(30, durationSeconds || 4));
  const sampleRate = 22050;
  const channels = 1;
  const bitDepth = 16;
  const numSamples = Math.floor(safeSeconds * sampleRate);
  const dataByteLength = numSamples * channels * (bitDepth / 8);

  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, (sampleRate * channels * bitDepth) / 8, true);
  view.setUint16(32, channels * (bitDepth / 8), true);
  view.setUint16(34, bitDepth, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const chord = pickSceneChord(sceneNumber, cueText);
  const fadeInSamples = Math.min(numSamples, Math.floor(sampleRate * 0.2));
  const fadeOutSamples = Math.min(numSamples, Math.floor(sampleRate * 0.35));
  const chimeSamples = Math.min(numSamples, Math.floor(sampleRate * 0.24));
  const chimeFreq = chord[chord.length - 1] * 2;

  for (let i = 0; i < numSamples; i++) {
    const sec = i / sampleRate;

    // Smooth scene fade-in / fade-out envelope
    let env = 1;
    if (i < fadeInSamples) {
      env = i / Math.max(1, fadeInSamples);
    } else if (i > numSamples - fadeOutSamples) {
      env = (numSamples - i) / Math.max(1, fadeOutSamples);
    }

    // Gentle warm ambient pad with slow breathing pulse
    const pulse = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.85 * sec);
    let pad = 0;
    for (let c = 0; c < chord.length; c++) {
      pad += Math.sin(2 * Math.PI * chord[c] * sec + c * 0.4) / chord.length;
    }

    // Subtle scene-entry chime
    let chime = 0;
    if (i < chimeSamples) {
      const cNorm = i / Math.max(1, chimeSamples);
      const cEnv = Math.sin(Math.min(1, cNorm * 6) * (Math.PI / 2)) * Math.pow(1 - cNorm, 2);
      chime = Math.sin(2 * Math.PI * chimeFreq * sec) * cEnv * 0.32;
    }

    const mixed = Math.max(-0.9, Math.min(0.9, pad * pulse * 0.14 * env + chime * 0.28));
    view.setInt16(44 + i * 2, Math.round(mixed * 32767), true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

/**
 * Schedules a deterministic Web Audio ambient bed fallback on `targetBus`
 * if a scene's WAV Blob failed to decode.
 */
export function scheduleSynthSceneBed(params: {
  audioCtx: AudioContext;
  targetBus: AudioNode;
  startTime: number;
  durationSec: number;
  sceneNumber: number;
  cueText?: string;
}): OscillatorNode[] {
  const { audioCtx, targetBus, startTime, durationSec, sceneNumber, cueText } = params;
  const chord = pickSceneChord(sceneNumber, cueText);
  const nodes: OscillatorNode[] = [];

  const envGain = audioCtx.createGain();
  envGain.gain.setValueAtTime(0.0001, startTime);
  envGain.gain.linearRampToValueAtTime(0.11 / chord.length, startTime + 0.18);
  envGain.gain.setValueAtTime(
    0.09 / chord.length,
    Math.max(startTime + 0.2, startTime + durationSec - 0.28)
  );
  envGain.gain.linearRampToValueAtTime(0.0001, startTime + durationSec);
  envGain.connect(targetBus);

  for (const freq of chord.slice(0, 3)) {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    osc.connect(envGain);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.05);
    nodes.push(osc);
  }

  // Soft scene-change chime
  const chimeGain = audioCtx.createGain();
  chimeGain.gain.setValueAtTime(0.0001, startTime);
  chimeGain.gain.linearRampToValueAtTime(0.08, startTime + 0.03);
  chimeGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.28);
  chimeGain.connect(targetBus);

  const chimeOsc = audioCtx.createOscillator();
  chimeOsc.type = 'triangle';
  chimeOsc.frequency.setValueAtTime(chord[chord.length - 1] * 2, startTime);
  chimeOsc.connect(chimeGain);
  chimeOsc.start(startTime);
  chimeOsc.stop(startTime + 0.3);
  nodes.push(chimeOsc);

  return nodes;
}
