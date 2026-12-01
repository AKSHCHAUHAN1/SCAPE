import { Request, Response, NextFunction } from 'express';
import { clearRefreshCookie } from '../auth/session-device.js';
import * as usersService from './users.service.js';

/**
 * GET /users/me
 */
export async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await usersService.getUserById(req.user!.userId);
    res.json(user);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /users/me
 */
export async function updateMe(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await usersService.updateUser(req.user!.userId, req.body);
    res.json(user);
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /users/me/password
 */
export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await usersService.changePassword(
      req.user!.userId,
      req.body,
      req.cookies?.refreshToken,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /users/me
 */
export async function deleteMe(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await usersService.deleteAccount(req.user!.userId, req.body);
    clearRefreshCookie(res);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /users/me/sessions
 */
export async function getMySessions(req: Request, res: Response, next: NextFunction) {
  try {
    const history = await usersService.getSessionAndDeviceHistory(
      req.user!.userId,
      req.cookies?.refreshToken,
    );
    res.json(history);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /users/me/sessions/:sessionId
 */
export async function revokeSession(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await usersService.revokeUserSession(
      req.user!.userId,
      String(req.params.sessionId),
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /users/me/sessions
 */
export async function revokeOtherSessions(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await usersService.revokeOtherUserSessions(
      req.user!.userId,
      req.cookies?.refreshToken,
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}
