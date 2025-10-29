import { Redis } from '@upstash/redis'

declare global {
  var redis: Redis | undefined
}

export const redis =
  globalThis.redis ||
  new Redis({
    url: process.env.REDIS_URL!,
    token: process.env.REDIS_TOKEN!, // Assuming REDIS_TOKEN is also available
  })

if (process.env.NODE_ENV !== 'production') globalThis.redis = redis
