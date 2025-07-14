import { EventEmitter } from 'events'
import { PipelineJob } from '../pipeline/types'
import { performanceMonitor, PerformanceAlert } from './performance-monitor'

/**
 * Alert Escalation Level Configuration
 */
export interface AlertEscalation {
  level1: { // 0-15min: Information
    timeThreshold: number // 15 minutes in ms
    recipients: string[]
    channels: ('slack' | 'email' | 'dashboard' | 'webhook')[]
    actions: ('log' | 'dashboard-update' | 'notification')[]
  }
  level2: { // 15-25min: Warning  
    timeThreshold: number // 25 minutes in ms
    recipients: string[]
    channels: ('slack' | 'email' | 'dashboard' | 'sms' | 'webhook')[]
    actions: ('auto-scale' | 'priority-boost' | 'notification' | 'resource-allocation')[]
  }
  level3: { // 25-30min: Critical
    timeThreshold: number // 30 minutes in ms
    recipients: string[]
    channels: ('slack' | 'email' | 'sms' | 'dashboard' | 'webhook' | 'phone')[]
    actions: ('emergency-scaling' | 'provider-failover' | 'immediate-intervention')[]
  }
}

/**
 * SLA Alert Configuration
 */
export interface SLAAlertConfig {
  enabled: boolean
  slaDeadlineMs: number // 30 minutes default
  predictiveThresholds: {
    warning: number // 0.75 = 75% of SLA time
    critical: number // 0.90 = 90% of SLA time
    emergency: number // 0.95 = 95% of SLA time
  }
  escalation: AlertEscalation
  retryDelayMs: number
  maxRetries: number
  autoRecoveryEnabled: boolean
}

/**
 * Alert Delivery Channel Interface
 */
export interface AlertChannel {
  name: string
  send(alert: PerformanceAlert, recipients: string[]): Promise<void>
  isHealthy(): Promise<boolean>
}

/**
 * SLA Breach Prediction Model
 */
interface SLABreachPrediction {
  jobId: string
  currentProgress: number
  estimatedCompletion: Date
  riskScore: number // 0-1 where 1 is certain breach
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  timeToIntervention: number // ms until action needed
  recommendedActions: string[]
}

/**
 * Comprehensive SLA Alerting System
 * 
 * Provides proactive SLA management with predictive alerting,
 * escalation procedures, and automated recovery actions.
 */
export class SLAAlertingSystem extends EventEmitter {
  private config: SLAAlertConfig
  private channels: Map<string, AlertChannel> = new Map()
  private activeAlerts: Map<string, PerformanceAlert> = new Map()
  private escalationTimers: Map<string, NodeJS.Timeout> = new Map()
  private breachPredictions: Map<string, SLABreachPrediction> = new Map()
  
  // Monitoring intervals
  private predictionInterval?: NodeJS.Timeout
  private escalationInterval?: NodeJS.Timeout
  private isMonitoring = false

  constructor(config?: Partial<SLAAlertConfig>) {
    super()
    
    this.config = {
      enabled: true,
      slaDeadlineMs: 30 * 60 * 1000, // 30 minutes
      predictiveThresholds: {
        warning: 0.75,
        critical: 0.90,
        emergency: 0.95
      },
      escalation: {
        level1: {
          timeThreshold: 15 * 60 * 1000, // 15 minutes
          recipients: ['operations-team@company.com'],
          channels: ['slack', 'dashboard'],
          actions: ['log', 'dashboard-update']
        },
        level2: {
          timeThreshold: 25 * 60 * 1000, // 25 minutes
          recipients: ['operations-team@company.com', 'on-call-engineer@company.com'],
          channels: ['slack', 'email', 'dashboard'],
          actions: ['auto-scale', 'priority-boost']
        },
        level3: {
          timeThreshold: 30 * 60 * 1000, // 30 minutes
          recipients: ['operations-team@company.com', 'on-call-engineer@company.com', 'management@company.com'],
          channels: ['slack', 'email', 'sms', 'dashboard'],
          actions: ['emergency-scaling', 'provider-failover']
        }
      },
      retryDelayMs: 30000, // 30 seconds
      maxRetries: 3,
      autoRecoveryEnabled: true,
      ...config
    }

    this.initializeChannels()
    this.setupPerformanceMonitorListeners()
  }

  /**
   * Initialize alert delivery channels
   */
  private initializeChannels(): void {
    // Slack Channel
    this.channels.set('slack', new SlackAlertChannel())
    
    // Email Channel
    this.channels.set('email', new EmailAlertChannel())
    
    // SMS Channel
    this.channels.set('sms', new SMSAlertChannel())
    
    // Dashboard Channel (WebSocket)
    this.channels.set('dashboard', new DashboardAlertChannel())
    
    // Webhook Channel
    this.channels.set('webhook', new WebhookAlertChannel())
  }

  /**
   * Setup listeners for performance monitor events
   */
  private setupPerformanceMonitorListeners(): void {
    performanceMonitor.on('job:started', (data) => {
      this.onJobStarted(data.jobId, data.metrics)
    })

    performanceMonitor.on('job:completed', (data) => {
      this.onJobCompleted(data.jobId)
    })

    performanceMonitor.on('job:error', (data) => {
      this.onJobError(data.jobId, data.error)
    })

    performanceMonitor.on('alert:created', (alert) => {
      this.handlePerformanceAlert(alert)
    })
  }

  /**
   * Start SLA monitoring and predictive alerting
   */
  start(): void {
    if (this.isMonitoring || !this.config.enabled) return
    
    this.isMonitoring = true
    
    // Start predictive monitoring every 30 seconds
    this.predictionInterval = setInterval(() => {
      this.updateBreachPredictions()
      this.checkPredictiveAlerts()
    }, 30000)

    // Start escalation monitoring every 10 seconds
    this.escalationInterval = setInterval(() => {
      this.checkEscalationTriggers()
    }, 10000)

    this.emit('monitoring:started')
  }

  /**
   * Stop SLA monitoring
   */
  stop(): void {
    if (!this.isMonitoring) return
    
    this.isMonitoring = false
    
    if (this.predictionInterval) {
      clearInterval(this.predictionInterval)
      this.predictionInterval = undefined
    }

    if (this.escalationInterval) {
      clearInterval(this.escalationInterval)
      this.escalationInterval = undefined
    }

    // Clear all escalation timers
    for (const timer of this.escalationTimers.values()) {
      clearTimeout(timer)
    }
    this.escalationTimers.clear()

    this.emit('monitoring:stopped')
  }

  /**
   * Handle job started event
   */
  private onJobStarted(jobId: string, metrics: any): void {
    const prediction: SLABreachPrediction = {
      jobId,
      currentProgress: 0,
      estimatedCompletion: new Date(Date.now() + metrics.estimatedDuration),
      riskScore: 0,
      riskLevel: 'low',
      timeToIntervention: this.config.slaDeadlineMs * this.config.predictiveThresholds.warning,
      recommendedActions: []
    }

    this.breachPredictions.set(jobId, prediction)
    this.scheduleEscalationChecks(jobId, metrics.deadline || Date.now() + this.config.slaDeadlineMs)
  }

  /**
   * Handle job completed event
   */
  private onJobCompleted(jobId: string): void {
    this.clearJobMonitoring(jobId)
    this.resolveJobAlerts(jobId)
  }

  /**
   * Handle job error event
   */
  private onJobError(jobId: string, error: string): void {
    const prediction = this.breachPredictions.get(jobId)
    if (prediction) {
      prediction.riskScore = Math.min(prediction.riskScore + 0.2, 1.0)
      prediction.riskLevel = this.calculateRiskLevel(prediction.riskScore)
      prediction.recommendedActions.push('investigate-error', 'consider-retry')
      
      this.createSLAAlert({
        type: 'sla',
        severity: 'warning',
        title: 'Job Error Detected',
        message: `Job ${jobId} encountered error: ${error}`,
        jobId,
        metadata: { error, prediction }
      })
    }
  }

  /**
   * Schedule escalation checks for a job
   */
  private scheduleEscalationChecks(jobId: string, deadline: number): void {
    const now = Date.now()
    const timeToDeadline = deadline - now

    // Schedule Level 1 alert
    const level1Time = timeToDeadline * (1 - this.config.predictiveThresholds.warning)
    if (level1Time > 0) {
      const timer1 = setTimeout(() => {
        this.triggerEscalationLevel(jobId, 1)
      }, level1Time)
      this.escalationTimers.set(`${jobId}_level1`, timer1)
    }

    // Schedule Level 2 alert
    const level2Time = timeToDeadline * (1 - this.config.predictiveThresholds.critical)
    if (level2Time > 0) {
      const timer2 = setTimeout(() => {
        this.triggerEscalationLevel(jobId, 2)
      }, level2Time)
      this.escalationTimers.set(`${jobId}_level2`, timer2)
    }

    // Schedule Level 3 alert
    const level3Time = timeToDeadline * (1 - this.config.predictiveThresholds.emergency)
    if (level3Time > 0) {
      const timer3 = setTimeout(() => {
        this.triggerEscalationLevel(jobId, 3)
      }, level3Time)
      this.escalationTimers.set(`${jobId}_level3`, timer3)
    }
  }

  /**
   * Update breach predictions using current job progress
   */
  private async updateBreachPredictions(): Promise<void> {
    const metrics = await performanceMonitor.getMetrics()
    
    for (const currentJob of metrics.sla.currentJobs) {
      const prediction = this.breachPredictions.get(currentJob.jobId)
      if (!prediction) continue

      // Update prediction based on current progress
      const timeElapsed = currentJob.timeElapsed
      const timeRemaining = currentJob.timeRemaining
      const progress = currentJob.progress

      // Calculate risk score based on progress vs time
      const expectedProgress = timeElapsed / this.config.slaDeadlineMs
      const progressGap = expectedProgress - progress
      
      prediction.currentProgress = progress
      prediction.riskScore = Math.max(0, Math.min(1, progressGap * 2))
      prediction.riskLevel = this.calculateRiskLevel(prediction.riskScore)
      
      // Estimate completion time
      const remainingWork = 1 - progress
      const averageProcessingTime = metrics.sla.averageProcessingTime
      const estimatedTimeToComplete = remainingWork * averageProcessingTime
      prediction.estimatedCompletion = new Date(Date.now() + estimatedTimeToComplete)

      // Update recommended actions
      prediction.recommendedActions = this.getRecommendedActions(prediction)
      
      this.breachPredictions.set(currentJob.jobId, prediction)
    }
  }

  /**
   * Check for predictive alerts that need to be triggered
   */
  private checkPredictiveAlerts(): void {
    for (const [jobId, prediction] of this.breachPredictions.entries()) {
      const existingAlert = this.activeAlerts.get(`predictive_${jobId}`)
      
      if (prediction.riskLevel === 'critical' && !existingAlert) {
        this.createSLAAlert({
          type: 'sla',
          severity: 'critical',
          title: 'SLA Breach Prediction',
          message: `High risk of SLA breach for job ${jobId}. Risk score: ${(prediction.riskScore * 100).toFixed(1)}%`,
          jobId,
          metadata: { prediction }
        })
      } else if (prediction.riskLevel === 'high' && (!existingAlert || existingAlert.severity !== 'error')) {
        this.createSLAAlert({
          type: 'sla',
          severity: 'error',
          title: 'SLA Risk Detected',
          message: `Elevated risk of SLA breach for job ${jobId}. Estimated completion: ${prediction.estimatedCompletion.toISOString()}`,
          jobId,
          metadata: { prediction }
        })
      }
    }
  }

  /**
   * Check escalation triggers
   */
  private checkEscalationTriggers(): void {
    // This method checks if any jobs need immediate escalation
    // based on real-time conditions beyond the scheduled alerts
  }

  /**
   * Trigger escalation level
   */
  private async triggerEscalationLevel(jobId: string, level: 1 | 2 | 3): Promise<void> {
    const escalationConfig = this.config.escalation[`level${level}` as keyof AlertEscalation] as any
    const prediction = this.breachPredictions.get(jobId)

    const alert: PerformanceAlert = {
      id: `escalation_${level}_${jobId}_${Date.now()}`,
      type: 'sla',
      severity: level === 1 ? 'info' : level === 2 ? 'warning' : 'critical',
      title: `SLA Escalation Level ${level}`,
      message: this.getEscalationMessage(jobId, level, prediction),
      timestamp: new Date(),
      jobId,
      metadata: { escalationLevel: level, prediction },
      acknowledged: false
    }

    // Send alert through configured channels
    await this.sendAlert(alert, escalationConfig.recipients, escalationConfig.channels)
    
    // Execute automated actions
    await this.executeActions(alert, escalationConfig.actions)
    
    this.activeAlerts.set(alert.id, alert)
    this.emit('escalation:triggered', { level, jobId, alert })
  }

  /**
   * Create SLA alert
   */
  private createSLAAlert(alertData: Omit<PerformanceAlert, 'id' | 'timestamp' | 'acknowledged'>): void {
    const alert: PerformanceAlert = {
      id: `sla_${alertData.jobId || 'system'}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      acknowledged: false,
      ...alertData
    }

    this.activeAlerts.set(alert.id, alert)
    this.emit('alert:created', alert)
  }

  /**
   * Handle performance alerts from monitor
   */
  private async handlePerformanceAlert(alert: PerformanceAlert): Promise<void> {
    if (alert.type === 'sla') {
      // Determine escalation level based on severity
      let level: 1 | 2 | 3 = 1
      if (alert.severity === 'critical') level = 3
      else if (alert.severity === 'error') level = 2

      const escalationConfig = this.config.escalation[`level${level}` as keyof AlertEscalation] as any
      await this.sendAlert(alert, escalationConfig.recipients, escalationConfig.channels)
    }
  }

  /**
   * Send alert through specified channels
   */
  private async sendAlert(
    alert: PerformanceAlert, 
    recipients: string[], 
    channels: string[]
  ): Promise<void> {
    const sendPromises = channels.map(async (channelName) => {
      const channel = this.channels.get(channelName)
      if (!channel) {
        console.warn(`Alert channel '${channelName}' not found`)
        return
      }

      try {
        await channel.send(alert, recipients)
      } catch (error) {
        console.error(`Failed to send alert via ${channelName}:`, error)
        this.emit('alert:send_failed', { alert, channel: channelName, error })
      }
    })

    await Promise.allSettled(sendPromises)
  }

  /**
   * Execute automated actions
   */
  private async executeActions(alert: PerformanceAlert, actions: string[]): Promise<void> {
    for (const action of actions) {
      try {
        await this.executeAction(action, alert)
      } catch (error) {
        console.error(`Failed to execute action '${action}':`, error)
        this.emit('action:failed', { action, alert, error })
      }
    }
  }

  /**
   * Execute individual action
   */
  private async executeAction(action: string, alert: PerformanceAlert): Promise<void> {
    switch (action) {
      case 'auto-scale':
        await this.autoScale(alert)
        break
      case 'priority-boost':
        await this.priorityBoost(alert)
        break
      case 'emergency-scaling':
        await this.emergencyScale(alert)
        break
      case 'provider-failover':
        await this.providerFailover(alert)
        break
      case 'log':
        this.logAlert(alert)
        break
      case 'dashboard-update':
        this.updateDashboard(alert)
        break
      default:
        console.warn(`Unknown action: ${action}`)
    }
  }

  /**
   * Calculate risk level from risk score
   */
  private calculateRiskLevel(riskScore: number): 'low' | 'medium' | 'high' | 'critical' {
    if (riskScore >= 0.8) return 'critical'
    if (riskScore >= 0.6) return 'high'
    if (riskScore >= 0.3) return 'medium'
    return 'low'
  }

  /**
   * Get recommended actions for prediction
   */
  private getRecommendedActions(prediction: SLABreachPrediction): string[] {
    const actions: string[] = []
    
    if (prediction.riskScore > 0.7) {
      actions.push('emergency-scaling', 'provider-failover')
    } else if (prediction.riskScore > 0.5) {
      actions.push('auto-scale', 'priority-boost')
    } else if (prediction.riskScore > 0.3) {
      actions.push('monitor-closely', 'prepare-resources')
    }

    return actions
  }

  /**
   * Get escalation message
   */
  private getEscalationMessage(jobId: string, level: number, prediction?: SLABreachPrediction): string {
    const levelNames = ['', 'Information', 'Warning', 'Critical']
    const levelName = levelNames[level]
    
    if (prediction) {
      return `${levelName} - Job ${jobId} SLA escalation. Risk: ${(prediction.riskScore * 100).toFixed(1)}%, ETA: ${prediction.estimatedCompletion.toISOString()}`
    }
    
    return `${levelName} - Job ${jobId} has reached escalation level ${level}`
  }

  /**
   * Clear job monitoring
   */
  private clearJobMonitoring(jobId: string): void {
    this.breachPredictions.delete(jobId)
    
    // Clear escalation timers
    for (let level = 1; level <= 3; level++) {
      const timer = this.escalationTimers.get(`${jobId}_level${level}`)
      if (timer) {
        clearTimeout(timer)
        this.escalationTimers.delete(`${jobId}_level${level}`)
      }
    }
  }

  /**
   * Resolve job alerts
   */
  private resolveJobAlerts(jobId: string): void {
    for (const [alertId, alert] of this.activeAlerts.entries()) {
      if (alert.jobId === jobId) {
        alert.resolvedAt = new Date()
        this.emit('alert:resolved', alert)
      }
    }
  }

  // Action implementations
  private async autoScale(alert: PerformanceAlert): Promise<void> {
    this.emit('action:auto_scale', alert)
  }

  private async priorityBoost(alert: PerformanceAlert): Promise<void> {
    this.emit('action:priority_boost', alert)
  }

  private async emergencyScale(alert: PerformanceAlert): Promise<void> {
    this.emit('action:emergency_scale', alert)
  }

  private async providerFailover(alert: PerformanceAlert): Promise<void> {
    this.emit('action:provider_failover', alert)
  }

  private logAlert(alert: PerformanceAlert): void {
    console.log(`[SLA ALERT] ${alert.severity.toUpperCase()}: ${alert.title} - ${alert.message}`)
  }

  private updateDashboard(alert: PerformanceAlert): void {
    this.emit('dashboard:update', alert)
  }

  /**
   * Get active alerts
   */
  getActiveAlerts(): PerformanceAlert[] {
    return Array.from(this.activeAlerts.values())
      .filter(alert => !alert.resolvedAt)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
  }

  /**
   * Get breach predictions
   */
  getBreachPredictions(): SLABreachPrediction[] {
    return Array.from(this.breachPredictions.values())
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<SLAAlertConfig>): void {
    this.config = { ...this.config, ...config }
    this.emit('config:updated', this.config)
  }
}

/**
 * Alert Channel Implementations
 */
class SlackAlertChannel implements AlertChannel {
  name = 'slack'
  
  async send(alert: PerformanceAlert, recipients: string[]): Promise<void> {
    // Implementation would integrate with Slack API
    console.log(`[SLACK] Sending alert to ${recipients.join(', ')}: ${alert.title}`)
  }
  
  async isHealthy(): Promise<boolean> {
    return true // Would check Slack API connectivity
  }
}

class EmailAlertChannel implements AlertChannel {
  name = 'email'
  
  async send(alert: PerformanceAlert, recipients: string[]): Promise<void> {
    // Implementation would integrate with email service
    console.log(`[EMAIL] Sending alert to ${recipients.join(', ')}: ${alert.title}`)
  }
  
  async isHealthy(): Promise<boolean> {
    return true // Would check email service connectivity
  }
}

class SMSAlertChannel implements AlertChannel {
  name = 'sms'
  
  async send(alert: PerformanceAlert, recipients: string[]): Promise<void> {
    // Implementation would integrate with SMS service
    console.log(`[SMS] Sending alert to ${recipients.join(', ')}: ${alert.title}`)
  }
  
  async isHealthy(): Promise<boolean> {
    return true // Would check SMS service connectivity
  }
}

class DashboardAlertChannel implements AlertChannel {
  name = 'dashboard'
  
  async send(alert: PerformanceAlert, recipients: string[]): Promise<void> {
    // Implementation would send via WebSocket to dashboard
    console.log(`[DASHBOARD] Broadcasting alert: ${alert.title}`)
  }
  
  async isHealthy(): Promise<boolean> {
    return true // Would check WebSocket connectivity
  }
}

class WebhookAlertChannel implements AlertChannel {
  name = 'webhook'
  
  async send(alert: PerformanceAlert, recipients: string[]): Promise<void> {
    // Implementation would send HTTP POST to configured webhooks
    console.log(`[WEBHOOK] Sending alert to configured endpoints: ${alert.title}`)
  }
  
  async isHealthy(): Promise<boolean> {
    return true // Would check webhook endpoints
  }
}

// Singleton instance
export const slaAlertingSystem = new SLAAlertingSystem()