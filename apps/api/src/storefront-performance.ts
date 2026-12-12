import { AsyncLocalStorage } from 'node:async_hooks';
import type { FastifyRequest } from 'fastify';

type Stage = { calls: number; durationMs: number; failures: number };
const trace = new AsyncLocalStorage<Map<string, Stage>>();

export async function traceStorefront<T>(
  request: FastifyRequest,
  operation: string,
  run: () => Promise<T>
): Promise<T> {
  const stages = new Map<string, Stage>();
  const start = performance.now();
  try {
    return await trace.run(stages, run);
  } finally {
    request.log.info(
      {
        operation,
        durationMs: Math.round(performance.now() - start),
        stages: Object.fromEntries(stages),
      },
      'Storefront request stages'
    );
  }
}

export async function measureStorefront<T>(stage: string, run: () => T | Promise<T>): Promise<T> {
  const stages = trace.getStore();
  if (!stages) return run();
  const start = performance.now();
  const entry = stages.get(stage) ?? { calls: 0, durationMs: 0, failures: 0 };
  stages.set(stage, entry);
  entry.calls++;
  try {
    return await run();
  } catch (error) {
    entry.failures++;
    throw error;
  } finally {
    entry.durationMs += Math.round((performance.now() - start) * 10) / 10;
  }
}

export function measureProviderRequest(stage: string, run: () => Promise<Response>) {
  return measureStorefront(stage, async () => {
    const response = await run();
    if (!response.ok) {
      await measureStorefront(`${stage}.http_${response.status}`, async () => {});
    }
    return response;
  });
}
