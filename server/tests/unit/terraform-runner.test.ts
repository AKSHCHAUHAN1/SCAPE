import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'events';
import { spawn } from 'child_process';
import os from 'os';
import path from 'path';

let failNextCommand = false;
let failDestroyOnceWithDependencyViolation = false;
let hangNextCommand = false;

vi.mock('child_process', () => ({
  spawn: vi.fn((_cmd: string, args: string[]) => {
    const stdout = new EventEmitter();
    const stderr = new EventEmitter();
    const child = Object.assign(new EventEmitter(), {
      stdout,
      stderr,
      kill: vi.fn(() => {
        setTimeout(() => child.emit('close', null), 5);
      }),
      pid: 12345,
      killed: false,
    });

    setTimeout(() => {
      if (hangNextCommand) {
        stdout.emit('data', Buffer.from('Initializing provider plugins...\n- Installing hashicorp/aws v5.100.0...\n'));
        return;
      }
      if (failDestroyOnceWithDependencyViolation && args.includes('destroy')) {
        failDestroyOnceWithDependencyViolation = false;
        stderr.emit('data', Buffer.from('Error: deleting EC2 Internet Gateway: DependencyViolation: Network has some mapped public address(es).\n'));
        child.emit('close', 1);
        return;
      }
      if (failNextCommand) {
        stderr.emit('data', Buffer.from('Error: Terraform execution error\n'));
        child.emit('close', 1);
      } else {
        if (args.includes('output')) {
          stdout.emit('data', Buffer.from(JSON.stringify({
            service_endpoint: { value: 'http://test-alb.amazonaws.com' },
            repository_url: { value: '123456.dkr.ecr.ap-south-1.amazonaws.com/test' },
          })));
        } else {
          stdout.emit('data', Buffer.from('Command executed successfully.\n'));
        }
        child.emit('close', 0);
      }
    }, 5);

    return child;
  }),
}));

vi.mock('fs/promises', () => ({
  default: {
    writeFile: vi.fn().mockResolvedValue(undefined),
    unlink: vi.fn().mockResolvedValue(undefined),
    mkdir: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../../src/modules/provisioning/log-sanitizer.js', () => ({
  sanitizeTerraformLogs: vi.fn((logs: string) => logs),
}));

vi.mock('../../src/modules/provisioning/state-manager.js', () => ({
  getBackendConfigArgs: vi.fn(() => [
    '-backend-config=bucket=test-bucket',
    '-backend-config=key=scape-tf-state/test-service/terraform.tfstate',
    '-backend-config=region=ap-south-1',
  ]),
}));

import { TerraformRunner } from '../../src/modules/provisioning/terraform-runner.js';

describe('TerraformRunner', () => {
  let runner: TerraformRunner;

  beforeEach(() => {
    vi.clearAllMocks();
    failNextCommand = false;
    failDestroyOnceWithDependencyViolation = false;
    hangNextCommand = false;
    runner = new TerraformRunner('terraform/modules/nodejs-api');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('instantiates properly with given module path', () => {
    expect(runner).toBeDefined();
  });

  it('runs apply successfully and returns outputs and logs', async () => {
    const result = await runner.apply('svc-123', { service_name: 'test' }, {});

    expect(result.success).toBe(true);
    expect(result.outputs).toBeDefined();
    expect(result.outputs?.service_endpoint?.value).toBe('http://test-alb.amazonaws.com');
    expect(result.logs).toContain('Command executed successfully.');
    expect(vi.mocked(spawn).mock.calls[0]?.[2]?.env?.TF_PLUGIN_CACHE_DIR).toBe(
      path.join(os.homedir(), '.scape', 'terraform-plugin-cache'),
    );
  });

  it('uses the configured Terraform executable path', async () => {
    const previousBinary = process.env.TERRAFORM_BINARY;
    process.env.TERRAFORM_BINARY = '/opt/homebrew/bin/terraform';

    try {
      await runner.apply('svc-123', { service_name: 'test' }, {});
      expect(vi.mocked(spawn).mock.calls[0]?.[0]).toBe('/opt/homebrew/bin/terraform');
    } finally {
      if (previousBinary === undefined) delete process.env.TERRAFORM_BINARY;
      else process.env.TERRAFORM_BINARY = previousBinary;
    }
  });

  it('runs destroy command successfully', async () => {
    const result = await runner.destroy('svc-123', { service_name: 'test' }, {});

    expect(result.success).toBe(true);
    expect(result.logs).toContain('Command executed successfully.');
  });

  it('handles command failure gracefully without throwing uncaught exception', async () => {
    failNextCommand = true;
    const result = await runner.apply('svc-fail', { service_name: 'fail' }, {});

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });

  it('surfaces timeout reason when terraform init stalls after printing stdout', async () => {
    vi.useFakeTimers();
    hangNextCommand = true;
    const applyPromise = runner.apply('svc-timeout', { service_name: 'timeout' }, {});

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 200);
    const result = await applyPromise;

    expect(result.success).toBe(false);
    expect(result.initFailed).toBe(true);
    expect(result.error).toContain('Terraform init timed out');
    expect(result.logs).toContain('Terraform init timed out');
  });

  it('automatically retries terraform destroy once after transient DependencyViolation', async () => {
    vi.useFakeTimers();
    failDestroyOnceWithDependencyViolation = true;
    const destroyPromise = runner.destroy('svc-retry', {}, {});

    await vi.advanceTimersByTimeAsync(16_000);
    const result = await destroyPromise;

    expect(result.success).toBe(true);
    expect(result.logs).toContain('TRANSIENT RETRY');
  });
});
