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
  end: (chunk?: unknown) => void;
}

interface UpstreamErrorInfo {
  status: number;
  code: string;
  message: string;
}

export type MediaExecutionStage =
  | 'cors_and_method'
  | 'auth_header'
  | 'parse_request'
  | 'sdk_import'
  | 'sdk_init'
  | 'upstream_call'
  | 'serialize_response'
  | 'unexpected';

export function applyCorsHeaders(res: ApiResponseLike): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-gemini-api-key');
}

export function sendSafeJson(
  res: ApiResponseLike,
  statusCode: number,
  payload: Record<string, unknown>
): void {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (typeof res.status === 'function' && typeof res.json === 'function') {
      res.status(statusCode).json(payload);
      return;
    }
    if (typeof res.status === 'function' && typeof res.end === 'function') {
      res.status(statusCode).end(JSON.stringify(payload));
      return;
    }
    res.end(JSON.stringify(payload));
  } catch {
    // Last-resort response write
    try {
      res.end(JSON.stringify(payload));
    } catch {
      // Response already closed
    }
  }
}

export function extractApiKey(req: ApiRequestLike): string {
  const headerVal = req.headers?.['x-gemini-api-key'];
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
        // Ignore unparseable JSON tail
      }
    }
  }

  const lowerMsg = (message || '').toLowerCase();
  const lowerCode = (code || '').toLowerCase();

  if (!status) {
    const codeMatch = message.match(/\b(400|401|403|404|408|409|429|500|502|503|504)\b/);
    if (codeMatch) {
      status = Number(codeMatch[1]);
    } else if (
      lowerCode === 'resource_exhausted' ||
      lowerMsg.includes('quota') ||
      lowerMsg.includes('rate limit')
    ) {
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
  stage: MediaExecutionStage;
  attemptedModels: string[];
}): void {
  const { res, info, apiKey, endpoint, stage, attemptedModels } = params;
  const keyType = getKeyType(apiKey);
  const isAuthRejection =
    info.status === 400 || info.status === 401 || info.status === 403;

  let diagnosticMessage = `[${endpoint.toUpperCase()} HTTP ${info.status} ${info.code}] ${info.message}`;
  let httpStatus = info.status;

  if (keyType === 'aq_token' && isAuthRejection) {
    httpStatus = info.status === 400 ? 401 : info.status;
    diagnosticMessage = `AQ... auth key rejected by Gemini ${endpoint.toUpperCase()} endpoint (upstream HTTP ${info.status} ${info.code}): ${info.message}. Gemini Image/TTS endpoints require a Google AI Studio key (AIza...) or OAuth token; AQ... keys are not accepted on this endpoint. Switch Google accounts or use Raw JSON & prompt export.`;
  }

  sendSafeJson(res, httpStatus, {
    error: diagnosticMessage,
    stage,
    details: info.message,
    upstreamStatus: info.status,
    upstreamCode: info.code,
    upstreamMessage: info.message,
    keyFormat: keyType,
    endpoint,
    attemptedModels,
    status: httpStatus,
  });
}

function wrapPcmAsWav(
  pcmBuffer: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitDepth = 16
): Buffer {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function loadGoogleGenAIClass() {
  const mod = await import('@google/genai');
  const Ctor =
    mod.GoogleGenAI ||
    (mod as unknown as { default?: { GoogleGenAI?: typeof mod.GoogleGenAI } }).default
      ?.GoogleGenAI;
  if (!Ctor) {
    throw new Error('GoogleGenAI constructor was not found in @google/genai module exports.');
  }
  return Ctor;
}

export async function handleGenerateImageRequest(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  let stage: MediaExecutionStage = 'cors_and_method';

  try {
    applyCorsHeaders(res);

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    if (req.method !== 'POST') {
      sendSafeJson(res, 405, {
        error: `Method ${req.method || 'unknown'} not allowed`,
        stage,
        details: 'Use POST',
        status: 405,
      });
      return;
    }

    stage = 'auth_header';
    const apiKey = extractApiKey(req);
    if (!apiKey) {
      sendSafeJson(res, 401, {
        error: 'Missing x-gemini-api-key header.',
        stage,
        details: 'Include x-gemini-api-key header with your Gemini API key.',
        upstreamStatus: 401,
        upstreamCode: 'UNAUTHENTICATED',
        status: 401,
      });
      return;
    }

    stage = 'parse_request';
    let body: {
      prompt?: string;
      aspectRatio?: '9:16' | '4:5' | '1:1' | '16:9';
      model?: string;
    };
    try {
      body = parseJsonBody(req);
    } catch (parseErr) {
      sendSafeJson(res, 400, {
        error: 'Invalid JSON request body.',
        stage,
        details: parseErr instanceof Error ? parseErr.message : String(parseErr),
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
      sendSafeJson(res, 400, {
        error: 'Prompt is required.',
        stage,
        details: 'Request body must contain a non-empty prompt.',
        upstreamStatus: 400,
        upstreamCode: 'INVALID_ARGUMENT',
        status: 400,
      });
      return;
    }

    stage = 'sdk_import';
    let GoogleGenAICtor: Awaited<ReturnType<typeof loadGoogleGenAIClass>>;
    try {
      GoogleGenAICtor = await loadGoogleGenAIClass();
    } catch (importErr) {
      sendSafeJson(res, 500, {
        error: 'Failed to load @google/genai SDK in serverless runtime.',
        stage,
        details: importErr instanceof Error ? importErr.message : String(importErr),
        status: 500,
      });
      return;
    }

    stage = 'sdk_init';
    let ai: InstanceType<typeof GoogleGenAICtor>;
    try {
      ai = new GoogleGenAICtor({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          timeout: 55_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
    } catch (initErr) {
      sendSafeJson(res, 500, {
        error: 'Failed to initialize GoogleGenAI client.',
        stage,
        details: initErr instanceof Error ? initErr.message : String(initErr),
        status: 500,
      });
      return;
    }

    stage = 'upstream_call';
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
          sendSafeJson(res, 502, {
            error: `Model "${model}" completed (${interaction.status || 'unknown'}) without image output.`,
            stage,
            details: `No image block present in interaction steps.`,
            upstreamStatus: 502,
            upstreamCode: 'EMPTY_IMAGE_OUTPUT',
            attemptedModels,
            status: 502,
          });
          return;
        }

        stage = 'serialize_response';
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
            stage,
            attemptedModels,
          });
          return;
        }
      }
    }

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
          stage = 'serialize_response';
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
        stage,
        attemptedModels,
      });
    } catch (fallbackError) {
      const info = extractUpstreamError(fallbackError);
      sendDiagnosticError({
        res,
        info,
        apiKey,
        endpoint: 'image',
        stage,
        attemptedModels,
      });
    }
  } catch (fatalError) {
    sendSafeJson(res, 500, {
      error: 'Unhandled image proxy failure.',
      stage: stage === 'cors_and_method' ? 'unexpected' : stage,
      details: fatalError instanceof Error ? fatalError.message : String(fatalError),
      status: 500,
    });
  }
}

export async function handleTtsRequest(
  req: ApiRequestLike,
  res: ApiResponseLike
): Promise<void> {
  let stage: MediaExecutionStage = 'cors_and_method';

  try {
    applyCorsHeaders(res);

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    if (req.method !== 'POST') {
      sendSafeJson(res, 405, {
        error: `Method ${req.method || 'unknown'} not allowed`,
        stage,
        details: 'Use POST',
        status: 405,
      });
      return;
    }

    stage = 'auth_header';
    const apiKey = extractApiKey(req);
    if (!apiKey) {
      sendSafeJson(res, 401, {
        error: 'Missing x-gemini-api-key header.',
        stage,
        details: 'Include x-gemini-api-key header with your Gemini API key.',
        upstreamStatus: 401,
        upstreamCode: 'UNAUTHENTICATED',
        status: 401,
      });
      return;
    }

    stage = 'parse_request';
    let body: {
      text?: string;
      style?: string;
      voice?: string;
    };
    try {
      body = parseJsonBody(req);
    } catch (parseErr) {
      sendSafeJson(res, 400, {
        error: 'Invalid JSON request body.',
        stage,
        details: parseErr instanceof Error ? parseErr.message : String(parseErr),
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
      sendSafeJson(res, 400, {
        error: 'Narration text is required.',
        stage,
        details: 'Request body must contain non-empty text.',
        upstreamStatus: 400,
        upstreamCode: 'INVALID_ARGUMENT',
        status: 400,
      });
      return;
    }

    stage = 'sdk_import';
    let GoogleGenAICtor: Awaited<ReturnType<typeof loadGoogleGenAIClass>>;
    try {
      GoogleGenAICtor = await loadGoogleGenAIClass();
    } catch (importErr) {
      sendSafeJson(res, 500, {
        error: 'Failed to load @google/genai SDK in serverless runtime.',
        stage,
        details: importErr instanceof Error ? importErr.message : String(importErr),
        status: 500,
      });
      return;
    }

    stage = 'sdk_init';
    let audioAi: InstanceType<typeof GoogleGenAICtor>;
    try {
      audioAi = new GoogleGenAICtor({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          timeout: 55_000,
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
    } catch (initErr) {
      sendSafeJson(res, 500, {
        error: 'Failed to initialize GoogleGenAI TTS client.',
        stage,
        details: initErr instanceof Error ? initErr.message : String(initErr),
        status: 500,
      });
      return;
    }

    stage = 'upstream_call';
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
          sendSafeJson(res, 502, {
            error: `TTS model "${model}" completed (${interaction.status || 'unknown'}) without audio output.`,
            stage,
            details: 'No output_audio returned by TTS model.',
            upstreamStatus: 502,
            upstreamCode: 'EMPTY_AUDIO_OUTPUT',
            attemptedModels,
            status: 502,
          });
          return;
        }

        stage = 'serialize_response';
        const rawBuffer = Buffer.from(audio.data, 'base64');
        const mimeType = audio.mime_type || 'audio/wav';
        const outputBuffer =
          mimeType.includes('l16') || mimeType.includes('pcm')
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
            stage,
            attemptedModels,
          });
          return;
        }
      }
    }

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
        stage = 'serialize_response';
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
        stage,
        attemptedModels,
      });
    } catch (fallbackError) {
      const info = extractUpstreamError(fallbackError);
      sendDiagnosticError({
        res,
        info,
        apiKey,
        endpoint: 'tts',
        stage,
        attemptedModels,
      });
    }
  } catch (fatalError) {
    sendSafeJson(res, 500, {
      error: 'Unhandled TTS proxy failure.',
      stage: stage === 'cors_and_method' ? 'unexpected' : stage,
      details: fatalError instanceof Error ? fatalError.message : String(fatalError),
      status: 500,
    });
  }
}
