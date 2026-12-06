import { ApiRequest, ApiResponse, handleWeather } from '../server/apiHandlers.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end?.();
    return;
  }
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    await handleWeather(req, res);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Weather handler failed.',
    });
  }
}
