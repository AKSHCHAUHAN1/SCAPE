import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  sessionParamsSchema,
  updateUserSchema,
} from './users.schema.js';
import * as usersController from './users.controller.js';

export const userRoutes = Router();

userRoutes.get('/me', authenticate, usersController.getMe);
userRoutes.patch('/me', authenticate, validate(updateUserSchema), usersController.updateMe);
userRoutes.patch('/me/password', authenticate, validate(changePasswordSchema), usersController.changePassword);
userRoutes.delete('/me', authenticate, validate(deleteAccountSchema), usersController.deleteMe);
userRoutes.get('/me/sessions', authenticate, usersController.getMySessions);
userRoutes.delete('/me/sessions', authenticate, usersController.revokeOtherSessions);
userRoutes.delete(
  '/me/sessions/:sessionId',
  authenticate,
  validate(sessionParamsSchema, 'params'),
  usersController.revokeSession,
);
