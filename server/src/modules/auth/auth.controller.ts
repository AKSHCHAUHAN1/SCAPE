import { Request, Response, NextFunction } from 'express';
import * as authService from './auth.service.js';
import { RegisterInput, LoginInput } from './auth.schema.js';
import {
  clearRefreshCookie,
  extractRequestSessionMeta,
  REFRESH_COOKIE_OPTIONS,
} from './session-device.js';

/**
 * POST /auth/register
 */
export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const input: RegisterInput = req.body;
    const result = await authService.register(input, extractRequestSessionMeta(req));

    // Set refresh token as HttpOnly cookie
    res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);

    res.status(201).json({
      accessToken: result.accessToken,
      user: result.user,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/login
 */
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const input: LoginInput = req.body;
    const result = await authService.login(input, extractRequestSessionMeta(req));

    // Set refresh token as HttpOnly cookie
    res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);

    res.status(200).json({
      accessToken: result.accessToken,
      user: result.user,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/refresh
 */
export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const refreshToken = req.cookies?.refreshToken;

    if (!refreshToken) {
      res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'No refresh token provided',
      });
      return;
    }

    const result = await authService.refreshAccessToken(
      refreshToken,
      extractRequestSessionMeta(req),
    );

    res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);

    res.status(200).json({
      accessToken: result.accessToken,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /auth/logout
 */
export async function logout(req: Request, res: Response, next: NextFunction) {
  const refreshToken = req.cookies?.refreshToken;
  try {
    if (refreshToken) await authService.revokeRefreshToken(refreshToken);

    clearRefreshCookie(res);

    res.status(200).json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}
