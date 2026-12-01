import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config/index.js';

/**
 * Redis connection for BullMQ job queue.
 */
export const redisConnection = new IORedis({
  host: config.redis.host,
  port: config.redis.port,
  maxRetriesPerRequest: null, // Required by BullMQ
});

/**
 * Provisioning job queue.
 * Services enqueue Terraform provisioning jobs here;
 * workers pick them up asynchronously.
 */
export const provisioningQueue = new Queue('provisioning', {
  connection: redisConnection,
  defaultJobOptions: {
    // Terraform provisioning manages its own rollback and DynamoDB state locks,
    // so BullMQ must not auto-retry failed/long-running jobs concurrently.
    attempts: 1,
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
});
