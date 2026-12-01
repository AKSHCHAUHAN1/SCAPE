import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { updateUserSchema } from './users.schema.js';
import * as usersController from './users.controller.js';

export const userRoutes = Router();

userRoutes.get('/me', authenticate, usersController.getMe);
userRoutes.patch('/me', authenticate, validate(updateUserSchema), usersController.updateMe);
