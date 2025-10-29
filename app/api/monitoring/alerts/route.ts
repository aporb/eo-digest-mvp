import { NextRequest, NextResponse } from 'next/server'
import { monitoringManager } from '@/lib/monitoring'

/**
 * API endpoint for monitoring alerts
 * 
 * GET /api/monitoring/alerts
 * Returns current system alerts
 */
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

export async function GET(request: NextRequest) {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
  try {
    // Initialize monitoring if not already done
    if (!monitoringManager.isReady()) {
      await monitoringManager.initialize()
    }

    // Get URL parameters
    const { searchParams } = new URL(request.url)
    const includeResolved = searchParams.get('includeResolved') === 'true'
    const severity = searchParams.get('severity')
    const type = searchParams.get('type')
    const limit = parseInt(searchParams.get('limit') || '50')

    // Get dashboard data which includes all alerts
    const dashboardData = await monitoringManager.getDashboardData()
    let alerts = dashboardData.alerts

    // Apply filters
    if (!includeResolved) {
      alerts = alerts.filter(alert => !alert.resolvedAt)
    }

    if (severity) {
      alerts = alerts.filter(alert => alert.severity === severity)
    }

    if (type) {
      alerts = alerts.filter(alert => alert.type === type)
    }

    // Apply limit
    alerts = alerts.slice(0, limit)

    return NextResponse.json({
      success: true,
      data: alerts,
      meta: {
        total: alerts.length,
        includeResolved,
        filters: { severity, type }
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
}