import { Logger } from '@nestjs/common';

export type RateLimitStoreKind = 'memory' | 'mongo';

export interface RateLimitConfig {
  enabled: boolean;
  limit: number;
  rapidApiLimit: number;
  windowMs: number;
  store: RateLimitStoreKind;
  failOpen: boolean;
  ownerBypass: boolean;
  trustProxyHeaders: boolean;
  maxMemoryKeys: number;
}

const logger = new Logger('RateLimitConfig');

function readInt(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    logger.warn(
      `${name}="${raw}" is invalid (expected an integer ${min}-${max}); using ${fallback}.`,
    );
    return fallback;
  }
  return value;
}

function readBool(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: boolean,
): boolean {
  const raw = env[name]?.trim().toLowerCase();
  if (raw === undefined || raw === '') return fallback;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  logger.warn(
    `${name}="${raw}" is invalid (expected true/false); using ${fallback}.`,
  );
  return fallback;
}

export function loadRateLimitConfig(
  env: NodeJS.ProcessEnv = process.env,
): RateLimitConfig {
  const limit = readInt(env, 'RATE_LIMIT_LIMIT', 100, 1, 1_000_000);

  const rawStore = env.RATE_LIMIT_STORE?.trim().toLowerCase();
  let store: RateLimitStoreKind = 'mongo';
  if (rawStore === 'memory' || rawStore === 'mongo') store = rawStore;
  else if (rawStore) {
    logger.warn(`RATE_LIMIT_STORE="${rawStore}" is invalid; using "mongo".`);
  }

  return {
    enabled: readBool(env, 'RATE_LIMIT_ENABLED', true),
    limit,
    rapidApiLimit: readInt(
      env,
      'RATE_LIMIT_RAPIDAPI_LIMIT',
      limit,
      1,
      1_000_000,
    ),
    windowMs: readInt(env, 'RATE_LIMIT_WINDOW_MS', 60_000, 1_000, 86_400_000),
    store,
    failOpen: readBool(env, 'RATE_LIMIT_FAIL_OPEN', true),
    ownerBypass: readBool(env, 'RATE_LIMIT_OWNER_BYPASS', true),
    trustProxyHeaders: readBool(
      env,
      'RATE_LIMIT_TRUST_PROXY',
      env.VERCEL === '1',
    ),
    maxMemoryKeys: readInt(
      env,
      'RATE_LIMIT_MAX_MEMORY_KEYS',
      10_000,
      100,
      1_000_000,
    ),
  };
}
