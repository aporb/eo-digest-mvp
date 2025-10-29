import { NextRequest, NextResponse } from 'next/server'
import { monitoringManager } from '@/lib/monitoring'

/**
 * API endpoint for acknowledging alerts
 * 
 * POST /api/monitoring/alerts/[alertId]/acknowledge
 * Acknowledges a specific alert
 */
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ alertId: string }> }
) {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
  const params = await context.params
  try {
    const { alertId } = params

    // Initialize monitoring if not already done
    if (!monitoringManager.isReady()) {
      await monitoringManager.initialize()
    }

    // Acknowledge the alert
    const success = await monitoringManager.acknowledgeAlert(alertId)

    if (success) {
      return NextResponse.json({
        success: true,
        message: `Alert ${alertId} acknowledged successfully`,
        timestamp: new Date().toISOString()
      })
    } else {
      return NextResponse.json({
        success: false,
        error: 'Failed to acknowledge alert'
      }, { status: 500 })
    }

  } catch (error) {
    console.error('Error acknowledging alert:', error)
    
    return NextResponse.json({
      success: false,
      error: 'Failed to acknowledge alert',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}