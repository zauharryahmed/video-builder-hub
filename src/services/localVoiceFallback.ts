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

type VowelKey = 'a' | 'e' | 'i' | 'o' | 'u';

interface FormantPreset {
  f1: number;
  f2: number;
  f3: number;
}

const VOWEL_FORMANTS: Record<VowelKey, FormantPreset> = {
  a: { f1: 720, f2: 1220, f3: 2550 },
  e: { f1: 500, f2: 1860, f3: 2620 },
  i: { f1: 330, f2: 2290, f3: 2980 },
  o: { f1: 460, f2: 840, f3: 2480 },
  u: { f1: 350, f2: 720, f3: 2380 },
};

interface NarrationSyllable {
  startSec: number;
  durSec: number;
  vowel: VowelKey;
  pitchHz: number;
  hasFricative: boolean;
  emphasis: number;
}

function parseNarrationSyllables(
  text: string,
  durationSeconds: number,
  sceneNumber: number
): NarrationSyllable[] {
  const safeDur = Math.max(1, Math.min(30, durationSeconds || 4));
  const cleaned = text.trim() || 'Scene narration beat continues the story.';
  const words = cleaned.split(/\s+/).filter(Boolean);

  interface RawUnit {
    vowel: VowelKey;
    weight: number;
    gapAfter: number;
    hasFricative: boolean;
    emphasis: number;
    isQuestionEnd: boolean;
  }

  const units: RawUnit[] = [];
  for (let wIdx = 0; wIdx < words.length; wIdx++) {
    const rawWord = words[wIdx];
    const lower = rawWord.toLowerCase();
    const vowelMatches = lower.match(/[aeiouy]+/g) || ['e'];
    const punct = rawWord.match(/[.,!?;:—-]+$/)?.[0] || '';
    const isQuestionEnd = punct.includes('?');
    const isStrongPunct = /[.!?]/.test(punct);
    const isSoftPunct = /[,;:—-]/.test(punct);
    const hasWordFricative = /^[stfkph]|sh|ch|th/.test(lower);

    vowelMatches.forEach((cluster, cIdx) => {
      const ch = cluster[0];
      const vowel: VowelKey =
        ch === 'a' || ch === 'e' || ch === 'i' || ch === 'o' || ch === 'u'
          ? ch
          : 'i';
      const isLastInWord = cIdx === vowelMatches.length - 1;
      units.push({
        vowel,
        weight: cIdx === 0 ? 1.15 : 0.9,
        gapAfter: isLastInWord
          ? isStrongPunct
            ? 0.95
            : isSoftPunct
            ? 0.55
            : 0.24
          : 0.05,
        hasFricative: cIdx === 0 && hasWordFricative,
        emphasis:
          cIdx === 0 && (rawWord.length >= 6 || punct.includes('!'))
            ? 1.0
            : cIdx === 0
            ? 0.86
            : 0.72,
        isQuestionEnd: isLastInWord && isQuestionEnd,
      });
    });
  }

  // Keep syllable cadence comfortable inside the scene window
  const leadIn = 0.08;
  const tailOut = 0.14;
  const targetWindow = Math.max(0.7, safeDur - leadIn - tailOut);
  const maxUnits = Math.max(3, Math.floor(targetWindow / 0.14));
  const clipped = units.slice(0, maxUnits);

  const totalUnits = clipped.reduce((sum, u) => sum + u.weight + u.gapAfter, 0) || 1;
  const unitScale = targetWindow / totalUnits;

  // Consistent locked storyteller voice base (~152 Hz with subtle scene inflection)
  const basePitch = 148 + ((sceneNumber - 1) % 3) * 4;
  const syllables: NarrationSyllable[] = [];
  let cursor = leadIn;

  clipped.forEach((u, idx) => {
    const progress = clipped.length > 1 ? idx / (clipped.length - 1) : 0;
    const contour = u.isQuestionEnd
      ? 24
      : Math.sin(progress * Math.PI) * 18 - progress * 10;
    const accent = u.emphasis > 0.9 ? 10 : 0;
    const durSec = Math.max(0.065, Math.min(0.28, u.weight * unitScale));
    const gapSec = Math.max(0.015, u.gapAfter * unitScale);

    syllables.push({
      startSec: cursor,
      durSec,
      vowel: u.vowel,
      pitchHz: Math.max(105, Math.min(240, basePitch + contour + accent)),
      hasFricative: u.hasFricative,
      emphasis: u.emphasis,
    });

    cursor += durSec + gapSec;
  });

  return syllables;
}

class SimpleBandpass {
  private b0 = 0;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  configure(sampleRate: number, freq: number, q: number): void {
    const omega = (2 * Math.PI * Math.min(freq, sampleRate * 0.44)) / sampleRate;
    const sn = Math.sin(omega);
    const cs = Math.cos(omega);
    const alpha = sn / (2 * Math.max(0.5, q));
    const a0 = 1 + alpha;
    this.b0 = alpha / a0;
    this.b1 = 0;
    this.b2 = -alpha / a0;
    this.a1 = (-2 * cs) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  process(x: number): number {
    const y =
      this.b0 * x +
      this.b1 * this.x1 +
      this.b2 * this.x2 -
      this.a1 * this.y1 -
      this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/**
 * Generates a valid, memory-only RIFF WAV PCM narration proxy matching the exact scene duration
 * using vowel-formant filtering and syllable-cadence envelopes driven by the scene narration.
 * Zero network or external AI calls required.
 */
export function buildLocalDurationWavBlobUrl(
  durationSeconds: number,
  sceneNumber = 1,
  _cueText = '',
  narrationText = ''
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
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, (sampleRate * channels * bitDepth) / 8, true);
  view.setUint16(32, channels * (bitDepth / 8), true);
  view.setUint16(34, bitDepth, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataByteLength, true);

  const syllables = parseNarrationSyllables(narrationText, safeSeconds, sceneNumber);
  const f1Filter = new SimpleBandpass();
  const f2Filter = new SimpleBandpass();
  const f3Filter = new SimpleBandpass();

  let phase = 0;
  let noiseSeed = 1337 + sceneNumber * 97;
  let activeSylIdx = -1;
  const pcm = new Float32Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const sec = i / sampleRate;
    let syl: NarrationSyllable | null = null;
    let sylIdx = -1;

    for (let s = Math.max(0, activeSylIdx); s < syllables.length; s++) {
      const cand = syllables[s];
      if (sec >= cand.startSec && sec <= cand.startSec + cand.durSec) {
        syl = cand;
        sylIdx = s;
        break;
      }
      if (sec < cand.startSec) break;
    }

    if (!syl) {
      pcm[i] = 0;
      continue;
    }

    if (sylIdx !== activeSylIdx) {
      activeSylIdx = sylIdx;
      const formants = VOWEL_FORMANTS[syl.vowel];
      f1Filter.configure(sampleRate, formants.f1, 6.2);
      f2Filter.configure(sampleRate, formants.f2, 7.8);
      f3Filter.configure(sampleRate, formants.f3, 9.0);
    }

    const localSec = sec - syl.startSec;
    const localT = localSec / Math.max(0.001, syl.durSec);

    // Smooth syllable attack/sustain/release envelope
    const env =
      localT < 0.16
        ? localT / 0.16
        : localT > 0.78
        ? (1 - localT) / 0.22
        : 1;

    // Gentle intra-syllable pitch drop for natural spoken cadence
    const pitch = syl.pitchHz * (1 + 0.045 * Math.sin(localT * Math.PI));
    phase += pitch / sampleRate;
    if (phase >= 1) phase -= 1;

    // Band-limited sawtooth-like glottal pulse
    const glottal =
      Math.sin(2 * Math.PI * phase) * 0.55 +
      Math.sin(4 * Math.PI * phase) * 0.32 +
      Math.sin(6 * Math.PI * phase) * 0.22 +
      Math.sin(8 * Math.PI * phase) * 0.14 +
      Math.sin(10 * Math.PI * phase) * 0.09;

    const voiced =
      f1Filter.process(glottal) * 0.65 +
      f2Filter.process(glottal) * 0.42 +
      f3Filter.process(glottal) * 0.18;

    // Brief breathy consonant burst at syllable onset when fricative cue matches
    let consonant = 0;
    if (syl.hasFricative && localSec < 0.028) {
      noiseSeed = (noiseSeed * 1664525 + 1013904223) >>> 0;
      const white = (noiseSeed / 0xffffffff) * 2 - 1;
      const cEnv = 1 - localSec / 0.028;
      consonant = white * cEnv * 0.09;
    }

    pcm[i] = (voiced * 1.45 + consonant) * env * syl.emphasis;
  }

  // Normalize softly to 0.44 peak so narration cadence is crisp and non-clipping
  let peak = 0.0001;
  for (let i = 0; i < numSamples; i++) {
    const a = Math.abs(pcm[i]);
    if (a > peak) peak = a;
  }
  const scale = Math.min(1.6, 0.44 / peak);

  for (let i = 0; i < numSamples; i++) {
    const val = Math.max(-0.92, Math.min(0.92, pcm[i] * scale));
    view.setInt16(44 + i * 2, Math.round(val * 32767), true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

/**
 * Browser-native Web Audio formant/syllable-cadence voice-proxy synthesizer
 * routed directly into `voiceBus` when neither a TTS override nor local WAV decoded.
 */
export function scheduleFormantNarrationProxy(params: {
  audioCtx: AudioContext;
  targetBus: AudioNode;
  startTime: number;
  durationSec: number;
  sceneNumber: number;
  narrationText: string;
}): { nodes: AudioNode[]; voiceDurationSec: number } {
  const { audioCtx, targetBus, startTime, durationSec, sceneNumber, narrationText } = params;
  const syllables = parseNarrationSyllables(narrationText, durationSec, sceneNumber);
  const nodes: AudioNode[] = [];

  if (syllables.length === 0) {
    return { nodes, voiceDurationSec: durationSec };
  }

  const lastSyl = syllables[syllables.length - 1];
  const voiceDurationSec = Math.min(durationSec, lastSyl.startSec + lastSyl.durSec + 0.05);

  const glottalOsc = audioCtx.createOscillator();
  glottalOsc.type = 'sawtooth';
  glottalOsc.frequency.setValueAtTime(syllables[0].pitchHz, startTime);

  const f1 = audioCtx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.Q.value = 5.5;

  const f2 = audioCtx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.Q.value = 7.0;

  const f3 = audioCtx.createBiquadFilter();
  f3.type = 'bandpass';
  f3.Q.value = 8.5;

  const f1Gain = audioCtx.createGain();
  f1Gain.gain.value = 0.85;
  const f2Gain = audioCtx.createGain();
  f2Gain.gain.value = 0.52;
  const f3Gain = audioCtx.createGain();
  f3Gain.gain.value = 0.22;

  const envGain = audioCtx.createGain();
  envGain.gain.setValueAtTime(0.0001, startTime);

  glottalOsc.connect(f1);
  glottalOsc.connect(f2);
  glottalOsc.connect(f3);

  f1.connect(f1Gain);
  f2.connect(f2Gain);
  f3.connect(f3Gain);

  f1Gain.connect(envGain);
  f2Gain.connect(envGain);
  f3Gain.connect(envGain);
  envGain.connect(targetBus);

  for (const syl of syllables) {
    const t0 = startTime + syl.startSec;
    const tAttack = t0 + Math.min(0.025, syl.durSec * 0.2);
    const tRelease = t0 + syl.durSec * 0.82;
    const tEnd = t0 + syl.durSec;
    const fm = VOWEL_FORMANTS[syl.vowel];

    glottalOsc.frequency.setValueAtTime(syl.pitchHz, t0);
    glottalOsc.frequency.linearRampToValueAtTime(syl.pitchHz * 1.035, tAttack);
    glottalOsc.frequency.linearRampToValueAtTime(syl.pitchHz * 0.96, tEnd);

    f1.frequency.setValueAtTime(fm.f1, t0);
    f2.frequency.setValueAtTime(fm.f2, t0);
    f3.frequency.setValueAtTime(fm.f3, t0);

    const amp = 0.42 * syl.emphasis;
    envGain.gain.setValueAtTime(0.0001, t0);
    envGain.gain.linearRampToValueAtTime(amp, tAttack);
    envGain.gain.setValueAtTime(amp * 0.88, tRelease);
    envGain.gain.linearRampToValueAtTime(0.0001, tEnd);
  }

  glottalOsc.start(startTime);
  glottalOsc.stop(startTime + voiceDurationSec + 0.08);
  nodes.push(glottalOsc, f1, f2, f3, f1Gain, f2Gain, f3Gain, envGain);

  // Subtle consonant breath noise bursts for crisp syllable articulation
  const noiseBufLen = Math.floor(audioCtx.sampleRate * 0.032);
  const noiseBuf = audioCtx.createBuffer(1, noiseBufLen, audioCtx.sampleRate);
  const chData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseBufLen; i++) {
    chData[i] = (Math.random() * 2 - 1) * (1 - i / noiseBufLen);
  }

  for (const syl of syllables) {
    if (!syl.hasFricative) continue;
    const nSrc = audioCtx.createBufferSource();
    nSrc.buffer = noiseBuf;
    const nFilter = audioCtx.createBiquadFilter();
    nFilter.type = 'highpass';
    nFilter.frequency.value = 1800;
    const nGain = audioCtx.createGain();
    nGain.gain.value = 0.08;
    nSrc.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(targetBus);
    nSrc.start(startTime + syl.startSec);
    nodes.push(nSrc, nFilter, nGain);
  }

  return { nodes, voiceDurationSec };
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
    return [164.81, 233.08, 329.63];
  }
  if (/magic|glow|spark|portal|wonder|enchant|mystic/.test(lower)) {
    return [261.63, 311.13, 392.0, 466.16];
  }
  return SCENE_CHORD_ROOTS[Math.abs(sceneNumber - 1) % SCENE_CHORD_ROOTS.length];
}

/**
 * Schedules a subtle background ambient bed onto `bgmBus` (ducked beneath `voiceBus`).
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
  envGain.gain.linearRampToValueAtTime(0.085 / chord.length, startTime + 0.18);
  envGain.gain.setValueAtTime(
    0.075 / chord.length,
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

  // Subtle scene-entry chime
  const chimeGain = audioCtx.createGain();
  chimeGain.gain.setValueAtTime(0.0001, startTime);
  chimeGain.gain.linearRampToValueAtTime(0.05, startTime + 0.03);
  chimeGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.24);
  chimeGain.connect(targetBus);

  const chimeOsc = audioCtx.createOscillator();
  chimeOsc.type = 'triangle';
  chimeOsc.frequency.setValueAtTime(chord[chord.length - 1] * 2, startTime);
  chimeOsc.connect(chimeGain);
  chimeOsc.start(startTime);
  chimeOsc.stop(startTime + 0.26);
  nodes.push(chimeOsc);

  return nodes;
}
