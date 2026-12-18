import { SetMetadata } from '@nestjs/common';

export const rate_limit_skip_key = 'rate-limit:skip';
export const rate_limit_override_key = 'rate-limit:override';

export interface RateLimitOverride {
  limit: number;
  windowMs?: number;
}

export const SkipRateLimit = () => SetMetadata(rate_limit_skip_key, true);

export const RateLimit = (override: RateLimitOverride) =>
  SetMetadata(rate_limit_override_key, override);
