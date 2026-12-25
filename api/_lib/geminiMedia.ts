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

interface UpstreamErrorInfo {
  status: number;
  code: string;
  message: string;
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
  if (req.body == null) return {} as T;
  if (Buffer.isBuffer(req.body)) {
    const text = req.body.toString('utf-8').trim();
    return text ? (JSON.parse(text) as T) : ({} as T);
  }
  if (typeof req.body === 'string') {
    const text = req.body.trim();
    return text ? (JSON.parse(text) as T) : ({} as T);
  }
  return req.body as T;
}

function getKeyType(apiKey: string): 'aistudio_aiza' | 'aq_token' | 'other' {
  if (apiKey.startsWith('AIza')) return 'aistudio_aiza';
  if (apiKey.startsWith('AQ.')) return 'aq_token';
  return 'other';
}

function extractUpstreamError(error: unknown): UpstreamErrorInfo {
  let status = 0;
  let code = '';
  let message = '';

  const inspectObject = (obj: unknown, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 3) return;
    const rec = obj as Record<string, unknown>;

    if (!status) {
      const candidateStatus =
        typeof rec.status === 'number'
          ? rec.status
          : typeof rec.statusCode === 'number'
          ? rec.statusCode
          : typeof rec.code === 'number'
          ? rec.code
          : 0;
      if (candidateStatus >= 400 && candidateStatus < 600) {
        status = candidateStatus;
      }
    }

    if (!code && typeof rec.status === 'string') {
      code = rec.status;
    }

    if (!message && typeof rec.message === 'string') {
      message = rec.message;
    }

    if (rec.error && typeof rec.error === 'object') {
      inspectObject(rec.error, depth + 1);
    }
    if (rec.response && typeof rec.response === 'object') {
      inspectObject(rec.response, depth + 1);
    }
    if (rec.cause && typeof rec.cause === 'object') {
      inspectObject(rec.cause, depth + 1);
    }
  };

  if (error instanceof Error) {
    message = error.message;
    inspectObject(error);
  } else if (typeof error === 'string') {
    message = error;
  } else {
    inspectObject(error);
  }

  // Parse embedded JSON payload inside SDK error message (e.g. `got status: 400 ... {"error":{...}}`)
  if (message) {
    const jsonMatch = message.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]) as {
          error?: { code?: number; status?: string; message?: string };
          code?: number;
          status?: string;
          message?: string;
        };
        const inner = parsed.error || parsed;
        if (typeof inner.code === 'number' && inner.code >= 400 && inner.code < 600) {
          status = inner.code;
        }
        if (typeof inner.status === 'string' && inner.status) {
          code = inner.status;
        }
        if (typeof inner.message === 'string' && inner.message) {
          message = inner.message;
        }
      } catch {
        // Ignore unparseable message tail
      }
    }
  }

  const lowerMsg = (message || '').toLowerCase();
  const lowerCode = (code || '').toLowerCase();

  // Infer HTTP status from known Google API status codes/phrases if numeric status was omitted
  if (!status) {
    const codeMatch = message.match(/\b(400|401|403|404|408|409|429|500|502|503|504)\b/);
    if (codeMatch) {
      status = Number(codeMatch[1]);
    } else if (lowerCode === 'resource_exhausted' || lowerMsg.includes('quota') || lowerMsg.includes('rate limit')) {
      status = 429;
    } else if (
      lowerCode === 'unauthenticated' ||
      lowerMsg.includes('unauthenticated') ||
      lowerMsg.includes('expected oauth2') ||
      lowerMsg.includes('api keys are not supported')
    ) {
      status = 401;
    } else if (lowerCode === 'permission_denied' || lowerMsg.includes('permission denied')) {
      status = 403;
    } else if (
      lowerCode === 'invalid_argument' ||
      lowerMsg.includes('api_key_invalid') ||
      lowerMsg.includes('api key not valid') ||
      lowerMsg.includes('invalid api key')
    ) {
      status = 400;
    } else if (lowerCode === 'not_found' || lowerMsg.includes('not found')) {
      status = 404;
    } else {
      status = 502;
    }
  }

  if (!code) {
    if (status === 429) code = 'RESOURCE_EXHAUSTED';
    else if (status === 401) code = 'UNAUTHENTICATED';
    else if (status === 403) code = 'PERMISSION_DENIED';
    else if (status === 404) code = 'NOT_FOUND';
    else if (status === 400) code = 'INVALID_ARGUMENT';
    else code = `HTTP_${status}`;
  }

  return {
    status,
    code,
    message: message || `Upstream Gemini API returned HTTP ${status}`,
  };
}

function shouldTryFallbackModel(info: UpstreamErrorInfo): boolean {
  if (info.status === 404) return true;
  if (info.status === 400) {
    const msg = info.message.toLowerCase();
    // Do NOT retry fallback if the API key itself is invalid
    if (msg.includes('api key') || msg.includes('api_key_invalid')) {
      return false;
    }
    return (
      msg.includes('model') ||
      msg.includes('not found') ||
      msg.includes('not supported') ||
      msg.includes('interactions')
    );
  }
  return false;
}

async function withTransientRetries<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const info = extractUpstreamError(error);
      // Never retry 4xx errors (400/401/403/404/429)
      if (info.status >= 400 && info.status < 500) {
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

function sendDiagnosticError(params: {
  res: ApiResponseLike;
  info: UpstreamErrorInfo;
  apiKey: string;
  endpoint: 'image' | 'tts';
  attemptedModels: string[];
}): void {
  const { res, info, apiKey, endpoint, attemptedModels } = params;
  const keyType = getKeyType(apiKey);
  const isAuthRejection =
    info.status === 400 || info.status === 401 || info.status === 403;

  let diagnosticMessage = `[${endpoint.toUpperCase()} HTTP ${info.status} ${info.code}] ${info.message}`;
  let httpStatus = info.status;

  if (keyType === 'aq_token' && isAuthRejection) {
    httpStatus = info.status === 400 ? 401 : info.status;
    diagnosticMessage = `AQ... auth key rejected by Gemini ${endpoint.toUpperCase()} endpoint (upstream HTTP ${info.status} ${info.code}): ${info.message}. Gemini Image/TTS endpoints require a Google AI Studio key (AIza...) or OAuth token; AQ... keys are not accepted on this endpoint. Switch Google accounts or use Raw JSON & prompt export.`;
  }

  res.status(httpStatus).json({
    error: diagnosticMessage,
    upstreamStatus: info.status,
    upstreamCode: info.code,
    upstreamMessage: info.message,
    keyFormat: keyType,
    endpoint,
    attemptedModels,
    status: httpStatus,
  });
}

function wrapPcmAsWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1, bitDepth = 16): Buffer {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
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
    res.status(401).json({
      error: 'Missing x-gemini-api-key header.',
      upstreamStatus: 401,
      upstreamCode: 'UNAUTHENTICATED',
      status: 401,
    });
    return;
  }

  let body: {
    prompt?: string;
    aspectRatio?: '9:16' | '4:5' | '1:1' | '16:9';
    model?: string;
  };
  try {
    body = parseJsonBody(req);
  } catch {
    res.status(400).json({
      error: 'Invalid JSON request body.',
      upstreamStatus: 400,
      upstreamCode: 'INVALID_ARGUMENT',
      status: 400,
    });
    return;
  }

  const prompt = (body.prompt || '').trim();
  const aspectRatio = body.aspectRatio || '9:16';
  const requestedModel = (body.model || 'gemini-3.1-flash-lite-image').trim();

  if (!prompt) {
    res.status(400).json({
      error: 'Prompt is required.',
      upstreamStatus: 400,
      upstreamCode: 'INVALID_ARGUMENT',
      status: 400,
    });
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

  const modelCandidates = Array.from(
    new Set([requestedModel, 'gemini-3.1-flash-lite-image', 'gemini-2.5-flash-image'])
  );
  const attemptedModels: string[] = [];
  let lastError: unknown = null;

  for (const model of modelCandidates) {
    attemptedModels.push(model);
    try {
      const interaction = await withTransientRetries(() =>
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
          error: `Model "${model}" completed (${interaction.status || 'unknown'}) without image output.`,
          upstreamStatus: 502,
          upstreamCode: 'EMPTY_IMAGE_OUTPUT',
          attemptedModels,
          status: 502,
        });
        return;
      }

      const buffer = Buffer.from(imageData, 'base64');
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Model-Used', model);
      res.status(200).send(buffer);
      return;
    } catch (error) {
      lastError = error;
      const info = extractUpstreamError(error);
      if (!shouldTryFallbackModel(info)) {
        sendDiagnosticError({
          res,
          info,
          apiKey,
          endpoint: 'image',
          attemptedModels,
        });
        return;
      }
    }
  }

  // Final fallback via generateContent for standard Gemini Developer API keys if interactions endpoint returned 404/unsupported
  const fallbackGenContentModel = 'gemini-2.5-flash-image';
  attemptedModels.push(`${fallbackGenContentModel}:generateContent`);
  try {
    const response = await withTransientRetries(() =>
      ai.models.generateContent({
        model: fallbackGenContentModel,
        contents: prompt,
        config: {
          responseModalities: ['IMAGE'],
          imageConfig: {
            aspectRatio,
          },
        },
      })
    );

    const parts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        const mimeType = part.inlineData.mimeType || 'image/png';
        const buffer = Buffer.from(part.inlineData.data, 'base64');
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Model-Used', fallbackGenContentModel);
        res.status(200).send(buffer);
        return;
      }
    }

    const fallbackInfo = extractUpstreamError(lastError);
    sendDiagnosticError({
      res,
      info: {
        ...fallbackInfo,
        message: `${fallbackInfo.message} (generateContent fallback returned no inline image)`,
      },
      apiKey,
      endpoint: 'image',
      attemptedModels,
    });
  } catch (fallbackError) {
    const info = extractUpstreamError(fallbackError);
    sendDiagnosticError({
      res,
      info,
      apiKey,
      endpoint: 'image',
      attemptedModels,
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
    res.status(401).json({
      error: 'Missing x-gemini-api-key header.',
      upstreamStatus: 401,
      upstreamCode: 'UNAUTHENTICATED',
      status: 401,
    });
    return;
  }

  let body: {
    text?: string;
    style?: string;
    voice?: string;
  };
  try {
    body = parseJsonBody(req);
  } catch {
    res.status(400).json({
      error: 'Invalid JSON request body.',
      upstreamStatus: 400,
      upstreamCode: 'INVALID_ARGUMENT',
      status: 400,
    });
    return;
  }

  const text = (body.text || '').trim();
  const style = (body.style || 'Clear, engaging short-form storyteller').trim();
  const voice = body.voice || 'Kore';

  if (!text) {
    res.status(400).json({
      error: 'Narration text is required.',
      upstreamStatus: 400,
      upstreamCode: 'INVALID_ARGUMENT',
      status: 400,
    });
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

  const ttsCandidates = ['gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts'];
  const attemptedModels: string[] = [];
  let lastError: unknown = null;

  for (const model of ttsCandidates) {
    attemptedModels.push(model);
    try {
      const interaction = await withTransientRetries(() =>
        audioAi.interactions.create({
          model,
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
          error: `TTS model "${model}" completed (${interaction.status || 'unknown'}) without audio output.`,
          upstreamStatus: 502,
          upstreamCode: 'EMPTY_AUDIO_OUTPUT',
          attemptedModels,
          status: 502,
        });
        return;
      }

      const rawBuffer = Buffer.from(audio.data, 'base64');
      const mimeType = audio.mime_type || 'audio/wav';
      const outputBuffer = mimeType.includes('l16') || mimeType.includes('pcm')
        ? wrapPcmAsWav(rawBuffer)
        : rawBuffer;

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Model-Used', model);
      res.status(200).send(outputBuffer);
      return;
    } catch (error) {
      lastError = error;
      const info = extractUpstreamError(error);
      if (!shouldTryFallbackModel(info)) {
        sendDiagnosticError({
          res,
          info,
          apiKey,
          endpoint: 'tts',
          attemptedModels,
        });
        return;
      }
    }
  }

  // Final fallback via generateContent for standard Gemini Developer API keys
  const fallbackTtsModel = 'gemini-2.5-flash-preview-tts';
  attemptedModels.push(`${fallbackTtsModel}:generateContent`);
  try {
    const response = await withTransientRetries(() =>
      audioAi.models.generateContent({
        model: fallbackTtsModel,
        contents: [{ parts: [{ text: `${style}: ${text}` }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice },
            },
          },
        },
      })
    );

    const inlineAudio = response.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data
    )?.inlineData;

    if (inlineAudio?.data) {
      const rawBuffer = Buffer.from(inlineAudio.data, 'base64');
      const mime = (inlineAudio.mimeType || 'audio/wav').toLowerCase();
      const wavBuffer =
        mime.includes('wav') || mime.includes('mpeg') ? rawBuffer : wrapPcmAsWav(rawBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Model-Used', fallbackTtsModel);
      res.status(200).send(wavBuffer);
      return;
    }

    const fallbackInfo = extractUpstreamError(lastError);
    sendDiagnosticError({
      res,
      info: {
        ...fallbackInfo,
        message: `${fallbackInfo.message} (TTS generateContent fallback returned no inline audio)`,
      },
      apiKey,
      endpoint: 'tts',
      attemptedModels,
    });
  } catch (fallbackError) {
    const info = extractUpstreamError(fallbackError);
    sendDiagnosticError({
      res,
      info,
      apiKey,
      endpoint: 'tts',
      attemptedModels,
    });
  }
}
