/**
 * CarrerSync Vercel Serverless Function Entrypoint
 * Routes all /api/* and /health requests through the Express 5 application.
 */

import app from '../server/src/app';

export default app;
