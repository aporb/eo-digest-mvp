import { PerformanceMonitor, PipelineStats, PipelineJob } from './types'
import { AnalysisType, AIAnalysisResult } from '../ai/types'
import { DatabaseStateManager } from './state-manager'
import { PrismaClient } from '@prisma/client'

export interface SLAMetrics {
  totalJobs: number
  completedWithinSLA: number
  slaComplianceRate: number
  averageProcessingTime: number
  slaBreaches: number
  warningAlerts: number
  criticalAlerts: number
}

export interface AlertConfig {
  slaWarningThreshold: number // percentage of SLA time used
  slaCriticalThreshold: number
  errorRateThreshold: number
  queueDepthThreshold: number
  enableEmailAlerts: boolean
  enableSlackAlerts: boolean
}

export interface Alert {
  id: string
  type: 'sla_warning' | 'sla_critical' | 'error_rate' | 'queue_full' | 'system_overload'
  severity: 'warning' | 'error' | 'critical'
  message: string
  timestamp: Date
  jobId?: string
  data: Record<string, any>
  resolved: boolean
}

/**
 * Real-time monitoring system for EO analysis pipeline
 * Tracks SLA compliance, performance metrics, and system health
 */
export class PipelineMonitor implements PerformanceMonitor {
  private prisma: PrismaClient
  private stateManager: DatabaseStateManager
  private alerts: Map<string, Alert> = new Map()
  private metrics: Map<string, number[]> = new Map()
  private alertConfig: AlertConfig
  private isMonitoring = false
  private monitoringInterval?: NodeJS.Timeout

  constructor(config?: Partial<AlertConfig>) {
    this.prisma = new PrismaClient()
    this.stateManager = new DatabaseStateManager()
    this.alertConfig = {
      slaWarningThreshold: 75, // Alert at 75% of SLA time used
      slaCriticalThreshold: 90, // Critical alert at 90%
      errorRateThreshold: 10, // Alert if error rate > 10%
      queueDepthThreshold: 50, // Alert if queue depth > 50 jobs
      enableEmailAlerts: false,
      enableSlackAlerts: false,
      ...config
    }

    this.initializeMetrics()
  }

  private initializeMetrics(): void {
    this.metrics.set('processing_times', [])
    this.metrics.set('error_rates', [])
    this.metrics.set('quality_scores', [])
    this.metrics.set('costs', [])
    this.metrics.set('sla_compliance', [])
  }

  /**
   * Start real-time monitoring
   */
  async startMonitoring(): Promise<void> {
    if (this.isMonitoring) {
      console.log('Pipeline monitoring already running')
      return
    }

    console.log('Starting pipeline monitoring...')
    this.isMonitoring = true

    // Monitor every 30 seconds
    this.monitoringInterval = setInterval(async () => {
      await this.performHealthCheck()
    }, 30000)

    // Initial health check
    await this.performHealthCheck()
    console.log('Pipeline monitoring started')
  }

  /**
   * Stop monitoring
   */
  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval)
      this.monitoringInterval = undefined
    }
    this.isMonitoring = false
    console.log('Pipeline monitoring stopped')
  }

  /**
   * Perform comprehensive health check
   */
  private async performHealthCheck(): Promise<void> {
    try {
      // Get current statistics
      const stats = await this.stateManager.getStats()
      const slaMetrics = await this.getSLAMetrics()
      
      // Check for various alert conditions
      await this.checkSLACompliance(slaMetrics)
      await this.checkErrorRates(stats)
      await this.checkQueueDepth(stats)
      await this.checkSystemPerformance(stats)

      // Record metrics for trending
      this.recordMetrics(stats, slaMetrics)

      console.log(`Health check completed - SLA: ${slaMetrics.slaComplianceRate.toFixed(1)}%, Queue: ${stats.queueDepth}, Active: ${stats.currentLoad}`)

    } catch (error) {
      console.error('Health check failed:', error)
      await this.createAlert('system_overload', 'critical', 'Health check system failure', { error: error.message })
    }
  }

  /**
   * Check SLA compliance and create alerts
   */
  private async checkSLACompliance(metrics: SLAMetrics): Promise<void> {
    // Check compliance rate
    if (metrics.slaComplianceRate < 95) { // Less than 95% compliance
      await this.createAlert(
        'sla_critical',
        'critical',
        `SLA compliance rate dropped to ${metrics.slaComplianceRate.toFixed(1)}%`,
        { complianceRate: metrics.slaComplianceRate, breaches: metrics.slaBreaches }
      )
    } else if (metrics.slaComplianceRate < 98) {
      await this.createAlert(
        'sla_warning',
        'warning',
        `SLA compliance rate at ${metrics.slaComplianceRate.toFixed(1)}%`,
        { complianceRate: metrics.slaComplianceRate }
      )
    }

    // Check recent breaches
    if (metrics.slaBreaches > 3) { // More than 3 breaches in monitoring window
      await this.createAlert(
        'sla_critical',
        'error',
        `Multiple SLA breaches detected: ${metrics.slaBreaches}`,
        { breaches: metrics.slaBreaches }
      )
    }
  }

  /**
   * Check error rates
   */
  private async checkErrorRates(stats: PipelineStats): Promise<void> {
    const errorRate = stats.totalJobs > 0 ? (stats.failedJobs / stats.totalJobs) * 100 : 0

    if (errorRate > this.alertConfig.errorRateThreshold) {
      await this.createAlert(
        'error_rate',
        errorRate > 20 ? 'critical' : 'error',
        `High error rate detected: ${errorRate.toFixed(1)}%`,
        { errorRate, failedJobs: stats.failedJobs, totalJobs: stats.totalJobs }
      )
    }
  }

  /**
   * Check queue depth
   */
  private async checkQueueDepth(stats: PipelineStats): Promise<void> {
    if (stats.queueDepth > this.alertConfig.queueDepthThreshold) {
      await this.createAlert(
        'queue_full',
        stats.queueDepth > 100 ? 'critical' : 'warning',
        `High queue depth: ${stats.queueDepth} jobs`,
        { queueDepth: stats.queueDepth, activeWorkers: stats.activeWorkers }
      )
    }
  }

  /**
   * Check system performance metrics
   */
  private async checkSystemPerformance(stats: PipelineStats): Promise<void> {
    // Check if processing time is increasing significantly
    if (stats.averageProcessingTime > 25 * 60 * 1000) { // More than 25 minutes average
      await this.createAlert(
        'system_overload',
        'warning',
        `High average processing time: ${(stats.averageProcessingTime / 60000).toFixed(1)} minutes`,
        { averageProcessingTime: stats.averageProcessingTime }
      )
    }

    // Check resource utilization
    const utilizationRate = stats.activeWorkers > 0 ? (stats.currentLoad / stats.activeWorkers) * 100 : 0
    if (utilizationRate > 85) {
      await this.createAlert(
        'system_overload',
        'warning',
        `High system utilization: ${utilizationRate.toFixed(1)}%`,
        { utilizationRate, currentLoad: stats.currentLoad, activeWorkers: stats.activeWorkers }
      )
    }
  }

  /**
   * Create and store alert
   */
  private async createAlert(
    type: Alert['type'],
    severity: Alert['severity'],
    message: string,
    data: Record<string, any> = {},
    jobId?: string
  ): Promise<void> {
    const alertId = `${type}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`
    
    const alert: Alert = {
      id: alertId,
      type,
      severity,
      message,
      timestamp: new Date(),
      jobId,
      data,
      resolved: false
    }

    // Store alert
    this.alerts.set(alertId, alert)

    // Log alert
    const logLevel = severity === 'critical' ? 'error' : severity === 'error' ? 'error' : 'warn'
    console[logLevel](`ALERT [${severity.toUpperCase()}] ${type}: ${message}`, data)

    // Store in database for persistence
    try {
      await this.prisma.performanceMetric.create({
        data: {
          metricName: 'pipeline_alert',
          metricValue: severity === 'critical' ? 3 : severity === 'error' ? 2 : 1,
          metricUnit: 'severity_level',
          component: type,
          environment: JSON.stringify({
            alertData: alert
          })
        }
      })
    } catch (error) {
      console.error('Failed to store alert in database:', error)
    }

    // Send notifications if configured
    await this.sendAlertNotifications(alert)

    // Auto-resolve certain alerts after time
    if (['sla_warning', 'queue_full'].includes(type)) {
      setTimeout(() => {
        this.resolveAlert(alertId)
      }, 300000) // Auto-resolve after 5 minutes
    }
  }

  /**
   * Send alert notifications
   */
  private async sendAlertNotifications(alert: Alert): Promise<void> {
    // Email notifications (if configured)
    if (this.alertConfig.enableEmailAlerts) {
      // TODO: Implement email notification
      console.log(`Email alert would be sent: ${alert.message}`)
    }

    // Slack notifications (if configured)
    if (this.alertConfig.enableSlackAlerts) {
      // TODO: Implement Slack notification
      console.log(`Slack alert would be sent: ${alert.message}`)
    }
  }

  /**
   * Resolve an alert
   */
  resolveAlert(alertId: string): void {
    const alert = this.alerts.get(alertId)
    if (alert) {
      alert.resolved = true
      console.log(`Alert resolved: ${alert.type} - ${alert.message}`)
    }
  }

  /**
   * Get SLA metrics
   */
  async getSLAMetrics(timeWindow?: { start: Date; end: Date }): Promise<SLAMetrics> {
    try {
      const whereClause: any = {
        metricName: 'pipeline_job'
      }

      if (timeWindow) {
        whereClause.recordedAt = {
          gte: timeWindow.start,
          lte: timeWindow.end
        }
      } else {
        // Default to last 24 hours
        whereClause.recordedAt = {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
        }
      }

      const jobRecords = await this.prisma.performanceMetric.findMany({
        where: whereClause
      })

      let totalJobs = 0
      let completedWithinSLA = 0
      let totalProcessingTime = 0
      let slaBreaches = 0

      for (const record of jobRecords) {
        try {
          const env = JSON.parse(record.environment || '{}')
          const jobData = env.jobData
          
          if (!jobData || jobData.status !== 'completed') continue

          totalJobs++

          const startTime = new Date(jobData.startedAt || jobData.createdAt)
          const endTime = new Date(jobData.completedAt)
          const processingTime = endTime.getTime() - startTime.getTime()
          
          totalProcessingTime += processingTime

          // Check if completed within 30-minute SLA
          if (processingTime <= 30 * 60 * 1000) { // 30 minutes
            completedWithinSLA++
          } else {
            slaBreaches++
          }
        } catch (parseError) {
          console.warn('Failed to parse job data for SLA metrics:', parseError)
        }
      }

      const slaComplianceRate = totalJobs > 0 ? (completedWithinSLA / totalJobs) * 100 : 100
      const averageProcessingTime = totalJobs > 0 ? totalProcessingTime / totalJobs : 0

      return {
        totalJobs,
        completedWithinSLA,
        slaComplianceRate,
        averageProcessingTime,
        slaBreaches,
        warningAlerts: Array.from(this.alerts.values()).filter(a => a.severity === 'warning' && !a.resolved).length,
        criticalAlerts: Array.from(this.alerts.values()).filter(a => a.severity === 'critical' && !a.resolved).length
      }

    } catch (error) {
      console.error('Failed to calculate SLA metrics:', error)
      return {
        totalJobs: 0,
        completedWithinSLA: 0,
        slaComplianceRate: 0,
        averageProcessingTime: 0,
        slaBreaches: 0,
        warningAlerts: 0,
        criticalAlerts: 0
      }
    }
  }

  /**
   * Record metrics for trending analysis
   */
  private recordMetrics(stats: PipelineStats, slaMetrics: SLAMetrics): void {
    // Keep only last 100 data points for trending
    const maxDataPoints = 100

    // Processing times
    const processingTimes = this.metrics.get('processing_times')!
    processingTimes.push(stats.averageProcessingTime)
    if (processingTimes.length > maxDataPoints) {
      processingTimes.shift()
    }

    // Error rates
    const errorRate = stats.totalJobs > 0 ? (stats.failedJobs / stats.totalJobs) * 100 : 0
    const errorRates = this.metrics.get('error_rates')!
    errorRates.push(errorRate)
    if (errorRates.length > maxDataPoints) {
      errorRates.shift()
    }

    // Quality scores
    const qualityScores = this.metrics.get('quality_scores')!
    qualityScores.push(stats.averageQualityScore)
    if (qualityScores.length > maxDataPoints) {
      qualityScores.shift()
    }

    // SLA compliance
    const slaCompliance = this.metrics.get('sla_compliance')!
    slaCompliance.push(slaMetrics.slaComplianceRate)
    if (slaCompliance.length > maxDataPoints) {
      slaCompliance.shift()
    }
  }

  // PerformanceMonitor interface implementation
  recordJobStart(jobId: string): void {
    console.log(`Job started: ${jobId}`)
    // Real-time tracking could be implemented here
  }

  recordJobComplete(jobId: string, results: Record<AnalysisType, AIAnalysisResult>): void {
    console.log(`Job completed: ${jobId}`)
    
    // Calculate quality metrics
    const qualityScores = Object.values(results).map(r => r.metadata.qualityScore)
    const avgQuality = qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length
    
    // Store completion metrics
    const costs = Object.values(results).map(r => r.metadata.tokenUsage.cost)
    const totalCost = costs.reduce((sum, cost) => sum + cost, 0)
    
    // Add to trending data
    const qualityTrend = this.metrics.get('quality_scores')!
    qualityTrend.push(avgQuality)
    
    const costTrend = this.metrics.get('costs')!
    costTrend.push(totalCost)
  }

  recordJobError(jobId: string, error: string): void {
    console.error(`Job error: ${jobId} - ${error}`)
    
    // Create error alert if error rate is high
    this.createAlert(
      'error_rate',
      'warning',
      `Job ${jobId} failed: ${error}`,
      { jobId, error }
    )
  }

  async getMetrics(timeWindow?: { start: Date; end: Date }): Promise<{
    throughput: number
    latency: { p50: number; p95: number; p99: number }
    errorRate: number
    qualityScore: number
    costEfficiency: number
  }> {
    const stats = await this.stateManager.getStats(timeWindow)
    const processingTimes = this.metrics.get('processing_times')! || []
    
    // Calculate percentiles
    const sortedTimes = [...processingTimes].sort((a, b) => a - b)
    const p50 = this.calculatePercentile(sortedTimes, 50)
    const p95 = this.calculatePercentile(sortedTimes, 95)
    const p99 = this.calculatePercentile(sortedTimes, 99)

    return {
      throughput: stats.totalJobs,
      latency: { p50, p95, p99 },
      errorRate: stats.totalJobs > 0 ? (stats.failedJobs / stats.totalJobs) * 100 : 0,
      qualityScore: stats.averageQualityScore,
      costEfficiency: stats.averageCost > 0 ? stats.averageQualityScore / stats.averageCost : 0
    }
  }

  private calculatePercentile(sortedArray: number[], percentile: number): number {
    if (sortedArray.length === 0) return 0
    const index = Math.ceil((percentile / 100) * sortedArray.length) - 1
    return sortedArray[Math.max(0, index)] || 0
  }

  async isHealthy(): Promise<boolean> {
    try {
      const slaMetrics = await this.getSLAMetrics()
      const stats = await this.stateManager.getStats()
      
      // System is healthy if:
      // - SLA compliance > 95%
      // - Error rate < 5%
      // - No critical alerts
      return (
        slaMetrics.slaComplianceRate > 95 &&
        (stats.totalJobs === 0 || (stats.failedJobs / stats.totalJobs) < 0.05) &&
        slaMetrics.criticalAlerts === 0
      )
    } catch (error) {
      console.error('Health check failed:', error)
      return false
    }
  }

  async getAlerts(): Promise<Array<{
    type: string
    message: string
    severity: 'warning' | 'error' | 'critical'
    timestamp: Date
  }>> {
    return Array.from(this.alerts.values())
      .filter(alert => !alert.resolved)
      .map(alert => ({
        type: alert.type,
        message: alert.message,
        severity: alert.severity,
        timestamp: alert.timestamp
      }))
  }

  /**
   * Get real-time dashboard data
   */
  async getDashboardData(): Promise<{
    slaMetrics: SLAMetrics
    systemHealth: boolean
    activeAlerts: Alert[]
    realtimeStats: PipelineStats
    trends: {
      processingTimes: number[]
      errorRates: number[]
      qualityScores: number[]
      slaCompliance: number[]
    }
  }> {
    const slaMetrics = await this.getSLAMetrics()
    const systemHealth = await this.isHealthy()
    const activeAlerts = Array.from(this.alerts.values()).filter(a => !a.resolved)
    const realtimeStats = await this.stateManager.getStats()

    return {
      slaMetrics,
      systemHealth,
      activeAlerts,
      realtimeStats,
      trends: {
        processingTimes: this.metrics.get('processing_times')! || [],
        errorRates: this.metrics.get('error_rates')! || [],
        qualityScores: this.metrics.get('quality_scores')! || [],
        slaCompliance: this.metrics.get('sla_compliance')! || []
      }
    }
  }

  /**
   * Export metrics for external monitoring systems
   */
  async exportMetrics(): Promise<{
    timestamp: Date
    metrics: Record<string, number>
    alerts: Alert[]
  }> {
    const slaMetrics = await this.getSLAMetrics()
    const stats = await this.stateManager.getStats()
    
    return {
      timestamp: new Date(),
      metrics: {
        'pipeline.sla_compliance_rate': slaMetrics.slaComplianceRate,
        'pipeline.average_processing_time': slaMetrics.averageProcessingTime,
        'pipeline.total_jobs': stats.totalJobs,
        'pipeline.completed_jobs': stats.completedJobs,
        'pipeline.failed_jobs': stats.failedJobs,
        'pipeline.success_rate': stats.successRate * 100,
        'pipeline.queue_depth': stats.queueDepth,
        'pipeline.active_workers': stats.activeWorkers,
        'pipeline.average_cost': stats.averageCost,
        'pipeline.average_quality': stats.averageQualityScore
      },
      alerts: Array.from(this.alerts.values()).filter(a => !a.resolved)
    }
  }
}

// Singleton instance for application use
export const pipelineMonitor = new PipelineMonitor()