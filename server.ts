import 'reflect-metadata';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { AppModule } from './src/backend/app.module.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

function isBackendApiPath(reqPath: string): boolean {
  return (
    reqPath === '/api' ||
    reqPath.startsWith('/api/') ||
    reqPath === '/v1' ||
    reqPath.startsWith('/v1/')
  );
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!isBackendApiPath(req.path) || req.path === '/api/health') {
    return next();
  }
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = req.path.startsWith('/api/v1/auth') ? 30 : 180;
  const key = `${req.ip || 'unknown'}:${req.path.startsWith('/api/v1/auth') ? 'auth' : 'api'}`;
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return next();
  }
  entry.count += 1;
  if (entry.count > maxRequests) {
    res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
    return res.status(429).json({ ok: false, message: 'Too many requests. Please slow down.' });
  }
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  return next();
}

function corsMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const origin = req.headers.origin;
  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  let sameHost = false;
  if (origin && typeof host === 'string') {
    try {
      sameHost = new URL(origin).host === host;
    } catch {
      sameHost = false;
    }
  }

  if (origin && (sameHost || allowedOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type,X-Requested-With');
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
}

async function bootstrap() {
  const expressApp = express();
  expressApp.set('trust proxy', 1);
  expressApp.disable('x-powered-by');

  expressApp.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const started = Date.now();
    res.on('finish', () => {
      if (isBackendApiPath(req.path) && process.env.NODE_ENV !== 'test') {
        console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - started}ms`);
      }
    });
    next();
  });

  expressApp.use(corsMiddleware);
  expressApp.use(rateLimitMiddleware);

  expressApp.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );

  // Mount Vite / static frontend middleware BEFORE nestApp.init()
  // so NestJS's internal 404 handler never intercepts frontend routes like GET /
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    expressApp.use((req, res, next) => {
      if (isBackendApiPath(req.path)) {
        return next();
      }
      return vite.middlewares(req, res, next);
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    expressApp.use(express.static(distPath));
    expressApp.get('*', (req, res, next) => {
      if (isBackendApiPath(req.path)) {
        return next();
      }
      return res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const nestApp = await NestFactory.create(AppModule, new ExpressAdapter(expressApp), {
    bodyParser: false,
    logger: ['error', 'warn'],
  });
  await nestApp.init();

  expressApp.listen(PORT, '0.0.0.0', () => {
    console.log(`Mukleinifi NestJS API server listening on http://0.0.0.0:${PORT} (Redis-free)`);
  });
}

bootstrap();
