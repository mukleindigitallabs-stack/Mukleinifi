import 'reflect-metadata';
import express, { type Request, type Response } from 'express';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { AppModule } from '../../src/backend/app.module.ts';

const expressApp = express();
expressApp.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);

let bootstrapPromise: Promise<void> | undefined;

async function ensureNestApp(): Promise<void> {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const app = await NestFactory.create(
        AppModule,
        new ExpressAdapter(expressApp),
        {
          bodyParser: false,
          logger: ['error', 'warn'],
        },
      );
      await app.init();
    })();
  }

  await bootstrapPromise;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  await ensureNestApp();

  // Vercel rewrites /v1/* and /api/health through this catch-all function.
  // Restore the NestJS route path after removing the internal function prefix.
  const requestUrl = req.url || '/';
  req.url = requestUrl.replace(/^\/api\/backend(?=\/|$)/, '') || '/';

  expressApp(req, res);
}
