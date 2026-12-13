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

async function bootstrap() {
  const expressApp = express();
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
    console.log(`Mukleinifi NestJS + Vite server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap();
