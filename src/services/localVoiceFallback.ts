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

/**
 * Generates a valid, memory-only RIFF WAV Blob URL matching the exact scene duration
 * (zero network/API calls) so compilation never blocks on Gemini TTS 429 limits.
 */
export function buildLocalDurationWavBlobUrl(durationSeconds: number): string {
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

  // Subtle soft cue envelope in first 80ms (-42 dB) followed by clean silence
  const cueSamples = Math.min(numSamples, Math.floor(sampleRate * 0.08));
  for (let i = 0; i < cueSamples; i++) {
    const env = Math.sin((i / cueSamples) * Math.PI);
    const tone = Math.sin((2 * Math.PI * 520 * i) / sampleRate);
    const sample = Math.round(tone * env * 120);
    view.setInt16(44 + i * 2, sample, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}
