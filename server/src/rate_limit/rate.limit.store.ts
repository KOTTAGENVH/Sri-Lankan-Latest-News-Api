import { createHash } from 'crypto';
import type { Connection } from 'mongoose';

export interface WindowCounts {
  current: number;
  previous: number;
}

export interface RateLimitStore {
  hit(key: string, windowMs: number, now: number): Promise<WindowCounts>;
}

export function windowStartOf(now: number, windowMs: number): number {
  return Math.floor(now / windowMs) * windowMs;
}

interface MemoryEntry {
  windowStart: number;
  windowMs: number;
  current: number;
  previous: number;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly entries = new Map<string, MemoryEntry>();

  constructor(private readonly maxKeys: number) {}

  hit(key: string, windowMs: number, now: number): Promise<WindowCounts> {
    return Promise.resolve(this.hitSync(key, windowMs, now));
  }

  hitSync(key: string, windowMs: number, now: number): WindowCounts {
    const windowStart = windowStartOf(now, windowMs);
    let entry = this.entries.get(key);

    if (entry) {
      this.entries.delete(key);
    } else {
      this.ensureCapacity(now);
      entry = { windowStart, windowMs, current: 0, previous: 0 };
    }

    if (entry.windowStart !== windowStart || entry.windowMs !== windowMs) {
      entry.previous =
        entry.windowMs === windowMs &&
        entry.windowStart === windowStart - windowMs
          ? entry.current
          : 0;
      entry.current = 0;
      entry.windowStart = windowStart;
      entry.windowMs = windowMs;
    }

    entry.current++;
    this.entries.set(key, entry);
    return { current: entry.current, previous: entry.previous };
  }

  get size(): number {
    return this.entries.size;
  }

  private ensureCapacity(now: number) {
    if (this.entries.size < this.maxKeys) return;

    for (const [key, entry] of this.entries) {
      if (entry.windowStart + 2 * entry.windowMs <= now) {
        this.entries.delete(key);
      }
    }
    if (this.entries.size < this.maxKeys) return;

    let toEvict = Math.max(1, Math.ceil(this.maxKeys * 0.1));
    for (const key of this.entries.keys()) {
      this.entries.delete(key);
      if (--toEvict === 0) break;
    }
  }
}

interface RateLimitDoc {
  _id: string;
  count: number;
  expiresAt: Date;
}

export class MongoRateLimitStore implements RateLimitStore {
  private indexPromise: Promise<void> | null = null;

  constructor(
    private readonly connection: Connection,
    private readonly collectionName = 'rate_limits',
    private readonly onIndexError: (error: unknown) => void = () => {},
  ) {}

  async hit(key: string, windowMs: number, now: number): Promise<WindowCounts> {
    this.ensureTtlIndex();

    const windowStart = windowStartOf(now, windowMs);
    const id = hashKey(key);
    const expiresAt = new Date(windowStart + 2 * windowMs);

    const [current, previousDoc] = await Promise.all([
      this.increment(`${id}:${windowStart}`, expiresAt),
      this.collection.findOne(
        { _id: `${id}:${windowStart - windowMs}` },
        { projection: { count: 1 } },
      ),
    ]);

    return { current, previous: previousDoc?.count ?? 0 };
  }

  private get collection() {
    return this.connection.collection<RateLimitDoc>(this.collectionName);
  }

  private async increment(id: string, expiresAt: Date, retried = false) {
    try {
      const doc = await this.collection.findOneAndUpdate(
        { _id: id },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true, returnDocument: 'after', projection: { count: 1 } },
      );
      return doc?.count ?? 1;
    } catch (error) {
      if (!retried && (error as { code?: number })?.code === 11000) {
        return this.increment(id, expiresAt, true);
      }
      throw error;
    }
  }

  private ensureTtlIndex() {
    if (this.indexPromise) return;
    this.indexPromise = this.collection
      .createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: 'expiresAt_ttl' },
      )
      .then(
        () => undefined,
        (error: unknown) => {
          this.indexPromise = null; 
          this.onIndexError(error);
        },
      );
  }
}

function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('base64url').slice(0, 32);
}
