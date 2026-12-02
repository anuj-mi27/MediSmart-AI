let cachedApp = null;
let bootstrapError = null;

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

  // Express checks req._body when upstream serverless wrappers pre-read request streams
  if (req.readableEnded && req.body !== undefined && req._body === undefined) {
    req._body = true;
  }

  return cachedApp(req, res);
}
