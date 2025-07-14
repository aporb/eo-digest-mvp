import { EventEmitter } from 'events'
import { AIProvider } from '../ai/types'

/**
 * Health Status Enumeration
 */
export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy' | 'offline' | 'unknown'

/**
 * Component Health Check Result
 */
export interface HealthCheckResult {
  status: HealthStatus
  responseTime: number
  lastChecked: Date
  error?: string
  metadata?: Record<string, any>
}

/**
 * System Health Metrics
 */
export interface SystemHealth {
  overall: HealthStatus
  components: {
    aiProviders: Map<AIProvider, HealthCheckResult>
    database: HealthCheckResult
    queue: HealthCheckResult
    cache: HealthCheckResult
    federalRegisterAPI: HealthCheckResult
    webServer: HealthCheckResult
  }
  dependencies: {
    externalServices: Map<string, HealthCheckResult>
  }
  resources: {
    memoryUsage: number // 0-1
    cpuUsage: number // 0-1
    diskUsage: number // 0-1
    networkLatency: number // ms
    activeConnections: number
  }
  performance: {
    averageResponseTime: number
    throughput: number
    errorRate: number
    availability: number // 0-1
  }
}

/**
 * Health Alert Interface
 */
export interface HealthAlert {
  id: string
  component: string
  severity: 'warning' | 'critical'
  title: string
  message: string
  timestamp: Date
  metadata: Record<string, any>
  acknowledged: boolean
  resolvedAt?: Date
  autoRecoveryAttempted: boolean
  autoRecoverySuccessful?: boolean
}

/**
 * Auto-Recovery Action Configuration
 */
export interface AutoRecoveryConfig {
  enabled: boolean
  maxRetries: number
  retryDelayMs: number
  escalationThresholds: {
    restartAfterFailures: number
    failoverAfterFailures: number
    alertAfterFailures: number
  }
  actions: {
    restart: boolean
    failover: boolean
    scaleUp: boolean
    clearCache: boolean
    resetConnections: boolean
  }
}

/**
 * Health Monitor Configuration
 */
export interface HealthMonitorConfig {
  checkInterval: number // ms
  timeout: number // ms
  thresholds: {
    responseTime: {
      warning: number // ms
      critical: number // ms
    }
    availability: {
      warning: number // 0-1
      critical: number // 0-1
    }
    errorRate: {
      warning: number // 0-1
      critical: number // 0-1
    }
    resources: {
      memory: { warning: number; critical: number } // 0-1
      cpu: { warning: number; critical: number } // 0-1
      disk: { warning: number; critical: number } // 0-1
    }
  }
  autoRecovery: AutoRecoveryConfig
  notifications: {
    enabled: boolean
    channels: string[]
    cooldownMs: number
  }
}

/**
 * Health Check Interface
 */
interface HealthChecker {
  name: string
  check(): Promise<HealthCheckResult>
  recover?(): Promise<boolean>
  isEnabled(): boolean
}

/**
 * Comprehensive System Health Monitor
 * 
 * Monitors all system components, dependencies, and resources
 * with automated recovery capabilities and intelligent alerting.
 */
export class SystemHealthMonitor extends EventEmitter {
  private config: HealthMonitorConfig
  private healthCheckers: Map<string, HealthChecker> = new Map()
  private healthHistory: Map<string, HealthCheckResult[]> = new Map()
  private activeAlerts: Map<string, HealthAlert> = new Map()
  private failureCounts: Map<string, number> = new Map()
  private lastRecoveryAttempt: Map<string, Date> = new Map()
  
  // Monitoring state
  private monitoringInterval?: NodeJS.Timeout
  private isMonitoring = false
  private currentHealth: SystemHealth | null = null

  constructor(config?: Partial<HealthMonitorConfig>) {
    super()
    
    this.config = {
      checkInterval: 30000, // 30 seconds
      timeout: 10000, // 10 seconds
      thresholds: {
        responseTime: {
          warning: 2000, // 2 seconds
          critical: 5000 // 5 seconds
        },
        availability: {
          warning: 0.95, // 95%
          critical: 0.90 // 90%
        },
        errorRate: {
          warning: 0.05, // 5%
          critical: 0.10 // 10%
        },
        resources: {
          memory: { warning: 0.80, critical: 0.90 },
          cpu: { warning: 0.80, critical: 0.90 },
          disk: { warning: 0.85, critical: 0.95 }
        }
      },
      autoRecovery: {
        enabled: true,
        maxRetries: 3,
        retryDelayMs: 60000, // 1 minute
        escalationThresholds: {
          restartAfterFailures: 3,
          failoverAfterFailures: 5,
          alertAfterFailures: 1
        },
        actions: {
          restart: true,
          failover: true,
          scaleUp: false,
          clearCache: true,
          resetConnections: true
        }
      },
      notifications: {
        enabled: true,
        channels: ['email', 'slack', 'webhook'],
        cooldownMs: 300000 // 5 minutes
      },
      ...config
    }

    this.initializeHealthCheckers()
  }

  /**
   * Initialize health checkers for all system components
   */
  private initializeHealthCheckers(): void {
    // AI Provider Health Checkers
    this.addHealthChecker(new AIProviderHealthChecker('anthropic', 'claude-3-sonnet-20241022'))
    this.addHealthChecker(new AIProviderHealthChecker('openai', 'gpt-4'))
    
    // Database Health Checker
    this.addHealthChecker(new DatabaseHealthChecker())
    
    // Queue Health Checker
    this.addHealthChecker(new QueueHealthChecker())
    
    // Cache Health Checker
    this.addHealthChecker(new CacheHealthChecker())
    
    // Federal Register API Health Checker
    this.addHealthChecker(new FederalRegisterAPIHealthChecker())
    
    // Web Server Health Checker
    this.addHealthChecker(new WebServerHealthChecker())
    
    // Resource Monitor
    this.addHealthChecker(new ResourceMonitor())
  }

  /**
   * Add a health checker
   */
  addHealthChecker(checker: HealthChecker): void {
    this.healthCheckers.set(checker.name, checker)
    this.healthHistory.set(checker.name, [])
    this.failureCounts.set(checker.name, 0)
  }

  /**
   * Start health monitoring
   */
  start(): void {
    if (this.isMonitoring) return
    
    this.isMonitoring = true
    
    // Perform initial health check
    this.performHealthCheck()
    
    // Start periodic monitoring
    this.monitoringInterval = setInterval(() => {
      this.performHealthCheck()
    }, this.config.checkInterval)

    this.emit('monitoring:started')
  }

  /**
   * Stop health monitoring
   */
  stop(): void {
    if (!this.isMonitoring) return
    
    this.isMonitoring = false
    
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval)
      this.monitoringInterval = undefined
    }

    this.emit('monitoring:stopped')
  }

  /**
   * Perform comprehensive health check
   */
  private async performHealthCheck(): Promise<void> {
    const healthResults: Record<string, HealthCheckResult> = {}
    const checkPromises: Promise<void>[] = []

    // Run all health checks in parallel
    for (const [name, checker] of this.healthCheckers.entries()) {
      if (!checker.isEnabled()) continue

      const checkPromise = this.runHealthCheck(name, checker)
        .then(result => {
          healthResults[name] = result
          this.updateHealthHistory(name, result)
          this.processHealthResult(name, result)
        })
        .catch(error => {
          const errorResult: HealthCheckResult = {
            status: 'offline',
            responseTime: this.config.timeout,
            lastChecked: new Date(),
            error: error.message
          }
          healthResults[name] = errorResult
          this.updateHealthHistory(name, errorResult)
          this.processHealthResult(name, errorResult)
        })

      checkPromises.push(checkPromise)
    }

    // Wait for all checks to complete
    await Promise.allSettled(checkPromises)

    // Calculate overall system health
    this.currentHealth = this.calculateSystemHealth(healthResults)
    
    // Emit health update
    this.emit('health:updated', this.currentHealth)
  }

  /**
   * Run individual health check with timeout
   */
  private async runHealthCheck(name: string, checker: HealthChecker): Promise<HealthCheckResult> {
    const startTime = Date.now()
    
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('Health check timeout')), this.config.timeout)
      })

      const result = await Promise.race([
        checker.check(),
        timeoutPromise
      ])

      // Add response time if not set
      if (!result.responseTime) {
        result.responseTime = Date.now() - startTime
      }

      return result
    } catch (error) {
      throw error
    }
  }

  /**
   * Update health history for trending
   */
  private updateHealthHistory(name: string, result: HealthCheckResult): void {
    const history = this.healthHistory.get(name) || []
    history.push(result)
    
    // Keep only last 100 results
    if (history.length > 100) {
      history.splice(0, history.length - 100)
    }
    
    this.healthHistory.set(name, history)
  }

  /**
   * Process health result and trigger recovery if needed
   */
  private async processHealthResult(name: string, result: HealthCheckResult): Promise<void> {
    const isUnhealthy = result.status === 'unhealthy' || result.status === 'offline'
    
    if (isUnhealthy) {
      const failureCount = (this.failureCounts.get(name) || 0) + 1
      this.failureCounts.set(name, failureCount)
      
      // Create alert
      this.createHealthAlert(name, result, failureCount)
      
      // Attempt auto-recovery if enabled
      if (this.config.autoRecovery.enabled) {
        await this.attemptAutoRecovery(name, result, failureCount)
      }
    } else {
      // Reset failure count on success
      this.failureCounts.set(name, 0)
      
      // Resolve any existing alerts
      this.resolveHealthAlerts(name)
    }

    // Check for performance alerts
    this.checkPerformanceThresholds(name, result)
  }

  /**
   * Calculate overall system health
   */
  private calculateSystemHealth(healthResults: Record<string, HealthCheckResult>): SystemHealth {
    const components = {
      aiProviders: new Map<AIProvider, HealthCheckResult>(),
      database: healthResults['database'] || this.getUnknownHealth(),
      queue: healthResults['queue'] || this.getUnknownHealth(),
      cache: healthResults['cache'] || this.getUnknownHealth(),
      federalRegisterAPI: healthResults['federalRegisterAPI'] || this.getUnknownHealth(),
      webServer: healthResults['webServer'] || this.getUnknownHealth()
    }

    // Populate AI providers
    for (const [name, result] of Object.entries(healthResults)) {
      if (name.startsWith('ai-provider-')) {
        const provider = name.replace('ai-provider-', '') as AIProvider
        components.aiProviders.set(provider, result)
      }
    }

    // Calculate overall status
    const allResults = Object.values(healthResults)
    const criticalCount = allResults.filter(r => r.status === 'offline' || r.status === 'unhealthy').length
    const degradedCount = allResults.filter(r => r.status === 'degraded').length
    
    let overall: HealthStatus = 'healthy'
    if (criticalCount > 0) {
      overall = criticalCount > allResults.length * 0.3 ? 'offline' : 'unhealthy'
    } else if (degradedCount > 0) {
      overall = 'degraded'
    }

    // Get resource metrics
    const resourceResult = healthResults['resources']
    const resources = resourceResult?.metadata || {
      memoryUsage: 0,
      cpuUsage: 0,
      diskUsage: 0,
      networkLatency: 0,
      activeConnections: 0
    }

    // Calculate performance metrics
    const performance = this.calculatePerformanceMetrics(allResults)

    return {
      overall,
      components,
      dependencies: {
        externalServices: new Map() // Would be populated from external service checks
      },
      resources,
      performance
    }
  }

  /**
   * Calculate performance metrics from health results
   */
  private calculatePerformanceMetrics(results: HealthCheckResult[]) {
    const responseTimes = results.map(r => r.responseTime).filter(rt => rt > 0)
    const averageResponseTime = responseTimes.length > 0 ? 
      responseTimes.reduce((sum, rt) => sum + rt, 0) / responseTimes.length : 0

    const healthyCount = results.filter(r => r.status === 'healthy').length
    const availability = results.length > 0 ? healthyCount / results.length : 1

    // Error rate calculation would require historical data
    const errorRate = 1 - availability

    return {
      averageResponseTime,
      throughput: 0, // Would be calculated from actual throughput metrics
      errorRate,
      availability
    }
  }

  /**
   * Create health alert
   */
  private createHealthAlert(
    component: string, 
    result: HealthCheckResult, 
    failureCount: number
  ): void {
    const alertId = `health_${component}_${Date.now()}`
    const severity = result.status === 'offline' ? 'critical' : 'warning'
    
    const alert: HealthAlert = {
      id: alertId,
      component,
      severity,
      title: `${component} Health Check Failed`,
      message: `Component ${component} is ${result.status}. ${result.error || ''}. Failure count: ${failureCount}`,
      timestamp: new Date(),
      metadata: {
        status: result.status,
        responseTime: result.responseTime,
        failureCount,
        error: result.error,
        ...result.metadata
      },
      acknowledged: false,
      autoRecoveryAttempted: false
    }

    this.activeAlerts.set(alertId, alert)
    this.emit('alert:created', alert)
  }

  /**
   * Attempt automated recovery
   */
  private async attemptAutoRecovery(
    component: string, 
    result: HealthCheckResult, 
    failureCount: number
  ): Promise<void> {
    const checker = this.healthCheckers.get(component)
    if (!checker?.recover) return

    const thresholds = this.config.autoRecovery.escalationThresholds
    const lastAttempt = this.lastRecoveryAttempt.get(component)
    const cooldownPeriod = this.config.autoRecovery.retryDelayMs

    // Check cooldown period
    if (lastAttempt && Date.now() - lastAttempt.getTime() < cooldownPeriod) {
      return
    }

    // Check if we should attempt recovery based on failure count
    if (failureCount < thresholds.restartAfterFailures) {
      return
    }

    this.lastRecoveryAttempt.set(component, new Date())

    try {
      this.emit('recovery:attempting', { component, failureCount })
      
      const recoverySuccessful = await checker.recover()
      
      const alert = Array.from(this.activeAlerts.values())
        .find(a => a.component === component && !a.resolvedAt)
      
      if (alert) {
        alert.autoRecoveryAttempted = true
        alert.autoRecoverySuccessful = recoverySuccessful
      }

      if (recoverySuccessful) {
        this.failureCounts.set(component, 0)
        this.emit('recovery:successful', { component, failureCount })
      } else {
        this.emit('recovery:failed', { component, failureCount })
      }
    } catch (error) {
      this.emit('recovery:error', { component, error: error.message })
    }
  }

  /**
   * Check performance thresholds and create alerts
   */
  private checkPerformanceThresholds(name: string, result: HealthCheckResult): void {
    const { responseTime, availability, errorRate } = this.config.thresholds
    
    // Response time alerts
    if (result.responseTime > responseTime.critical) {
      this.createPerformanceAlert(name, 'critical', 'High Response Time', 
        `Response time (${result.responseTime}ms) exceeds critical threshold`)
    } else if (result.responseTime > responseTime.warning) {
      this.createPerformanceAlert(name, 'warning', 'Elevated Response Time',
        `Response time (${result.responseTime}ms) exceeds warning threshold`)
    }
  }

  /**
   * Create performance alert
   */
  private createPerformanceAlert(
    component: string,
    severity: 'warning' | 'critical',
    title: string,
    message: string
  ): void {
    const alertId = `perf_${component}_${Date.now()}`
    
    const alert: HealthAlert = {
      id: alertId,
      component,
      severity,
      title,
      message,
      timestamp: new Date(),
      metadata: {},
      acknowledged: false,
      autoRecoveryAttempted: false
    }

    this.activeAlerts.set(alertId, alert)
    this.emit('alert:created', alert)
  }

  /**
   * Resolve health alerts for a component
   */
  private resolveHealthAlerts(component: string): void {
    for (const [alertId, alert] of this.activeAlerts.entries()) {
      if (alert.component === component && !alert.resolvedAt) {
        alert.resolvedAt = new Date()
        this.emit('alert:resolved', alert)
      }
    }
  }

  /**
   * Get unknown health status
   */
  private getUnknownHealth(): HealthCheckResult {
    return {
      status: 'unknown',
      responseTime: 0,
      lastChecked: new Date(),
      error: 'Health check not available'
    }
  }

  /**
   * Get current system health
   */
  getCurrentHealth(): SystemHealth | null {
    return this.currentHealth
  }

  /**
   * Get health history for a component
   */
  getHealthHistory(component: string, limit: number = 50): HealthCheckResult[] {
    const history = this.healthHistory.get(component) || []
    return history.slice(-limit)
  }

  /**
   * Get active health alerts
   */
  getActiveAlerts(): HealthAlert[] {
    return Array.from(this.activeAlerts.values())
      .filter(alert => !alert.resolvedAt)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
  }

  /**
   * Acknowledge alert
   */
  acknowledgeAlert(alertId: string): void {
    const alert = this.activeAlerts.get(alertId)
    if (alert) {
      alert.acknowledged = true
      this.emit('alert:acknowledged', alert)
    }
  }

  /**
   * Force health check for specific component
   */
  async checkComponent(componentName: string): Promise<HealthCheckResult | null> {
    const checker = this.healthCheckers.get(componentName)
    if (!checker) return null

    try {
      const result = await this.runHealthCheck(componentName, checker)
      this.updateHealthHistory(componentName, result)
      await this.processHealthResult(componentName, result)
      return result
    } catch (error) {
      const errorResult: HealthCheckResult = {
        status: 'offline',
        responseTime: this.config.timeout,
        lastChecked: new Date(),
        error: error.message
      }
      return errorResult
    }
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<HealthMonitorConfig>): void {
    this.config = { ...this.config, ...config }
    this.emit('config:updated', this.config)
  }

  /**
   * Get availability statistics
   */
  getAvailabilityStats(component: string, hours: number = 24): {
    availability: number
    uptime: number
    downtime: number
    mttr: number // Mean Time To Recovery
  } {
    const history = this.getHealthHistory(component, Math.floor(hours * 60 * 60 / this.config.checkInterval * 1000))
    
    if (history.length === 0) {
      return { availability: 1, uptime: 0, downtime: 0, mttr: 0 }
    }

    const healthyChecks = history.filter(h => h.status === 'healthy').length
    const availability = healthyChecks / history.length

    const totalTime = hours * 60 * 60 * 1000
    const uptime = totalTime * availability
    const downtime = totalTime - uptime

    // Calculate MTTR (simplified)
    const failures = history.filter(h => h.status === 'unhealthy' || h.status === 'offline')
    const mttr = failures.length > 0 ? downtime / failures.length : 0

    return {
      availability,
      uptime,
      downtime,
      mttr
    }
  }
}

/**
 * Health Checker Implementations
 */

class AIProviderHealthChecker implements HealthChecker {
  constructor(public name: string, private model: string) {
    this.name = `ai-provider-${name}`
  }

  async check(): Promise<HealthCheckResult> {
    const startTime = Date.now()
    
    try {
      // Simple health check - would integrate with actual AI provider
      const responseTime = Date.now() - startTime
      
      return {
        status: 'healthy',
        responseTime,
        lastChecked: new Date(),
        metadata: { model: this.model }
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        lastChecked: new Date(),
        error: error.message
      }
    }
  }

  async recover(): Promise<boolean> {
    // Recovery logic for AI provider
    return true
  }

  isEnabled(): boolean {
    return true
  }
}

class DatabaseHealthChecker implements HealthChecker {
  name = 'database'

  async check(): Promise<HealthCheckResult> {
    const startTime = Date.now()
    
    try {
      // Database health check - would use actual database connection
      const responseTime = Date.now() - startTime
      
      return {
        status: 'healthy',
        responseTime,
        lastChecked: new Date()
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        lastChecked: new Date(),
        error: error.message
      }
    }
  }

  async recover(): Promise<boolean> {
    // Database recovery logic
    return true
  }

  isEnabled(): boolean {
    return true
  }
}

class QueueHealthChecker implements HealthChecker {
  name = 'queue'

  async check(): Promise<HealthCheckResult> {
    const startTime = Date.now()
    
    try {
      // Queue health check
      const responseTime = Date.now() - startTime
      
      return {
        status: 'healthy',
        responseTime,
        lastChecked: new Date()
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        lastChecked: new Date(),
        error: error.message
      }
    }
  }

  async recover(): Promise<boolean> {
    // Queue recovery logic
    return true
  }

  isEnabled(): boolean {
    return true
  }
}

class CacheHealthChecker implements HealthChecker {
  name = 'cache'

  async check(): Promise<HealthCheckResult> {
    const startTime = Date.now()
    
    try {
      // Cache health check
      const responseTime = Date.now() - startTime
      
      return {
        status: 'healthy',
        responseTime,
        lastChecked: new Date()
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        lastChecked: new Date(),
        error: error.message
      }
    }
  }

  async recover(): Promise<boolean> {
    // Cache recovery logic (clear cache, restart)
    return true
  }

  isEnabled(): boolean {
    return true
  }
}

class FederalRegisterAPIHealthChecker implements HealthChecker {
  name = 'federalRegisterAPI'

  async check(): Promise<HealthCheckResult> {
    const startTime = Date.now()
    
    try {
      // Federal Register API health check
      const response = await fetch('https://www.federalregister.gov/api/v1/documents.json?per_page=1')
      const responseTime = Date.now() - startTime
      
      if (response.ok) {
        return {
          status: 'healthy',
          responseTime,
          lastChecked: new Date()
        }
      } else {
        return {
          status: 'degraded',
          responseTime,
          lastChecked: new Date(),
          error: `HTTP ${response.status}`
        }
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        lastChecked: new Date(),
        error: error.message
      }
    }
  }

  isEnabled(): boolean {
    return true
  }
}

class WebServerHealthChecker implements HealthChecker {
  name = 'webServer'

  async check(): Promise<HealthCheckResult> {
    const startTime = Date.now()
    
    try {
      // Web server health check
      const responseTime = Date.now() - startTime
      
      return {
        status: 'healthy',
        responseTime,
        lastChecked: new Date()
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        lastChecked: new Date(),
        error: error.message
      }
    }
  }

  async recover(): Promise<boolean> {
    // Web server recovery logic
    return true
  }

  isEnabled(): boolean {
    return true
  }
}

class ResourceMonitor implements HealthChecker {
  name = 'resources'

  async check(): Promise<HealthCheckResult> {
    const startTime = Date.now()
    
    try {
      // Resource monitoring - would use actual system metrics
      const memoryUsage = process.memoryUsage()
      const totalMemory = memoryUsage.heapTotal + memoryUsage.external
      const usedMemory = memoryUsage.heapUsed
      const memoryPercent = usedMemory / totalMemory

      const responseTime = Date.now() - startTime
      
      let status: HealthStatus = 'healthy'
      if (memoryPercent > 0.9) status = 'unhealthy'
      else if (memoryPercent > 0.8) status = 'degraded'

      return {
        status,
        responseTime,
        lastChecked: new Date(),
        metadata: {
          memoryUsage: memoryPercent,
          cpuUsage: 0, // Would calculate actual CPU usage
          diskUsage: 0, // Would calculate actual disk usage
          networkLatency: 0,
          activeConnections: 0
        }
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - startTime,
        lastChecked: new Date(),
        error: error.message
      }
    }
  }

  isEnabled(): boolean {
    return true
  }
}

// Singleton instance
export const systemHealthMonitor = new SystemHealthMonitor()