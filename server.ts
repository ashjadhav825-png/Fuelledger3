import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  handleHealth,
  handlePlaces,
  handleRoute,
  handleStations,
  handleWeather,
} from './server/apiHandlers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req: Request, res: Response) => {
    handleHealth(req, res);
  });

  app.get('/api/places', async (req: Request, res: Response) => {
    await handlePlaces(req, res);
  });

  app.get('/api/weather', async (req: Request, res: Response) => {
    await handleWeather(req, res);
  });

  app.post('/api/route', async (req: Request, res: Response) => {
    await handleRoute(req, res);
  });

  app.post('/api/stations', async (req: Request, res: Response) => {
    await handleStations(req, res);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FuelLedger server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
