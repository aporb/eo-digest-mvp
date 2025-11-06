import { NextRequest, NextResponse } from 'next/server'
import { pipelineMonitor } from '@/lib/pipeline/monitor'
import { WorkflowOrchestrator } from '@/lib/pipeline/workflow-orchestrator'
import { withSecurity } from '@/lib/security/middleware'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

let orchestrator: WorkflowOrchestrator | null = null

async function initializeServices() {
  if (!orchestrator) {
    orchestrator = new WorkflowOrchestrator({
      maxConcurrentJobs: 10,
      jobTimeoutMs: 30 * 60 * 1000,
      enableCaching: true,
      enableQualityControl: true
    })
    await orchestrator.start()
  }

  await pipelineMonitor.startMonitoring()
}

/**
 * GET /api/pipeline/dashboard
 * Real-time monitoring dashboard data
 */

export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
  try {
    await initializeServices()
    
    const url = new URL(request.url)
    const timeframe = url.searchParams.get('timeframe') || '24h'
    
    // Calculate time window based on timeframe
    const now = new Date()
    let startTime: Date
    
    switch (timeframe) {
      case '1h':
        startTime = new Date(now.getTime() - 60 * 60 * 1000)
        break
      case '6h':
        startTime = new Date(now.getTime() - 6 * 60 * 60 * 1000)
        break
      case '24h':
        startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000)
        break
      case '7d':
        startTime = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        break
      default:
        startTime = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    }
    
    // Get comprehensive dashboard data
    const dashboardData = await pipelineMonitor.getDashboardData()
    const slaMetrics = await pipelineMonitor.getSLAMetrics({ start: startTime, end: now })
    const performanceMetrics = await pipelineMonitor.getMetrics({ start: startTime, end: now })
    const systemHealth = await pipelineMonitor.isHealthy()
    const activeAlerts = await pipelineMonitor.getAlerts()
    
    // Get current pipeline stats
    const currentStats = await orchestrator!.getStats()
    const activeJobs = await orchestrator!.getActiveJobs()
    
    // Calculate additional metrics
    const throughputPerHour = slaMetrics.totalJobs / ((now.getTime() - startTime.getTime()) / (60 * 60 * 1000))
    const avgCostPerJob = currentStats.averageCost
    const costEfficiency = avgCostPerJob > 0 ? currentStats.averageQualityScore / avgCostPerJob : 0
    
    const response = {
      timestamp: now.toISOString(),
      timeframe,
      systemHealth: {
        overall: systemHealth,
        status: systemHealth ? 'healthy' : 'degraded',
        uptime: '99.9%', // This would be calculated from actual uptime tracking
        version: '1.0.0'
      },
      
      sla: {
        complianceRate: slaMetrics.slaComplianceRate,
        target: 95.0, // 95% target SLA compliance
        breaches: slaMetrics.slaBreaches,
        averageProcessingTime: slaMetrics.averageProcessingTime,
        targetProcessingTime: 30 * 60 * 1000, // 30 minutes in ms
        completedWithinSLA: slaMetrics.completedWithinSLA,
        totalJobs: slaMetrics.totalJobs
      },
      
      performance: {
        throughput: {
          current: throughputPerHour,
          unit: 'jobs/hour',
          target: 120 // Target 120 jobs per hour (1 every 30 seconds)
        },
        latency: {
          p50: performanceMetrics.latency.p50,
          p95: performanceMetrics.latency.p95,
          p99: performanceMetrics.latency.p99,
          unit: 'ms'
        },
        errorRate: {
          current: performanceMetrics.errorRate,
          target: 5.0, // Target < 5% error rate
          unit: 'percentage'
        },
        qualityScore: {
          current: performanceMetrics.qualityScore,
          target: 0.85, // Target 85% quality score
          unit: 'score'
        }
      },
      
      capacity: {
        activeJobs: currentStats.currentLoad,
        queueDepth: currentStats.queueDepth,
        activeWorkers: currentStats.activeWorkers,
        maxConcurrentJobs: 10,
        utilizationRate: (currentStats.currentLoad / 10) * 100, // Percentage of capacity used
        queueWaitTime: currentStats.queueDepth * 2, // Estimated minutes (simplified calculation)
        throughputCapacity: 120 // jobs per hour capacity
      },
      
      costs: {
        averagePerJob: avgCostPerJob,
        totalCost: currentStats.completedJobs * avgCostPerJob,
        costEfficiency: costEfficiency,
        budget: {
          daily: 500, // $500 daily budget
          monthly: 15000, // $15,000 monthly budget
          used: currentStats.completedJobs * avgCostPerJob
        }
      },
      
      alerts: {
        total: activeAlerts.length,
        critical: activeAlerts.filter(a => a.severity === 'critical').length,
        warning: activeAlerts.filter(a => a.severity === 'warning').length,
        recent: activeAlerts.slice(0, 5).map(alert => ({
          type: alert.type,
          message: alert.message,
          severity: alert.severity,
          timestamp: alert.timestamp.toISOString()
        }))
      },
      
      trends: {
        processingTimes: dashboardData.trends.processingTimes,
        errorRates: dashboardData.trends.errorRates,
        qualityScores: dashboardData.trends.qualityScores,
        slaCompliance: dashboardData.trends.slaCompliance
      },
      
      currentJobs: {
        active: activeJobs.length,
        breakdown: {
          pending: activeJobs.filter(j => j.status === 'pending').length,
          processing: activeJobs.filter(j => j.status === 'processing').length,
          reviewing: activeJobs.filter(j => j.status === 'reviewing').length
        },
        recent: activeJobs.slice(0, 10).map(job => ({
          id: job.id,
          executiveOrderId: job.executiveOrderId,
          status: job.status,
          priority: job.priority,
          createdAt: job.createdAt.toISOString(),
          analysisTypes: job.analysisTypes,
          progress: Object.keys(job.results).length / job.analysisTypes.length * 100
        }))
      },
      
      analysisBreakdown: {
        summary: currentStats.completedJobs,
        govcon_impact: Math.floor(currentStats.completedJobs * 0.95), // Simulate completion rates
        compliance: Math.floor(currentStats.completedJobs * 0.98),
        policy_analysis: Math.floor(currentStats.completedJobs * 0.92),
        technical_implementation: Math.floor(currentStats.completedJobs * 0.88)
      }
    }
    
    return NextResponse.json(response)
    
  } catch (error) {
    console.error('Dashboard data retrieval error:', error)
    return NextResponse.json(
      {
        error: 'Failed to retrieve dashboard data',
        timestamp: new Date().toISOString(),
        systemHealth: { overall: false, status: 'error' }
      },
      { status: 500 }
    )
  }
  })
})

/**
 * POST /api/pipeline/dashboard/alerts/resolve
 * Resolve alerts
 */
export const POST = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      await initializeServices()

      const body = await request.json()
      const { alertIds } = body
      
      if (!Array.isArray(alertIds)) {
        return NextResponse.json(
          { error: 'alertIds must be an array' },
          { status: 400 }
        )
      }
      
      // Resolve alerts
      for (const alertId of alertIds) {
        pipelineMonitor.resolveAlert(alertId)
      }
      
      return NextResponse.json({
        success: true,
        message: `Resolved ${alertIds.length} alerts`,
        resolvedAlerts: alertIds
      })
      
    } catch (error) {
      console.error('Alert resolution error:', error)
      return NextResponse.json(
        { error: 'Failed to resolve alerts' },
        { status: 500 }
      )
    }
  })
})

/**
 * GET /api/pipeline/dashboard/export
 * Export metrics for external monitoring systems (Prometheus, Grafana, etc.)
 * TODO: Uncomment and export this function when the /export route is implemented
 *
 * async function GET_EXPORT(request: NextRequest) {
 *   try {
 *     await initializeServices()
 *
 *     const url = new URL(request.url)
 *     const format = url.searchParams.get('format') || 'json'
 *
 *     const exportData = await pipelineMonitor.exportMetrics()
 *
 *     if (format === 'prometheus') {
 *       // Convert to Prometheus format
 *       let prometheusMetrics = '# HELP pipeline_metrics EO Analysis Pipeline Metrics\n'
 *       prometheusMetrics += '# TYPE pipeline_metrics gauge\n'
 *
 *       for (const [metricName, value] of Object.entries(exportData.metrics)) {
 *         const cleanName = metricName.replace(/\./g, '_')
 *         prometheusMetrics += `${cleanName} ${value}\n`
 *       }
 *
 *       return new NextResponse(prometheusMetrics, {
 *         headers: {
 *           'Content-Type': 'text/plain; charset=utf-8'
 *         }
 *       })
 *     }
 *
 *     return NextResponse.json(exportData)
 *
 *   } catch (error) {
 *     console.error('Metrics export error:', error)
 *     return NextResponse.json(
 *       { error: 'Failed to export metrics' },
 *       { status: 500 }
 *     )
 *   }
 * }
 */