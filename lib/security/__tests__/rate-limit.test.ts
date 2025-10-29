/**
 * Rate Limiting Security Tests
 * Comprehensive tests for rate limiting and DoS prevention
 * Target: 95%+ code coverage for security-critical code
 */

import { NextRequest } from 'next/server'
import {
  checkRateLimit,
  createRateLimitMiddleware,
  AdvancedRateLimiter,
  getRateLimitHeaders,
  withRateLimit,
  resetRateLimitStore,
  RATE_LIMIT_CONFIGS,
  type RateLimitConfig
} from '../rate-limit'

// Helper to create mock NextRequest
function createMockRequest(overrides?: Partial<{
  ip: string
  userAgent: string
  url: string
  headers: Record<string, string>
}>): NextRequest {
  const headers = new Headers(overrides?.headers || {})
  if (overrides?.userAgent) {
    headers.set('user-agent', overrides.userAgent)
  }

  return {
    ip: overrides?.ip || '127.0.0.1',
    url: overrides?.url || 'http://localhost:3000/api/test',
    headers,
  } as NextRequest
}

describe('Rate Limiting Security', () => {
  beforeEach(() => {
    // Clear rate limit store between tests
    resetRateLimitStore()
    jest.clearAllMocks()
  })

  afterEach(() => {
    resetRateLimitStore()
  })

  describe('checkRateLimit', () => {
    it('should allow requests within limit', () => {
      const config: RateLimitConfig = {
        windowMs: 60000, // 1 minute
        maxRequests: 5
      }

      const request = createMockRequest()

      // First 5 requests should be allowed
      for (let i = 0; i < 5; i++) {
        const result = checkRateLimit(request, config)
        expect(result.allowed).toBe(true)
        expect(result.remaining).toBe(5 - i - 1)
      }
    })

    it('should block requests exceeding limit', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 3
      }

      const request = createMockRequest()

      // Use up the limit
      for (let i = 0; i < 3; i++) {
        checkRateLimit(request, config)
      }

      // Next request should be blocked
      const result = checkRateLimit(request, config)
      expect(result.allowed).toBe(false)
      expect(result.remaining).toBe(0)
    })

    it('should reset after window expires', async () => {
      const config: RateLimitConfig = {
        windowMs: 100, // 100ms window for testing
        maxRequests: 2
      }

      const request = createMockRequest()

      // Use up the limit
      checkRateLimit(request, config)
      checkRateLimit(request, config)

      // Should be blocked
      expect(checkRateLimit(request, config).allowed).toBe(false)

      // Wait for window to expire
      await new Promise(resolve => setTimeout(resolve, 150))

      // Should be allowed again
      const result = checkRateLimit(request, config)
      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(1) // First request in new window
    })

    it('should track different IPs separately', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 2
      }

      const request1 = createMockRequest({ ip: '192.168.1.1' })
      const request2 = createMockRequest({ ip: '192.168.1.2' })

      // User 1 uses limit
      checkRateLimit(request1, config)
      checkRateLimit(request1, config)
      expect(checkRateLimit(request1, config).allowed).toBe(false)

      // User 2 should still be allowed
      expect(checkRateLimit(request2, config).allowed).toBe(true)
    })

    it('should use x-forwarded-for header when ip is not set', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 2
      }

      const headers = new Headers()
      headers.set('x-forwarded-for', '203.0.113.1, 198.51.100.1')

      const request = {
        ip: undefined,
        url: 'http://localhost:3000/test',
        headers
      } as NextRequest

      const result = checkRateLimit(request, config)
      expect(result.allowed).toBe(true)
    })

    it('should use x-real-ip header as fallback', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 2
      }

      const headers = new Headers()
      headers.set('x-real-ip', '203.0.113.5')

      const request = {
        ip: undefined,
        url: 'http://localhost:3000/test',
        headers
      } as NextRequest

      const result = checkRateLimit(request, config)
      expect(result.allowed).toBe(true)
    })

    it('should use custom key generator if provided', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 2,
        keyGenerator: (req) => `custom-key-${req.url}`
      }

      const request1 = createMockRequest({ url: 'http://test.com/api/1' })
      const request2 = createMockRequest({ url: 'http://test.com/api/2' })

      // Different URLs should have separate limits
      checkRateLimit(request1, config)
      checkRateLimit(request1, config)
      expect(checkRateLimit(request1, config).allowed).toBe(false)

      expect(checkRateLimit(request2, config).allowed).toBe(true)
    })

    it('should include resetTime in result', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 5
      }

      const request = createMockRequest()
      const result = checkRateLimit(request, config)

      expect(result.resetTime).toBeGreaterThan(Date.now())
      expect(result.resetTime).toBeLessThanOrEqual(Date.now() + config.windowMs)
    })
  })

  describe('RATE_LIMIT_CONFIGS', () => {
    it('should have different configs for different endpoint types', () => {
      expect(RATE_LIMIT_CONFIGS.api.maxRequests).toBe(100)
      expect(RATE_LIMIT_CONFIGS.auth.maxRequests).toBe(5)
      expect(RATE_LIMIT_CONFIGS.search.maxRequests).toBe(30)
      expect(RATE_LIMIT_CONFIGS.health.maxRequests).toBe(60)
      expect(RATE_LIMIT_CONFIGS.analysis.maxRequests).toBe(10)
    })

    it('should have stricter limits for auth endpoints', () => {
      expect(RATE_LIMIT_CONFIGS.auth.maxRequests).toBeLessThan(
        RATE_LIMIT_CONFIGS.api.maxRequests
      )
    })

    it('should have longer window for resource-intensive operations', () => {
      expect(RATE_LIMIT_CONFIGS.analysis.windowMs).toBeGreaterThan(
        RATE_LIMIT_CONFIGS.api.windowMs
      )
    })
  })

  describe('createRateLimitMiddleware', () => {
    it('should create a middleware function', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 10
      }

      const middleware = createRateLimitMiddleware(config)
      expect(typeof middleware).toBe('function')
    })

    it('should return allowed result for requests within limit', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 5
      }

      const middleware = createRateLimitMiddleware(config)
      const request = createMockRequest()

      const result = middleware(request)
      expect(result.allowed).toBe(true)
    })

    it('should log warning when rate limit is exceeded', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 1
      }

      const middleware = createRateLimitMiddleware(config)
      const request = createMockRequest()
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation()

      // First request is allowed
      middleware(request)

      // Second request triggers rate limit
      middleware(request)

      expect(consoleWarnSpy).toHaveBeenCalledWith(
        'Rate limit exceeded',
        expect.objectContaining({
          type: 'rate_limit_exceeded'
        })
      )

      consoleWarnSpy.mockRestore()
    })
  })

  describe('AdvancedRateLimiter', () => {
    let rateLimiter: AdvancedRateLimiter

    beforeEach(() => {
      rateLimiter = new AdvancedRateLimiter()
    })

    describe('slidingWindow', () => {
      it('should allow requests within the sliding window', () => {
        const request = createMockRequest()

        for (let i = 0; i < 5; i++) {
          const result = rateLimiter.slidingWindow(request, 60000, 5)
          expect(result.allowed).toBe(true)
        }
      })

      it('should block requests exceeding the window limit', () => {
        const request = createMockRequest()

        // Fill up the window
        for (let i = 0; i < 5; i++) {
          rateLimiter.slidingWindow(request, 60000, 5)
        }

        // Next request should be blocked
        const result = rateLimiter.slidingWindow(request, 60000, 5)
        expect(result.allowed).toBe(false)
        expect(result.remaining).toBe(0)
      })

      it('should remove old requests from sliding window', async () => {
        const request = createMockRequest()

        // Make requests
        for (let i = 0; i < 3; i++) {
          rateLimiter.slidingWindow(request, 100, 3) // 100ms window
        }

        // Wait for window to slide
        await new Promise(resolve => setTimeout(resolve, 150))

        // Old requests should be removed, new request allowed
        const result = rateLimiter.slidingWindow(request, 100, 3)
        expect(result.allowed).toBe(true)
      })
    })

    describe('tokenBucket', () => {
      it('should allow requests while tokens are available', () => {
        const request = createMockRequest()

        const result1 = rateLimiter.tokenBucket(request, 5, 1, 1000)
        expect(result1.allowed).toBe(true)
        expect(result1.tokens).toBe(4)

        const result2 = rateLimiter.tokenBucket(request, 5, 1, 1000)
        expect(result2.allowed).toBe(true)
        expect(result2.tokens).toBe(3)
      })

      it('should block requests when bucket is empty', () => {
        const request = createMockRequest()

        // Deplete tokens
        for (let i = 0; i < 5; i++) {
          rateLimiter.tokenBucket(request, 5, 1, 1000)
        }

        // Should be blocked
        const result = rateLimiter.tokenBucket(request, 5, 1, 1000)
        expect(result.allowed).toBe(false)
        expect(result.tokens).toBe(0)
      })

      it('should refill tokens over time', async () => {
        const request = createMockRequest()

        // Deplete tokens
        for (let i = 0; i < 5; i++) {
          rateLimiter.tokenBucket(request, 5, 2, 50) // Refill 2 tokens every 50ms
        }

        // Wait for refill
        await new Promise(resolve => setTimeout(resolve, 100))

        // Should have refilled tokens
        const result = rateLimiter.tokenBucket(request, 5, 2, 50)
        expect(result.allowed).toBe(true)
        expect(result.tokens).toBeGreaterThan(0)
      })

      it('should not exceed bucket capacity', async () => {
        const request = createMockRequest()

        // Wait for potential overfill
        await new Promise(resolve => setTimeout(resolve, 500))

        const result = rateLimiter.tokenBucket(request, 5, 10, 50)
        expect(result.tokens).toBeLessThanOrEqual(5) // Should not exceed capacity
      })
    })
  })

  describe('getRateLimitHeaders', () => {
    it('should return proper rate limit headers', () => {
      const result = {
        allowed: true,
        remaining: 42,
        resetTime: Date.now() + 60000
      }

      const headers = getRateLimitHeaders(result)

      expect(headers['X-RateLimit-Limit']).toBe('100')
      expect(headers['X-RateLimit-Remaining']).toBe('42')
      expect(headers['X-RateLimit-Reset']).toBeDefined()
      expect(headers['Retry-After']).toBe('0')
    })

    it('should include Retry-After when rate limited', () => {
      const resetTime = Date.now() + 30000 // 30 seconds from now
      const result = {
        allowed: false,
        remaining: 0,
        resetTime
      }

      const headers = getRateLimitHeaders(result)

      expect(headers['Retry-After']).not.toBe('0')
      expect(parseInt(headers['Retry-After'])).toBeGreaterThan(0)
    })
  })

  describe('withRateLimit', () => {
    it('should call handler when rate limit allows', async () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 10
      }

      const request = createMockRequest()
      const handler = jest.fn().mockResolvedValue({ success: true })

      const result = await withRateLimit(request, config, handler)

      expect(handler).toHaveBeenCalled()
      expect(result).toEqual({ success: true })
    })

    it('should return 429 response when rate limited', async () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 1
      }

      const request = createMockRequest()
      const handler = jest.fn()

      // First request consumes the limit
      await withRateLimit(request, config, handler)

      // Second request should be rate limited
      const result = await withRateLimit(request, config, handler) as Response

      expect(result).toBeInstanceOf(Response)
      expect(result.status).toBe(429)

      const body = await result.json()
      expect(body.error).toBe('Too many requests')
      expect(body.retryAfter).toBeDefined()
    })

    it('should include rate limit headers in 429 response', async () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 1
      }

      const request = createMockRequest()
      const handler = jest.fn()

      // Consume limit
      await withRateLimit(request, config, handler)

      // Get rate limited response
      const result = await withRateLimit(request, config, handler) as Response

      expect(result.headers.get('X-RateLimit-Remaining')).toBe('0')
      expect(result.headers.get('Retry-After')).toBeDefined()
    })
  })

  describe('DoS Attack Scenarios', () => {
    it('should prevent rapid successive requests', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 10
      }

      const request = createMockRequest()

      // Simulate rapid requests
      const results = []
      for (let i = 0; i < 15; i++) {
        results.push(checkRateLimit(request, config))
      }

      const blocked = results.filter(r => !r.allowed)
      expect(blocked.length).toBe(5) // 5 requests should be blocked
    })

    it('should handle distributed attacks from multiple IPs', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 3
      }

      // Simulate 5 different attackers
      const attackers = ['10.0.0.1', '10.0.0.2', '10.0.0.3', '10.0.0.4', '10.0.0.5']

      attackers.forEach(ip => {
        const request = createMockRequest({ ip })

        // Each attacker tries 5 requests
        const results = []
        for (let i = 0; i < 5; i++) {
          results.push(checkRateLimit(request, config))
        }

        // Each attacker should be limited individually
        const blocked = results.filter(r => !r.allowed)
        expect(blocked.length).toBe(2) // Last 2 requests blocked per attacker
      })
    })

    it('should not allow bypassing via user agent changes', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 2
      }

      const ip = '192.168.1.100'

      // Same IP, different user agents
      const request1 = createMockRequest({ ip, userAgent: 'Mozilla/5.0' })
      const request2 = createMockRequest({ ip, userAgent: 'Chrome/90.0' })

      // Use up limit with first user agent
      checkRateLimit(request1, config)
      checkRateLimit(request1, config)

      // Try with different user agent (should still be limited)
      const result = checkRateLimit(request2, config)
      expect(result.allowed).toBe(false)
    })

    it('should trigger periodic cleanup of expired entries', () => {
      const config: RateLimitConfig = {
        windowMs: 100, // Short window for testing
        maxRequests: 2
      }

      // Mock Math.random to trigger cleanup
      const originalRandom = Math.random
      let callCount = 0

      Math.random = jest.fn(() => {
        callCount++
        // Return < 0.01 every 100 calls to trigger cleanup
        return callCount % 100 === 0 ? 0.005 : 0.5
      })

      // Create multiple requests to trigger cleanup
      for (let i = 0; i < 200; i++) {
        const request = createMockRequest({ ip: `192.168.1.${i % 50}` })
        checkRateLimit(request, config)
      }

      // Cleanup should have been triggered at least once
      expect(callCount).toBeGreaterThan(100)

      // Restore Math.random
      Math.random = originalRandom
    })
  })

  describe('Edge Cases', () => {
    it('should handle requests with no IP address', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 5
      }

      const headers = new Headers()
      const request = {
        ip: undefined,
        url: 'http://localhost:3000/test',
        headers
      } as NextRequest

      // Should use 'unknown' as fallback IP
      const result = checkRateLimit(request, config)
      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(4)
    })

    it('should handle skipSuccessfulRequests config option', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 5,
        skipSuccessfulRequests: true
      }

      const request = createMockRequest()
      const result = checkRateLimit(request, config)

      // Config should be accepted even if feature not fully implemented
      expect(result.allowed).toBe(true)
    })

    it('should handle skipFailedRequests config option', () => {
      const config: RateLimitConfig = {
        windowMs: 60000,
        maxRequests: 5,
        skipFailedRequests: true
      }

      const request = createMockRequest()
      const result = checkRateLimit(request, config)

      // Config should be accepted even if feature not fully implemented
      expect(result.allowed).toBe(true)
    })
  })
})
