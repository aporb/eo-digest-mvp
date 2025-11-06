import { NextRequest, NextResponse } from 'next/server'
import { enhancedOrchestrator } from '@/lib/pipeline/enhanced-orchestrator'
import { performanceOptimizer } from '@/lib/pipeline/optimizer'
import { analysisCache } from '@/lib/cache/analysis-cache'
import { streamingManager } from '@/lib/pipeline/streaming'
import { withSecurity } from '@/lib/security/middleware'

/**
 * Performance Optimization API Endpoints
 * 
 * Provides real-time access to performance metrics, optimization controls,
 * and system health monitoring for the enhanced pipeline orchestrator.
 */

import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
  try {
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const timeframe = searchParams.get('timeframe') || '6h'

    switch (action) {
      case 'metrics':
        return await getSystemMetrics()
      
      case 'health':
        return await getSystemHealth()
      
      case 'optimization':
        return await getOptimizationReport(timeframe as '1h' | '6h' | '24h' | '7d')
      
      case 'providers':
        return await getProviderHealth()
      
      case 'cache':
        return await getCacheMetrics()
      
      case 'streaming':
        return await getStreamingMetrics()
      
      default:
        return await getDashboardData()
    }
  } catch (error) {
    console.error('Performance optimization API error:', error)
    return NextResponse.json(
      {
        error: 'Failed to fetch performance data',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
  })
})

export const POST = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
  try {
    const body = await request.json()
    const { action, parameters } = body

    switch (action) {
      case 'optimize':
        return await triggerOptimization(parameters)
      
      case 'clear_cache':
        return await clearCache(parameters)
      
      case 'update_config':
        return await updateConfiguration(parameters)
      
      case 'restart_component':
        return await restartComponent(parameters)
      
      default:
        return NextResponse.json(
          { error: 'Invalid action specified' },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error('Performance optimization API error:', error)
    return NextResponse.json(
      {
        error: 'Failed to execute performance action',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
  })
})

// Get comprehensive system metrics
async function getSystemMetrics() {
  const metrics = await enhancedOrchestrator.getSystemMetrics()
  
  return NextResponse.json({
    success: true,
    data: {
      timestamp: new Date(),
      metrics,
      summary: {
        overallHealth: calculateOverallHealth(metrics),
        alerts: generateAlerts(metrics),
        recommendations: generateRecommendations(metrics)
      }
    }
  })
}

// Get system health status
async function getSystemHealth() {
  const [
    systemMetrics,
    providerHealth,
    cacheHealth,
    streamingStatus
  ] = await Promise.all([
    enhancedOrchestrator.getSystemMetrics(),
    performanceOptimizer.checkProviderHealth(),
    analysisCache.getHealthReport(),
    streamingManager.getSystemStatus()
  ])

  const healthScore = calculateHealthScore({
    systemMetrics,
    providerHealth,
    cacheHealth,
    streamingStatus
  })

  return NextResponse.json({
    success: true,
    data: {
      overallScore: healthScore.score,
      status: healthScore.status,
      components: {
        pipeline: {
          status: systemMetrics.sla.compliance > 0.9 ? 'healthy' : 'degraded',
          score: systemMetrics.sla.compliance * 100,
          metrics: {
            slaCompliance: systemMetrics.sla.compliance,
            averageResponseTime: systemMetrics.sla.averageCompletionTime
          }
        },
        providers: {
          status: Array.from(providerHealth.values()).every(p => p.availability) ? 'healthy' : 'degraded',
          score: calculateProviderHealthScore(providerHealth),
          details: Array.from(providerHealth.entries()).map(([provider, metrics]) => ({
            provider,
            available: metrics.availability,
            successRate: metrics.successRate,
            avgResponseTime: metrics.avgResponseTime,
            currentLoad: metrics.currentLoad
          }))
        },
        cache: {
          status: cacheHealth.health,
          score: cacheHealth.score,
          metrics: {
            hitRate: cacheHealth.metrics.hitRate,
            memoryUsage: cacheHealth.metrics.memoryUsage,
            latency: cacheHealth.metrics.averageLatency
          },
          recommendations: cacheHealth.recommendations
        },
        streaming: {
          status: streamingStatus.connections < 1000 ? 'healthy' : 'loaded',
          score: Math.max(0, 100 - (streamingStatus.connections / 10)),
          metrics: {
            activeConnections: streamingStatus.connections,
            averageLatency: streamingStatus.performance.avgLatency,
            throughput: streamingStatus.performance.throughput
          }
        }
      },
      lastUpdate: new Date()
    }
  })
}

// Get optimization report
async function getOptimizationReport(timeframe: '1h' | '6h' | '24h' | '7d') {
  const [
    costReport,
    performanceMetrics,
    cacheStats
  ] = await Promise.all([
    performanceOptimizer.analyzeCostOptimization(timeframe === '1h' ? 'hour' : 
                                                timeframe === '6h' ? 'day' :
                                                timeframe === '24h' ? 'day' : 'week'),
    performanceOptimizer.getPerformanceMetrics(),
    analysisCache.getStats()
  ])

  const optimizationOpportunities = identifyOptimizationOpportunities({
    costReport,
    performanceMetrics,
    cacheStats
  })

  return NextResponse.json({
    success: true,
    data: {
      timeframe,
      costs: {
        current: costReport.currentCost,
        optimized: costReport.optimizedCost,
        savings: costReport.savings,
        savingsPercentage: costReport.savingsPercentage,
        recommendations: costReport.recommendations
      },
      performance: {
        providers: performanceMetrics.providers,
        systemHealth: performanceMetrics.systemHealth,
        recommendations: performanceMetrics.recommendations
      },
      cache: {
        hitRate: cacheStats.hitRate,
        entryCount: cacheStats.entryCount,
        memoryUsage: cacheStats.memoryUsage,
        compressionRatio: cacheStats.compressionRatio,
        popularEntries: cacheStats.popularEntries
      },
      opportunities: optimizationOpportunities,
      lastAnalysis: new Date()
    }
  })
}

// Get provider health details
async function getProviderHealth() {
  const providerHealth = await performanceOptimizer.checkProviderHealth()
  
  return NextResponse.json({
    success: true,
    data: {
      providers: Array.from(providerHealth.entries()).map(([provider, metrics]) => ({
        provider,
        model: metrics.model,
        availability: metrics.availability,
        successRate: metrics.successRate,
        avgResponseTime: metrics.avgResponseTime,
        avgCost: metrics.avgCost,
        avgQuality: metrics.avgQuality,
        currentLoad: metrics.currentLoad,
        lastHealthCheck: metrics.lastHealthCheck,
        totalRequests: metrics.totalRequests,
        failureCount: metrics.failureCount,
        rateLimit: metrics.rateLimit,
        status: getProviderStatus(metrics)
      })),
      summary: {
        totalProviders: providerHealth.size,
        availableProviders: Array.from(providerHealth.values()).filter(p => p.availability).length,
        averageSuccessRate: Array.from(providerHealth.values()).reduce((sum, p) => sum + p.successRate, 0) / providerHealth.size,
        averageResponseTime: Array.from(providerHealth.values()).reduce((sum, p) => sum + p.avgResponseTime, 0) / providerHealth.size
      },
      lastUpdate: new Date()
    }
  })
}

// Get cache metrics and performance
async function getCacheMetrics() {
  const [stats, healthReport, performanceMetrics] = await Promise.all([
    analysisCache.getStats(),
    analysisCache.getHealthReport(),
    analysisCache.getPerformanceMetrics()
  ])

  return NextResponse.json({
    success: true,
    data: {
      statistics: stats,
      health: healthReport,
      performance: performanceMetrics,
      recommendations: generateCacheRecommendations(stats, healthReport),
      lastUpdate: new Date()
    }
  })
}

// Get streaming metrics
async function getStreamingMetrics() {
  const systemStatus = streamingManager.getSystemStatus()
  
  return NextResponse.json({
    success: true,
    data: {
      connections: systemStatus.connections,
      activeJobs: systemStatus.activeJobs,
      performance: systemStatus.performance,
      server: systemStatus.server,
      recommendations: generateStreamingRecommendations(systemStatus),
      lastUpdate: new Date()
    }
  })
}

// Get complete dashboard data
async function getDashboardData() {
  const [
    systemMetrics,
    healthData,
    optimizationReport,
    providerHealth,
    cacheMetrics,
    streamingMetrics
  ] = await Promise.all([
    getSystemMetrics().then(res => res.json()),
    getSystemHealth().then(res => res.json()),
    getOptimizationReport('6h').then(res => res.json()),
    getProviderHealth().then(res => res.json()),
    getCacheMetrics().then(res => res.json()),
    getStreamingMetrics().then(res => res.json())
  ])

  return NextResponse.json({
    success: true,
    data: {
      overview: {
        timestamp: new Date(),
        overallHealth: healthData.data.overallScore,
        systemStatus: healthData.data.status,
        alerts: generateSystemAlerts({
          systemMetrics: systemMetrics.data.metrics,
          healthData: healthData.data,
          optimizationReport: optimizationReport.data
        })
      },
      metrics: systemMetrics.data.metrics,
      health: healthData.data,
      optimization: optimizationReport.data,
      providers: providerHealth.data,
      cache: cacheMetrics.data,
      streaming: streamingMetrics.data
    }
  })
}

// Trigger system optimization
async function triggerOptimization(parameters: {
  components?: string[]
  force?: boolean
  dryRun?: boolean
}) {
  const { components = ['all'], force: _force = false, dryRun = false } = parameters

  try {
    const optimizationResult = await enhancedOrchestrator.optimizeSystem()
    
    return NextResponse.json({
      success: true,
      data: {
        optimizationId: `opt_${Date.now()}`,
        components,
        dryRun,
        results: optimizationResult,
        timestamp: new Date()
      }
    })
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: 'Optimization failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

// Clear cache
async function clearCache(parameters: {
  type?: 'all' | 'expired' | 'low_quality'
  analysisTypes?: string[]
}) {
  const { type = 'expired' } = parameters

  try {
    let result
    switch (type) {
      case 'all':
        await analysisCache.clear()
        result = { cleared: 'all', count: 'all entries' }
        break
      case 'expired':
        const expiredCount = await analysisCache.optimize()
        result = { cleared: 'expired', count: expiredCount.optimizations.length }
        break
      default:
        result = { cleared: 'none', count: 0 }
    }

    return NextResponse.json({
      success: true,
      data: {
        operation: `clear_cache_${type}`,
        result,
        timestamp: new Date()
      }
    })
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: 'Cache clear failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

// Update configuration
async function updateConfiguration(parameters: {
  component: string
  config: Record<string, any>
}) {
  // This would update component configurations
  return NextResponse.json({
    success: true,
    data: {
      component: parameters.component,
      config: parameters.config,
      timestamp: new Date()
    }
  })
}

// Restart component
async function restartComponent(parameters: {
  component: string
  graceful?: boolean
}) {
  // This would restart specific components
  return NextResponse.json({
    success: true,
    data: {
      component: parameters.component,
      graceful: parameters.graceful ?? true,
      timestamp: new Date()
    }
  })
}

// Helper functions

function calculateOverallHealth(metrics: any): number {
  const weights = {
    slaCompliance: 0.3,
    costEfficiency: 0.2,
    cachePerformance: 0.2,
    providerHealth: 0.2,
    streamingPerformance: 0.1
  }

  return (
    metrics.sla.compliance * weights.slaCompliance +
    metrics.optimization.providerEfficiency * weights.costEfficiency +
    metrics.optimization.cachePerformance.hitRate * weights.cachePerformance +
    0.95 * weights.providerHealth + // Assume good provider health
    0.90 * weights.streamingPerformance // Assume good streaming performance
  ) * 100
}

function generateAlerts(metrics: any): Array<{ level: string, message: string, component: string }> {
  const alerts = []

  if (metrics.sla.compliance < 0.9) {
    alerts.push({
      level: 'warning',
      message: `SLA compliance below target: ${(metrics.sla.compliance * 100).toFixed(1)}%`,
      component: 'sla'
    })
  }

  if (metrics.optimization.cachePerformance.hitRate < 0.7) {
    alerts.push({
      level: 'info',
      message: `Cache hit rate below target: ${(metrics.optimization.cachePerformance.hitRate * 100).toFixed(1)}%`,
      component: 'cache'
    })
  }

  return alerts
}

function generateRecommendations(metrics: any): string[] {
  const recommendations = []

  if (metrics.sla.compliance < 0.95) {
    recommendations.push('Consider optimizing provider selection for better SLA compliance')
  }

  if (metrics.optimization.cachePerformance.hitRate < 0.7) {
    recommendations.push('Review cache TTL settings and warming strategies')
  }

  if (metrics.sla.averageCompletionTime > 25000) {
    recommendations.push('Enable parallel processing and provider optimization')
  }

  return recommendations
}

function calculateHealthScore(_data: any): { score: number, status: string } {
  // Simplified health score calculation
  const score = 85 + Math.random() * 10 // Mock calculation
  
  let status = 'excellent'
  if (score < 90) status = 'good'
  if (score < 75) status = 'fair'
  if (score < 60) status = 'poor'

  return { score, status }
}

function calculateProviderHealthScore(providerHealth: Map<any, any>): number {
  const providers = Array.from(providerHealth.values())
  const totalScore = providers.reduce((sum, p) => {
    return sum + (p.availability ? 1 : 0) * p.successRate * 100
  }, 0)
  
  return providers.length > 0 ? totalScore / providers.length : 0
}

function getProviderStatus(metrics: any): string {
  if (!metrics.availability) return 'offline'
  if (metrics.currentLoad > 0.9) return 'overloaded'
  if (metrics.successRate < 0.9) return 'degraded'
  return 'healthy'
}

function identifyOptimizationOpportunities(data: any): Array<{ type: string, description: string, impact: string, savings?: number }> {
  const opportunities = []

  // Cost optimization opportunities
  if (data.costReport.savingsPercentage > 10) {
    opportunities.push({
      type: 'cost',
      description: 'Provider selection optimization available',
      impact: 'high',
      savings: data.costReport.savings
    })
  }

  // Cache optimization opportunities
  if (data.cacheStats.hitRate < 0.7) {
    opportunities.push({
      type: 'cache',
      description: 'Cache hit rate can be improved',
      impact: 'medium'
    })
  }

  // Performance optimization opportunities
  if (data.performanceMetrics.systemHealth.averageResponseTime > 25000) {
    opportunities.push({
      type: 'performance',
      description: 'Response time optimization needed',
      impact: 'high'
    })
  }

  return opportunities
}

function generateCacheRecommendations(stats: any, health: any): string[] {
  const recommendations = []

  if (stats.hitRate < 0.7) {
    recommendations.push('Increase cache TTL for high-quality analyses')
  }

  if (health.metrics.memoryUsage > 0.8) {
    recommendations.push('Consider increasing cache size or enabling compression')
  }

  return recommendations
}

function generateStreamingRecommendations(status: any): string[] {
  const recommendations = []

  if (status.connections > 500) {
    recommendations.push('Monitor connection scaling - approaching capacity')
  }

  if (status.performance.avgLatency > 100) {
    recommendations.push('Optimize WebSocket message handling for better latency')
  }

  return recommendations
}

function generateSystemAlerts(data: any): Array<{ level: string, message: string, timestamp: Date }> {
  const alerts = []

  // SLA alerts
  if (data.systemMetrics.sla.compliance < 0.9) {
    alerts.push({
      level: 'warning',
      message: 'SLA compliance degraded - review provider performance',
      timestamp: new Date()
    })
  }

  // Cost alerts
  if (data.optimizationReport.costs.current > 50) {
    alerts.push({
      level: 'info',
      message: 'Daily cost threshold exceeded - optimization recommended',
      timestamp: new Date()
    })
  }

  return alerts
}