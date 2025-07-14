import { EventEmitter } from 'events'
import { AnalysisType, AIProvider } from '../ai/types'
import { PipelineJob } from '../pipeline/types'

/**
 * Cost Tracking Configuration
 */
export interface CostMonitorConfig {
  budgets: {
    dailyLimit: number // $100.00 default
    monthlyLimit: number // $3000.00 default
    costPerAnalysisTarget: number // $0.50 target
    emergencyThreshold: number // 90% of daily budget
    warningThreshold: number // 80% of daily budget
  }
  tracking: {
    enableRealTimeTracking: boolean
    enablePredictiveForecasting: boolean
    enableCostOptimizationAlerts: boolean
    enableProviderComparison: boolean
  }
  alerts: {
    dailyBudgetThresholds: number[] // [0.8, 0.9, 1.0]
    costEfficiencyThresholds: {
      warning: number // Cost per analysis > $0.75
      critical: number // Cost per analysis > $1.00
    }
    providerCostVarianceThreshold: number // 25% variance triggers alert
  }
}

/**
 * Cost Metrics Interface
 */
export interface CostMetrics {
  current: {
    totalSpend: number
    dailySpend: number
    monthlySpend: number
    costPerAnalysis: number
    budgetUtilization: {
      daily: number // 0-1
      monthly: number // 0-1
    }
  }
  forecasting: {
    projectedDailySpend: number
    projectedMonthlySpend: number
    daysUntilBudgetExhausted: number
    expectedMonthlyBurn: number
  }
  efficiency: {
    costSavingsFromOptimization: number
    costSavingsFromCaching: number
    averageCostReduction: number
    optimizationOpportunities: string[]
  }
  breakdown: {
    byProvider: Map<AIProvider, ProviderCostMetrics>
    byAnalysisType: Map<AnalysisType, AnalysisTypeCostMetrics>
    byTimeOfDay: Map<number, number> // Hour -> Cost
    byDayOfWeek: Map<number, number> // 0-6 -> Cost
  }
  trends: {
    hourlyTrend: Array<{ hour: number; cost: number; jobs: number }>
    dailyTrend: Array<{ date: Date; cost: number; jobs: number }>
    weeklyTrend: Array<{ week: Date; cost: number; jobs: number }>
  }
}

/**
 * Provider Cost Metrics
 */
export interface ProviderCostMetrics {
  provider: AIProvider
  totalCost: number
  totalJobs: number
  averageCostPerJob: number
  averageCostPerToken: number
  totalTokensUsed: number
  successRate: number
  averageLatency: number
  costEfficiencyScore: number // Cost vs Quality ratio
  lastUsed: Date
}

/**
 * Analysis Type Cost Metrics
 */
export interface AnalysisTypeCostMetrics {
  analysisType: AnalysisType
  totalCost: number
  totalJobs: number
  averageCostPerJob: number
  averageTokensUsed: number
  averageLatency: number
  successRate: number
  qualityScore: number
  costOptimizationPotential: number
}

/**
 * Cost Alert Interface
 */
export interface CostAlert {
  id: string
  type: 'budget' | 'efficiency' | 'variance' | 'optimization'
  severity: 'info' | 'warning' | 'critical'
  title: string
  message: string
  timestamp: Date
  metadata: {
    currentSpend?: number
    budgetLimit?: number
    utilizationRate?: number
    costPerAnalysis?: number
    savings?: number
    provider?: AIProvider
    analysisType?: AnalysisType
  }
  acknowledged: boolean
  resolvedAt?: Date
}

/**
 * Cost Tracking Record
 */
interface CostRecord {
  jobId: string
  timestamp: Date
  provider: AIProvider
  analysisType: AnalysisType
  cost: number
  tokensUsed: number
  latency: number
  qualityScore: number
  cacheHit: boolean
  optimized: boolean
  optimizationSavings?: number
}

/**
 * Comprehensive Cost Monitoring and Budget Management System
 * 
 * Tracks real-time costs, provides budget compliance monitoring,
 * forecasts spending, and identifies cost optimization opportunities.
 */
export class CostMonitor extends EventEmitter {
  private config: CostMonitorConfig
  private costRecords: CostRecord[] = []
  private activeAlerts: Map<string, CostAlert> = new Map()
  private dailySpendCache: Map<string, number> = new Map() // date -> spend
  private monthlySpendCache: Map<string, number> = new Map() // month -> spend
  
  // Real-time tracking
  private trackingInterval?: NodeJS.Timeout
  private forecastInterval?: NodeJS.Timeout
  private isTracking = false

  constructor(config?: Partial<CostMonitorConfig>) {
    super()
    
    this.config = {
      budgets: {
        dailyLimit: 100.00,
        monthlyLimit: 3000.00,
        costPerAnalysisTarget: 0.50,
        emergencyThreshold: 0.90,
        warningThreshold: 0.80
      },
      tracking: {
        enableRealTimeTracking: true,
        enablePredictiveForecasting: true,
        enableCostOptimizationAlerts: true,
        enableProviderComparison: true
      },
      alerts: {
        dailyBudgetThresholds: [0.8, 0.9, 1.0],
        costEfficiencyThresholds: {
          warning: 0.75,
          critical: 1.00
        },
        providerCostVarianceThreshold: 0.25
      },
      ...config
    }
  }

  /**
   * Start cost monitoring
   */
  start(): void {
    if (this.isTracking) return
    
    this.isTracking = true
    
    if (this.config.tracking.enableRealTimeTracking) {
      this.trackingInterval = setInterval(() => {
        this.checkBudgetThresholds()
        this.checkCostEfficiency()
        this.checkProviderVariance()
      }, 60000) // Check every minute
    }

    if (this.config.tracking.enablePredictiveForecasting) {
      this.forecastInterval = setInterval(() => {
        this.updateForecasts()
        this.checkForecastAlerts()
      }, 5 * 60 * 1000) // Update forecasts every 5 minutes
    }

    this.emit('monitoring:started')
  }

  /**
   * Stop cost monitoring
   */
  stop(): void {
    if (!this.isTracking) return
    
    this.isTracking = false
    
    if (this.trackingInterval) {
      clearInterval(this.trackingInterval)
      this.trackingInterval = undefined
    }

    if (this.forecastInterval) {
      clearInterval(this.forecastInterval)
      this.forecastInterval = undefined
    }

    this.emit('monitoring:stopped')
  }

  /**
   * Record cost for a completed job
   */
  recordJobCost(
    jobId: string,
    provider: AIProvider,
    analysisType: AnalysisType,
    cost: number,
    tokensUsed: number,
    latency: number,
    qualityScore: number,
    cacheHit: boolean = false,
    optimized: boolean = false,
    optimizationSavings?: number
  ): void {
    const record: CostRecord = {
      jobId,
      timestamp: new Date(),
      provider,
      analysisType,
      cost,
      tokensUsed,
      latency,
      qualityScore,
      cacheHit,
      optimized,
      optimizationSavings
    }

    this.costRecords.push(record)
    this.updateSpendCaches(record)
    
    // Check immediate alerts
    this.checkImmediateCostAlerts(record)
    
    this.emit('cost:recorded', record)
  }

  /**
   * Get comprehensive cost metrics
   */
  getCostMetrics(timeWindow?: { start: Date; end: Date }): CostMetrics {
    const now = new Date()
    const windowStart = timeWindow?.start || new Date(now.getTime() - 24 * 60 * 60 * 1000)
    const windowEnd = timeWindow?.end || now

    const relevantRecords = this.costRecords.filter(record => 
      record.timestamp >= windowStart && record.timestamp <= windowEnd
    )

    return {
      current: this.calculateCurrentMetrics(relevantRecords),
      forecasting: this.calculateForecastingMetrics(),
      efficiency: this.calculateEfficiencyMetrics(relevantRecords),
      breakdown: this.calculateBreakdownMetrics(relevantRecords),
      trends: this.calculateTrendMetrics()
    }
  }

  /**
   * Calculate current spend metrics
   */
  private calculateCurrentMetrics(records: CostRecord[]) {
    const totalSpend = records.reduce((sum, record) => sum + record.cost, 0)
    const totalJobs = records.length

    // Daily spend
    const today = new Date()
    const todayKey = this.getDayKey(today)
    const dailySpend = this.dailySpendCache.get(todayKey) || 0

    // Monthly spend
    const monthKey = this.getMonthKey(today)
    const monthlySpend = this.monthlySpendCache.get(monthKey) || 0

    // Cost per analysis
    const costPerAnalysis = totalJobs > 0 ? totalSpend / totalJobs : 0

    return {
      totalSpend,
      dailySpend,
      monthlySpend,
      costPerAnalysis,
      budgetUtilization: {
        daily: dailySpend / this.config.budgets.dailyLimit,
        monthly: monthlySpend / this.config.budgets.monthlyLimit
      }
    }
  }

  /**
   * Calculate forecasting metrics
   */
  private calculateForecastingMetrics() {
    const today = new Date()
    const todayKey = this.getDayKey(today)
    const currentDailySpend = this.dailySpendCache.get(todayKey) || 0
    
    // Calculate hourly average for today
    const currentHour = today.getHours()
    const hourlyRate = currentHour > 0 ? currentDailySpend / currentHour : 0
    
    // Project daily spend
    const remainingHours = 24 - currentHour
    const projectedDailySpend = currentDailySpend + (hourlyRate * remainingHours)
    
    // Project monthly spend
    const currentDay = today.getDate()
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
    const projectedMonthlySpend = (projectedDailySpend / currentDay) * daysInMonth
    
    // Days until budget exhausted
    const remainingDailyBudget = this.config.budgets.dailyLimit - currentDailySpend
    const daysUntilBudgetExhausted = hourlyRate > 0 ? 
      remainingDailyBudget / (hourlyRate * 24) : Infinity

    return {
      projectedDailySpend,
      projectedMonthlySpend,
      daysUntilBudgetExhausted,
      expectedMonthlyBurn: projectedMonthlySpend
    }
  }

  /**
   * Calculate efficiency metrics
   */
  private calculateEfficiencyMetrics(records: CostRecord[]) {
    const optimizedRecords = records.filter(record => record.optimized)
    const cacheHitRecords = records.filter(record => record.cacheHit)
    
    const costSavingsFromOptimization = optimizedRecords.reduce(
      (sum, record) => sum + (record.optimizationSavings || 0), 0
    )
    
    // Estimate cache savings (assuming cache hits would have cost average)
    const averageCost = records.length > 0 ? 
      records.reduce((sum, record) => sum + record.cost, 0) / records.length : 0
    const costSavingsFromCaching = cacheHitRecords.length * averageCost

    const totalSavings = costSavingsFromOptimization + costSavingsFromCaching
    const totalPotentialCost = records.reduce((sum, record) => sum + record.cost, 0) + totalSavings
    const averageCostReduction = totalPotentialCost > 0 ? totalSavings / totalPotentialCost : 0

    return {
      costSavingsFromOptimization,
      costSavingsFromCaching,
      averageCostReduction,
      optimizationOpportunities: this.identifyOptimizationOpportunities(records)
    }
  }

  /**
   * Calculate breakdown metrics
   */
  private calculateBreakdownMetrics(records: CostRecord[]) {
    const byProvider = new Map<AIProvider, ProviderCostMetrics>()
    const byAnalysisType = new Map<AnalysisType, AnalysisTypeCostMetrics>()
    const byTimeOfDay = new Map<number, number>()
    const byDayOfWeek = new Map<number, number>()

    // Group by provider
    const providerGroups = this.groupBy(records, 'provider')
    for (const [provider, providerRecords] of providerGroups.entries()) {
      byProvider.set(provider as AIProvider, this.calculateProviderMetrics(provider as AIProvider, providerRecords))
    }

    // Group by analysis type
    const analysisTypeGroups = this.groupBy(records, 'analysisType')
    for (const [analysisType, typeRecords] of analysisTypeGroups.entries()) {
      byAnalysisType.set(analysisType as AnalysisType, this.calculateAnalysisTypeMetrics(analysisType as AnalysisType, typeRecords))
    }

    // Group by time of day
    for (const record of records) {
      const hour = record.timestamp.getHours()
      byTimeOfDay.set(hour, (byTimeOfDay.get(hour) || 0) + record.cost)
    }

    // Group by day of week
    for (const record of records) {
      const dayOfWeek = record.timestamp.getDay()
      byDayOfWeek.set(dayOfWeek, (byDayOfWeek.get(dayOfWeek) || 0) + record.cost)
    }

    return {
      byProvider,
      byAnalysisType,
      byTimeOfDay,
      byDayOfWeek
    }
  }

  /**
   * Calculate trend metrics
   */
  private calculateTrendMetrics() {
    const hourlyTrend = this.calculateHourlyTrend()
    const dailyTrend = this.calculateDailyTrend()
    const weeklyTrend = this.calculateWeeklyTrend()

    return {
      hourlyTrend,
      dailyTrend,
      weeklyTrend
    }
  }

  /**
   * Calculate provider metrics
   */
  private calculateProviderMetrics(provider: AIProvider, records: CostRecord[]): ProviderCostMetrics {
    const totalCost = records.reduce((sum, record) => sum + record.cost, 0)
    const totalJobs = records.length
    const totalTokensUsed = records.reduce((sum, record) => sum + record.tokensUsed, 0)
    const successfulJobs = records.filter(record => record.qualityScore > 0.7).length
    
    const averageCostPerJob = totalJobs > 0 ? totalCost / totalJobs : 0
    const averageCostPerToken = totalTokensUsed > 0 ? totalCost / totalTokensUsed : 0
    const successRate = totalJobs > 0 ? successfulJobs / totalJobs : 0
    const averageLatency = totalJobs > 0 ? 
      records.reduce((sum, record) => sum + record.latency, 0) / totalJobs : 0
    const averageQuality = totalJobs > 0 ?
      records.reduce((sum, record) => sum + record.qualityScore, 0) / totalJobs : 0

    // Cost efficiency score: quality per dollar
    const costEfficiencyScore = averageCostPerJob > 0 ? averageQuality / averageCostPerJob : 0
    
    const lastUsed = records.length > 0 ? 
      new Date(Math.max(...records.map(r => r.timestamp.getTime()))) : new Date()

    return {
      provider,
      totalCost,
      totalJobs,
      averageCostPerJob,
      averageCostPerToken,
      totalTokensUsed,
      successRate,
      averageLatency,
      costEfficiencyScore,
      lastUsed
    }
  }

  /**
   * Calculate analysis type metrics
   */
  private calculateAnalysisTypeMetrics(analysisType: AnalysisType, records: CostRecord[]): AnalysisTypeCostMetrics {
    const totalCost = records.reduce((sum, record) => sum + record.cost, 0)
    const totalJobs = records.length
    const averageCostPerJob = totalJobs > 0 ? totalCost / totalJobs : 0
    const averageTokensUsed = totalJobs > 0 ?
      records.reduce((sum, record) => sum + record.tokensUsed, 0) / totalJobs : 0
    const averageLatency = totalJobs > 0 ?
      records.reduce((sum, record) => sum + record.latency, 0) / totalJobs : 0
    const successfulJobs = records.filter(record => record.qualityScore > 0.7).length
    const successRate = totalJobs > 0 ? successfulJobs / totalJobs : 0
    const qualityScore = totalJobs > 0 ?
      records.reduce((sum, record) => sum + record.qualityScore, 0) / totalJobs : 0

    // Estimate optimization potential based on cost variance
    const costs = records.map(record => record.cost)
    const minCost = Math.min(...costs)
    const maxCost = Math.max(...costs)
    const costOptimizationPotential = maxCost > 0 ? (maxCost - minCost) / maxCost : 0

    return {
      analysisType,
      totalCost,
      totalJobs,
      averageCostPerJob,
      averageTokensUsed,
      averageLatency,
      successRate,
      qualityScore,
      costOptimizationPotential
    }
  }

  /**
   * Update spend caches
   */
  private updateSpendCaches(record: CostRecord): void {
    // Update daily cache
    const dayKey = this.getDayKey(record.timestamp)
    this.dailySpendCache.set(dayKey, (this.dailySpendCache.get(dayKey) || 0) + record.cost)

    // Update monthly cache
    const monthKey = this.getMonthKey(record.timestamp)
    this.monthlySpendCache.set(monthKey, (this.monthlySpendCache.get(monthKey) || 0) + record.cost)
  }

  /**
   * Check budget thresholds
   */
  private checkBudgetThresholds(): void {
    const today = new Date()
    const todayKey = this.getDayKey(today)
    const dailySpend = this.dailySpendCache.get(todayKey) || 0
    const utilization = dailySpend / this.config.budgets.dailyLimit

    for (const threshold of this.config.alerts.dailyBudgetThresholds) {
      if (utilization >= threshold && !this.hasActiveAlert(`budget_threshold_${threshold}`)) {
        const severity = threshold >= 1.0 ? 'critical' : threshold >= 0.9 ? 'warning' : 'info'
        
        this.createCostAlert({
          type: 'budget',
          severity,
          title: `Daily Budget ${threshold === 1.0 ? 'Exceeded' : 'Threshold Reached'}`,
          message: `Daily spend is at ${(utilization * 100).toFixed(1)}% of budget limit ($${dailySpend.toFixed(2)} / $${this.config.budgets.dailyLimit})`,
          metadata: {
            currentSpend: dailySpend,
            budgetLimit: this.config.budgets.dailyLimit,
            utilizationRate: utilization
          }
        })
      }
    }
  }

  /**
   * Check cost efficiency
   */
  private checkCostEfficiency(): void {
    const recentRecords = this.costRecords.filter(record => 
      record.timestamp.getTime() > Date.now() - 60 * 60 * 1000 // Last hour
    )

    if (recentRecords.length === 0) return

    const averageCost = recentRecords.reduce((sum, record) => sum + record.cost, 0) / recentRecords.length

    const { warning, critical } = this.config.alerts.costEfficiencyThresholds

    if (averageCost > critical && !this.hasActiveAlert('cost_efficiency_critical')) {
      this.createCostAlert({
        type: 'efficiency',
        severity: 'critical',
        title: 'Critical Cost Inefficiency',
        message: `Average cost per analysis ($${averageCost.toFixed(2)}) exceeds critical threshold ($${critical})`,
        metadata: { costPerAnalysis: averageCost }
      })
    } else if (averageCost > warning && !this.hasActiveAlert('cost_efficiency_warning')) {
      this.createCostAlert({
        type: 'efficiency',
        severity: 'warning',
        title: 'Cost Efficiency Warning',
        message: `Average cost per analysis ($${averageCost.toFixed(2)}) exceeds target ($${this.config.budgets.costPerAnalysisTarget})`,
        metadata: { costPerAnalysis: averageCost }
      })
    }
  }

  /**
   * Check provider cost variance
   */
  private checkProviderVariance(): void {
    if (!this.config.tracking.enableProviderComparison) return

    const recentRecords = this.costRecords.filter(record => 
      record.timestamp.getTime() > Date.now() - 24 * 60 * 60 * 1000 // Last 24 hours
    )

    const providerCosts = new Map<AIProvider, number[]>()
    
    for (const record of recentRecords) {
      if (!providerCosts.has(record.provider)) {
        providerCosts.set(record.provider, [])
      }
      providerCosts.get(record.provider)!.push(record.cost)
    }

    // Check variance between providers
    const providers = Array.from(providerCosts.keys())
    for (let i = 0; i < providers.length; i++) {
      for (let j = i + 1; j < providers.length; j++) {
        const provider1 = providers[i]
        const provider2 = providers[j]
        const costs1 = providerCosts.get(provider1)!
        const costs2 = providerCosts.get(provider2)!

        if (costs1.length === 0 || costs2.length === 0) continue

        const avg1 = costs1.reduce((sum, cost) => sum + cost, 0) / costs1.length
        const avg2 = costs2.reduce((sum, cost) => sum + cost, 0) / costs2.length

        const variance = Math.abs(avg1 - avg2) / Math.max(avg1, avg2)
        
        if (variance > this.config.alerts.providerCostVarianceThreshold) {
          const expensive = avg1 > avg2 ? provider1 : provider2
          const cheaper = avg1 > avg2 ? provider2 : provider1
          const expensiveAvg = Math.max(avg1, avg2)
          const cheaperAvg = Math.min(avg1, avg2)

          this.createCostAlert({
            type: 'variance',
            severity: 'warning',
            title: 'Provider Cost Variance Detected',
            message: `${expensive} ($${expensiveAvg.toFixed(2)}) is ${(variance * 100).toFixed(1)}% more expensive than ${cheaper} ($${cheaperAvg.toFixed(2)})`,
            metadata: {
              provider: expensive,
              savings: expensiveAvg - cheaperAvg
            }
          })
        }
      }
    }
  }

  /**
   * Check immediate cost alerts for a specific job
   */
  private checkImmediateCostAlerts(record: CostRecord): void {
    // High cost job alert
    if (record.cost > this.config.budgets.costPerAnalysisTarget * 2) {
      this.createCostAlert({
        type: 'efficiency',
        severity: 'warning',
        title: 'High Cost Job',
        message: `Job ${record.jobId} cost $${record.cost.toFixed(2)}, significantly above target`,
        metadata: {
          costPerAnalysis: record.cost,
          provider: record.provider,
          analysisType: record.analysisType
        }
      })
    }
  }

  /**
   * Update forecasts
   */
  private updateForecasts(): void {
    // Implementation for predictive forecasting
    // This could include ML-based predictions
  }

  /**
   * Check forecast alerts
   */
  private checkForecastAlerts(): void {
    const forecasts = this.calculateForecastingMetrics()
    
    if (forecasts.projectedMonthlySpend > this.config.budgets.monthlyLimit * 1.1) {
      this.createCostAlert({
        type: 'budget',
        severity: 'warning',
        title: 'Monthly Budget Projection Exceeded',
        message: `Projected monthly spend ($${forecasts.projectedMonthlySpend.toFixed(2)}) exceeds budget limit`,
        metadata: {
          projectedSpend: forecasts.projectedMonthlySpend,
          budgetLimit: this.config.budgets.monthlyLimit
        }
      })
    }
  }

  /**
   * Identify optimization opportunities
   */
  private identifyOptimizationOpportunities(records: CostRecord[]): string[] {
    const opportunities: string[] = []

    // Check for high-cost, low-quality analyses
    const inefficientJobs = records.filter(record => 
      record.cost > this.config.budgets.costPerAnalysisTarget && record.qualityScore < 0.7
    )
    if (inefficientJobs.length > 0) {
      opportunities.push(`${inefficientJobs.length} jobs with high cost and low quality detected`)
    }

    // Check for underutilized caching
    const cacheHitRate = records.filter(record => record.cacheHit).length / records.length
    if (cacheHitRate < 0.3) {
      opportunities.push('Low cache hit rate - consider improving caching strategy')
    }

    // Check for provider optimization
    const providerCosts = new Map<AIProvider, number>()
    records.forEach(record => {
      providerCosts.set(record.provider, (providerCosts.get(record.provider) || 0) + record.cost)
    })

    const sortedProviders = Array.from(providerCosts.entries()).sort((a, b) => b[1] - a[1])
    if (sortedProviders.length > 1 && sortedProviders[0][1] > sortedProviders[1][1] * 1.5) {
      opportunities.push(`Consider switching from ${sortedProviders[0][0]} to lower-cost alternatives`)
    }

    return opportunities
  }

  /**
   * Create cost alert
   */
  private createCostAlert(alertData: Omit<CostAlert, 'id' | 'timestamp' | 'acknowledged'>): void {
    const alert: CostAlert = {
      id: `cost_${alertData.type}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      acknowledged: false,
      ...alertData
    }

    this.activeAlerts.set(alert.id, alert)
    this.emit('alert:created', alert)
  }

  /**
   * Check if alert is active
   */
  private hasActiveAlert(type: string): boolean {
    return Array.from(this.activeAlerts.values()).some(alert => 
      alert.id.includes(type) && !alert.acknowledged && !alert.resolvedAt
    )
  }

  /**
   * Helper methods
   */
  private getDayKey(date: Date): string {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
  }

  private getMonthKey(date: Date): string {
    return `${date.getFullYear()}-${date.getMonth()}`
  }

  private groupBy<T>(array: T[], key: keyof T): Map<any, T[]> {
    const map = new Map()
    for (const item of array) {
      const groupKey = item[key]
      if (!map.has(groupKey)) {
        map.set(groupKey, [])
      }
      map.get(groupKey).push(item)
    }
    return map
  }

  private calculateHourlyTrend(): Array<{ hour: number; cost: number; jobs: number }> {
    const hourlyData = new Map<number, { cost: number; jobs: number }>()
    
    for (let hour = 0; hour < 24; hour++) {
      hourlyData.set(hour, { cost: 0, jobs: 0 })
    }

    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const recentRecords = this.costRecords.filter(record => record.timestamp > oneDayAgo)

    for (const record of recentRecords) {
      const hour = record.timestamp.getHours()
      const data = hourlyData.get(hour)!
      data.cost += record.cost
      data.jobs += 1
    }

    return Array.from(hourlyData.entries()).map(([hour, data]) => ({
      hour,
      cost: data.cost,
      jobs: data.jobs
    }))
  }

  private calculateDailyTrend(): Array<{ date: Date; cost: number; jobs: number }> {
    const dailyData = new Map<string, { cost: number; jobs: number }>()
    
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const recentRecords = this.costRecords.filter(record => record.timestamp > sevenDaysAgo)

    for (const record of recentRecords) {
      const dayKey = this.getDayKey(record.timestamp)
      if (!dailyData.has(dayKey)) {
        dailyData.set(dayKey, { cost: 0, jobs: 0 })
      }
      const data = dailyData.get(dayKey)!
      data.cost += record.cost
      data.jobs += 1
    }

    return Array.from(dailyData.entries()).map(([dayKey, data]) => ({
      date: new Date(dayKey),
      cost: data.cost,
      jobs: data.jobs
    }))
  }

  private calculateWeeklyTrend(): Array<{ week: Date; cost: number; jobs: number }> {
    // Implementation for weekly trend calculation
    return []
  }

  /**
   * Get active cost alerts
   */
  getActiveAlerts(): CostAlert[] {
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
   * Get budget status
   */
  getBudgetStatus(): {
    daily: { spent: number; limit: number; utilization: number }
    monthly: { spent: number; limit: number; utilization: number }
  } {
    const today = new Date()
    const dailySpent = this.dailySpendCache.get(this.getDayKey(today)) || 0
    const monthlySpent = this.monthlySpendCache.get(this.getMonthKey(today)) || 0

    return {
      daily: {
        spent: dailySpent,
        limit: this.config.budgets.dailyLimit,
        utilization: dailySpent / this.config.budgets.dailyLimit
      },
      monthly: {
        spent: monthlySpent,
        limit: this.config.budgets.monthlyLimit,
        utilization: monthlySpent / this.config.budgets.monthlyLimit
      }
    }
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<CostMonitorConfig>): void {
    this.config = { ...this.config, ...config }
    this.emit('config:updated', this.config)
  }

  /**
   * Export cost data for analysis
   */
  exportCostData(format: 'json' | 'csv' = 'json'): string {
    if (format === 'json') {
      return JSON.stringify(this.costRecords, null, 2)
    } else {
      // CSV export implementation
      const headers = ['jobId', 'timestamp', 'provider', 'analysisType', 'cost', 'tokensUsed', 'latency', 'qualityScore', 'cacheHit', 'optimized']
      const rows = this.costRecords.map(record => [
        record.jobId,
        record.timestamp.toISOString(),
        record.provider,
        record.analysisType,
        record.cost,
        record.tokensUsed,
        record.latency,
        record.qualityScore,
        record.cacheHit,
        record.optimized
      ])
      
      return [headers, ...rows].map(row => row.join(',')).join('\n')
    }
  }

  /**
   * Cleanup old records
   */
  cleanup(retentionDays: number = 30): void {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000)
    this.costRecords = this.costRecords.filter(record => record.timestamp > cutoff)
    
    // Cleanup alerts
    for (const [alertId, alert] of this.activeAlerts.entries()) {
      if (alert.timestamp < cutoff && alert.resolvedAt) {
        this.activeAlerts.delete(alertId)
      }
    }
  }
}

// Singleton instance
export const costMonitor = new CostMonitor()