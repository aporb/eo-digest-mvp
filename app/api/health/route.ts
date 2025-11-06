import { NextRequest, NextResponse } from 'next/server'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'
import { withSecurity } from '@/lib/security/middleware'

export const GET = withSecurity(async (request: NextRequest) => {
  // Apply rate limiting to prevent health endpoint abuse
  return withRateLimit(request, RATE_LIMIT_CONFIGS.health, async () => {
    try {
      // SECURITY FIX: Remove sensitive system information from public health check
      const isProduction = process.env.NODE_ENV === 'production'
      
      const basicHealth = {
        status: 'healthy',
        timestamp: new Date().toISOString()
      }
      
      // Only include detailed info in development
      if (!isProduction) {
        return NextResponse.json(
          {
            ...basicHealth,
            version: process.env.npm_package_version || '0.1.0',
            environment: process.env.NODE_ENV || 'development',
            uptime: Math.round(process.uptime()),
            memory: {
              used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
              total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
            },
          },
          { status: 200 }
        )
      }
      
      return NextResponse.json(basicHealth, { status: 200 })
      
    } catch (error) {
      // SECURITY FIX: Don't expose error details in production
      const isProduction = process.env.NODE_ENV === 'production'
      
      return NextResponse.json(
        {
          status: 'unhealthy',
          timestamp: new Date().toISOString(),
          error: isProduction ? 'Service unavailable' : (error instanceof Error ? error.message : 'Unknown error'),
        },
        { status: 500 }
      )
    }
  })
})

export const HEAD = withSecurity(async (request: NextRequest) => {
  // Apply rate limiting to HEAD requests as well
  return withRateLimit(request, RATE_LIMIT_CONFIGS.health, async () => {
    return new NextResponse(null, { status: 200 })
  })
})