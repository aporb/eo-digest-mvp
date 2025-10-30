import { withSecurity } from '@/lib/security/middleware'
import { NextRequest, NextResponse } from 'next/server'
import { performanceMonitor } from '@/lib/monitoring'

/**
 * API endpoint for performance monitoring data
 * 
 * GET /api/monitoring/performance
 * Returns current performance metrics
 */
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      // Get URL parameters
      const { searchParams } = new URL(request.url)
      const timeWindow = searchParams.get('timeWindow') // '1h', '24h', '7d'

      let timeWindowFilter
      if (timeWindow) {
        const now = new Date()
        const windowMap = {
          '1h': 60 * 60 * 1000,
          '24h': 24 * 60 * 60 * 1000,
          '7d': 7 * 24 * 60 * 60 * 1000,
          '30d': 30 * 24 * 60 * 60 * 1000
        }

        const windowMs = windowMap[timeWindow as keyof typeof windowMap] || windowMap['24h']
        timeWindowFilter = {
          start: new Date(now.getTime() - windowMs),
          end: now
        }
      }

      // Get performance metrics
      const metrics = await performanceMonitor.getMetrics(timeWindowFilter)
      const alerts = performanceMonitor.getAlerts()
      const isHealthy = await performanceMonitor.isHealthy()
      const metricsHistory = performanceMonitor.getMetricsHistory(24) // Last 24 hours

      return NextResponse.json({
        success: true,
        data: {
          metrics,
          alerts,
          isHealthy,
          history: metricsHistory,
          timeWindow: timeWindow || 'all'
        },
        timestamp: new Date().toISOString()
      })

    } catch (error) {
      console.error('Error fetching performance data:', error)

      return NextResponse.json({
        success: false,
        error: 'Failed to fetch performance data',
        details: error instanceof Error ? error.message : 'Unknown error'
      }, { status: 500 })
    }
  })
})