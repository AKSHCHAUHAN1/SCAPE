-- Migration 025: Add user settings, soft deletion, and session/device metadata.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS notification_preferences JSONB NOT NULL DEFAULT '{"provisioningAlerts":true,"deploymentAlerts":true,"costAlerts":true,"securityAlerts":true}'::JSONB,
  ADD COLUMN IF NOT EXISTS aws_default_region VARCHAR(32),
  ADD COLUMN IF NOT EXISTS aws_default_environment VARCHAR(20) NOT NULL DEFAULT 'development'
    CHECK (aws_default_environment IN ('development', 'staging', 'production')),
  ADD COLUMN IF NOT EXISTS aws_default_ec2_instance VARCHAR(32);

CREATE INDEX IF NOT EXISTS idx_users_active_id
  ON users (id)
  WHERE deleted_at IS NULL;

ALTER TABLE refresh_sessions
  ADD COLUMN IF NOT EXISTS ip_address INET,
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS device_label VARCHAR(120),
  ADD COLUMN IF NOT EXISTS browser VARCHAR(64),
  ADD COLUMN IF NOT EXISTS os VARCHAR(64),
  ADD COLUMN IF NOT EXISTS device_type VARCHAR(24),
  ADD COLUMN IF NOT EXISTS last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS revoked_reason VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_refresh_sessions_user_created
  ON refresh_sessions (user_id, created_at DESC);
