import { z } from 'zod';

export const updateUserSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .max(255, 'Email must be at most 255 characters'),
}).strict();

export type UpdateUserInput = z.infer<typeof updateUserSchema>;
