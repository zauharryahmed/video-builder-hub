import { GoogleGenAI } from '@google/genai';

export interface ApiRequestLike {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  setHeader: (name: string, value: string) => void;
  send: (body: unknown) => void;
  json: (body: unknown) => void;
  end: () => void;
}

export function applyCorsHeaders(res: ApiResponseLike): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-gemini-api-key');
}

export function extractApiKey(req: ApiRequestLike): string {
  const headerVal = req.headers['x-gemini-api-key'];
  if (Array.isArray(headerVal)) {
    return (headerVal[0] || '').trim();
  }
  return (headerVal || '').trim();
}

export function parseJsonBody<T>(req: ApiRequestLike): T {
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as T;
  }
  return (req.body || {}) as T;
}

function getErrorStatus(error: unknown): number {
  if (!error || typeof error !== 'object') return 500;
  const e = error as {
    status?: number;
    code?: number;
    message?: string;
    error?: { code?: number; status?: string; message?: string };
  };
  if (e.status === 429 || e.code === 429 || e.error?.code === 429) return 429;
  if (e.error?.status === 'RESOURCE_EXHAUSTED') return 429;
  const msg = `${e.message || ''} ${e.error?.message || ''}`.toLowerCase();
  if (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota')
  ) {
    return 429;
  }
  if (e.status === 401 || e.status === 403) return e.status;
  if (
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('unauthorized')
  ) {
    return 401;
  }
  if (e.status === 400 || msg.includes('invalid_argument')) return 400;
  return 500;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return 'Unknown Gemini media error';
  }
}

async function withRetries<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const status = getErrorStatus(error);
      // Never retry client errors or 429 rate limits
      if (status === 429 || status === 400 || status === 401 || status === 403) {
        throw error;
      }
      if (attempt < maxRetries) {
        const delayMs = 600 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

export async function handleGenerateImageRequest(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  applyCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed', status: 405 });
    return;
  }

  const apiKey = extractApiKey(req);
  if (!apiKey) {
    res.status(401).json({ error: 'Missing x-gemini-api-key header.', status: 401 });
    return;
  }

  try {
    const body = parseJsonBody<{
      prompt?: string;
      aspectRatio?: '9:16' | '4:5' | '1:1' | '16:9';
      model?: string;
    }>(req);

    const prompt = (body.prompt || '').trim();
    const aspectRatio = body.aspectRatio || '9:16';
    const model = body.model || 'gemini-3.1-flash-lite-image';

    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.', status: 400 });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 60_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const interaction = await withRetries(() =>
      ai.interactions.create({
        model,
        input: prompt,
        response_format: {
          type: 'image',
          aspect_ratio: aspectRatio,
        },
        store: false,
      })
    );

    let imageData = interaction.output_image?.data;
    let mimeType = interaction.output_image?.mime_type || 'image/png';

    if (!imageData) {
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'image' && block.data) {
              imageData = block.data;
              mimeType = block.mime_type || 'image/png';
              break;
            }
          }
        }
        if (imageData) break;
      }
    }

    if (!imageData) {
      res.status(502).json({
        error: `No image output returned by model (${interaction.status || 'unknown'}).`,
        status: 502,
      });
      return;
    }

    const buffer = Buffer.from(imageData, 'base64');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buffer);
  } catch (error) {
    const status = getErrorStatus(error);
    const message = getErrorMessage(error);
    res.status(status).json({
      error: message,
      code: status === 429 ? 'RESOURCE_EXHAUSTED' : undefined,
      status,
    });
  }
}

export async function handleTtsRequest(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  applyCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed', status: 405 });
    return;
  }

  const apiKey = extractApiKey(req);
  if (!apiKey) {
    res.status(401).json({ error: 'Missing x-gemini-api-key header.', status: 401 });
    return;
  }

  try {
    const body = parseJsonBody<{
      text?: string;
      style?: string;
      voice?: string;
    }>(req);

    const text = (body.text || '').trim();
    const style = (body.style || 'Clear, engaging short-form storyteller').trim();
    const voice = body.voice || 'Kore';

    if (!text) {
      res.status(400).json({ error: 'Narration text is required.', status: 400 });
      return;
    }

    const audioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 60_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const interaction = await withRetries(() =>
      audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice,
            },
          ],
        },
        store: false,
      })
    );

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({
        error: `No audio returned by TTS model (${interaction.status || 'unknown'}).`,
        status: 502,
      });
      return;
    }

    const buffer = Buffer.from(audio.data, 'base64');
    res.setHeader('Content-Type', audio.mime_type || 'audio/wav');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buffer);
  } catch (error) {
    const status = getErrorStatus(error);
    const message = getErrorMessage(error);
    res.status(status).json({
      error: message,
      code: status === 429 ? 'RESOURCE_EXHAUSTED' : undefined,
      status,
    });
  }
}
