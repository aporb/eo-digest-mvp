/**
 * Rate Limiting Security Module
 * Prevents DoS attacks and brute force attempts
 */

import { NextRequest, NextResponse } from 'next/server'

// In-memory store for development (use Redis in production)
const rateLimitStore = new Map<string, { count: number; resetTime: number }>()

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  windowMs: number // Time window in milliseconds
  maxRequests: number // Maximum requests per window
  skipSuccessfulRequests?: boolean
  skipFailedRequests?: boolean
  keyGenerator?: (request: NextRequest) => string
}

/**
 * Default rate limit configurations for different endpoint types
 */
export const RATE_LIMIT_CONFIGS = {
  // General API endpoints
  api: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 100
  },
  
  // Authentication endpoints (stricter)
  auth: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 5
  },
  
  // Search endpoints (moderate)
  search: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 30
  },
  
  // Health check (lenient)
  health: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 60
  },
  
  // AI analysis (resource intensive)
  analysis: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 10
  }
} as const

/**
 * Generate a unique key for rate limiting
 */
function generateKey(request: NextRequest, prefix = 'rate_limit'): string {
  // Use IP address as primary identifier
  const ip = request.ip ||
    request.headers.get('x-forwarded-for')?.split(',')[0] ||
    request.headers.get('x-real-ip') ||
    'unknown'

  // Note: We intentionally do NOT include user agent in the key
  // to prevent attackers from bypassing rate limits by changing their user agent
  return `${prefix}:${ip}`
}

/**
 * Check if request is within rate limit
 */
export function checkRateLimit(
  request: NextRequest, 
  config: RateLimitConfig
): { allowed: boolean; remaining: number; resetTime: number } {
  const key = config.keyGenerator ? config.keyGenerator(request) : generateKey(request)
  const now = Date.now()
  
  // Get or create rate limit entry
  let entry = rateLimitStore.get(key)
  
  // Reset if window has expired
  if (!entry || now > entry.resetTime) {
    entry = {
      count: 0,
      resetTime: now + config.windowMs
    }
  }
  
  // Increment request count
  entry.count++
  rateLimitStore.set(key, entry)
  
  // Clean up expired entries periodically
  if (Math.random() < 0.01) { // 1% chance
    cleanupExpiredEntries()
  }
  
  const allowed = entry.count <= config.maxRequests
  const remaining = Math.max(0, config.maxRequests - entry.count)
  
  return {
    allowed,
    remaining,
    resetTime: entry.resetTime
  }
}

/**
 * Clean up expired rate limit entries
 */
function cleanupExpiredEntries(): void {
  const now = Date.now()
  for (const [key, entry] of rateLimitStore.entries()) {
    if (now > entry.resetTime) {
      rateLimitStore.delete(key)
    }
  }
}

/**
 * Rate limiting middleware factory
 */
export function createRateLimitMiddleware(config: RateLimitConfig) {
  return (request: NextRequest) => {
    const result = checkRateLimit(request, config)
    
    if (!result.allowed) {
      // Log rate limit violation
      console.warn('Rate limit exceeded', {
        timestamp: new Date().toISOString(),
        ip: request.ip,
        userAgent: request.headers.get('user-agent'),
        url: request.url,
        type: 'rate_limit_exceeded'
      })
    }
    
    return result
  }
}

/**
 * Advanced rate limiting with different strategies
 */
export class AdvancedRateLimiter {
  private stores = new Map<string, Map<string, any>>()
  
  /**
   * Sliding window rate limiter
   */
  slidingWindow(
    request: NextRequest,
    windowMs: number,
    maxRequests: number
  ): { allowed: boolean; remaining: number } {
    const key = generateKey(request, 'sliding')
    const now = Date.now()
    const windowStart = now - windowMs
    
    if (!this.stores.has('sliding')) {
      this.stores.set('sliding', new Map())
    }
    
    const store = this.stores.get('sliding')!
    const requests = store.get(key) || []
    
    // Remove old requests outside the window
    const validRequests = requests.filter((timestamp: number) => timestamp > windowStart)
    
    // Add current request
    validRequests.push(now)
    store.set(key, validRequests)
    
    const allowed = validRequests.length <= maxRequests
    const remaining = Math.max(0, maxRequests - validRequests.length)
    
    return { allowed, remaining }
  }
  
  /**
   * Token bucket rate limiter
   */
  tokenBucket(
    request: NextRequest,
    capacity: number,
    refillRate: number,
    refillPeriod: number
  ): { allowed: boolean; tokens: number } {
    const key = generateKey(request, 'bucket')
    const now = Date.now()
    
    if (!this.stores.has('bucket')) {
      this.stores.set('bucket', new Map())
    }
    
    const store = this.stores.get('bucket')!
    let bucket = store.get(key) || {
      tokens: capacity,
      lastRefill: now
    }
    
    // Calculate tokens to add based on time elapsed
    const timePassed = now - bucket.lastRefill
    const tokensToAdd = Math.floor(timePassed / refillPeriod) * refillRate
    
    bucket.tokens = Math.min(capacity, bucket.tokens + tokensToAdd)
    bucket.lastRefill = now
    
    const allowed = bucket.tokens > 0
    if (allowed) {
      bucket.tokens--
    }
    
    store.set(key, bucket)
    
    return { allowed, tokens: bucket.tokens }
  }
}

/**
 * Rate limit response headers
 */
export function getRateLimitHeaders(result: {
  allowed: boolean
  remaining: number
  resetTime: number
}): Record<string, string> {
  return {
    'X-RateLimit-Limit': '100',
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': Math.ceil(result.resetTime / 1000).toString(),
    'Retry-After': result.allowed ? '0' : Math.ceil((result.resetTime - Date.now()) / 1000).toString()
  }
}

/**
 * Export singleton instance
 */
export const rateLimiter = new AdvancedRateLimiter()

/**
 * Reset rate limit stores (for testing)
 */
export function resetRateLimitStore(): void {
  rateLimitStore.clear()
}

/**
 * Utility function to apply rate limiting to API routes
 */
export async function withRateLimit<T>(
  request: NextRequest,
  config: RateLimitConfig,
  handler: () => Promise<T>
): Promise<T | NextResponse> {
  const result = checkRateLimit(request, config)

  if (!result.allowed) {
    const response = NextResponse.json(
      {
        error: 'Too many requests',
        message: 'Rate limit exceeded. Please try again later.',
        retryAfter: Math.ceil((result.resetTime - Date.now()) / 1000)
      },
      { status: 429 }
    )

    // Add rate limit headers
    const headers = getRateLimitHeaders(result)
    Object.entries(headers).forEach(([key, value]) => {
      response.headers.set(key, value)
    })

    return response
  }

  return handler()
}
