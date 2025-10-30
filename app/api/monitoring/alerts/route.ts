import { NextRequest, NextResponse } from 'next/server'
import { monitoringManager } from '@/lib/monitoring'
import { withSecurity } from '@/lib/security/middleware'
import { schemas } from '@/lib/validation/schemas'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

/**
 * API endpoint for monitoring alerts
 *
 * GET /api/monitoring/alerts
 * Returns current system alerts
 */
export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      // Initialize monitoring if not already done
      if (!monitoringManager.isReady()) {
        await monitoringManager.initialize()
      }

      // Get and validate URL parameters
      const { searchParams } = new URL(request.url)
      const query = schemas.alertQuery.parse({
        includeResolved: searchParams.get('includeResolved'),
        severity: searchParams.get('severity'),
        type: searchParams.get('type'),
        limit: searchParams.get('limit'),
      })

      // Get dashboard data which includes all alerts
      const dashboardData = await monitoringManager.getDashboardData()
      let alerts = dashboardData.alerts

      // Apply filters
      if (!query.includeResolved) {
        alerts = alerts.filter(alert => !alert.resolvedAt)
      }

      if (query.severity) {
        alerts = alerts.filter(alert => alert.severity === query.severity)
      }

      if (query.type) {
        alerts = alerts.filter(alert => alert.type === query.type)
      }

      // Apply limit
      alerts = alerts.slice(0, query.limit)

      return NextResponse.json({
        success: true,
        data: alerts,
        meta: {
          total: alerts.length,
          includeResolved: query.includeResolved,
          filters: { severity: query.severity, type: query.type }
        },
        timestamp: new Date().toISOString()
      })

    } catch (error) {
      console.error('Error fetching alerts:', error)

      return NextResponse.json({
        success: false,
        error: 'Failed to fetch alerts',
        details: error instanceof Error ? error.message : 'Unknown error'
      }, { status: 500 })
    }
  })
})