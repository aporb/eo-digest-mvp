import { NextRequest, NextResponse } from 'next/server'
import { monitoringManager } from '@/lib/monitoring'

/**
 * API endpoint for monitoring dashboard data
 * 
 * GET /api/monitoring/dashboard
 * Returns comprehensive monitoring data for the dashboard
 */
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

export async function GET(request: NextRequest) {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
  try {
    // Initialize monitoring if not already done
    if (!monitoringManager.isReady()) {
      await monitoringManager.initialize()
    }

    // Get comprehensive dashboard data
    const dashboardData = await monitoringManager.getDashboardData()

    return NextResponse.json({
      success: true,
      data: dashboardData,
      timestamp: new Date().toISOString()
    })

  } catch (error) {
    console.error('Error fetching monitoring dashboard data:', error)
    
    return NextResponse.json({
      success: false,
      error: 'Failed to fetch monitoring data',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}