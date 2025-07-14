/**
 * Monitoring System Integration Module
 * 
 * Provides centralized access to all monitoring components and integrates
 * with the existing pipeline infrastructure for comprehensive monitoring.
 */

export { 
  ComprehensivePerformanceMonitor, 
  performanceMonitor,
  type PerformanceMetrics,
  type PerformanceAlert 
} from './performance-monitor'

export { 
  SLAAlertingSystem, 
  slaAlertingSystem,
  type SLAAlertConfig,
  type AlertEscalation 
} from './sla-alerting'

export { 
  CostMonitor, 
  costMonitor,
  type CostMetrics,
  type CostAlert 
} from './cost-monitor'

export { 
  SystemHealthMonitor, 
  systemHealthMonitor,
  type SystemHealth,
  type HealthAlert,
  type HealthStatus 
} from './health-monitor'

export { 
  AutoScalingSystem, 
  autoScalingSystem,
  type ScalingEvent,
  type AutoScalingConfig 
} from './auto-scaling'

// Monitoring Integration Manager
import { EventEmitter } from 'events'
import { PipelineJob } from '../pipeline/types'
import { AnalysisType, AIAnalysisResult, AIProvider } from '../ai/types'
import { performanceMonitor } from './performance-monitor'
import { slaAlertingSystem } from './sla-alerting'
import { costMonitor } from './cost-monitor'
import { systemHealthMonitor } from './health-monitor'
import { autoScalingSystem } from './auto-scaling'

/**
 * Comprehensive monitoring integration configuration
 */
export interface MonitoringConfig {
  performance: {
    enabled: boolean
    realTimeUpdates: boolean
    metricsRetentionDays: number
  }
  sla: {
    enabled: boolean
    deadlineMs: number
    predictiveAlerting: boolean
  }
  cost: {
    enabled: boolean
    dailyBudgetLimit: number
    costPerAnalysisTarget: number
  }
  health: {
    enabled: boolean
    checkIntervalMs: number
    autoRecovery: boolean
  }
  scaling: {
    enabled: boolean
    mode: 'conservative' | 'balanced' | 'aggressive'
  }
}

/**
 * Unified monitoring interface for pipeline integration
 */
export class MonitoringIntegrationManager extends EventEmitter {
  private config: MonitoringConfig
  private isInitialized = false

  constructor(config?: Partial<MonitoringConfig>) {
    super()
    
    this.config = {
      performance: {
        enabled: true,
        realTimeUpdates: true,
        metricsRetentionDays: 30
      },
      sla: {
        enabled: true,
        deadlineMs: 30 * 60 * 1000, // 30 minutes
        predictiveAlerting: true
      },
      cost: {
        enabled: true,
        dailyBudgetLimit: 100.00,
        costPerAnalysisTarget: 0.50
      },
      health: {
        enabled: true,
        checkIntervalMs: 30000, // 30 seconds
        autoRecovery: true
      },
      scaling: {
        enabled: true,
        mode: 'balanced'
      },
      ...config
    }
  }

  /**
   * Initialize all monitoring systems
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return

    try {
      // Start performance monitoring
      if (this.config.performance.enabled) {
        // Performance monitor starts automatically
        this.emit('monitoring:performance:started')
      }

      // Start SLA alerting
      if (this.config.sla.enabled) {
        slaAlertingSystem.start()
        this.emit('monitoring:sla:started')
      }

      // Start cost monitoring
      if (this.config.cost.enabled) {
        costMonitor.start()
        this.emit('monitoring:cost:started')
      }

      // Start health monitoring
      if (this.config.health.enabled) {
        systemHealthMonitor.start()
        this.emit('monitoring:health:started')
      }

      // Start auto-scaling
      if (this.config.scaling.enabled) {
        autoScalingSystem.start()
        this.emit('monitoring:scaling:started')
      }

      this.isInitialized = true
      this.emit('monitoring:initialized')

    } catch (error) {
      this.emit('monitoring:initialization_failed', error)
      throw error
    }
  }

  /**
   * Shutdown all monitoring systems
   */
  async shutdown(): Promise<void> {
    if (!this.isInitialized) return

    try {
      // Stop all monitoring systems
      slaAlertingSystem.stop()
      costMonitor.stop()
      systemHealthMonitor.stop()
      autoScalingSystem.stop()
      performanceMonitor.destroy()

      this.isInitialized = false
      this.emit('monitoring:shutdown')

    } catch (error) {
      this.emit('monitoring:shutdown_failed', error)
      throw error
    }
  }

  /**
   * Integration point for pipeline job lifecycle
   */
  async onJobStarted(job: PipelineJob): Promise<void> {
    if (!this.isInitialized) return

    try {
      // Record job start in performance monitor
      performanceMonitor.recordJobStart(job)

      // Track cost estimation
      costMonitor.recordJobCost(
        job.id,
        'anthropic', // Default provider, would be determined by routing
        job.analysisTypes[0] || 'summary',
        0, // Initial cost, will be updated on completion
        0, // Initial tokens
        0, // Initial latency
        0, // Initial quality
        false, // Not from cache initially
        false  // Not optimized initially
      )

      this.emit('job:started', job)
    } catch (error) {
      this.emit('job:tracking_failed', { job, error })
    }
  }

  /**
   * Integration point for job completion
   */
  async onJobCompleted(
    jobId: string, 
    results: Record<AnalysisType, AIAnalysisResult>,
    metadata: {
      provider: AIProvider
      cacheHits: number
      optimized: boolean
      optimizationSavings?: number
    }
  ): Promise<void> {
    if (!this.isInitialized) return

    try {
      // Record completion in performance monitor
      performanceMonitor.recordJobComplete(
        jobId, 
        results, 
        metadata.cacheHits, 
        [metadata.provider]
      )

      // Record cost data
      const totalCost = Object.values(results).reduce(
        (sum, result) => sum + (result.metadata?.tokenUsage?.cost || 0), 0
      )
      const totalTokens = Object.values(results).reduce(
        (sum, result) => sum + (result.metadata?.tokenUsage?.totalTokens || 0), 0
      )
      const averageLatency = Object.values(results).reduce(
        (sum, result) => sum + (result.metadata?.processingTime || 0), 0
      ) / Object.values(results).length
      const averageQuality = Object.values(results).reduce(
        (sum, result) => sum + (result.metadata?.qualityScore || 0), 0
      ) / Object.values(results).length

      // Update cost tracking with actual data
      for (const [analysisType, result] of Object.entries(results)) {
        costMonitor.recordJobCost(
          jobId,
          metadata.provider,
          analysisType as AnalysisType,
          result.metadata?.tokenUsage?.cost || 0,
          result.metadata?.tokenUsage?.totalTokens || 0,
          result.metadata?.processingTime || 0,
          result.metadata?.qualityScore || 0,
          metadata.cacheHits > 0,
          metadata.optimized,
          metadata.optimizationSavings
        )
      }

      this.emit('job:completed', { jobId, results, metadata })
    } catch (error) {
      this.emit('job:completion_tracking_failed', { jobId, error })
    }
  }

  /**
   * Integration point for job errors
   */
  async onJobError(jobId: string, error: string, retryable: boolean = true): Promise<void> {
    if (!this.isInitialized) return

    try {
      // Record error in performance monitor
      performanceMonitor.recordJobError(jobId, error, retryable)

      this.emit('job:error', { jobId, error, retryable })
    } catch (trackingError) {
      this.emit('job:error_tracking_failed', { jobId, error: trackingError })
    }
  }

  /**
   * Get comprehensive monitoring dashboard data
   */
  async getDashboardData(): Promise<{
    performance: any
    sla: any
    cost: any
    health: any
    scaling: any
    alerts: any[]
  }> {
    const [
      performanceMetrics,
      costMetrics,
      systemHealth,
      performanceAlerts,
      costAlerts,
      healthAlerts,
      slaAlerts,
      scalingEvents
    ] = await Promise.all([
      performanceMonitor.getMetrics(),
      costMonitor.getCostMetrics(),
      systemHealthMonitor.getCurrentHealth(),
      performanceMonitor.getAlerts(),
      costMonitor.getActiveAlerts(),
      systemHealthMonitor.getActiveAlerts(),
      slaAlertingSystem.getActiveAlerts(),
      autoScalingSystem.getScalingEvents(10)
    ])

    // Combine all alerts
    const allAlerts = [
      ...performanceAlerts,
      ...costAlerts,
      ...healthAlerts,
      ...slaAlerts
    ].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())

    return {
      performance: performanceMetrics,
      sla: performanceMetrics.sla,
      cost: costMetrics,
      health: systemHealth,
      scaling: {
        events: scalingEvents,
        stats: autoScalingSystem.getScalingStats()
      },
      alerts: allAlerts
    }
  }

  /**
   * Get health check endpoint data
   */
  async getHealthStatus(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy'
    uptime: number
    monitoring: {
      performance: boolean
      sla: boolean
      cost: boolean
      health: boolean
      scaling: boolean
    }
    alerts: {
      critical: number
      warning: number
      total: number
    }
  }> {
    const health = systemHealthMonitor.getCurrentHealth()
    const allAlerts = await this.getAllActiveAlerts()
    
    const criticalAlerts = allAlerts.filter(alert => alert.severity === 'critical').length
    const warningAlerts = allAlerts.filter(alert => alert.severity === 'warning').length

    return {
      status: health?.overall || 'unknown',
      uptime: process.uptime(),
      monitoring: {
        performance: this.config.performance.enabled,
        sla: this.config.sla.enabled,
        cost: this.config.cost.enabled,
        health: this.config.health.enabled,
        scaling: this.config.scaling.enabled
      },
      alerts: {
        critical: criticalAlerts,
        warning: warningAlerts,
        total: allAlerts.length
      }
    }
  }

  /**
   * Get all active alerts from all monitoring systems
   */
  private async getAllActiveAlerts(): Promise<any[]> {
    const [
      performanceAlerts,
      costAlerts,
      healthAlerts,
      slaAlerts
    ] = await Promise.all([
      performanceMonitor.getAlerts(),
      costMonitor.getActiveAlerts(),
      systemHealthMonitor.getActiveAlerts(),
      slaAlertingSystem.getActiveAlerts()
    ])

    return [
      ...performanceAlerts,
      ...costAlerts,
      ...healthAlerts,
      ...slaAlerts
    ]
  }

  /**
   * Acknowledge alert across all systems
   */
  async acknowledgeAlert(alertId: string): Promise<boolean> {
    try {
      // Try to acknowledge in each system
      performanceMonitor.acknowledgeAlert(alertId)
      costMonitor.acknowledgeAlert(alertId)
      systemHealthMonitor.acknowledgeAlert(alertId)
      slaAlertingSystem.acknowledgeAlert(alertId)
      
      return true
    } catch (error) {
      this.emit('alert:acknowledge_failed', { alertId, error })
      return false
    }
  }

  /**
   * Update monitoring configuration
   */
  updateConfig(config: Partial<MonitoringConfig>): void {
    this.config = { ...this.config, ...config }
    this.emit('config:updated', this.config)
  }

  /**
   * Get monitoring configuration
   */
  getConfig(): MonitoringConfig {
    return { ...this.config }
  }

  /**
   * Check if monitoring is initialized
   */
  isReady(): boolean {
    return this.isInitialized
  }
}

// Singleton instance
export const monitoringManager = new MonitoringIntegrationManager()

// Auto-initialize on import in production
if (process.env.NODE_ENV === 'production') {
  monitoringManager.initialize().catch(console.error)
}