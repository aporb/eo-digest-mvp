import { EventEmitter } from 'events'
import { PipelineJob, PipelineJobStatus } from '../pipeline/types'
import { AIProvider } from '../ai/types'
import { performanceMonitor } from './performance-monitor'
import { systemHealthMonitor } from './health-monitor'
import { slaAlertingSystem } from './sla-alerting'

/**
 * Scaling Trigger Configuration
 */
export interface ScalingTrigger {
  name: string
  enabled: boolean
  conditions: {
    queueDepth?: number
    averageLatency?: number // ms
    errorRate?: number // 0-1
    cpuUsage?: number // 0-1
    memoryUsage?: number // 0-1
    slaRisk?: 'medium' | 'high' | 'critical'
    providerFailure?: boolean
  }
  cooldownMs: number
  maxTriggers: number // Maximum triggers per hour
  action: ScalingAction
}

/**
 * Scaling Action Configuration
 */
export interface ScalingAction {
  type: 'scale_workers' | 'failover_provider' | 'emergency_scale' | 'clear_cache' | 'restart_component' | 'priority_boost'
  parameters: {
    workerCount?: number
    targetProvider?: AIProvider
    fallbackProviders?: AIProvider[]
    component?: string
    jobIds?: string[]
    multiplier?: number // For emergency scaling
  }
  timeout: number // Maximum time to wait for action completion
  rollbackOnFailure: boolean
}

/**
 * Scaling Event
 */
export interface ScalingEvent {
  id: string
  trigger: string
  action: ScalingAction
  timestamp: Date
  reason: string
  metadata: Record<string, any>
  status: 'pending' | 'executing' | 'completed' | 'failed' | 'rolled_back'
  result?: {
    success: boolean
    message: string
    duration: number
    effectiveAt?: Date
  }
}

/**
 * Auto-scaling Configuration
 */
export interface AutoScalingConfig {
  enabled: boolean
  mode: 'conservative' | 'balanced' | 'aggressive'
  triggers: ScalingTrigger[]
  limits: {
    maxWorkers: number
    minWorkers: number
    maxScaleEvents: number // Per hour
    cooldownBetweenActions: number // ms
  }
  recovery: {
    enableAutoRecovery: boolean
    maxRecoveryAttempts: number
    recoveryTimeoutMs: number
    escalateAfterFailures: number
  }
  notifications: {
    onScaleEvent: boolean
    onRecoveryAttempt: boolean
    onProviderFailover: boolean
    channels: string[]
  }
}

/**
 * Worker Pool Manager Interface
 */
interface WorkerPoolManager {
  getCurrentWorkerCount(): Promise<number>
  scaleWorkers(targetCount: number): Promise<boolean>
  getWorkerStatus(): Promise<Array<{ id: string; status: string; load: number }>>
  restartWorker(workerId: string): Promise<boolean>
}

/**
 * Provider Manager Interface
 */
interface ProviderManager {
  getProviderHealth(provider: AIProvider): Promise<'healthy' | 'degraded' | 'unhealthy'>
  failoverToProvider(targetProvider: AIProvider): Promise<boolean>
  enableProvider(provider: AIProvider): Promise<boolean>
  disableProvider(provider: AIProvider): Promise<boolean>
  getProviderLoadBalancing(): Promise<Record<AIProvider, number>>
}

/**
 * Automated Scaling and Recovery System
 * 
 * Provides intelligent auto-scaling, provider failover, and automated
 * recovery capabilities based on real-time system metrics and SLA requirements.
 */
export class AutoScalingSystem extends EventEmitter {
  private config: AutoScalingConfig
  private workerPoolManager: WorkerPoolManager
  private providerManager: ProviderManager
  private scalingEvents: ScalingEvent[] = []
  private triggerCounts: Map<string, number[]> = new Map() // Track triggers per hour
  private lastActionTime: Date | null = null
  private isMonitoring = false
  private monitoringInterval?: NodeJS.Timeout

  constructor(
    config?: Partial<AutoScalingConfig>,
    workerPoolManager?: WorkerPoolManager,
    providerManager?: ProviderManager
  ) {
    super()
    
    this.config = {
      enabled: true,
      mode: 'balanced',
      triggers: this.getDefaultTriggers(),
      limits: {
        maxWorkers: 10,
        minWorkers: 1,
        maxScaleEvents: 20,
        cooldownBetweenActions: 60000 // 1 minute
      },
      recovery: {
        enableAutoRecovery: true,
        maxRecoveryAttempts: 3,
        recoveryTimeoutMs: 300000, // 5 minutes
        escalateAfterFailures: 2
      },
      notifications: {
        onScaleEvent: true,
        onRecoveryAttempt: true,
        onProviderFailover: true,
        channels: ['slack', 'email', 'webhook']
      },
      ...config
    }

    this.workerPoolManager = workerPoolManager || new DefaultWorkerPoolManager()
    this.providerManager = providerManager || new DefaultProviderManager()

    this.setupEventListeners()
  }

  /**
   * Get default scaling triggers based on mode
   */
  private getDefaultTriggers(): ScalingTrigger[] {
    const baseConfig = {
      cooldownMs: 120000, // 2 minutes
      maxTriggers: 5
    }

    switch (this.config?.mode || 'balanced') {
      case 'conservative':
        return [
          {
            name: 'high_queue_depth',
            enabled: true,
            conditions: { queueDepth: 15 },
            ...baseConfig,
            action: {
              type: 'scale_workers',
              parameters: { workerCount: 2 },
              timeout: 60000,
              rollbackOnFailure: true
            }
          },
          {
            name: 'critical_sla_risk',
            enabled: true,
            conditions: { slaRisk: 'critical' },
            ...baseConfig,
            action: {
              type: 'emergency_scale',
              parameters: { multiplier: 1.5 },
              timeout: 30000,
              rollbackOnFailure: false
            }
          }
        ]

      case 'aggressive':
        return [
          {
            name: 'moderate_queue_depth',
            enabled: true,
            conditions: { queueDepth: 5 },
            cooldownMs: 60000,
            maxTriggers: 10,
            action: {
              type: 'scale_workers',
              parameters: { workerCount: 3 },
              timeout: 45000,
              rollbackOnFailure: true
            }
          },
          {
            name: 'high_latency',
            enabled: true,
            conditions: { averageLatency: 10000 },
            cooldownMs: 90000,
            maxTriggers: 8,
            action: {
              type: 'scale_workers',
              parameters: { workerCount: 2 },
              timeout: 60000,
              rollbackOnFailure: true
            }
          }
        ]

      default: // balanced
        return [
          {
            name: 'high_queue_depth',
            enabled: true,
            conditions: { queueDepth: 10 },
            ...baseConfig,
            action: {
              type: 'scale_workers',
              parameters: { workerCount: 2 },
              timeout: 60000,
              rollbackOnFailure: true
            }
          },
          {
            name: 'high_error_rate',
            enabled: true,
            conditions: { errorRate: 0.1 },
            ...baseConfig,
            action: {
              type: 'restart_component',
              parameters: { component: 'queue' },
              timeout: 30000,
              rollbackOnFailure: false
            }
          },
          {
            name: 'provider_failure',
            enabled: true,
            conditions: { providerFailure: true },
            cooldownMs: 30000,
            maxTriggers: 10,
            action: {
              type: 'failover_provider',
              parameters: { fallbackProviders: ['anthropic', 'openai'] },
              timeout: 15000,
              rollbackOnFailure: false
            }
          },
          {
            name: 'high_sla_risk',
            enabled: true,
            conditions: { slaRisk: 'high' },
            cooldownMs: 60000,
            maxTriggers: 8,
            action: {
              type: 'priority_boost',
              parameters: {},
              timeout: 10000,
              rollbackOnFailure: false
            }
          },
          {
            name: 'resource_pressure',
            enabled: true,
            conditions: { cpuUsage: 0.85, memoryUsage: 0.85 },
            ...baseConfig,
            action: {
              type: 'clear_cache',
              parameters: {},
              timeout: 20000,
              rollbackOnFailure: false
            }
          }
        ]
    }
  }

  /**
   * Setup event listeners for monitoring systems
   */
  private setupEventListeners(): void {
    // Listen to performance monitor alerts
    performanceMonitor.on('alert:created', (alert) => {
      this.handlePerformanceAlert(alert)
    })

    // Listen to SLA alerting system events
    slaAlertingSystem.on('escalation:triggered', (data) => {
      this.handleSLAEscalation(data)
    })

    // Listen to system health monitor events
    systemHealthMonitor.on('alert:created', (alert) => {
      this.handleHealthAlert(alert)
    })

    // Listen to auto-recovery events
    slaAlertingSystem.on('action:auto_scale', (alert) => {
      this.executeScalingAction('auto_scale_request', {
        type: 'scale_workers',
        parameters: { workerCount: 2 },
        timeout: 60000,
        rollbackOnFailure: true
      }, `SLA alert triggered scaling: ${alert.message}`)
    })

    slaAlertingSystem.on('action:emergency_scale', (alert) => {
      this.executeScalingAction('emergency_scale_request', {
        type: 'emergency_scale',
        parameters: { multiplier: 2 },
        timeout: 30000,
        rollbackOnFailure: false
      }, `Emergency scaling triggered: ${alert.message}`)
    })

    slaAlertingSystem.on('action:provider_failover', (alert) => {
      this.executeScalingAction('provider_failover_request', {
        type: 'failover_provider',
        parameters: { fallbackProviders: ['anthropic', 'openai'] },
        timeout: 15000,
        rollbackOnFailure: false
      }, `Provider failover triggered: ${alert.message}`)
    })
  }

  /**
   * Start auto-scaling monitoring
   */
  start(): void {
    if (this.isMonitoring || !this.config.enabled) return
    
    this.isMonitoring = true
    
    // Monitor every 30 seconds
    this.monitoringInterval = setInterval(() => {
      this.evaluateScalingTriggers()
    }, 30000)

    this.emit('autoscaling:started')
  }

  /**
   * Stop auto-scaling monitoring
   */
  stop(): void {
    if (!this.isMonitoring) return
    
    this.isMonitoring = false
    
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval)
      this.monitoringInterval = undefined
    }

    this.emit('autoscaling:stopped')
  }

  /**
   * Evaluate all scaling triggers
   */
  private async evaluateScalingTriggers(): Promise<void> {
    if (!this.config.enabled) return

    // Check cooldown period
    if (this.lastActionTime && 
        Date.now() - this.lastActionTime.getTime() < this.config.limits.cooldownBetweenActions) {
      return
    }

    // Get current metrics
    const metrics = await performanceMonitor.getMetrics()
    const health = systemHealthMonitor.getCurrentHealth()
    const slaStatus = metrics.sla
    
    // Evaluate each trigger
    for (const trigger of this.config.triggers) {
      if (!trigger.enabled) continue
      
      // Check trigger rate limiting
      if (!this.canTrigger(trigger.name, trigger.maxTriggers)) continue
      
      // Check trigger conditions
      if (await this.evaluateTriggerConditions(trigger, metrics, health, slaStatus)) {
        await this.executeTrigger(trigger, metrics)
        break // Only execute one trigger at a time
      }
    }
  }

  /**
   * Check if trigger can be executed (rate limiting)
   */
  private canTrigger(triggerName: string, maxTriggers: number): boolean {
    const now = Date.now()
    const hourAgo = now - 60 * 60 * 1000
    
    const recentTriggers = this.triggerCounts.get(triggerName) || []
    const triggersInLastHour = recentTriggers.filter(time => time > hourAgo)
    
    // Update the count
    this.triggerCounts.set(triggerName, triggersInLastHour)
    
    return triggersInLastHour.length < maxTriggers
  }

  /**
   * Evaluate trigger conditions
   */
  private async evaluateTriggerConditions(
    trigger: ScalingTrigger,
    metrics: any,
    health: any,
    slaStatus: any
  ): Promise<boolean> {
    const conditions = trigger.conditions
    
    // Queue depth check
    if (conditions.queueDepth !== undefined) {
      const currentQueueDepth = metrics.throughput?.queueDepth || 0
      if (currentQueueDepth < conditions.queueDepth) return false
    }

    // Average latency check
    if (conditions.averageLatency !== undefined) {
      const currentLatency = metrics.performance?.latency?.average || 0
      if (currentLatency < conditions.averageLatency) return false
    }

    // Error rate check
    if (conditions.errorRate !== undefined) {
      const currentErrorRate = metrics.performance?.errorRate || 0
      if (currentErrorRate < conditions.errorRate) return false
    }

    // CPU usage check
    if (conditions.cpuUsage !== undefined) {
      const currentCpuUsage = health?.resources?.cpuUsage || 0
      if (currentCpuUsage < conditions.cpuUsage) return false
    }

    // Memory usage check
    if (conditions.memoryUsage !== undefined) {
      const currentMemoryUsage = health?.resources?.memoryUsage || 0
      if (currentMemoryUsage < conditions.memoryUsage) return false
    }

    // SLA risk check
    if (conditions.slaRisk !== undefined) {
      const predictions = slaStatus?.predictedBreaches || []
      const hasRiskLevel = predictions.some((p: any) => 
        this.compareRiskLevels(p.riskLevel, conditions.slaRisk!)
      )
      if (!hasRiskLevel) return false
    }

    // Provider failure check
    if (conditions.providerFailure !== undefined && conditions.providerFailure) {
      const hasProviderFailure = health?.components?.aiProviders && 
        Array.from(health.components.aiProviders.values()).some((p: any) => 
          p.status === 'unhealthy' || p.status === 'offline'
        )
      if (!hasProviderFailure) return false
    }

    return true
  }

  /**
   * Compare risk levels
   */
  private compareRiskLevels(current: string, threshold: string): boolean {
    const levels = { low: 0, medium: 1, high: 2, critical: 3 }
    return levels[current as keyof typeof levels] >= levels[threshold as keyof typeof levels]
  }

  /**
   * Execute a scaling trigger
   */
  private async executeTrigger(trigger: ScalingTrigger, metrics: any): Promise<void> {
    // Record trigger
    const recentTriggers = this.triggerCounts.get(trigger.name) || []
    recentTriggers.push(Date.now())
    this.triggerCounts.set(trigger.name, recentTriggers)

    // Execute action
    const reason = `Trigger '${trigger.name}' activated based on current metrics`
    await this.executeScalingAction(trigger.name, trigger.action, reason, metrics)
  }

  /**
   * Execute scaling action
   */
  private async executeScalingAction(
    triggerName: string,
    action: ScalingAction,
    reason: string,
    metadata?: any
  ): Promise<void> {
    const event: ScalingEvent = {
      id: `scale_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      trigger: triggerName,
      action,
      timestamp: new Date(),
      reason,
      metadata: metadata || {},
      status: 'pending'
    }

    this.scalingEvents.push(event)
    this.lastActionTime = new Date()
    
    this.emit('scaling:started', event)

    try {
      event.status = 'executing'
      const startTime = Date.now()

      let result: { success: boolean; message: string }

      switch (action.type) {
        case 'scale_workers':
          result = await this.scaleWorkers(action.parameters.workerCount || 1)
          break
        case 'emergency_scale':
          result = await this.emergencyScale(action.parameters.multiplier || 2)
          break
        case 'failover_provider':
          result = await this.failoverProvider(action.parameters.fallbackProviders || [])
          break
        case 'clear_cache':
          result = await this.clearCache()
          break
        case 'restart_component':
          result = await this.restartComponent(action.parameters.component || 'queue')
          break
        case 'priority_boost':
          result = await this.priorityBoost(action.parameters.jobIds)
          break
        default:
          result = { success: false, message: `Unknown action type: ${action.type}` }
      }

      const duration = Date.now() - startTime
      event.result = { ...result, duration }
      event.status = result.success ? 'completed' : 'failed'

      if (!result.success && action.rollbackOnFailure) {
        await this.rollbackAction(event)
      }

      this.emit('scaling:completed', event)

    } catch (error) {
      event.status = 'failed'
      event.result = {
        success: false,
        message: error.message,
        duration: Date.now() - event.timestamp.getTime()
      }

      if (action.rollbackOnFailure) {
        await this.rollbackAction(event)
      }

      this.emit('scaling:failed', event)
    }
  }

  /**
   * Scale workers
   */
  private async scaleWorkers(additionalWorkers: number): Promise<{ success: boolean; message: string }> {
    try {
      const currentCount = await this.workerPoolManager.getCurrentWorkerCount()
      const targetCount = Math.min(currentCount + additionalWorkers, this.config.limits.maxWorkers)
      
      if (targetCount === currentCount) {
        return { success: false, message: `Already at maximum worker count (${currentCount})` }
      }

      const success = await this.workerPoolManager.scaleWorkers(targetCount)
      
      return {
        success,
        message: success ? 
          `Scaled workers from ${currentCount} to ${targetCount}` :
          `Failed to scale workers to ${targetCount}`
      }
    } catch (error) {
      return { success: false, message: `Error scaling workers: ${error.message}` }
    }
  }

  /**
   * Emergency scaling
   */
  private async emergencyScale(multiplier: number): Promise<{ success: boolean; message: string }> {
    try {
      const currentCount = await this.workerPoolManager.getCurrentWorkerCount()
      const targetCount = Math.min(
        Math.floor(currentCount * multiplier), 
        this.config.limits.maxWorkers
      )
      
      const success = await this.workerPoolManager.scaleWorkers(targetCount)
      
      return {
        success,
        message: success ? 
          `Emergency scaled workers from ${currentCount} to ${targetCount}` :
          `Failed to emergency scale workers`
      }
    } catch (error) {
      return { success: false, message: `Error in emergency scaling: ${error.message}` }
    }
  }

  /**
   * Failover to another provider
   */
  private async failoverProvider(fallbackProviders: AIProvider[]): Promise<{ success: boolean; message: string }> {
    try {
      for (const provider of fallbackProviders) {
        const health = await this.providerManager.getProviderHealth(provider)
        if (health === 'healthy') {
          const success = await this.providerManager.failoverToProvider(provider)
          if (success) {
            return { success: true, message: `Failed over to provider: ${provider}` }
          }
        }
      }
      
      return { success: false, message: 'No healthy fallback providers available' }
    } catch (error) {
      return { success: false, message: `Error in provider failover: ${error.message}` }
    }
  }

  /**
   * Clear cache
   */
  private async clearCache(): Promise<{ success: boolean; message: string }> {
    try {
      // Implementation would clear actual cache
      return { success: true, message: 'Cache cleared successfully' }
    } catch (error) {
      return { success: false, message: `Error clearing cache: ${error.message}` }
    }
  }

  /**
   * Restart component
   */
  private async restartComponent(component: string): Promise<{ success: boolean; message: string }> {
    try {
      // Implementation would restart actual component
      return { success: true, message: `Component ${component} restarted successfully` }
    } catch (error) {
      return { success: false, message: `Error restarting ${component}: ${error.message}` }
    }
  }

  /**
   * Boost priority of jobs
   */
  private async priorityBoost(jobIds?: string[]): Promise<{ success: boolean; message: string }> {
    try {
      // Implementation would boost job priorities
      const count = jobIds?.length || 0
      return { success: true, message: `Priority boosted for ${count} jobs` }
    } catch (error) {
      return { success: false, message: `Error boosting priority: ${error.message}` }
    }
  }

  /**
   * Rollback scaling action
   */
  private async rollbackAction(event: ScalingEvent): Promise<void> {
    try {
      event.status = 'rolled_back'
      // Implementation would rollback the specific action
      this.emit('scaling:rolled_back', event)
    } catch (error) {
      this.emit('scaling:rollback_failed', { event, error: error.message })
    }
  }

  /**
   * Handle performance alert
   */
  private handlePerformanceAlert(alert: any): void {
    // Check if alert requires scaling action
    if (alert.severity === 'critical' && alert.type === 'performance') {
      this.executeScalingAction('performance_alert', {
        type: 'scale_workers',
        parameters: { workerCount: 1 },
        timeout: 60000,
        rollbackOnFailure: true
      }, `Performance alert: ${alert.message}`)
    }
  }

  /**
   * Handle SLA escalation
   */
  private handleSLAEscalation(data: any): void {
    if (data.level >= 2) {
      this.executeScalingAction('sla_escalation', {
        type: 'emergency_scale',
        parameters: { multiplier: 1.5 },
        timeout: 30000,
        rollbackOnFailure: false
      }, `SLA escalation level ${data.level}`)
    }
  }

  /**
   * Handle health alert
   */
  private handleHealthAlert(alert: any): void {
    if (alert.severity === 'critical' && alert.component.includes('provider')) {
      this.executeScalingAction('health_alert', {
        type: 'failover_provider',
        parameters: { fallbackProviders: ['anthropic', 'openai'] },
        timeout: 15000,
        rollbackOnFailure: false
      }, `Health alert: ${alert.message}`)
    }
  }

  /**
   * Get scaling events
   */
  getScalingEvents(limit: number = 50): ScalingEvent[] {
    return this.scalingEvents
      .slice(-limit)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
  }

  /**
   * Get scaling statistics
   */
  getScalingStats(): {
    totalEvents: number
    successfulEvents: number
    failedEvents: number
    averageExecutionTime: number
    triggerCounts: Record<string, number>
  } {
    const totalEvents = this.scalingEvents.length
    const successfulEvents = this.scalingEvents.filter(e => e.status === 'completed').length
    const failedEvents = this.scalingEvents.filter(e => e.status === 'failed').length
    
    const executionTimes = this.scalingEvents
      .filter(e => e.result?.duration)
      .map(e => e.result!.duration)
    const averageExecutionTime = executionTimes.length > 0 ? 
      executionTimes.reduce((sum, time) => sum + time, 0) / executionTimes.length : 0

    const triggerCounts: Record<string, number> = {}
    for (const [trigger, times] of this.triggerCounts.entries()) {
      triggerCounts[trigger] = times.length
    }

    return {
      totalEvents,
      successfulEvents,
      failedEvents,
      averageExecutionTime,
      triggerCounts
    }
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<AutoScalingConfig>): void {
    this.config = { ...this.config, ...config }
    this.emit('config:updated', this.config)
  }
}

/**
 * Default implementations for worker pool and provider management
 */
class DefaultWorkerPoolManager implements WorkerPoolManager {
  private currentWorkers = 1

  async getCurrentWorkerCount(): Promise<number> {
    return this.currentWorkers
  }

  async scaleWorkers(targetCount: number): Promise<boolean> {
    // Mock implementation
    this.currentWorkers = targetCount
    return true
  }

  async getWorkerStatus(): Promise<Array<{ id: string; status: string; load: number }>> {
    return Array.from({ length: this.currentWorkers }, (_, i) => ({
      id: `worker-${i}`,
      status: 'active',
      load: Math.random()
    }))
  }

  async restartWorker(workerId: string): Promise<boolean> {
    return true
  }
}

class DefaultProviderManager implements ProviderManager {
  async getProviderHealth(provider: AIProvider): Promise<'healthy' | 'degraded' | 'unhealthy'> {
    // Mock implementation
    return 'healthy'
  }

  async failoverToProvider(targetProvider: AIProvider): Promise<boolean> {
    return true
  }

  async enableProvider(provider: AIProvider): Promise<boolean> {
    return true
  }

  async disableProvider(provider: AIProvider): Promise<boolean> {
    return true
  }

  async getProviderLoadBalancing(): Promise<Record<AIProvider, number>> {
    return { anthropic: 0.6, openai: 0.4 }
  }
}

// Singleton instance
export const autoScalingSystem = new AutoScalingSystem()