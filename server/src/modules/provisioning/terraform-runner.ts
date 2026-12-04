/**
 * Terraform Runner
 * Spec: 07-Terraform-Provisioning-Engine
 *
 * Executes Terraform CLI commands (init, apply, destroy, output) as
 * child processes with:
 * - Configurable timeouts (SIGTERM → SIGKILL)
 * - Full stdout/stderr capture for log persistence
 * - Provider plugin cache for faster init
 * - JSON output parsing via `-json` flag
 * - Workspace isolation per service
 * - Backend config injection for S3 remote state
 *
 * ADR-016: Terraform CLI runner over Terraform Cloud API
 * ADR-017: One workspace per service for state isolation
 * ADR-018: -json flag for machine-readable output parsing
 */

import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { logger } from '../../utils/logger.js';
import { config } from '../../config/index.js';
import { sanitizeTerraformLogs } from './log-sanitizer.js';
import { getBackendConfigArgs } from './state-manager.js';
import type { TerraformRunResult, TerraformJsonLine } from './types.js';
import { APPLY_TIMEOUT_MS, INIT_TIMEOUT_MS } from './types.js';

// ---------------------------------------------------------------------------
// Plugin cache directory (shared across runs for performance)
// ---------------------------------------------------------------------------

// Persist cache outside os.tmpdir() so OS temp cleanup does not wipe providers across restarts
const PLUGIN_CACHE_DIR = path.join(os.homedir(), '.scape', 'terraform-plugin-cache');

/**
 * Let local installs pin Terraform's absolute path when the API is launched
 * from an IDE or service manager that does not inherit Homebrew's PATH.
 */
function getTerraformBinary(): string {
  return process.env.TERRAFORM_BINARY?.trim() || 'terraform';
}

/**
 * Ensure the plugin cache directory exists.
 */
async function ensurePluginCacheDir(): Promise<void> {
  await fs.mkdir(PLUGIN_CACHE_DIR, { recursive: true });
}

// ---------------------------------------------------------------------------
// Terraform Runner Options
// ---------------------------------------------------------------------------

export interface TerraformRunOptions {
  timeoutMs?: number;
}

// ---------------------------------------------------------------------------
// Terraform Runner Class
// ---------------------------------------------------------------------------

import { getProjectRoot, seedProviderLockfile } from './environment-generator.js';

export class TerraformRunner {
  private moduleDir: string;

  constructor(modulePath: string) {
    // Determine absolute path to the terraform module.
    // Works whether executed from server/ or project root.
    this.moduleDir = path.resolve(getProjectRoot(), modulePath);
  }


  /**
   * Run terraform init, workspace select, and apply.
   */
  async apply(
    workspace: string,
    variables: Record<string, any>,
    env: NodeJS.ProcessEnv,
    options?: TerraformRunOptions,
  ): Promise<TerraformRunResult> {
    const startTime = Date.now();
    const allLogs: string[] = [];
    let initialized = false;

    try {
      // 1. Init with backend config
      const initResult = await this.init(workspace, env);
      allLogs.push('=== TERRAFORM INIT ===\n' + initResult.logs);

      // 2. Select or create workspace
      const wsResult = await this.selectOrNewWorkspace(workspace, env);
      allLogs.push('=== WORKSPACE SELECT ===\n' + wsResult.logs);
      initialized = true;

      // 3. Write variables to temporary tfvars file
      const varsPath = path.join(this.moduleDir, `${workspace}.auto.tfvars.json`);
      await fs.writeFile(varsPath, JSON.stringify(variables, null, 2));

      try {
        // 4. Apply with JSON output
        const applyResult = await this.exec(
          'apply',
          ['-auto-approve', '-json', '-input=false'],
          env,
          options?.timeoutMs ?? APPLY_TIMEOUT_MS,
        );
        allLogs.push('=== TERRAFORM APPLY ===\n' + applyResult.combined);

        // 5. Get outputs
        const outputResult = await this.exec('output', ['-json'], env, INIT_TIMEOUT_MS);
        const outputs = JSON.parse(outputResult.stdout || '{}');

        return {
          success: true,
          outputs,
          logs: sanitizeTerraformLogs(allLogs.join('\n\n')),
          durationMs: Date.now() - startTime,
        };
      } finally {
        // Cleanup the temporary vars file
        await fs.unlink(varsPath).catch((err) =>
          logger.warn({ err: err.message }, 'Failed to delete temporary tfvars file'),
        );
      }
    } catch (err: any) {
      logger.error({ err: err.message, workspace }, 'Terraform apply failed');
      return this.buildFailureResult(err, allLogs, '=== ERROR ===', startTime, {
        initFailed: !initialized,
      });
    }
  }

  /**
   * Run terraform destroy with timeout and automatic retry for transient AWS
   * dependency races (for example ENI / public IP release lag on VPC/IGW).
   */
  async destroy(
    workspace: string,
    env: NodeJS.ProcessEnv,
    options?: TerraformRunOptions,
  ): Promise<TerraformRunResult> {
    const startTime = Date.now();
    const allLogs: string[] = [];

    try {
      const initResult = await this.init(workspace, env);
      allLogs.push('=== TERRAFORM INIT (DESTROY) ===\n' + initResult.logs);

      const wsResult = await this.selectOrNewWorkspace(workspace, env);
      allLogs.push('=== WORKSPACE SELECT (DESTROY) ===\n' + wsResult.logs);

      const destroyTimeoutMs = options?.timeoutMs ?? config.terraform.destroyTimeoutMs;
      let destroyResult: { stdout: string; stderr: string; combined: string };
      try {
        destroyResult = await this.exec(
          'destroy',
          ['-auto-approve', '-json', '-input=false'],
          env,
          destroyTimeoutMs,
        );
      } catch (firstErr: any) {
        const firstOutput = String(firstErr?.logs || firstErr?.stderr || firstErr?.message || '');
        const isTransientAwsDependencyRace = !firstErr?.timedOut && (
          /DependencyViolation/i.test(firstOutput)
          || /has some mapped public address/i.test(firstOutput)
          || /has dependencies and cannot be deleted/i.test(firstOutput)
        );
        if (!isTransientAwsDependencyRace) {
          throw firstErr;
        }
        allLogs.push('=== TERRAFORM DESTROY (ATTEMPT 1 TRANSIENT RETRY) ===\n' + firstOutput);
        logger.warn({ workspace }, 'Transient AWS dependency error during destroy; waiting 15s and retrying');
        await new Promise((resolve) => setTimeout(resolve, 15_000));
        destroyResult = await this.exec(
          'destroy',
          ['-auto-approve', '-json', '-input=false'],
          env,
          destroyTimeoutMs,
        );
      }
      allLogs.push('=== TERRAFORM DESTROY ===\n' + destroyResult.combined);

      return {
        success: true,
        logs: sanitizeTerraformLogs(allLogs.join('\n\n')),
        durationMs: Date.now() - startTime,
      };
    } catch (err: any) {
      logger.error({ err: err.message, workspace }, 'Terraform destroy failed');
      return this.buildFailureResult(err, allLogs, '=== DESTROY ERROR ===', startTime);
    }
  }

  /**
   * Run terraform plan (for preview).
   */
  async plan(
    workspace: string,
    variables: Record<string, any>,
    env: NodeJS.ProcessEnv,
  ): Promise<TerraformRunResult> {
    const startTime = Date.now();

    try {
      await this.init(workspace, env);
      await this.selectOrNewWorkspace(workspace, env);

      const varsPath = path.join(this.moduleDir, `${workspace}.auto.tfvars.json`);
      await fs.writeFile(varsPath, JSON.stringify(variables, null, 2));

      try {
        const planResult = await this.exec(
          'plan',
          ['-json', '-input=false'],
          env,
          APPLY_TIMEOUT_MS,
        );

        return {
          success: true,
          planOutput: sanitizeTerraformLogs(planResult.combined),
          logs: sanitizeTerraformLogs(planResult.combined),
          durationMs: Date.now() - startTime,
        };
      } finally {
        await fs.unlink(varsPath).catch(() => {});
      }
    } catch (err: any) {
      return this.buildFailureResult(err, undefined, '=== PLAN ERROR ===', startTime);
    }
  }

  // -------------------------------------------------------------------------
  // Private Helpers
  // -------------------------------------------------------------------------

  /**
   * terraform init with backend config and plugin cache.
   */
  private async init(
    serviceId: string,
    env: NodeJS.ProcessEnv,
  ): Promise<{ logs: string }> {
    await ensurePluginCacheDir();

    // Ensure a lockfile exists even for older workspaces during destroy so init uses the local cache.
    await seedProviderLockfile(this.moduleDir);

    // Remove stale local backend state so bucket/region updates always take effect cleanly
    await fs.unlink(path.join(this.moduleDir, '.terraform', 'terraform.tfstate')).catch(() => undefined);

    const backendArgs = getBackendConfigArgs(serviceId);
    try {
      const result = await this.exec(
        'init',
        ['-input=false', '-no-color', '-reconfigure', ...backendArgs],
        env,
        INIT_TIMEOUT_MS,
      );

      return { logs: result.combined };
    } catch (err: any) {
      const logs = String(err?.logs || err?.message || '');
      const redirectMatch = logs.match(/requested bucket from "([a-z0-9-]+)", actual location "([a-z0-9-]+)"/i);
      const bucketMatch = backendArgs.find((arg) => arg.startsWith('-backend-config=bucket='))?.split('=')[1];
      if (redirectMatch && bucketMatch === 'scape-tf-state') {
        const hint = `TF_STATE_BUCKET is set to the generic placeholder "scape-tf-state" (owned in ${redirectMatch[2]}). Update TF_STATE_BUCKET in server/.env to your bootstrapped S3 bucket name.`;
        err.logs = `${logs}\n${hint}`;
        err.message = hint;
      }
      throw err;
    }
  }

  /**
   * Select existing workspace or create a new one.
   */
  private async selectOrNewWorkspace(
    workspace: string,
    env: NodeJS.ProcessEnv,
  ): Promise<{ logs: string }> {
    try {
      const result = await this.exec('workspace', ['select', '-no-color', workspace], env, 30_000);
      return { logs: result.combined };
    } catch {
      const result = await this.exec('workspace', ['new', '-no-color', workspace], env, 30_000);
      return { logs: result.combined };
    }
  }

  /**
   * Execute a Terraform command as a child process with timeout handling.
   *
   * Timeout strategy:
   * 1. Send SIGTERM after timeoutMs
   * 2. If process doesn't exit within 10s, send SIGKILL
   */
  private buildChildEnv(extraEnv: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    const allowedPrefixes = ['AWS_', 'TF_'];
    const allowedKeys = new Set([
      'PATH',
      'HOME',
      'USER',
      'TMPDIR',
      'TEMP',
      'TMP',
      'TERM',
      'LANG',
      'LC_ALL',
      'SSL_CERT_FILE',
      'SSL_CERT_DIR',
      'HTTP_PROXY',
      'HTTPS_PROXY',
      'NO_PROXY',
      'http_proxy',
      'https_proxy',
      'no_proxy',
    ]);

    const cleanEnv: NodeJS.ProcessEnv = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (value === undefined) continue;
      if (allowedKeys.has(key) || allowedPrefixes.some((prefix) => key.startsWith(prefix))) {
        cleanEnv[key] = value;
      }
    }

    return {
      ...cleanEnv,
      ...extraEnv,
      TF_IN_AUTOMATION: 'true',
      TF_PLUGIN_CACHE_DIR: PLUGIN_CACHE_DIR,
    };
  }

  private exec(
    command: string,
    args: string[],
    env: NodeJS.ProcessEnv,
    timeoutMs: number,
  ): Promise<{ stdout: string; stderr: string; combined: string }> {
    return new Promise((resolve, reject) => {
      const childEnv = this.buildChildEnv(env);

      const child: ChildProcess = spawn(getTerraformBinary(), [command, ...args], {
        cwd: this.moduleDir,
        env: childEnv,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];

      child.stdout?.on('data', (chunk: Buffer) => stdoutChunks.push(chunk));
      child.stderr?.on('data', (chunk: Buffer) => stderrChunks.push(chunk));

      let killed = false;
      let exited = false;
      let killReason = '';
      let killTimer: NodeJS.Timeout | undefined;

      // Timeout: SIGTERM first, then SIGKILL after 10s if still alive
      const timer = setTimeout(() => {
        killed = true;
        killReason = `Terraform ${command} timed out after ${timeoutMs}ms`;
        logger.warn({ command, timeoutMs }, killReason);

        child.kill('SIGTERM');

        killTimer = setTimeout(() => {
          if (!exited) {
            logger.warn({ command }, 'Terraform process did not exit after SIGTERM, sending SIGKILL');
            child.kill('SIGKILL');
          }
        }, 10_000);
      }, timeoutMs);

      child.on('close', (code) => {
        exited = true;
        clearTimeout(timer);
        if (killTimer) clearTimeout(killTimer);

        const stdout = Buffer.concat(stdoutChunks).toString('utf-8');
        const stderr = Buffer.concat(stderrChunks).toString('utf-8');
        const combined = stdout + (stderr ? '\n--- STDERR ---\n' + stderr : '');

        if (killed) {
          const err = new Error(killReason) as any;
          err.stdout = stdout;
          err.stderr = stderr;
          err.logs = combined;
          err.code = code;
          err.timedOut = true;
          reject(err);
          return;
        }

        if (code !== 0) {
          const err = new Error(`terraform ${command} exited with code ${code}`) as any;
          err.stdout = stdout;
          err.stderr = stderr;
          err.logs = combined;
          err.code = code;
          reject(err);
          return;
        }

        resolve({ stdout, stderr, combined });
      });

      child.on('error', (err: any) => {
        clearTimeout(timer);
        err.logs = '';
        reject(err);
      });
    });
  }

  /**
   * Build a consistent failure result while preserving timeout context that
   * precedes or outlives partial Terraform CLI stdout.
   */
  private buildFailureResult(
    err: any,
    allLogs: string[] | undefined,
    header: string,
    startTime: number,
    extra?: Partial<TerraformRunResult>,
  ): TerraformRunResult {
    const rawLogs = err?.logs || err?.stdout || '';
    const parsedError = this.parseTerraformError(rawLogs || err?.message || '');
    const errorMessage = err?.timedOut && err?.message
      ? (parsedError && parsedError !== err.message ? `${err.message}\n${parsedError}` : err.message)
      : parsedError;

    let formattedLogs: string | undefined;
    if (allLogs) {
      const errorDetail = err?.timedOut && err?.message
        ? (rawLogs ? `${err.message}\n${rawLogs}` : err.message)
        : (err?.logs || err?.message);
      allLogs.push(`${header}\n${errorDetail}`);
      formattedLogs = sanitizeTerraformLogs(allLogs.join('\n\n'));
    }

    return {
      success: false,
      error: errorMessage,
      ...(formattedLogs !== undefined ? { logs: formattedLogs } : {}),
      durationMs: Date.now() - startTime,
      ...extra,
    };
  }

  /**
   * Parse Terraform JSON output for meaningful error messages.
   * Extracts diagnostic messages with severity=error.
   */
  private parseTerraformError(output: string): string {
    // Strip ANSI escape sequences so CLI errors render cleanly in logs and UI
    const clean = output.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').trim();

    try {
      const lines = clean.split('\n').filter((l) => l.trim().length > 0);
      const errors: string[] = [];

      for (const line of lines) {
        try {
          const parsed: TerraformJsonLine = JSON.parse(line);
          if (
            parsed.type === 'diagnostic' &&
            parsed.diagnostic?.severity === 'error'
          ) {
            const msg =
              parsed.diagnostic.summary +
              (parsed.diagnostic.detail ? ': ' + parsed.diagnostic.detail : '');
            errors.push(msg);
          }
        } catch {
          // Not JSON — skip
        }
      }

      if (errors.length > 0) {
        return errors.join('; ');
      }
    } catch {
      // Fall through
    }

    // Prefer stderr section when present so non-JSON CLI errors (e.g. terraform init)
    // surface the actual Error instead of preceding stdout warnings.
    const stderrMarker = '--- STDERR ---';
    const stderrIdx = clean.indexOf(stderrMarker);
    const relevant = stderrIdx >= 0
      ? clean.slice(stderrIdx + stderrMarker.length).trim()
      : clean;

    // Truncate raw output if too long
    if (relevant.length > 2000) {
      return relevant.slice(0, 2000) + '... [truncated]';
    }

    return relevant;
  }
}
