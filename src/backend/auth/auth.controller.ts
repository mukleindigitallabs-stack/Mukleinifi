import { Body, Controller, Get, Inject, Patch, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  AuthService,
  clearSessionCookie,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from './auth.service.ts';

@Controller('api/v1/auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Post('register')
  async register(
    @Body()
    body: {
      email: string;
      password: string;
      displayName: string;
      businessName?: string;
      phone?: string;
      city?: string;
    },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.registerOperator(body, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if (result.sessionToken) {
      setSessionCookie(res, result.sessionToken);
    }
    return result;
  }

  @Post('login')
  async login(
    @Body() body: { email: string; password: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(body, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if (result.sessionToken) {
      setSessionCookie(res, result.sessionToken);
    }
    return result;
  }

  @Post('firebase-exchange')
  async firebaseExchange(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    const result = await this.authService.exchangeFirebaseToken(authHeader, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
    if (result.sessionToken) {
      setSessionCookie(res, result.sessionToken);
    }
    return result;
  }

  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const cookies = parseCookieHeader(typeof req.headers.cookie === 'string' ? req.headers.cookie : undefined);
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    await this.authService.revokeSession(cookies[SESSION_COOKIE_NAME] || bearer);
    clearSessionCookie(res);
    return { ok: true };
  }

  @Get('me')
  async me(@Req() req: Request) {
    const ctx = await this.authService.requireAuth(req);
    return { ok: true, user: ctx };
  }

  @Patch('me')
  async updateMe(@Req() req: Request, @Body() body: { displayName?: string }) {
    const ctx = await this.authService.requireAuth(req);
    const updated = await this.authService.updateDisplayName(ctx, body?.displayName || '');
    return { ok: true, user: updated };
  }
}
