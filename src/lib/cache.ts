import { unstable_cache, revalidateTag } from 'next/cache';
import { createHash } from 'node:crypto';
import { redis } from './redis';

// Redis and Next's Data Cache can outlive a deployment. Keep their keys
// scoped to the actual configured database, especially during production
// cutovers. Do not hash, store, log, or include username/password in keys.
function databaseCacheNamespace(): string | null {
  try {
    const url = new URL(process.env.DATABASE_URL || '');
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname) return null;
    const identity = JSON.stringify([
      url.hostname, url.port || '5432', url.pathname, url.searchParams.get('schema') || 'public',
    ]);
    return `kk:db:v2:${createHash('sha256').update(identity).digest('hex').slice(0, 24)}`;
  } catch {
    // Without a known database identity, fail closed to an uncached DB read.
    // Never read an unscoped cache that may belong to an old environment.
    return null;
  }
}

/**
 * Interface to support both Next.js Data Cache tags and Redis Keys
 */
export interface CacheConfig {
  key: string;       // Unique Redis Key
  tags: string[];    // Next.js Cache Tags
  revalidate: number; // TTL in seconds
}

/**
 * Fetches data using a dual-layer caching strategy:
 * 1. Next.js App Router Data Cache (in-memory / file system / edge)
 * 2. Redis (Application Cache Layer)
 * 3. PostgreSQL Database (Single Source of Truth)
 */
export async function getCachedData<T>(
  config: CacheConfig,
  fetcher: () => Promise<T>
): Promise<T> {
  const namespace = databaseCacheNamespace();
  if (!namespace) return fetcher();
  const cacheKey = `${namespace}:${config.key}`;
  const tags = config.tags.map(tag => `${namespace}:${tag}`);
  const layeredFetcher = async () => {
    try {
      // 1. Try fetching from Redis
      if (process.env.REDIS_URL && redis) {
        const cached = await redis.get(cacheKey);
        if (cached) {
          return JSON.parse(cached) as T;
        }
      }
    } catch (e) {
        console.warn(`[Redis Cache Miss/Error] Key: ${config.key}`, e);
    }

    // 2. Cache miss or Redis unavailable, fallback to Database
    const freshData = await fetcher();

    // 3. Save to Redis in the background (fire-and-forget) to not block the request
    if (process.env.REDIS_URL && redis) {
      redis.set(cacheKey, JSON.stringify(freshData), 'EX', config.revalidate).catch((e) => {
        console.warn(`[Redis Cache Set Error] Key: ${config.key}`, e);
      });
    }

    return freshData;
  };

  // Wrap the entire layered fetcher in Next.js internal caching mechanism
  return unstable_cache(layeredFetcher, [cacheKey], { 
    tags, 
    revalidate: config.revalidate 
  })();
}

/**
 * Invalidates both Redis and Next.js internal caches for given keys and tags.
 * This should ONLY be called AFTER a successful database transaction.
 */
export async function invalidateCache(keys: string[], tags: string[]) {
  const namespace = databaseCacheNamespace();
  if (!namespace) return;
  try {
    // 1. Invalidate Redis Application Cache
    if (process.env.REDIS_URL && redis && keys.length > 0) {
      await redis.del(...keys.map(key => `${namespace}:${key}`));
    }
  } catch (e) {
    console.error(`[Redis Invalidate Error] Keys: ${keys.join(', ')}`, e);
  }

  // 2. Invalidate Next.js Data Cache
  for (const tag of tags) {
    // @ts-ignore - Next.js 15 canary typing issue
    revalidateTag(`${namespace}:${tag}`);
  }
}

/**
 * Invalidates Redis keys by PREFIX (via SCAN) plus Next.js tags.
 *
 * Collection caches are stored under parameterized keys
 * (`products:public:...`, `categories:::true:1:10`, ...) — deleting the
 * bare collection name never matched them, so mutations left stale data
 * for the full TTL. Use this for collection mutations instead.
 */
export async function invalidateCacheByPrefix(prefixes: string[], tags: string[]) {
  const namespace = databaseCacheNamespace();
  if (!namespace) return;
  try {
    if (process.env.REDIS_URL && redis && prefixes.length > 0) {
      for (const prefix of prefixes) {
        let cursor = '0'
        do {
          const [next, keys] = await redis.scan(cursor, 'MATCH', `${namespace}:${prefix}*`, 'COUNT', 200)
          cursor = next
          if (keys.length > 0) {
            await redis.del(...keys)
          }
        } while (cursor !== '0')
      }
    }
  } catch (e) {
    console.error(`[Redis Prefix Invalidate Error] Prefixes: ${prefixes.join(', ')}`, e)
  }

  for (const tag of tags) {
    // @ts-ignore - Next.js 15 canary typing issue
    revalidateTag(`${namespace}:${tag}`)
  }
}
