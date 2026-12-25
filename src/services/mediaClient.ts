import { GeminiAuthError, GeminiRateLimitError } from './geminiRunner';

async function throwMediaApiError(res: Response): Promise<never> {
  let message = `Media request failed (HTTP ${res.status})`;
  try {
    const body = (await res.json()) as { error?: string; code?: string };
    if (body?.error) {
      message = body.error;
    }
  } catch {
    // ignore non-JSON body
  }

  if (res.status === 429) {
    throw new GeminiRateLimitError(message);
  }
  if (res.status === 401 || res.status === 403) {
    throw new GeminiAuthError(message);
  }
  throw new Error(message);
}

export async function generatePresetImageBlobUrl(params: {
  apiKey: string;
  prompt: string;
  aspectRatio: '9:16' | '4:5';
  model: string;
}): Promise<string> {
  if (!params.apiKey.trim()) {
    throw new GeminiAuthError('No Gemini API key is configured for this Google account.');
  }

  const res = await fetch('/api/media/generate-image', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-gemini-api-key': params.apiKey.trim(),
    },
    body: JSON.stringify({
      prompt: params.prompt,
      aspectRatio: params.aspectRatio,
      model: params.model,
    }),
  });

  if (!res.ok) {
    await throwMediaApiError(res);
  }

  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function generateSceneTtsBlobUrl(params: {
  apiKey: string;
  text: string;
  style: string;
  voice: string;
}): Promise<string> {
  if (!params.apiKey.trim()) {
    throw new GeminiAuthError('No Gemini API key is configured for this Google account.');
  }

  const res = await fetch('/api/media/tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-gemini-api-key': params.apiKey.trim(),
    },
    body: JSON.stringify({
      text: params.text,
      style: params.style,
      voice: params.voice,
    }),
  });

  if (!res.ok) {
    await throwMediaApiError(res);
  }

  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
