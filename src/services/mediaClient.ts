import { GeminiAuthError, GeminiRateLimitError } from './geminiRunner';

export class GeminiMediaHttpError extends Error {
  public readonly status: number;
  public readonly stage?: string;
  public readonly details?: string;
  public readonly upstreamStatus?: number;
  public readonly upstreamCode?: string;

  constructor(params: {
    message: string;
    status: number;
    stage?: string;
    details?: string;
    upstreamStatus?: number;
    upstreamCode?: string;
  }) {
    super(params.message);
    this.name = 'GeminiMediaHttpError';
    this.status = params.status;
    this.stage = params.stage;
    this.details = params.details;
    this.upstreamStatus = params.upstreamStatus;
    this.upstreamCode = params.upstreamCode;
  }
}

async function throwMediaApiError(res: Response): Promise<never> {
  const rawText = (await res.text().catch(() => '')).trim();
  let message = `Media request failed (HTTP ${res.status})`;
  let stage: string | undefined;
  let details: string | undefined;
  let upstreamStatus: number | undefined = res.status;
  let upstreamCode: string | undefined;

  if (rawText) {
    try {
      const body = JSON.parse(rawText) as {
        error?: string;
        stage?: string;
        details?: string;
        upstreamStatus?: number;
        upstreamCode?: string;
        upstreamMessage?: string;
        code?: string;
        message?: string;
      };

      const primaryMsg = body.error || body.message || body.upstreamMessage;
      stage = body.stage;
      details = body.details;

      if (typeof body.upstreamStatus === 'number') {
        upstreamStatus = body.upstreamStatus;
      }
      if (body.upstreamCode || body.code) {
        upstreamCode = body.upstreamCode || body.code;
      }

      if (primaryMsg) {
        const stageTag = stage ? `[stage: ${stage}] ` : '';
        const extraDetails =
          details && !primaryMsg.includes(details) ? ` — ${details}` : '';
        message = `${stageTag}${primaryMsg}${extraDetails}`;
      } else {
        message = `HTTP ${res.status}: ${rawText.slice(0, 400)}`;
      }
    } catch {
      // Non-JSON response (e.g., Vercel FUNCTION_INVOCATION_FAILED plain text or HTML)
      message = `HTTP ${res.status}: ${rawText.slice(0, 400)}`;
    }
  }

  if (res.status === 429 || upstreamStatus === 429) {
    throw new GeminiRateLimitError(message);
  }
  if (
    res.status === 401 ||
    res.status === 403 ||
    upstreamCode === 'API_KEY_INVALID' ||
    upstreamCode === 'UNAUTHENTICATED' ||
    upstreamCode === 'PERMISSION_DENIED'
  ) {
    throw new GeminiAuthError(message);
  }

  throw new GeminiMediaHttpError({
    message,
    status: res.status,
    stage,
    details,
    upstreamStatus,
    upstreamCode,
  });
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
