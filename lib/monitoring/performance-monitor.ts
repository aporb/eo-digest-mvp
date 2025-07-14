import { EventEmitter } from 'events'
import { PipelineJob, PipelineJobStatus, PipelineStats } from '../pipeline/types'
import { AnalysisType, AIAnalysisResult } from '../ai/types'

/**
 * Comprehensive Performance Metrics Interface
 */
export interface PerformanceMetrics {
  sla: {
    complianceRate: number // % of jobs completing within 30min
    averageProcessingTime: number
    predictedBreaches: Array<{ 
      jobId: string
      riskLevel: 'low' | 'medium' | 'high' | 'critical'
      timeRemaining: number
      estimatedCompletion: Date
    }>
    currentJobs: Array<{
      jobId: string
      startedAt: Date
      deadline: Date
      timeElapsed: number
      timeRemaining: number
      progress: number
    }>
  }
  throughput: {
    jobsPerHour: number
    concurrentCapacity: number
    queueDepth: number
    averageQueueTime: number
    peakHourThroughput: number
  }
  quality: {
    averageConfidence: number
    humanReviewRate: number
    multiModelAgreement: number
    qualityTrends: Array<{
      timestamp: Date
      score: number
      analysisType: AnalysisType
    }>
  }
  costs: {
    totalSpend: number
    costPerAnalysis: number
    budgetUtilization: number
    dailySpend: number
    projectedMonthlySpend: number
    costByProvider: Map<string, number>
    costByAnalysisType: Map<AnalysisType, number>
  }
  performance: {
    latency: {
      p50: number
      p95: number
      p99: number
      average: number
    }
    errorRate: number
    retryRate: number
    successRate: number
    cacheHitRate: number
  }
}

/**
 * Performance Alert Interface
 */
export interface PerformanceAlert {
  id: string
  type: 'sla' | 'performance' | 'quality' | 'cost' | 'system'
  severity: 'info' | 'warning' | 'error' | 'critical'
  title: string
  message: string
  timestamp: Date
  jobId?: string
  metadata: Record<string, any>
  acknowledged: boolean
  resolvedAt?: Date
}

/**
 * Job Performance Tracking
 */
interface JobMetrics {
  jobId: string
  startTime: number
  endTime?: number
  deadline?: number
  estimatedDuration: number
  actualDuration?: number
  cost: number
  qualityScore?: number
  analysisTypes: AnalysisType[]
  results: Partial<Record<AnalysisType, AIAnalysisResult>>
  errors: string[]
  retryCount: number
  cacheHits: number
  providerUsed: string[]
  success: boolean
}

/**
 * Comprehensive Real-time Performance Monitor
 * 
 * Tracks SLA compliance, system performance, quality metrics, and costs
 * with predictive alerting and real-time monitoring capabilities.
 */
export class ComprehensivePerformanceMonitor extends EventEmitter {
  private jobMetrics: Map<string, JobMetrics> = new Map()
  private alerts: Map<string, PerformanceAlert> = new Map()
  private metricsHistory: Array<{ timestamp: Date; metrics: PerformanceMetrics }> = []
  
  // Configuration
  private readonly SLA_DEADLINE_MS = 30 * 60 * 1000 // 30 minutes
  private readonly COST_PER_ANALYSIS_TARGET = 0.50
  private readonly DAILY_BUDGET_LIMIT = 100.00
  private readonly QUALITY_THRESHOLD = 0.7
  
  // Real-time tracking
  private currentJobs: Set<string> = new Set()
  private monitoringInterval?: NodeJS.Timeout
  private isMonitoring = false

  constructor() {
    super()
    this.startRealtimeMonitoring()
  }

  /**
   * Start real-time monitoring with predictive alerting
   */
  private startRealtimeMonitoring(): void {
    if (this.isMonitoring) return
    
    this.isMonitoring = true
    this.monitoringInterval = setInterval(() => {
      this.checkSLACompliance()
      this.checkPerformanceThresholds()
      this.checkCostLimits()
      this.updatePredictiveAlerts()
      this.cleanupOldMetrics()
    }, 5000) // Check every 5 seconds
  }

  /**
   * Stop real-time monitoring
   */
  stopMonitoring(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval)
      this.monitoringInterval = undefined
    }
    this.isMonitoring = false
  }

  /**
   * Record job start with SLA tracking
   */
  recordJobStart(job: PipelineJob): void {
    const now = Date.now()
    const deadline = job.deadline?.getTime() || (now + this.SLA_DEADLINE_MS)
    
    const metrics: JobMetrics = {
      jobId: job.id,
      startTime: now,
      deadline,
      estimatedDuration: job.metadata.estimatedDuration,
      cost: 0,
      analysisTypes: job.analysisTypes,
      results: {},
      errors: [],
      retryCount: job.retryCount,
      cacheHits: 0,
      providerUsed: [],
      success: false
    }

    this.jobMetrics.set(job.id, metrics)
    this.currentJobs.add(job.id)
    
    this.emit('job:started', { jobId: job.id, metrics })
  }

  /**
   * Record job completion with full metrics
   */
  recordJobComplete(
    jobId: string, 
    results: Record<AnalysisType, AIAnalysisResult>,
    cacheHits: number = 0,
    providersUsed: string[] = []
  ): void {
    const metrics = this.jobMetrics.get(jobId)
    if (!metrics) return

    const now = Date.now()
    metrics.endTime = now
    metrics.actualDuration = now - metrics.startTime
    metrics.results = results
    metrics.success = true
    metrics.cacheHits = cacheHits
    metrics.providerUsed = providersUsed

    // Calculate cost and quality
    metrics.cost = Object.values(results).reduce(
      (sum, result) => sum + (result.metadata?.tokenUsage?.cost || 0), 0
    )
    metrics.qualityScore = Object.values(results).reduce(
      (sum, result) => sum + (result.metadata?.qualityScore || 0), 0
    ) / Object.values(results).length

    this.currentJobs.delete(jobId)
    this.emit('job:completed', { jobId, metrics })
    
    // Check for alerts
    this.checkJobAlerts(metrics)
  }

  /**
   * Record job error with failure tracking
   */
  recordJobError(jobId: string, error: string, retryable: boolean = true): void {
    const metrics = this.jobMetrics.get(jobId)
    if (!metrics) return

    metrics.errors.push(error)
    if (!retryable) {
      metrics.endTime = Date.now()
      metrics.actualDuration = metrics.endTime - metrics.startTime
      metrics.success = false
      this.currentJobs.delete(jobId)
    }

    this.emit('job:error', { jobId, error, metrics })
    this.checkJobAlerts(metrics)
  }

  /**
   * Get comprehensive performance metrics
   */
  async getMetrics(timeWindow?: { start: Date; end: Date }): Promise<PerformanceMetrics> {
    const now = new Date()
    const windowStart = timeWindow?.start || new Date(now.getTime() - 24 * 60 * 60 * 1000)
    const windowEnd = timeWindow?.end || now

    const relevantJobs = Array.from(this.jobMetrics.values()).filter(job => {
      const jobTime = new Date(job.startTime)
      return jobTime >= windowStart && jobTime <= windowEnd
    })

    // SLA Metrics
    const slaMetrics = this.calculateSLAMetrics(relevantJobs)
    
    // Throughput Metrics
    const throughputMetrics = this.calculateThroughputMetrics(relevantJobs, windowStart, windowEnd)
    
    // Quality Metrics
    const qualityMetrics = this.calculateQualityMetrics(relevantJobs)
    
    // Cost Metrics
    const costMetrics = this.calculateCostMetrics(relevantJobs, windowStart, windowEnd)
    
    // Performance Metrics
    const performanceMetrics = this.calculatePerformanceMetrics(relevantJobs)

    const metrics: PerformanceMetrics = {
      sla: slaMetrics,
      throughput: throughputMetrics,
      quality: qualityMetrics,
      costs: costMetrics,
      performance: performanceMetrics
    }

    // Store in history
    this.metricsHistory.push({ timestamp: now, metrics })
    
    return metrics
  }

  /**
   * Calculate SLA compliance metrics with predictive analysis
   */
  private calculateSLAMetrics(jobs: JobMetrics[]) {
    const completedJobs = jobs.filter(job => job.endTime)
    const onTimeJobs = completedJobs.filter(job => 
      job.actualDuration! <= this.SLA_DEADLINE_MS
    )
    
    const complianceRate = completedJobs.length > 0 ? 
      onTimeJobs.length / completedJobs.length : 1
    
    const averageProcessingTime = completedJobs.length > 0 ?
      completedJobs.reduce((sum, job) => sum + job.actualDuration!, 0) / completedJobs.length : 0

    // Current active jobs with SLA tracking
    const currentJobs = Array.from(this.currentJobs).map(jobId => {
      const metrics = this.jobMetrics.get(jobId)!
      const now = Date.now()
      const timeElapsed = now - metrics.startTime
      const timeRemaining = (metrics.deadline || 0) - now
      const progress = Math.min(timeElapsed / metrics.estimatedDuration, 1)

      return {
        jobId,
        startedAt: new Date(metrics.startTime),
        deadline: new Date(metrics.deadline || 0),
        timeElapsed,
        timeRemaining: Math.max(0, timeRemaining),
        progress
      }
    })

    // Predict potential SLA breaches
    const predictedBreaches = currentJobs
      .map(job => {
        const remainingWork = 1 - job.progress
        const estimatedTimeToComplete = remainingWork * averageProcessingTime
        const riskScore = estimatedTimeToComplete / job.timeRemaining

        let riskLevel: 'low' | 'medium' | 'high' | 'critical'
        if (riskScore > 1.2) riskLevel = 'critical'
        else if (riskScore > 1.0) riskLevel = 'high'
        else if (riskScore > 0.8) riskLevel = 'medium'
        else riskLevel = 'low'

        return {
          jobId: job.jobId,
          riskLevel,
          timeRemaining: job.timeRemaining,
          estimatedCompletion: new Date(Date.now() + estimatedTimeToComplete)
        }
      })
      .filter(breach => breach.riskLevel !== 'low')

    return {
      complianceRate,
      averageProcessingTime,
      predictedBreaches,
      currentJobs
    }
  }

  /**
   * Calculate throughput metrics
   */
  private calculateThroughputMetrics(
    jobs: JobMetrics[], 
    windowStart: Date, 
    windowEnd: Date
  ) {
    const windowHours = (windowEnd.getTime() - windowStart.getTime()) / (1000 * 60 * 60)
    const completedJobs = jobs.filter(job => job.endTime)
    
    const jobsPerHour = completedJobs.length / windowHours
    const concurrentCapacity = Math.max(...Array.from(this.currentJobs).map(() => 1), 0)
    const queueDepth = this.currentJobs.size
    
    // Calculate average queue time (time from creation to start)
    const queueTimes = jobs.map(job => job.startTime - job.startTime) // Placeholder - would need creation time
    const averageQueueTime = queueTimes.length > 0 ? 
      queueTimes.reduce((sum, time) => sum + time, 0) / queueTimes.length : 0

    return {
      jobsPerHour,
      concurrentCapacity,
      queueDepth,
      averageQueueTime,
      peakHourThroughput: jobsPerHour * 1.5 // Estimated peak capacity
    }
  }

  /**
   * Calculate quality metrics
   */
  private calculateQualityMetrics(jobs: JobMetrics[]) {
    const jobsWithQuality = jobs.filter(job => job.qualityScore !== undefined)
    
    const averageConfidence = jobsWithQuality.length > 0 ?
      jobsWithQuality.reduce((sum, job) => sum + job.qualityScore!, 0) / jobsWithQuality.length : 0
    
    const humanReviewRate = jobs.length > 0 ?
      jobs.filter(job => job.qualityScore && job.qualityScore < this.QUALITY_THRESHOLD).length / jobs.length : 0

    // Calculate multi-model agreement (placeholder - would need actual comparison)
    const multiModelAgreement = 0.85

    const qualityTrends = jobsWithQuality.map(job => ({
      timestamp: new Date(job.startTime),
      score: job.qualityScore!,
      analysisType: job.analysisTypes[0] // Simplified
    }))

    return {
      averageConfidence,
      humanReviewRate,
      multiModelAgreement,
      qualityTrends
    }
  }

  /**
   * Calculate cost metrics with budget tracking
   */
  private calculateCostMetrics(jobs: JobMetrics[], windowStart: Date, windowEnd: Date) {
    const totalSpend = jobs.reduce((sum, job) => sum + job.cost, 0)
    const completedJobs = jobs.filter(job => job.success)
    const costPerAnalysis = completedJobs.length > 0 ? totalSpend / completedJobs.length : 0

    // Daily spend calculation
    const today = new Date()
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    const todayJobs = jobs.filter(job => new Date(job.startTime) >= todayStart)
    const dailySpend = todayJobs.reduce((sum, job) => sum + job.cost, 0)

    // Budget utilization
    const budgetUtilization = dailySpend / this.DAILY_BUDGET_LIMIT

    // Projected monthly spend
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
    const currentDay = today.getDate()
    const projectedMonthlySpend = (dailySpend / currentDay) * daysInMonth

    // Cost by provider and analysis type
    const costByProvider = new Map<string, number>()
    const costByAnalysisType = new Map<AnalysisType, number>()

    jobs.forEach(job => {
      job.providerUsed.forEach(provider => {
        costByProvider.set(provider, (costByProvider.get(provider) || 0) + job.cost)
      })
      job.analysisTypes.forEach(type => {
        costByAnalysisType.set(type, (costByAnalysisType.get(type) || 0) + job.cost)
      })
    })

    return {
      totalSpend,
      costPerAnalysis,
      budgetUtilization,
      dailySpend,
      projectedMonthlySpend,
      costByProvider,
      costByAnalysisType
    }
  }

  /**
   * Calculate performance metrics
   */
  private calculatePerformanceMetrics(jobs: JobMetrics[]) {
    const completedJobs = jobs.filter(job => job.endTime && job.actualDuration)
    const durations = completedJobs.map(job => job.actualDuration!).sort((a, b) => a - b)

    const latency = {
      p50: durations[Math.floor(durations.length * 0.5)] || 0,
      p95: durations[Math.floor(durations.length * 0.95)] || 0,
      p99: durations[Math.floor(durations.length * 0.99)] || 0,
      average: durations.length > 0 ? durations.reduce((sum, d) => sum + d, 0) / durations.length : 0
    }

    const successfulJobs = jobs.filter(job => job.success)
    const errorRate = jobs.length > 0 ? 1 - (successfulJobs.length / jobs.length) : 0
    const retryRate = jobs.length > 0 ? 
      jobs.reduce((sum, job) => sum + job.retryCount, 0) / jobs.length : 0
    const successRate = 1 - errorRate
    const cacheHitRate = jobs.length > 0 ?
      jobs.reduce((sum, job) => sum + job.cacheHits, 0) / jobs.length : 0

    return {
      latency,
      errorRate,
      retryRate,
      successRate,
      cacheHitRate
    }
  }

  /**
   * Check SLA compliance and generate alerts
   */
  private checkSLACompliance(): void {
    const now = Date.now()
    
    for (const jobId of this.currentJobs) {
      const metrics = this.jobMetrics.get(jobId)
      if (!metrics) continue

      const timeElapsed = now - metrics.startTime
      const timeRemaining = (metrics.deadline || 0) - now
      const slaProgress = timeElapsed / this.SLA_DEADLINE_MS

      // Generate predictive alerts at 75% and 90% of SLA time
      if (slaProgress >= 0.9 && !this.hasAlert(jobId, 'sla_critical')) {
        this.createAlert({
          type: 'sla',
          severity: 'critical',
          title: 'SLA Breach Imminent',
          message: `Job ${jobId} is at 90% of SLA time with ${Math.round(timeRemaining / 1000)}s remaining`,
          jobId,
          metadata: { slaProgress, timeRemaining }
        })
      } else if (slaProgress >= 0.75 && !this.hasAlert(jobId, 'sla_warning')) {
        this.createAlert({
          type: 'sla',
          severity: 'warning',
          title: 'SLA Warning',
          message: `Job ${jobId} is at 75% of SLA time with ${Math.round(timeRemaining / 1000)}s remaining`,
          jobId,
          metadata: { slaProgress, timeRemaining }
        })
      }
    }
  }

  /**
   * Check performance thresholds
   */
  private checkPerformanceThresholds(): void {
    // Implementation for performance threshold checking
    const queueDepth = this.currentJobs.size
    
    if (queueDepth > 10) {
      this.createAlert({
        type: 'performance',
        severity: 'warning',
        title: 'High Queue Depth',
        message: `Queue depth is ${queueDepth}, consider scaling up processing capacity`,
        metadata: { queueDepth }
      })
    }
  }

  /**
   * Check cost limits and budget compliance
   */
  private checkCostLimits(): void {
    // Implementation for cost monitoring alerts
    const today = new Date()
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    const todayJobs = Array.from(this.jobMetrics.values())
      .filter(job => new Date(job.startTime) >= todayStart)
    
    const dailySpend = todayJobs.reduce((sum, job) => sum + job.cost, 0)
    const budgetUtilization = dailySpend / this.DAILY_BUDGET_LIMIT

    if (budgetUtilization >= 0.9) {
      this.createAlert({
        type: 'cost',
        severity: 'critical',
        title: 'Budget Limit Approaching',
        message: `Daily spend is at ${(budgetUtilization * 100).toFixed(1)}% of budget limit`,
        metadata: { dailySpend, budgetUtilization }
      })
    }
  }

  /**
   * Update predictive alerts based on current trends
   */
  private updatePredictiveAlerts(): void {
    // Implementation for predictive alerting
    // This could include ML-based predictions for future issues
  }

  /**
   * Check individual job for alerts
   */
  private checkJobAlerts(metrics: JobMetrics): void {
    // Cost per analysis alert
    if (metrics.cost > this.COST_PER_ANALYSIS_TARGET * 1.5) {
      this.createAlert({
        type: 'cost',
        severity: 'warning',
        title: 'High Cost Analysis',
        message: `Job ${metrics.jobId} cost $${metrics.cost.toFixed(2)}, above target of $${this.COST_PER_ANALYSIS_TARGET}`,
        jobId: metrics.jobId,
        metadata: { cost: metrics.cost, target: this.COST_PER_ANALYSIS_TARGET }
      })
    }

    // Quality alert
    if (metrics.qualityScore && metrics.qualityScore < this.QUALITY_THRESHOLD) {
      this.createAlert({
        type: 'quality',
        severity: 'warning',
        title: 'Low Quality Score',
        message: `Job ${metrics.jobId} has quality score of ${(metrics.qualityScore * 100).toFixed(1)}%`,
        jobId: metrics.jobId,
        metadata: { qualityScore: metrics.qualityScore }
      })
    }
  }

  /**
   * Create and store alert
   */
  private createAlert(alertData: Omit<PerformanceAlert, 'id' | 'timestamp' | 'acknowledged'>): void {
    const alert: PerformanceAlert = {
      id: `${alertData.type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      acknowledged: false,
      ...alertData
    }

    this.alerts.set(alert.id, alert)
    this.emit('alert:created', alert)
  }

  /**
   * Check if alert exists for job and type
   */
  private hasAlert(jobId: string, type: string): boolean {
    return Array.from(this.alerts.values()).some(alert => 
      alert.jobId === jobId && alert.type.includes(type) && !alert.acknowledged
    )
  }

  /**
   * Get all active alerts
   */
  getAlerts(includeResolved: boolean = false): PerformanceAlert[] {
    return Array.from(this.alerts.values())
      .filter(alert => includeResolved || !alert.resolvedAt)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
  }

  /**
   * Acknowledge alert
   */
  acknowledgeAlert(alertId: string): void {
    const alert = this.alerts.get(alertId)
    if (alert) {
      alert.acknowledged = true
      this.emit('alert:acknowledged', alert)
    }
  }

  /**
   * Resolve alert
   */
  resolveAlert(alertId: string): void {
    const alert = this.alerts.get(alertId)
    if (alert) {
      alert.resolvedAt = new Date()
      this.emit('alert:resolved', alert)
    }
  }

  /**
   * Cleanup old metrics and alerts
   */
  private cleanupOldMetrics(): void {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000 // 24 hours
    
    // Cleanup job metrics
    for (const [jobId, metrics] of this.jobMetrics.entries()) {
      if (metrics.startTime < cutoff && metrics.endTime) {
        this.jobMetrics.delete(jobId)
      }
    }

    // Cleanup old alerts
    for (const [alertId, alert] of this.alerts.entries()) {
      if (alert.timestamp.getTime() < cutoff && alert.resolvedAt) {
        this.alerts.delete(alertId)
      }
    }

    // Cleanup metrics history
    this.metricsHistory = this.metricsHistory.filter(
      entry => entry.timestamp.getTime() > cutoff
    )
  }

  /**
   * Get metrics history for trending
   */
  getMetricsHistory(hours: number = 24): Array<{ timestamp: Date; metrics: PerformanceMetrics }> {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000)
    return this.metricsHistory.filter(entry => entry.timestamp > cutoff)
  }

  /**
   * Health check
   */
  async isHealthy(): Promise<boolean> {
    const metrics = await this.getMetrics()
    
    return (
      metrics.sla.complianceRate > 0.95 &&
      metrics.performance.errorRate < 0.05 &&
      metrics.costs.budgetUtilization < 0.9 &&
      metrics.quality.averageConfidence > this.QUALITY_THRESHOLD
    )
  }

  /**
   * Cleanup and shutdown
   */
  destroy(): void {
    this.stopMonitoring()
    this.removeAllListeners()
    this.jobMetrics.clear()
    this.alerts.clear()
    this.metricsHistory = []
    this.currentJobs.clear()
  }
}

// Singleton instance
export const performanceMonitor = new ComprehensivePerformanceMonitor()