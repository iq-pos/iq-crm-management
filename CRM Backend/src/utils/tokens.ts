import { createHash, randomBytes } from 'node:crypto';
import type { CookieOptions } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessTokenPayload {
  sub: string;
  roleSlug: string;
  tokenVersion: number;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  type: 'refresh';
}

export const REFRESH_COOKIE_NAME = 'iq_pos_refresh_token';

export function signAccessToken(payload: {
  userId: number;
  roleSlug: string;
  tokenVersion: number;
}): string {
  const tokenPayload: AccessTokenPayload = {
    sub: String(payload.userId),
    roleSlug: payload.roleSlug,
    tokenVersion: payload.tokenVersion,
    type: 'access',
  };
  return jwt.sign(tokenPayload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  if (decoded.type !== 'access' || !decoded.sub) {
    throw new Error('Invalid access token payload');
  }
  return decoded;
}

export function signRefreshToken(userId: number): {
  token: string;
  tokenHash: string;
  expiresAt: Date;
} {
  const jti = randomBytes(24).toString('hex');
  const tokenPayload: RefreshTokenPayload = {
    sub: String(userId),
    jti,
    type: 'refresh',
  };

  const expiresIn = env.JWT_REFRESH_EXPIRES_IN;
  const token = jwt.sign(tokenPayload, env.JWT_REFRESH_SECRET, {
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });

  const decoded = jwt.decode(token) as { exp?: number } | null;
  const expiresAt = decoded?.exp
    ? new Date(decoded.exp * 1000)
    : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  return {
    token,
    tokenHash: hashToken(token),
    expiresAt,
  };
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  if (decoded.type !== 'refresh' || !decoded.sub) {
    throw new Error('Invalid refresh token payload');
  }
  return decoded;
}

export function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function getRefreshCookieOptions(expiresAt?: Date): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/api/auth',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}
