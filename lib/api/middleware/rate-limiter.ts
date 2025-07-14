import { NextRequest, NextResponse } from 'next/server'
import { PrismaClient } from '@prisma/client'
import { LRUCache } from 'lru-cache'

const prisma = new PrismaClient()

// Rate limiting tiers
export interface RateLimitTier {
  name: string
  requestsPerMinute: number
  requestsPerHour: number
  requestsPerDay: number
  burstLimit: number
  costLimit: number
  priorityBoost: number
}

export const RATE_LIMIT_TIERS: Record<string, RateLimitTier> = {
  free: {
    name: 'Free',
    requestsPerMinute: 10,
    requestsPerHour: 100,
    requestsPerDay: 1000,
    burstLimit: 5,
    costLimit: 10,
    priorityBoost: 0
  },
  basic: {
    name: 'Basic',
    requestsPerMinute: 50,
    requestsPerHour: 1000,
    requestsPerDay: 10000,
    burstLimit: 20,
    costLimit: 100,
    priorityBoost: 1
  },
  pro: {
    name: 'Pro',
    requestsPerMinute: 200,
    requestsPerHour: 5000,
    requestsPerDay: 50000,
    burstLimit: 100,
    costLimit: 1000,
    priorityBoost: 2
  },
  enterprise: {
    name: 'Enterprise',
    requestsPerMinute: 1000,
    requestsPerHour: 25000,
    requestsPerDay: 500000,
    burstLimit: 500,
    costLimit: 10000,
    priorityBoost: 3
  }
}

// Rate limit storage interface
interface RateLimitData {
  requests: number
  resetTime: number
  burstTokens: number
  costAccumulated: number
  lastRequest: number
}

// In-memory cache for rate limit data
const rateLimitCache = new LRUCache<string, RateLimitData>({
  max: 10000,
  ttl: 1000 * 60 * 60 // 1 hour
})

// Rate limiting result
export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetTime: number
  retryAfter?: number
  tier: string
  costRemaining: number
  headers: Record<string, string>
}

// Rate limiter class
export class RateLimiter {
  private static instance: RateLimiter
  private readonly windowSizeMs = 60 * 1000 // 1 minute
  private readonly burstRefillRate = 1 // tokens per second
  private readonly costWindow = 24 * 60 * 60 * 1000 // 24 hours

  public static getInstance(): RateLimiter {
    if (!RateLimiter.instance) {
      RateLimiter.instance = new RateLimiter()
    }
    return RateLimiter.instance
  }

  /**
   * Check rate limit for a user/API key
   */
  async checkRateLimit(
    identifier: string,
    tier: string,
    cost: number = 1,
    endpoint: string = 'general'
  ): Promise<RateLimitResult> {
    const tierConfig = RATE_LIMIT_TIERS[tier] || RATE_LIMIT_TIERS.free
    const now = Date.now()
    
    // Get current rate limit data
    const key = `${identifier}:${endpoint}`
    let data = rateLimitCache.get(key)
    
    if (!data) {
      data = {
        requests: 0,
        resetTime: now + this.windowSizeMs,
        burstTokens: tierConfig.burstLimit,
        costAccumulated: 0,
        lastRequest: now
      }
    }

    // Reset window if expired
    if (now >= data.resetTime) {
      data.requests = 0
      data.resetTime = now + this.windowSizeMs
      data.costAccumulated = 0
    }

    // Refill burst tokens
    const timeSinceLastRequest = now - data.lastRequest
    const tokensToAdd = Math.floor(timeSinceLastRequest / 1000) * this.burstRefillRate
    data.burstTokens = Math.min(tierConfig.burstLimit, data.burstTokens + tokensToAdd)
    data.lastRequest = now

    // Check various limits
    const checks = [
      {
        condition: data.requests >= tierConfig.requestsPerMinute,
        message: 'Per-minute rate limit exceeded'
      },
      {
        condition: data.burstTokens < 1,
        message: 'Burst limit exceeded'
      },
      {
        condition: data.costAccumulated + cost > tierConfig.costLimit,
        message: 'Cost limit exceeded'
      }
    ]

    // Check hourly and daily limits from database
    const hourlyData = await this.getHourlyUsage(identifier)
    const dailyData = await this.getDailyUsage(identifier)

    checks.push(
      {
        condition: hourlyData.requests >= tierConfig.requestsPerHour,
        message: 'Hourly rate limit exceeded'
      },
      {
        condition: dailyData.requests >= tierConfig.requestsPerDay,
        message: 'Daily rate limit exceeded'
      }
    )

    // Find first failed check
    const failedCheck = checks.find(check => check.condition)
    
    if (failedCheck) {
      return {
        allowed: false,
        limit: tierConfig.requestsPerMinute,
        remaining: Math.max(0, tierConfig.requestsPerMinute - data.requests),
        resetTime: data.resetTime,
        retryAfter: Math.ceil((data.resetTime - now) / 1000),
        tier: tierConfig.name,
        costRemaining: Math.max(0, tierConfig.costLimit - data.costAccumulated),
        headers: this.generateHeaders(tierConfig, data, now)
      }
    }

    // Update data
    data.requests += 1
    data.burstTokens -= 1
    data.costAccumulated += cost

    // Store updated data
    rateLimitCache.set(key, data)

    // Record usage in database
    await this.recordUsage(identifier, endpoint, cost, tier)

    return {
      allowed: true,
      limit: tierConfig.requestsPerMinute,
      remaining: Math.max(0, tierConfig.requestsPerMinute - data.requests),
      resetTime: data.resetTime,
      tier: tierConfig.name,
      costRemaining: Math.max(0, tierConfig.costLimit - data.costAccumulated),
      headers: this.generateHeaders(tierConfig, data, now)
    }
  }

  /**
   * Get hourly usage from database
   */
  private async getHourlyUsage(identifier: string): Promise<{ requests: number; cost: number }> {
    try {
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000)
      
      const usage = await prisma.apiUsage.aggregate({
        where: {
          identifier,
          createdAt: {
            gte: hourAgo
          }
        },
        _sum: {
          requests: true,
          cost: true
        }
      })

      return {
        requests: usage._sum.requests || 0,
        cost: usage._sum.cost || 0
      }
    } catch (error) {
      console.error('Error fetching hourly usage:', error)
      return { requests: 0, cost: 0 }
    }
  }

  /**
   * Get daily usage from database
   */
  private async getDailyUsage(identifier: string): Promise<{ requests: number; cost: number }> {
    try {
      const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)
      
      const usage = await prisma.apiUsage.aggregate({
        where: {
          identifier,
          createdAt: {
            gte: dayAgo
          }
        },
        _sum: {
          requests: true,
          cost: true
        }
      })

      return {
        requests: usage._sum.requests || 0,
        cost: usage._sum.cost || 0
      }
    } catch (error) {
      console.error('Error fetching daily usage:', error)
      return { requests: 0, cost: 0 }
    }
  }

  /**
   * Record API usage in database
   */
  private async recordUsage(
    identifier: string,
    endpoint: string,
    cost: number,
    tier: string
  ): Promise<void> {
    try {
      await prisma.apiUsage.create({
        data: {
          identifier,
          endpoint,
          requests: 1,
          cost,
          tier,
          createdAt: new Date()
        }
      })
    } catch (error) {
      console.error('Error recording usage:', error)
    }
  }

  /**
   * Generate rate limit headers
   */
  private generateHeaders(
    tierConfig: RateLimitTier,
    data: RateLimitData,
    now: number
  ): Record<string, string> {
    return {
      'X-RateLimit-Limit': tierConfig.requestsPerMinute.toString(),
      'X-RateLimit-Remaining': Math.max(0, tierConfig.requestsPerMinute - data.requests).toString(),
      'X-RateLimit-Reset': Math.ceil(data.resetTime / 1000).toString(),
      'X-RateLimit-Tier': tierConfig.name,
      'X-RateLimit-Cost-Limit': tierConfig.costLimit.toString(),
      'X-RateLimit-Cost-Remaining': Math.max(0, tierConfig.costLimit - data.costAccumulated).toString(),
      'X-RateLimit-Burst-Remaining': Math.max(0, data.burstTokens).toString()
    }
  }

  /**
   * Get usage analytics for a user
   */
  async getUsageAnalytics(
    identifier: string,
    timeRange: { start: Date; end: Date }
  ): Promise<{
    totalRequests: number
    totalCost: number
    averageRequestsPerHour: number
    topEndpoints: Array<{ endpoint: string; requests: number; cost: number }>
    dailyBreakdown: Array<{ date: string; requests: number; cost: number }>
  }> {
    try {
      // Get total usage
      const totalUsage = await prisma.apiUsage.aggregate({
        where: {
          identifier,
          createdAt: {
            gte: timeRange.start,
            lte: timeRange.end
          }
        },
        _sum: {
          requests: true,
          cost: true
        }
      })

      // Get hourly average
      const hoursDiff = (timeRange.end.getTime() - timeRange.start.getTime()) / (1000 * 60 * 60)
      const averageRequestsPerHour = hoursDiff > 0 ? (totalUsage._sum.requests || 0) / hoursDiff : 0

      // Get top endpoints
      const topEndpoints = await prisma.apiUsage.groupBy({
        by: ['endpoint'],
        where: {
          identifier,
          createdAt: {
            gte: timeRange.start,
            lte: timeRange.end
          }
        },
        _sum: {
          requests: true,
          cost: true
        },
        orderBy: {
          _sum: {
            requests: 'desc'
          }
        },
        take: 10
      })

      // Get daily breakdown
      const dailyBreakdown = await prisma.apiUsage.groupBy({
        by: ['createdAt'],
        where: {
          identifier,
          createdAt: {
            gte: timeRange.start,
            lte: timeRange.end
          }
        },
        _sum: {
          requests: true,
          cost: true
        },
        orderBy: {
          createdAt: 'asc'
        }
      })

      return {
        totalRequests: totalUsage._sum.requests || 0,
        totalCost: totalUsage._sum.cost || 0,
        averageRequestsPerHour,
        topEndpoints: topEndpoints.map(ep => ({
          endpoint: ep.endpoint,
          requests: ep._sum.requests || 0,
          cost: ep._sum.cost || 0
        })),
        dailyBreakdown: dailyBreakdown.map(day => ({
          date: day.createdAt.toISOString().split('T')[0],
          requests: day._sum.requests || 0,
          cost: day._sum.cost || 0
        }))
      }
    } catch (error) {
      console.error('Error fetching usage analytics:', error)
      throw error
    }
  }

  /**
   * Clear rate limit for a user (admin function)
   */
  async clearRateLimit(identifier: string, endpoint?: string): Promise<void> {
    if (endpoint) {
      rateLimitCache.delete(`${identifier}:${endpoint}`)
    } else {
      // Clear all endpoints for user
      for (const key of rateLimitCache.keys()) {
        if (key.startsWith(`${identifier}:`)) {
          rateLimitCache.delete(key)
        }
      }
    }
  }

  /**
   * Get current rate limit status
   */
  async getRateLimitStatus(identifier: string, tier: string): Promise<{
    minuteLimit: RateLimitData
    hourlyUsage: { requests: number; cost: number }
    dailyUsage: { requests: number; cost: number }
    tierConfig: RateLimitTier
  }> {
    const tierConfig = RATE_LIMIT_TIERS[tier] || RATE_LIMIT_TIERS.free
    const key = `${identifier}:general`
    const minuteLimit = rateLimitCache.get(key) || {
      requests: 0,
      resetTime: Date.now() + this.windowSizeMs,
      burstTokens: tierConfig.burstLimit,
      costAccumulated: 0,
      lastRequest: Date.now()
    }

    const hourlyUsage = await this.getHourlyUsage(identifier)
    const dailyUsage = await this.getDailyUsage(identifier)

    return {
      minuteLimit,
      hourlyUsage,
      dailyUsage,
      tierConfig
    }
  }
}

// Middleware function
export async function rateLimitMiddleware(
  request: NextRequest,
  userTier: string,
  cost: number = 1,
  endpoint?: string
): Promise<RateLimitResult> {
  const rateLimiter = RateLimiter.getInstance()
  
  // Extract identifier (user ID or API key)
  const identifier = request.headers.get('x-user-id') || 
                    request.headers.get('authorization')?.replace('Bearer ', '') ||
                    request.ip ||
                    'anonymous'

  // Determine endpoint from request
  const requestEndpoint = endpoint || request.nextUrl.pathname.split('/api/')[1] || 'general'

  return await rateLimiter.checkRateLimit(identifier, userTier, cost, requestEndpoint)
}

// Response helper
export function createRateLimitResponse(result: RateLimitResult): NextResponse {
  const response = NextResponse.json(
    {
      error: 'Rate limit exceeded',
      message: 'You have exceeded your rate limit. Please try again later.',
      details: {
        limit: result.limit,
        remaining: result.remaining,
        resetTime: result.resetTime,
        retryAfter: result.retryAfter,
        tier: result.tier
      }
    },
    { status: 429 }
  )

  // Add rate limit headers
  Object.entries(result.headers).forEach(([key, value]) => {
    response.headers.set(key, value)
  })

  return response
}

// Usage tracking middleware
export async function trackAPIUsage(
  request: NextRequest,
  response: NextResponse,
  cost: number,
  tier: string
): Promise<void> {
  const identifier = request.headers.get('x-user-id') || 
                    request.headers.get('authorization')?.replace('Bearer ', '') ||
                    request.ip ||
                    'anonymous'

  const endpoint = request.nextUrl.pathname.split('/api/')[1] || 'general'

  try {
    await prisma.apiUsage.create({
      data: {
        identifier,
        endpoint,
        requests: 1,
        cost,
        tier,
        statusCode: response.status,
        responseTime: Date.now() - (request as any).startTime,
        createdAt: new Date()
      }
    })
  } catch (error) {
    console.error('Error tracking API usage:', error)
  }
}