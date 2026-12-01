import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { isIP } from 'node:net';

export interface SessionMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface ParsedDeviceInfo {
  browser: string;
  os: string;
  deviceType: 'desktop' | 'mobile' | 'tablet' | 'cli' | 'unknown';
  deviceLabel: string;
}

export const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  path: '/',
};

/**
 * Clear the HttpOnly refresh token cookie using matching cookie attributes.
 */
export function clearRefreshCookie(res: Response): void {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });
}

/**
 * Compute the SHA-256 hex digest stored in refresh_sessions.token_hash.
 */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function normalizeIp(raw?: string | null): string | null {
  if (!raw) return null;
  const first = raw.split(',')[0]?.trim();
  if (!first) return null;
  const unwrapped = first.startsWith('::ffff:') ? first.slice(7) : first;
  return isIP(unwrapped) ? unwrapped : null;
}

/**
 * Extract safe IP and User-Agent metadata from an incoming Express request.
 */
export function extractRequestSessionMeta(req: Request): SessionMeta {
  const forwarded = typeof req.headers['x-forwarded-for'] === 'string'
    ? req.headers['x-forwarded-for']
    : undefined;
  const ipAddress = normalizeIp(forwarded) ?? normalizeIp(req.ip) ?? normalizeIp(req.socket?.remoteAddress);
  const rawUa = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';

  return {
    ipAddress,
    userAgent: rawUa ? rawUa.slice(0, 512) : null,
  };
}

/**
 * Parse a User-Agent string into browser, OS, device type, and display label.
 */
export function parseUserAgent(userAgent?: string | null): ParsedDeviceInfo {
  const ua = userAgent?.trim() || '';
  if (!ua) {
    return {
      browser: 'Unknown client',
      os: 'Unknown OS',
      deviceType: 'unknown',
      deviceLabel: 'Unknown device',
    };
  }

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\/|CriOS\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\/|FxiOS\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome|Chromium/i.test(ua)) browser = 'Safari';
  else if (/curl\//i.test(ua)) browser = 'curl';
  else if (/node|undici|axios/i.test(ua)) browser = 'Node.js client';
  else if (/PostmanRuntime/i.test(ua)) browser = 'Postman';

  let os = 'Unknown OS';
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPod/i.test(ua)) os = 'iOS';
  else if (/iPad/i.test(ua)) os = 'iPadOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let deviceType: ParsedDeviceInfo['deviceType'] = 'unknown';
  if (/curl\/|node|undici|axios|PostmanRuntime/i.test(ua)) {
    deviceType = 'cli';
  } else if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceType = 'tablet';
  } else if (/Mobile|iPhone|iPod|Android/i.test(ua)) {
    deviceType = 'mobile';
  } else if (os !== 'Unknown OS' || /Mozilla\//i.test(ua)) {
    deviceType = 'desktop';
  }

  const deviceLabel = os !== 'Unknown OS' ? `${browser} on ${os}` : browser;

  return {
    browser,
    os,
    deviceType,
    deviceLabel,
  };
}
