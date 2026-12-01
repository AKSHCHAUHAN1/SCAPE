import { z } from 'zod';

const awsRegionSchema = z.union([
  z.literal(''),
  z.null(),
  z
    .string()
    .trim()
    .toLowerCase()
    .min(5, 'Enter a valid AWS region code, such as ap-south-1')
    .max(32, 'AWS region must be at most 32 characters')
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)+-\d+$/, 'Enter a valid AWS region code, such as ap-south-1'),
]).transform((value) => (value === '' ? null : value));

const ec2InstanceSchema = z.union([
  z.literal(''),
  z.null(),
  z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9]*\.[a-z0-9-]+$/, 'Enter an EC2 instance type such as t3.small')
    .refine(
      (instanceType) => !/^(?:a1|[a-z0-9]+g(?:d|n)?)\./.test(instanceType),
      'Choose an x86_64 EC2 instance type such as t3.small or m8i.large',
    ),
]).transform((value) => (value === '' ? null : value));

export const notificationPreferencesSchema = z.object({
  provisioningAlerts: z.boolean().optional(),
  deploymentAlerts: z.boolean().optional(),
  costAlerts: z.boolean().optional(),
  securityAlerts: z.boolean().optional(),
}).strict();

export const awsSettingsSchema = z.object({
  defaultRegion: awsRegionSchema.optional(),
  defaultEnvironment: z.enum(['development', 'staging', 'production']).optional(),
  defaultEc2InstanceType: ec2InstanceSchema.optional(),
}).strict();

export const updateUserSchema = z.object({
  name: z
    .union([
      z.literal(''),
      z.null(),
      z.string().trim().max(120, 'Name must be at most 120 characters'),
    ])
    .transform((value) => (value === '' ? null : value))
    .optional(),
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .max(255, 'Email must be at most 255 characters')
    .optional(),
  notifications: notificationPreferencesSchema.optional(),
  awsSettings: awsSettingsSchema.optional(),
}).strict().refine(
  (data) =>
    data.name !== undefined
    || data.email !== undefined
    || data.notifications !== undefined
    || data.awsSettings !== undefined,
  { message: 'Provide at least one setting to update' },
);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(100, 'Password must be at most 100 characters')
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      'Password must contain at least one uppercase letter, one lowercase letter, and one number',
    ),
}).strict();

export const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required to delete your account'),
}).strict();

export const sessionParamsSchema = z.object({
  sessionId: z.string().uuid('Invalid session ID'),
}).strict();

export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
