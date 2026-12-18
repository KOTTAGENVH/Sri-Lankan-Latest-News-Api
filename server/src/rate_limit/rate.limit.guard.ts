import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { GqlContextType, GqlExecutionContext } from '@nestjs/graphql';
import { InjectConnection } from '@nestjs/mongoose';
import { createHash, timingSafeEqual } from 'crypto';
import type { Connection } from 'mongoose';
import {
  loadRateLimitConfig,
  type RateLimitConfig,
} from './rate.limit.config.js';
import {
  rate_limit_override_key,
  rate_limit_skip_key,
  type RateLimitOverride,
} from './rate.limit.decorators.js';
import {
  MemoryRateLimitStore,
  MongoRateLimitStore,
  windowStartOf,
  type RateLimitStore,
  type WindowCounts,
} from './rate.limit.store.js';

type HeaderValue = string | string[] | undefined;

interface RequestLike {
  method?: string;
  url?: string;
  originalUrl?: string;
  ip?: string;
  headers?: Record<string, HeaderValue>;
  socket?: { remoteAddress?: string };
}

interface ResponseLike {
  setHeader?: (name: string, value: string) => unknown;
}

type ClientKind = 'owner' | 'rapidapi' | 'ip';

interface Client {
  kind: ClientKind;
  id: string;
}

interface Decision {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
  firstRejection: boolean;
}

const store_error_log_interval_ms = 60_000;

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);
  private readonly config: RateLimitConfig = loadRateLimitConfig();
  private readonly memory = new MemoryRateLimitStore(this.config.maxMemoryKeys);
  private readonly shared: RateLimitStore | null;
  private lastStoreErrorLog = 0;

  constructor(
    private readonly reflector: Reflector,
    @Optional() @InjectConnection() connection?: Connection,
  ) {
    if (this.config.store === 'mongo' && connection) {
      this.shared = new MongoRateLimitStore(
        connection,
        'rate_limits',
        (error) =>
          this.logStoreError('Could not create rate limit TTL index', error),
      );
    } else {
      this.shared = null;
      if (this.config.store === 'mongo') {
        this.logger.warn(
          'RATE_LIMIT_STORE is "mongo" but no MongoDB connection is available; using per-instance memory only.',
        );
      }
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.config.enabled) return true;

    const type = context.getType<GqlContextType>();
    if (type !== 'http' && type !== 'graphql') return true;

    const { req, res } = this.getRequestResponse(context, type);
    if (!req || req.method === 'OPTIONS') return true;

    const targets = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean>(rate_limit_skip_key, targets)
    ) {
      return true;
    }
    const override = this.reflector.getAllAndOverride<RateLimitOverride>(
      rate_limit_override_key,
      targets,
    );

    const client = this.identify(req);
    if (client.kind === 'owner' && this.config.ownerBypass) return true;

    const limit =
      override?.limit ??
      (client.kind === 'rapidapi'
        ? this.config.rapidApiLimit
        : this.config.limit);
    const windowMs = override?.windowMs ?? this.config.windowMs;
    const scope = override
      ? `${context.getClass().name}.${context.getHandler().name}`
      : 'global';
    const key = `${scope}|${client.id}`;
    const now = Date.now();

    let decision = evaluate(
      this.memory.hitSync(key, windowMs, now),
      limit,
      windowMs,
      now,
    );

    if (decision.allowed && this.shared) {
      try {
        decision = evaluate(
          await this.shared.hit(key, windowMs, now),
          limit,
          windowMs,
          now,
        );
      } catch (error) {
        this.logStoreError('Shared rate limit store failed', error);
        if (!this.config.failOpen) {
          throw new ServiceUnavailableException(
            'Rate limiting is temporarily unavailable. Please retry shortly.',
          );
        }
      }
    }

    setRateLimitHeaders(res, limit, windowMs, decision);

    if (!decision.allowed) {
      if (decision.firstRejection) {
        this.logger.warn(
          `Rate limit exceeded: ${client.kind} ${client.id} on ${req.method} ${
            req.originalUrl ?? req.url ?? ''
          } (limit ${limit}/${Math.round(windowMs / 1000)}s)`,
        );
      }
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too Many Requests',
          retryAfter: decision.resetSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  private identify(req: RequestLike): Client {
    const headers = req.headers ?? {};

    const auth = firstHeader(headers['authorization']);
    const token = auth?.startsWith('Bearer ') ? auth.slice(7) : auth;
    if (safeEqual(token, process.env.API_KEY)) {
      return { kind: 'owner', id: 'owner' };
    }

    const rapidUser = firstHeader(headers['x-rapidapi-user'])?.trim();
    if (
      rapidUser &&
      safeEqual(
        firstHeader(headers['x-rapidapi-proxy-secret']),
        process.env.RAPIDAPI_PROXY_SECRET,
      )
    ) {
      return { kind: 'rapidapi', id: `rapidapi:${rapidUser.slice(0, 128)}` };
    }

    return { kind: 'ip', id: `ip:${this.clientIp(req)}` };
  }

  private clientIp(req: RequestLike): string {
    if (this.config.trustProxyHeaders) {
      const headers = req.headers ?? {};
      const fromProxy =
        firstHeader(headers['x-real-ip']) ??
        firstHeader(headers['x-forwarded-for'])?.split(',')[0];
      if (fromProxy?.trim()) return fromProxy.trim().slice(0, 64);
    }
    return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  }

  private getRequestResponse(
    context: ExecutionContext,
    type: GqlContextType,
  ): { req?: RequestLike; res?: ResponseLike } {
    if (type === 'http') {
      const http = context.switchToHttp();
      return { req: http.getRequest(), res: http.getResponse() };
    }
    const ctx = GqlExecutionContext.create(context).getContext<{
      req?: RequestLike;
      res?: ResponseLike;
    }>();
    return { req: ctx?.req, res: ctx?.res };
  }

  private logStoreError(message: string, error: unknown) {
    const now = Date.now();
    if (now - this.lastStoreErrorLog < store_error_log_interval_ms) return;
    this.lastStoreErrorLog = now;
    this.logger.error(
      `${message}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function evaluate(
  counts: WindowCounts,
  limit: number,
  windowMs: number,
  now: number,
): Decision {
  const elapsed = now - windowStartOf(now, windowMs);
  const previousWeight = (windowMs - elapsed) / windowMs;
  const estimated =
    Math.floor(counts.previous * previousWeight) + counts.current;
  const allowed = estimated <= limit;

  return {
    allowed,
    remaining: Math.max(0, limit - estimated),
    resetSeconds: Math.max(1, Math.ceil((windowMs - elapsed) / 1000)),
    firstRejection: !allowed && estimated - 1 <= limit,
  };
}

function setRateLimitHeaders(
  res: ResponseLike | undefined,
  limit: number,
  windowMs: number,
  decision: Decision,
) {
  if (typeof res?.setHeader !== 'function') return;
  res.setHeader(
    'RateLimit-Policy',
    `${limit};w=${Math.round(windowMs / 1000)}`,
  );
  res.setHeader('RateLimit-Limit', String(limit));
  res.setHeader('RateLimit-Remaining', String(decision.remaining));
  res.setHeader('RateLimit-Reset', String(decision.resetSeconds));
  if (!decision.allowed) {
    res.setHeader('Retry-After', String(decision.resetSeconds));
  }
}

function firstHeader(value: HeaderValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function safeEqual(a: unknown, b?: string): boolean {
  if (typeof a !== 'string' || !a || !b) return false;
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}
