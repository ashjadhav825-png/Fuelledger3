import { ApiRequest, ApiResponse, handleHealth } from '../server/apiHandlers.js';

export default function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end?.();
    return;
  }
  handleHealth(req, res);
}
