import { URL } from 'node:url';

let cachedApp = null;
let bootstrapError = null;

function restoreExpressApiUrl(rawUrl) {
  const parsed = new URL(rawUrl || '/', 'http://localhost');
  if (parsed.pathname === '/api/index' || parsed.pathname === '/api') {
    const subPath = parsed.searchParams.get('__vercel_path') || '';
    parsed.searchParams.delete('__vercel_path');
    const cleanSub = subPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    return cleanSub
      ? `/api/${cleanSub}${qs ? `?${qs}` : ''}`
      : `/api${qs ? `?${qs}` : ''}`;
  }
  return rawUrl;
}

export default async function handler(req, res) {
  if (!cachedApp && !bootstrapError) {
    try {
      const { createApp } = await import('../dist-server/app.js');
      cachedApp = createApp();
    } catch (err) {
      console.error(
        '[vercel-api-bootstrap]',
        err instanceof Error ? err.message : 'Failed to initialize Express app'
      );
      bootstrapError = err;
    }
  }

  if (bootstrapError || !cachedApp) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: {
          code: 'SERVER_BOOTSTRAP_ERROR',
          message:
            'Server failed to initialize. Verify deployment build artifacts and server environment configuration.',
        },
      })
    );
    return;
  }

  req.url = restoreExpressApiUrl(req.url);

  if (req.readableEnded && req.body !== undefined && req._body === undefined) {
    req._body = true;
  }

  return cachedApp(req, res);
}
