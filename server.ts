import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  handleGenerateImageRequest,
  handleTtsRequest,
  type ApiRequestLike,
  type ApiResponseLike,
} from './api/_lib/geminiMedia.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '4mb' }));

  app.all('/api/media/generate-image', async (req, res) => {
    await handleGenerateImageRequest(
      req as unknown as ApiRequestLike,
      res as unknown as ApiResponseLike
    );
  });

  app.all('/api/media/tts', async (req, res) => {
    await handleTtsRequest(
      req as unknown as ApiRequestLike,
      res as unknown as ApiResponseLike
    );
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`StoryFrame Studio server running on http://0.0.0.0:${port}`);
  });
}

startServer();
