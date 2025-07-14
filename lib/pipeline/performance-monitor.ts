import { PerformanceMonitor, PipelineJob } from './types'
import { AnalysisType, AIAnalysisResult } from '../ai/types'
import { DatabaseStateManager } from './state-manager'

export class PipelinePerformanceMonitor implements PerformanceMonitor {
  private stateManager: DatabaseStateManager
  private jobMetrics: Map<string, {
    startTime: number
    endTime?: number
    success?: boolean
    cost?: number
    qualityScore?: number
  }> = new Map()

  constructor() {
    this.stateManager = new DatabaseStateManager()
  }

  recordJobStart(jobId: string): void {
    this.jobMetrics.set(jobId, {
      startTime: Date.now()
    })
  }

  recordJobComplete(jobId: string, results: Record<AnalysisType, AIAnalysisResult>): void {
    const metrics = this.jobMetrics.get(jobId)
    if (!metrics) return

    metrics.endTime = Date.now()
    metrics.success = true
    metrics.cost = Object.values(results).reduce((sum, result) => sum + result.metadata.tokenUsage.cost, 0)
    metrics.qualityScore = Object.values(results).reduce((sum, result) => sum + result.metadata.qualityScore, 0) / Object.values(results).length

    this.jobMetrics.set(jobId, metrics)
  }

  recordJobError(jobId: string, error: string): void {
    const metrics = this.jobMetrics.get(jobId)
    if (!metrics) return

    metrics.endTime = Date.now()
    metrics.success = false
    this.jobMetrics.set(jobId, metrics)
  }

  async getMetrics(timeWindow?: { start: Date; end: Date }): Promise<{
    throughput: number
    latency: {
      p50: number
      p95: number
      p99: number
    }
    errorRate: number
    qualityScore: number
    costEfficiency: number
  }> {
    // Get pipeline stats from state manager
    const stats = await this.stateManager.getStats(timeWindow)
    
    // Calculate latency percentiles from job metrics
    const completedJobs = Array.from(this.jobMetrics.values())
      .filter(m => m.endTime && m.success)
      .map(m => m.endTime! - m.startTime)
      .sort((a, b) => a - b)

    const p50 = completedJobs[Math.floor(completedJobs.length * 0.5)] || 0
    const p95 = completedJobs[Math.floor(completedJobs.length * 0.95)] || 0
    const p99 = completedJobs[Math.floor(completedJobs.length * 0.99)] || 0

    // Calculate throughput (jobs per minute)
    const timeSpanHours = timeWindow ? 
      (timeWindow.end.getTime() - timeWindow.start.getTime()) / (1000 * 60 * 60) : 1
    const throughput = stats.completedJobs / timeSpanHours * 60

    return {
      throughput,
      latency: { p50, p95, p99 },
      errorRate: 1 - stats.successRate,
      qualityScore: stats.averageQualityScore,
      costEfficiency: stats.averageCost > 0 ? stats.averageQualityScore / stats.averageCost : 0
    }
  }

  async isHealthy(): Promise<boolean> {
    const metrics = await this.getMetrics()
    
    // Health criteria
    const isHealthy = (
      metrics.errorRate < 0.1 && // Less than 10% error rate
      metrics.qualityScore > 0.7 && // Quality score above 70%
      metrics.latency.p95 < 300000 && // 95th percentile latency under 5 minutes
      metrics.throughput > 0 // System is processing jobs
    )

    return isHealthy
  }

  async getAlerts(): Promise<Array<{
    type: string
    message: string
    severity: 'warning' | 'error' | 'critical'
    timestamp: Date
  }>> {
    const alerts: Array<{
      type: string
      message: string
      severity: 'warning' | 'error' | 'critical'
      timestamp: Date
    }> = []

    const metrics = await this.getMetrics()
    const now = new Date()

    // High error rate alert
    if (metrics.errorRate > 0.1) {
      alerts.push({
        type: 'high_error_rate',
        message: `High error rate detected: ${(metrics.errorRate * 100).toFixed(1)}%`,
        severity: metrics.errorRate > 0.2 ? 'critical' : 'error',
        timestamp: now
      })
    }

    // Low quality score alert
    if (metrics.qualityScore < 0.7) {
      alerts.push({
        type: 'low_quality_score',
        message: `Low average quality score: ${(metrics.qualityScore * 100).toFixed(1)}%`,
        severity: metrics.qualityScore < 0.5 ? 'error' : 'warning',
        timestamp: now
      })
    }

    // High latency alert
    if (metrics.latency.p95 > 300000) {
      alerts.push({
        type: 'high_latency',
        message: `High 95th percentile latency: ${Math.round(metrics.latency.p95 / 1000)}s`,
        severity: metrics.latency.p95 > 600000 ? 'critical' : 'warning',
        timestamp: now
      })
    }

    // Low throughput alert
    if (metrics.throughput < 1) {
      alerts.push({
        type: 'low_throughput',
        message: `Low throughput: ${metrics.throughput.toFixed(2)} jobs/hour`,
        severity: metrics.throughput === 0 ? 'critical' : 'warning',
        timestamp: now
      })
    }

    return alerts
  }

  // Cleanup old metrics to prevent memory leaks
  cleanupOldMetrics(olderThanMs: number = 24 * 60 * 60 * 1000): void {
    const cutoff = Date.now() - olderThanMs
    for (const [jobId, metrics] of this.jobMetrics.entries()) {
      if (metrics.startTime < cutoff) {
        this.jobMetrics.delete(jobId)
      }
    }
  }
}