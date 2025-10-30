import { withSecurity } from '@/lib/security/middleware'
import { NextRequest, NextResponse } from 'next/server'
import { costMonitor } from '@/lib/monitoring'

/**
 * API endpoint for cost monitoring data
 * 
 * GET /api/monitoring/costs
 * Returns current cost metrics and budget information
 */
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      // Get URL parameters
      const { searchParams } = new URL(request.url)
      const timeWindow = searchParams.get('timeWindow') // '24h', '7d', '30d'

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

      // Get cost metrics
      const costMetrics = costMonitor.getCostMetrics(timeWindowFilter)
      const budgetStatus = costMonitor.getBudgetStatus()
      const activeAlerts = costMonitor.getActiveAlerts()

      return NextResponse.json({
        success: true,
        data: {
          metrics: costMetrics,
          budget: budgetStatus,
          alerts: activeAlerts,
          timeWindow: timeWindow || 'all'
        },
        timestamp: new Date().toISOString()
      })

    } catch (error) {
      console.error('Error fetching cost data:', error)

      return NextResponse.json({
        success: false,
        error: 'Failed to fetch cost data',
        details: error instanceof Error ? error.message : 'Unknown error'
      }, { status: 500 })
    }
  })
})