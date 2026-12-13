import { UnauthorizedException } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
let cachedProjectId: string | null = null;

function resolveFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  if (cachedProjectId) return cachedProjectId;

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId?.trim()) {
      cachedProjectId = parsed.projectId.trim();
      return cachedProjectId;
    }
  } catch {
    // Ignore missing config file
  }
  throw new UnauthorizedException('Firebase project configuration is unavailable on the server.');
}

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const normalized = mod === 0 ? padded : padded + '='.repeat(4 - mod);
  return Buffer.from(normalized, 'base64');
}

async function fetchGoogleSigningCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }

  const resp = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(8000) });
  if (!resp.ok) {
    throw new UnauthorizedException('Unable to fetch Firebase token signing certificates.');
  }

  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 300;
  cachedCerts = { certs, expiresAt: now + ttlSec * 1000 };
  return certs;
}

export async function verifyFirebaseBearerToken(authorizationHeader?: string): Promise<VerifiedFirebaseCaller> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    throw new UnauthorizedException('Authentication required. Sign in to manage withdrawals.');
  }

  const token = authorizationHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new UnauthorizedException('Malformed authentication token.');
  }

  let header: { alg?: string; kid?: string };
  let claims: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  try {
    header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8'));
    claims = JSON.parse(decodeBase64Url(parts[1]).toString('utf8'));
  } catch {
    throw new UnauthorizedException('Invalid authentication token encoding.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new UnauthorizedException('Unsupported authentication token algorithm.');
  }

  const projectId = resolveFirebaseProjectId();
  const certs = await fetchGoogleSigningCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new UnauthorizedException('Unknown Firebase token signing key.');
  }

  const signatureValid = crypto
    .createVerify('RSA-SHA256')
    .update(`${parts[0]}.${parts[1]}`)
    .verify(cert, decodeBase64Url(parts[2]));

  if (!signatureValid) {
    throw new UnauthorizedException('Invalid authentication token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new UnauthorizedException('Invalid authentication token issuer.');
  }
  if (claims.aud !== projectId) {
    throw new UnauthorizedException('Invalid authentication token audience.');
  }
  if (!claims.sub || typeof claims.sub !== 'string' || claims.sub.length > 128) {
    throw new UnauthorizedException('Invalid authentication subject.');
  }
  if (typeof claims.exp !== 'number' || claims.exp <= nowSec) {
    throw new UnauthorizedException('Authentication session expired. Please sign in again.');
  }
  if (typeof claims.iat !== 'number' || claims.iat > nowSec + 300) {
    throw new UnauthorizedException('Authentication token timestamp invalid.');
  }

  return {
    uid: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : '',
    emailVerified: claims.email_verified === true,
    name: typeof claims.name === 'string' ? claims.name : '',
  };
}
