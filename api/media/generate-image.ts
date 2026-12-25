import type { ApiRequestLike, ApiResponseLike } from '../_lib/geminiMedia.js';

function writeFallbackJson(
  res: ApiResponseLike,
  statusCode: number,
  payload: Record<string, unknown>
) {
  try {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (typeof res.status === 'function' && typeof res.json === 'function') {
      res.status(statusCode).json(payload);
      return;
    }
    res.end(JSON.stringify(payload));
  } catch {
    try {
      res.end(JSON.stringify(payload));
    } catch {
      // ignore
    }
  }
}

export default async function handler(req: ApiRequestLike, res: ApiResponseLike) {
  try {
    const mod = await import('../_lib/geminiMedia.js');
    await mod.handleGenerateImageRequest(req, res);
  } catch (err) {
    const details = err instanceof Error ? err.stack || err.message : String(err);
    writeFallbackJson(res, 500, {
      error: 'Failed to load or execute image media handler.',
      stage: 'module_load',
      details,
      status: 500,
    });
  }
}
