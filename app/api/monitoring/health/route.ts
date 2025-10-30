import { withSecurity } from '@/lib/security/middleware'
import { NextRequest, NextResponse } from 'next/server'
import { monitoringManager } from '@/lib/monitoring'

/**
 * API endpoint for system health status
 * 
 * GET /api/monitoring/health
 * Returns current system health status
 */
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.health, async () => {
    try {
      // Initialize monitoring if not already done
      if (!monitoringManager.isReady()) {
        await monitoringManager.initialize()
      }

      // Get health status
      const healthStatus = await monitoringManager.getHealthStatus()

      return NextResponse.json({
        success: true,
        data: healthStatus,
        timestamp: new Date().toISOString()
      })

    } catch (error) {
      console.error('Error fetching health status:', error)

      return NextResponse.json({
        success: false,
        error: 'Failed to fetch health status',
        details: error instanceof Error ? error.message : 'Unknown error'
      }, { status: 500 })
    }
  })
})