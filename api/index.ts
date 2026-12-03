import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http';
import { createApiApp } from '../server.ts';

let appPromise: ReturnType<typeof createApiApp> | undefined;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const requestUrl = new URL(req.url || '/', 'http://vercel.local');
    const route = requestUrl.searchParams.get('path');
    if (!route) {
      res.statusCode = 404;
      res.end();
      return;
    }

    requestUrl.searchParams.delete('path');
    req.url = `/api/${route}${requestUrl.search}`;

    appPromise ??= createApiApp();
    const app: RequestListener = await appPromise;
    app(req, res);
  } catch (error) {
    console.error('Vercel API initialization failed:', error);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Server storage is not configured. Contact the site administrator.' }));
  }
}
