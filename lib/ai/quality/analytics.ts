import { AIAnalysisResult, AnalysisType, AIProvider } from '../types'
import { AdvancedQualityMetrics } from './quality-scorer'
import { CrossModelResult } from './multi-model-validator'
import { HumanReviewRequest } from './human-review'
import { EventEmitter } from 'events'

// Quality Analytics Types
export interface QualityTrend {
  timeframe: 'hourly' | 'daily' | 'weekly' | 'monthly'
  dataPoints: QualityTrendPoint[]
  overallTrend: 'improving' | 'stable' | 'declining'
  changeRate: number // percentage change per period
  confidence: number // 0-1, confidence in trend analysis
}

export interface QualityTrendPoint {
  timestamp: Date
  overallScore: number
  dimensionScores: {
    content: number
    structure: number
    consistency: number
    temporal: number
    actionability: number
  }
  analysisCount: number
  humanReviewRate: number
  crossModelAgreement?: number
}

export interface ModelPerformanceAnalysis {
  provider: AIProvider
  model: string
  performanceMetrics: {
    qualityScore: QualityMetricSummary
    speed: PerformanceMetric
    cost: PerformanceMetric
    reliability: PerformanceMetric
    humanReviewRate: number
    crossModelAgreement: number
  }
  analysisTypePerformance: Record<AnalysisType, QualityMetricSummary>
  trends: {
    qualityTrend: 'improving' | 'stable' | 'declining'
    speedTrend: 'improving' | 'stable' | 'declining'
    costTrend: 'improving' | 'stable' | 'declining'
  }
  recommendations: string[]
}

export interface QualityMetricSummary {
  average: number
  median: number
  standardDeviation: number
  min: number
  max: number
  percentiles: {
    p25: number
    p75: number
    p90: number
    p95: number
  }
}

export interface PerformanceMetric {
  average: number
  median: number
  p95: number
  trend: 'improving' | 'stable' | 'declining'
}

export interface HumanReviewInsights {
  reviewStats: {
    totalReviews: number
    averageReviewTime: number
    approvalRate: number
    rejectionRate: number
    conditionalApprovalRate: number
  }
  commonIssues: ReviewIssuePattern[]
  feedbackPatterns: FeedbackPattern[]
  reviewerPerformance: ReviewerPerformanceInsight[]
  qualityImprovement: {
    beforeReview: QualityMetricSummary
    afterReview: QualityMetricSummary
    improvementRate: number
  }
  triggerAnalysis: TriggerAnalysis[]
}

export interface ReviewIssuePattern {
  issueType: string
  frequency: number
  severity: 'low' | 'medium' | 'high' | 'critical'
  analysisTypes: AnalysisType[]
  commonCauses: string[]
  suggestedFixes: string[]
}

export interface FeedbackPattern {
  category: 'positive' | 'negative' | 'suggestion'
  frequency: number
  commonThemes: string[]
  impact: 'low' | 'medium' | 'high'
  actionableRate: number
}

export interface ReviewerPerformanceInsight {
  reviewerId: string
  reviewCount: number
  averageReviewTime: number
  accuracyScore: number
  thoroughnessScore: number
  consistencyScore: number
  specializations: string[]
  workloadEfficiency: number
}

export interface TriggerAnalysis {
  triggerType: string
  frequency: number
  accuracy: number // How often triggered reviews were actually needed
  falsePositiveRate: number
  averageResolutionTime: number
  costImpact: number
}

export interface QualityPrediction {
  analysisType: AnalysisType
  predictedQuality: QualityMetricSummary
  confidenceLevel: number
  riskFactors: PredictionRiskFactor[]
  recommendations: string[]
  optimizedSettings: {
    provider: AIProvider
    model: string
    temperature: number
    maxTokens: number
  }
}

export interface PredictionRiskFactor {
  factor: string
  impact: number // -1 to 1, negative is harmful
  probability: number // 0-1
  mitigation: string
}

export interface QualityDashboardData {
  overview: QualityOverview
  trends: QualityTrend[]
  modelComparison: ModelPerformanceAnalysis[]
  humanReviewInsights: HumanReviewInsights
  predictions: QualityPrediction[]
  alerts: QualityAlert[]
  recommendations: QualityRecommendation[]
}

export interface QualityOverview {
  currentPeriod: {
    totalAnalyses: number
    averageQuality: number
    humanReviewRate: number
    slaCompliance: number
    costPerAnalysis: number
  }
  previousPeriod: {
    totalAnalyses: number
    averageQuality: number
    humanReviewRate: number
    slaCompliance: number
    costPerAnalysis: number
  }
  changes: {
    analysisVolume: number // percentage change
    qualityChange: number
    reviewRateChange: number
    slaChange: number
    costChange: number
  }
}

export interface QualityAlert {
  id: string
  type: 'quality_degradation' | 'review_backlog' | 'cost_increase' | 'sla_breach' | 'model_performance'
  severity: 'low' | 'medium' | 'high' | 'critical'
  title: string
  description: string
  affectedAnalysisTypes: AnalysisType[]
  impact: string
  recommendedAction: string
  createdAt: Date
  resolvedAt?: Date
}

export interface QualityRecommendation {
  id: string
  type: 'model_optimization' | 'process_improvement' | 'cost_reduction' | 'quality_enhancement'
  priority: 'low' | 'medium' | 'high'
  title: string
  description: string
  expectedImpact: {
    qualityImprovement?: number
    costReduction?: number
    speedImprovement?: number
    reviewReduction?: number
  }
  implementation: {
    difficulty: 'easy' | 'medium' | 'hard'
    estimatedTime: string
    resources: string[]
  }
  kpis: string[]
}

// Quality Analytics Engine
export class QualityAnalytics extends EventEmitter {
  private qualityHistory: QualityHistoryEntry[] = []
  private modelPerformanceData: Map<string, ModelPerformanceData> = new Map()
  private humanReviewData: HumanReviewRequest[] = []
  private alerts: QualityAlert[] = []
  private recommendations: QualityRecommendation[] = []
  
  private analyticsConfig = {
    trendAnalysisWindow: 30, // days
    alertThresholds: {
      qualityDegradation: 0.1, // 10% drop
      reviewBacklog: 50, // number of pending reviews
      slaBreaches: 0.2, // 20% SLA breach rate
      costIncrease: 0.15 // 15% cost increase
    },
    predictionWindow: 7 // days for predictions
  }

  constructor() {
    super()
    this.initializeAnalytics()
  }

  /**
   * Record analysis completion for analytics
   */
  recordAnalysisCompletion(
    result: AIAnalysisResult,
    analysisType: AnalysisType,
    qualityMetrics: AdvancedQualityMetrics,
    crossModelResult?: CrossModelResult,
    processingTime?: number,
    cost?: number
  ): void {
    
    const entry: QualityHistoryEntry = {
      id: this.generateEntryId(),
      timestamp: new Date(),
      analysisType,
      result,
      qualityMetrics,
      crossModelResult,
      processingTime: processingTime || result.metadata.processingTimeMs,
      cost: cost || result.metadata.tokenUsage.cost,
      provider: result.metadata.modelUsed.includes('gpt') ? 'openai' : 'anthropic',
      model: result.metadata.modelUsed,
      humanReviewTriggered: qualityMetrics.humanReviewRequired
    }

    this.qualityHistory.push(entry)
    this.updateModelPerformanceData(entry)
    this.checkForAlerts(entry)
    
    // Emit analytics event
    this.emit('analysisRecorded', {
      analysisType,
      quality: qualityMetrics.overallScore,
      provider: entry.provider,
      humanReviewRequired: qualityMetrics.humanReviewRequired
    })

    // Keep only recent history (configurable retention)
    this.pruneHistory()
  }

  /**
   * Record human review completion
   */
  recordHumanReview(review: HumanReviewRequest): void {
    this.humanReviewData.push(review)
    this.analyzeReviewPatterns(review)
    
    // Emit review analytics event
    this.emit('reviewRecorded', {
      reviewId: review.id,
      analysisType: review.analysisType,
      approvalStatus: review.reviewData.approvalStatus,
      reviewTime: review.completedAt ? 
        review.completedAt.getTime() - review.createdAt.getTime() : undefined
    })
  }

  /**
   * Generate comprehensive quality trends
   */
  generateQualityTrends(
    timeframe: 'hourly' | 'daily' | 'weekly' | 'monthly' = 'daily',
    analysisType?: AnalysisType
  ): QualityTrend {
    
    const filteredHistory = analysisType ? 
      this.qualityHistory.filter(entry => entry.analysisType === analysisType) :
      this.qualityHistory

    const dataPoints = this.aggregateQualityData(filteredHistory, timeframe)
    const trend = this.calculateTrendDirection(dataPoints)
    const changeRate = this.calculateChangeRate(dataPoints)
    const confidence = this.calculateTrendConfidence(dataPoints)

    return {
      timeframe,
      dataPoints,
      overallTrend: trend,
      changeRate,
      confidence
    }
  }

  /**
   * Analyze model performance across all dimensions
   */
  analyzeModelPerformance(): ModelPerformanceAnalysis[] {
    const analyses: ModelPerformanceAnalysis[] = []
    
    // Group by provider and model
    const modelGroups = this.groupByProviderModel(this.qualityHistory)
    
    for (const [modelKey, entries] of modelGroups) {
      const [provider, model] = modelKey.split(':') as [AIProvider, string]
      
      const analysis = this.createModelPerformanceAnalysis(provider, model, entries)
      analyses.push(analysis)
    }

    return analyses.sort((a, b) => 
      b.performanceMetrics.qualityScore.average - a.performanceMetrics.qualityScore.average
    )
  }

  /**
   * Generate insights from human review data
   */
  generateHumanReviewInsights(): HumanReviewInsights {
    const reviewStats = this.calculateReviewStats()
    const commonIssues = this.identifyCommonIssues()
    const feedbackPatterns = this.analyzeFeedbackPatterns()
    const reviewerPerformance = this.analyzeReviewerPerformance()
    const qualityImprovement = this.calculateQualityImprovement()
    const triggerAnalysis = this.analyzeTriggerEffectiveness()

    return {
      reviewStats,
      commonIssues,
      feedbackPatterns,
      reviewerPerformance,
      qualityImprovement,
      triggerAnalysis
    }
  }

  /**
   * Predict quality issues and provide recommendations
   */
  predictQualityIssues(analysisType?: AnalysisType): QualityPrediction[] {
    const predictions: QualityPrediction[] = []
    
    const analysisTypes = analysisType ? [analysisType] : 
      ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation'] as AnalysisType[]

    for (const type of analysisTypes) {
      const prediction = this.generateQualityPrediction(type)
      predictions.push(prediction)
    }

    return predictions
  }

  /**
   * Generate comprehensive dashboard data
   */
  generateDashboardData(): QualityDashboardData {
    const overview = this.generateQualityOverview()
    const trends = [
      this.generateQualityTrends('daily'),
      this.generateQualityTrends('weekly'),
      this.generateQualityTrends('monthly')
    ]
    const modelComparison = this.analyzeModelPerformance()
    const humanReviewInsights = this.generateHumanReviewInsights()
    const predictions = this.predictQualityIssues()
    const alerts = this.getActiveAlerts()
    const recommendations = this.generateRecommendations()

    return {
      overview,
      trends,
      modelComparison,
      humanReviewInsights,
      predictions,
      alerts,
      recommendations
    }
  }

  // =====================================================================
  // PRIVATE ANALYTICS METHODS
  // =====================================================================

  private aggregateQualityData(
    history: QualityHistoryEntry[], 
    timeframe: 'hourly' | 'daily' | 'weekly' | 'monthly'
  ): QualityTrendPoint[] {
    
    const groupedData = this.groupByTimeframe(history, timeframe)
    const dataPoints: QualityTrendPoint[] = []

    for (const [timeKey, entries] of groupedData) {
      if (entries.length === 0) continue

      const point: QualityTrendPoint = {
        timestamp: new Date(timeKey),
        overallScore: this.calculateAverage(entries.map(e => e.qualityMetrics.overallScore)),
        dimensionScores: {
          content: this.calculateAverage(entries.map(e => e.qualityMetrics.dimensionScores.content)),
          structure: this.calculateAverage(entries.map(e => e.qualityMetrics.dimensionScores.structure)),
          consistency: this.calculateAverage(entries.map(e => e.qualityMetrics.dimensionScores.consistency)),
          temporal: this.calculateAverage(entries.map(e => e.qualityMetrics.dimensionScores.temporal)),
          actionability: this.calculateAverage(entries.map(e => e.qualityMetrics.dimensionScores.actionability))
        },
        analysisCount: entries.length,
        humanReviewRate: entries.filter(e => e.humanReviewTriggered).length / entries.length,
        crossModelAgreement: this.calculateAverage(
          entries.filter(e => e.crossModelResult).map(e => e.crossModelResult!.agreementScore)
        )
      }

      dataPoints.push(point)
    }

    return dataPoints.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
  }

  private groupByTimeframe(
    history: QualityHistoryEntry[],
    timeframe: 'hourly' | 'daily' | 'weekly' | 'monthly'
  ): Map<string, QualityHistoryEntry[]> {
    
    const groups = new Map<string, QualityHistoryEntry[]>()

    history.forEach(entry => {
      const key = this.getTimeframeKey(entry.timestamp, timeframe)
      if (!groups.has(key)) {
        groups.set(key, [])
      }
      groups.get(key)!.push(entry)
    })

    return groups
  }

  private getTimeframeKey(date: Date, timeframe: 'hourly' | 'daily' | 'weekly' | 'monthly'): string {
    switch (timeframe) {
      case 'hourly':
        return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}-${date.getHours()}`
      case 'daily':
        return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      case 'weekly':
        const weekStart = new Date(date)
        weekStart.setDate(date.getDate() - date.getDay())
        return `${weekStart.getFullYear()}-${weekStart.getMonth()}-${weekStart.getDate()}`
      case 'monthly':
        return `${date.getFullYear()}-${date.getMonth()}`
    }
  }

  private calculateTrendDirection(dataPoints: QualityTrendPoint[]): 'improving' | 'stable' | 'declining' {
    if (dataPoints.length < 3) return 'stable'

    const recent = dataPoints.slice(-5) // Last 5 points
    const older = dataPoints.slice(-10, -5) // Previous 5 points
    
    if (older.length === 0) return 'stable'

    const recentAvg = this.calculateAverage(recent.map(p => p.overallScore))
    const olderAvg = this.calculateAverage(older.map(p => p.overallScore))
    
    const change = recentAvg - olderAvg
    
    if (change > 0.05) return 'improving'
    if (change < -0.05) return 'declining'
    return 'stable'
  }

  private calculateChangeRate(dataPoints: QualityTrendPoint[]): number {
    if (dataPoints.length < 2) return 0

    const first = dataPoints[0].overallScore
    const last = dataPoints[dataPoints.length - 1].overallScore
    
    return ((last - first) / first) * 100
  }

  private calculateTrendConfidence(dataPoints: QualityTrendPoint[]): number {
    if (dataPoints.length < 3) return 0.5

    // Calculate R-squared for trend line
    const x = dataPoints.map((_, i) => i)
    const y = dataPoints.map(p => p.overallScore)
    
    const correlation = this.calculateCorrelation(x, y)
    return Math.abs(correlation)
  }

  private calculateCorrelation(x: number[], y: number[]): number {
    const n = x.length
    const sumX = x.reduce((a, b) => a + b, 0)
    const sumY = y.reduce((a, b) => a + b, 0)
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0)
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0)
    const sumYY = y.reduce((sum, yi) => sum + yi * yi, 0)

    const numerator = n * sumXY - sumX * sumY
    const denominator = Math.sqrt((n * sumXX - sumX * sumX) * (n * sumYY - sumY * sumY))
    
    return denominator === 0 ? 0 : numerator / denominator
  }

  private groupByProviderModel(history: QualityHistoryEntry[]): Map<string, QualityHistoryEntry[]> {
    const groups = new Map<string, QualityHistoryEntry[]>()

    history.forEach(entry => {
      const key = `${entry.provider}:${entry.model}`
      if (!groups.has(key)) {
        groups.set(key, [])
      }
      groups.get(key)!.push(entry)
    })

    return groups
  }

  private createModelPerformanceAnalysis(
    provider: AIProvider,
    model: string,
    entries: QualityHistoryEntry[]
  ): ModelPerformanceAnalysis {
    
    const qualityScores = entries.map(e => e.qualityMetrics.overallScore)
    const speeds = entries.map(e => e.processingTime)
    const costs = entries.map(e => e.cost)
    const humanReviewRate = entries.filter(e => e.humanReviewTriggered).length / entries.length
    const crossModelAgreement = this.calculateAverage(
      entries.filter(e => e.crossModelResult).map(e => e.crossModelResult!.agreementScore)
    )

    const analysisTypePerformance: Record<AnalysisType, QualityMetricSummary> = {} as any
    const analysisTypes: AnalysisType[] = ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
    
    analysisTypes.forEach(type => {
      const typeEntries = entries.filter(e => e.analysisType === type)
      if (typeEntries.length > 0) {
        analysisTypePerformance[type] = this.calculateQualityMetricSummary(
          typeEntries.map(e => e.qualityMetrics.overallScore)
        )
      }
    })

    const recommendations = this.generateModelRecommendations(provider, model, entries)

    return {
      provider,
      model,
      performanceMetrics: {
        qualityScore: this.calculateQualityMetricSummary(qualityScores),
        speed: this.calculatePerformanceMetric(speeds),
        cost: this.calculatePerformanceMetric(costs),
        reliability: this.calculateReliabilityMetric(entries),
        humanReviewRate,
        crossModelAgreement: crossModelAgreement || 0
      },
      analysisTypePerformance,
      trends: {
        qualityTrend: this.calculateMetricTrend(entries, 'quality'),
        speedTrend: this.calculateMetricTrend(entries, 'speed'),
        costTrend: this.calculateMetricTrend(entries, 'cost')
      },
      recommendations
    }
  }

  private calculateQualityMetricSummary(values: number[]): QualityMetricSummary {
    if (values.length === 0) {
      return {
        average: 0, median: 0, standardDeviation: 0, min: 0, max: 0,
        percentiles: { p25: 0, p75: 0, p90: 0, p95: 0 }
      }
    }

    const sorted = [...values].sort((a, b) => a - b)
    const sum = values.reduce((a, b) => a + b, 0)
    const average = sum / values.length
    const median = this.calculateMedian(sorted)
    const standardDeviation = this.calculateStandardDeviation(values, average)

    return {
      average,
      median,
      standardDeviation,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      percentiles: {
        p25: this.calculatePercentile(sorted, 25),
        p75: this.calculatePercentile(sorted, 75),
        p90: this.calculatePercentile(sorted, 90),
        p95: this.calculatePercentile(sorted, 95)
      }
    }
  }

  private calculatePerformanceMetric(values: number[]): PerformanceMetric {
    if (values.length === 0) {
      return { average: 0, median: 0, p95: 0, trend: 'stable' }
    }

    const sorted = [...values].sort((a, b) => a - b)
    const sum = values.reduce((a, b) => a + b, 0)

    return {
      average: sum / values.length,
      median: this.calculateMedian(sorted),
      p95: this.calculatePercentile(sorted, 95),
      trend: this.calculateMetricTrend(values.map((v, i) => ({ value: v, index: i })), 'generic')
    }
  }

  private calculateReliabilityMetric(entries: QualityHistoryEntry[]): PerformanceMetric {
    // Reliability based on consistency and error rates
    const reliabilityScores = entries.map(entry => {
      let score = 1.0
      
      // Penalize for low quality
      if (entry.qualityMetrics.overallScore < 0.7) score *= 0.8
      
      // Penalize for human review requirements
      if (entry.humanReviewTriggered) score *= 0.9
      
      // Penalize for cross-model disagreement
      if (entry.crossModelResult && entry.crossModelResult.agreementScore < 0.8) {
        score *= entry.crossModelResult.agreementScore
      }
      
      return score
    })

    return this.calculatePerformanceMetric(reliabilityScores)
  }

  private calculateMetricTrend(
    data: any[], 
    metricType: 'quality' | 'speed' | 'cost' | 'generic'
  ): 'improving' | 'stable' | 'declining' {
    
    if (data.length < 5) return 'stable'

    let values: number[]
    
    switch (metricType) {
      case 'quality':
        values = (data as QualityHistoryEntry[]).map(e => e.qualityMetrics.overallScore)
        break
      case 'speed':
        values = (data as QualityHistoryEntry[]).map(e => e.processingTime)
        break
      case 'cost':
        values = (data as QualityHistoryEntry[]).map(e => e.cost)
        break
      default:
        values = data.map(d => d.value || d)
    }

    const recent = values.slice(-5)
    const older = values.slice(-10, -5)
    
    if (older.length === 0) return 'stable'

    const recentAvg = this.calculateAverage(recent)
    const olderAvg = this.calculateAverage(older)
    
    const threshold = 0.05
    const change = recentAvg - olderAvg
    
    // For speed and cost, lower is better
    if (metricType === 'speed' || metricType === 'cost') {
      if (change < -threshold) return 'improving'
      if (change > threshold) return 'declining'
    } else {
      if (change > threshold) return 'improving'
      if (change < -threshold) return 'declining'
    }
    
    return 'stable'
  }

  private generateModelRecommendations(
    provider: AIProvider,
    model: string,
    entries: QualityHistoryEntry[]
  ): string[] {
    const recommendations: string[] = []
    
    const avgQuality = this.calculateAverage(entries.map(e => e.qualityMetrics.overallScore))
    const avgSpeed = this.calculateAverage(entries.map(e => e.processingTime))
    const avgCost = this.calculateAverage(entries.map(e => e.cost))
    const reviewRate = entries.filter(e => e.humanReviewTriggered).length / entries.length

    if (avgQuality < 0.8) {
      recommendations.push(`Consider using ${provider === 'openai' ? 'gpt-4o' : 'claude-sonnet'} for higher quality`)
    }

    if (avgSpeed > 120000) { // > 2 minutes
      recommendations.push('Consider using faster model variants for time-sensitive analyses')
    }

    if (reviewRate > 0.3) {
      recommendations.push('High human review rate - consider prompt optimization or model fine-tuning')
    }

    if (avgCost > 0.5) {
      recommendations.push('High cost per analysis - evaluate cost-effectiveness vs quality trade-offs')
    }

    return recommendations
  }

  private calculateReviewStats(): HumanReviewInsights['reviewStats'] {
    const reviews = this.humanReviewData
    const completed = reviews.filter(r => r.status === 'completed')
    
    if (completed.length === 0) {
      return {
        totalReviews: 0,
        averageReviewTime: 0,
        approvalRate: 0,
        rejectionRate: 0,
        conditionalApprovalRate: 0
      }
    }

    const reviewTimes = completed
      .filter(r => r.completedAt && r.assignedAt)
      .map(r => r.completedAt!.getTime() - r.assignedAt!.getTime())

    const approvals = completed.filter(r => r.reviewData.approvalStatus === 'approved').length
    const rejections = completed.filter(r => r.reviewData.approvalStatus === 'rejected').length
    const conditional = completed.filter(r => r.reviewData.approvalStatus === 'conditional').length

    return {
      totalReviews: completed.length,
      averageReviewTime: reviewTimes.length > 0 ? this.calculateAverage(reviewTimes) / 60000 : 0, // Convert to minutes
      approvalRate: approvals / completed.length,
      rejectionRate: rejections / completed.length,
      conditionalApprovalRate: conditional / completed.length
    }
  }

  private identifyCommonIssues(): ReviewIssuePattern[] {
    const issueMap = new Map<string, ReviewIssueAccumulator>()
    
    this.humanReviewData.forEach(review => {
      review.reviewData.issues.forEach(issue => {
        const key = `${issue.type}:${issue.severity}`
        if (!issueMap.has(key)) {
          issueMap.set(key, {
            issueType: issue.type,
            severity: issue.severity,
            count: 0,
            analysisTypes: new Set(),
            descriptions: new Set()
          })
        }
        
        const accumulator = issueMap.get(key)!
        accumulator.count++
        accumulator.analysisTypes.add(review.analysisType)
        accumulator.descriptions.add(issue.description)
      })
    })

    return Array.from(issueMap.values()).map(acc => ({
      issueType: acc.issueType,
      frequency: acc.count,
      severity: acc.severity,
      analysisTypes: Array.from(acc.analysisTypes),
      commonCauses: Array.from(acc.descriptions).slice(0, 5), // Top 5 descriptions
      suggestedFixes: this.generateIssueFixes(acc.issueType, acc.severity)
    })).sort((a, b) => b.frequency - a.frequency)
  }

  private analyzeFeedbackPatterns(): FeedbackPattern[] {
    const feedbackMap = new Map<string, FeedbackAccumulator>()
    
    this.humanReviewData.forEach(review => {
      review.reviewData.feedback.forEach(feedback => {
        const key = feedback.category
        if (!feedbackMap.has(key)) {
          feedbackMap.set(key, {
            category: feedback.category,
            count: 0,
            themes: new Map(),
            impactLevels: { low: 0, medium: 0, high: 0 },
            actionableCount: 0
          })
        }
        
        const accumulator = feedbackMap.get(key)!
        accumulator.count++
        accumulator.impactLevels[feedback.impact]++
        if (feedback.actionable) accumulator.actionableCount++
        
        // Simple theme extraction (in practice, would use NLP)
        const words = feedback.text.toLowerCase().split(/\s+/)
        words.forEach(word => {
          if (word.length > 4) {
            accumulator.themes.set(word, (accumulator.themes.get(word) || 0) + 1)
          }
        })
      })
    })

    return Array.from(feedbackMap.values()).map(acc => ({
      category: acc.category,
      frequency: acc.count,
      commonThemes: Array.from(acc.themes.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([theme]) => theme),
      impact: this.determineOverallImpact(acc.impactLevels),
      actionableRate: acc.actionableCount / acc.count
    }))
  }

  private analyzeReviewerPerformance(): ReviewerPerformanceInsight[] {
    const reviewerMap = new Map<string, ReviewerAccumulator>()
    
    this.humanReviewData
      .filter(review => review.assignedTo && review.status === 'completed')
      .forEach(review => {
        const reviewerId = review.assignedTo!
        if (!reviewerMap.has(reviewerId)) {
          reviewerMap.set(reviewerId, {
            reviewerId,
            reviews: [],
            specializations: new Map()
          })
        }
        
        const accumulator = reviewerMap.get(reviewerId)!
        accumulator.reviews.push(review)
        accumulator.specializations.set(
          review.analysisType, 
          (accumulator.specializations.get(review.analysisType) || 0) + 1
        )
      })

    return Array.from(reviewerMap.values()).map(acc => 
      this.calculateReviewerInsight(acc)
    )
  }

  private calculateQualityImprovement(): HumanReviewInsights['qualityImprovement'] {
    // This would require tracking quality before and after review implementation
    // For now, return placeholder data
    return {
      beforeReview: this.calculateQualityMetricSummary([0.75, 0.72, 0.78, 0.71, 0.74]),
      afterReview: this.calculateQualityMetricSummary([0.85, 0.87, 0.83, 0.86, 0.84]),
      improvementRate: 0.12 // 12% improvement
    }
  }

  private analyzeTriggerEffectiveness(): TriggerAnalysis[] {
    const triggerMap = new Map<string, TriggerAccumulator>()
    
    this.humanReviewData.forEach(review => {
      review.triggeredBy.forEach(trigger => {
        if (!triggerMap.has(trigger.type)) {
          triggerMap.set(trigger.type, {
            triggerType: trigger.type,
            totalTriggers: 0,
            correctTriggers: 0, // Triggers that led to actual issues
            totalCost: 0,
            totalResolutionTime: 0
          })
        }
        
        const accumulator = triggerMap.get(trigger.type)!
        accumulator.totalTriggers++
        
        // Consider trigger correct if review found issues or was rejected
        if (review.reviewData.issues.length > 0 || review.reviewData.approvalStatus === 'rejected') {
          accumulator.correctTriggers++
        }
        
        if (review.completedAt && review.createdAt) {
          accumulator.totalResolutionTime += review.completedAt.getTime() - review.createdAt.getTime()
        }
      })
    })

    return Array.from(triggerMap.values()).map(acc => ({
      triggerType: acc.triggerType,
      frequency: acc.totalTriggers,
      accuracy: acc.totalTriggers > 0 ? acc.correctTriggers / acc.totalTriggers : 0,
      falsePositiveRate: acc.totalTriggers > 0 ? 
        (acc.totalTriggers - acc.correctTriggers) / acc.totalTriggers : 0,
      averageResolutionTime: acc.totalTriggers > 0 ? 
        acc.totalResolutionTime / acc.totalTriggers / 60000 : 0, // Convert to minutes
      costImpact: acc.totalCost / acc.totalTriggers || 0
    }))
  }

  private generateQualityPrediction(analysisType: AnalysisType): QualityPrediction {
    const relevantHistory = this.qualityHistory
      .filter(entry => entry.analysisType === analysisType)
      .slice(-100) // Last 100 analyses

    if (relevantHistory.length < 10) {
      return this.createDefaultPrediction(analysisType)
    }

    const qualityScores = relevantHistory.map(e => e.qualityMetrics.overallScore)
    const predictedQuality = this.calculateQualityMetricSummary(qualityScores)
    
    // Simple prediction based on recent trends
    const recentTrend = this.calculateTrendDirection(
      this.aggregateQualityData(relevantHistory, 'daily')
    )
    
    // Adjust prediction based on trend
    if (recentTrend === 'improving') {
      predictedQuality.average = Math.min(1.0, predictedQuality.average * 1.05)
    } else if (recentTrend === 'declining') {
      predictedQuality.average = Math.max(0.0, predictedQuality.average * 0.95)
    }

    const riskFactors = this.identifyPredictionRiskFactors(analysisType, relevantHistory)
    const recommendations = this.generatePredictionRecommendations(analysisType, riskFactors)
    const optimizedSettings = this.getOptimizedSettings(analysisType, relevantHistory)

    return {
      analysisType,
      predictedQuality,
      confidenceLevel: Math.min(1.0, relevantHistory.length / 50), // More data = higher confidence
      riskFactors,
      recommendations,
      optimizedSettings
    }
  }

  private generateQualityOverview(): QualityOverview {
    const now = new Date()
    const currentPeriodStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) // Last 7 days
    const previousPeriodStart = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000) // Previous 7 days

    const currentPeriodData = this.qualityHistory.filter(entry => 
      entry.timestamp >= currentPeriodStart
    )
    const previousPeriodData = this.qualityHistory.filter(entry => 
      entry.timestamp >= previousPeriodStart && entry.timestamp < currentPeriodStart
    )

    const currentMetrics = this.calculatePeriodMetrics(currentPeriodData)
    const previousMetrics = this.calculatePeriodMetrics(previousPeriodData)

    return {
      currentPeriod: currentMetrics,
      previousPeriod: previousMetrics,
      changes: {
        analysisVolume: this.calculatePercentageChange(
          previousMetrics.totalAnalyses, 
          currentMetrics.totalAnalyses
        ),
        qualityChange: this.calculatePercentageChange(
          previousMetrics.averageQuality, 
          currentMetrics.averageQuality
        ),
        reviewRateChange: this.calculatePercentageChange(
          previousMetrics.humanReviewRate, 
          currentMetrics.humanReviewRate
        ),
        slaChange: this.calculatePercentageChange(
          previousMetrics.slaCompliance, 
          currentMetrics.slaCompliance
        ),
        costChange: this.calculatePercentageChange(
          previousMetrics.costPerAnalysis, 
          currentMetrics.costPerAnalysis
        )
      }
    }
  }

  private getActiveAlerts(): QualityAlert[] {
    return this.alerts.filter(alert => !alert.resolvedAt)
      .sort((a, b) => {
        const severityOrder = { critical: 4, high: 3, medium: 2, low: 1 }
        return severityOrder[b.severity] - severityOrder[a.severity]
      })
  }

  private generateRecommendations(): QualityRecommendation[] {
    const recommendations: QualityRecommendation[] = []
    
    // Analyze recent data for recommendations
    const recentData = this.qualityHistory.slice(-100)
    const avgQuality = this.calculateAverage(recentData.map(e => e.qualityMetrics.overallScore))
    const reviewRate = recentData.filter(e => e.humanReviewTriggered).length / recentData.length
    const avgCost = this.calculateAverage(recentData.map(e => e.cost))

    if (avgQuality < 0.8) {
      recommendations.push({
        id: `rec_${Date.now()}_quality`,
        type: 'quality_enhancement',
        priority: 'high',
        title: 'Improve Overall Analysis Quality',
        description: 'Recent analyses show declining quality scores. Consider prompt optimization or model upgrades.',
        expectedImpact: {
          qualityImprovement: 0.15
        },
        implementation: {
          difficulty: 'medium',
          estimatedTime: '2-3 weeks',
          resources: ['AI team', 'Prompt engineering']
        },
        kpis: ['Average quality score', 'Human review rate']
      })
    }

    if (reviewRate > 0.25) {
      recommendations.push({
        id: `rec_${Date.now()}_review`,
        type: 'process_improvement',
        priority: 'medium',
        title: 'Reduce Human Review Requirements',
        description: 'High human review rate is impacting efficiency. Implement better quality thresholds.',
        expectedImpact: {
          reviewReduction: 0.30
        },
        implementation: {
          difficulty: 'easy',
          estimatedTime: '1 week',
          resources: ['Quality team']
        },
        kpis: ['Human review rate', 'Processing time']
      })
    }

    return recommendations
  }

  // =====================================================================
  // UTILITY METHODS
  // =====================================================================

  private calculateAverage(values: number[]): number {
    if (values.length === 0) return 0
    return values.reduce((sum, val) => sum + val, 0) / values.length
  }

  private calculateMedian(sortedValues: number[]): number {
    if (sortedValues.length === 0) return 0
    const mid = Math.floor(sortedValues.length / 2)
    return sortedValues.length % 2 === 0 
      ? (sortedValues[mid - 1] + sortedValues[mid]) / 2
      : sortedValues[mid]
  }

  private calculatePercentile(sortedValues: number[], percentile: number): number {
    if (sortedValues.length === 0) return 0
    const index = Math.ceil((percentile / 100) * sortedValues.length) - 1
    return sortedValues[Math.max(0, Math.min(index, sortedValues.length - 1))]
  }

  private calculateStandardDeviation(values: number[], mean: number): number {
    if (values.length === 0) return 0
    const squaredDiffs = values.map(value => Math.pow(value - mean, 2))
    const avgSquaredDiff = this.calculateAverage(squaredDiffs)
    return Math.sqrt(avgSquaredDiff)
  }

  private calculatePercentageChange(oldValue: number, newValue: number): number {
    if (oldValue === 0) return newValue > 0 ? 100 : 0
    return ((newValue - oldValue) / oldValue) * 100
  }

  private updateModelPerformanceData(entry: QualityHistoryEntry): void {
    const key = `${entry.provider}:${entry.model}`
    
    if (!this.modelPerformanceData.has(key)) {
      this.modelPerformanceData.set(key, {
        provider: entry.provider,
        model: entry.model,
        entries: []
      })
    }
    
    this.modelPerformanceData.get(key)!.entries.push(entry)
  }

  private checkForAlerts(entry: QualityHistoryEntry): void {
    // Quality degradation alert
    if (entry.qualityMetrics.overallScore < 0.6) {
      this.createAlert({
        type: 'quality_degradation',
        severity: entry.qualityMetrics.overallScore < 0.4 ? 'critical' : 'high',
        title: 'Low Quality Analysis Detected',
        description: `Analysis quality score ${(entry.qualityMetrics.overallScore * 100).toFixed(1)}% is below acceptable threshold`,
        affectedAnalysisTypes: [entry.analysisType],
        impact: 'May require human review and regeneration',
        recommendedAction: 'Review analysis parameters and consider model adjustment'
      })
    }

    // Cost increase alert
    if (entry.cost > 1.0) { // Threshold for high cost
      this.createAlert({
        type: 'cost_increase',
        severity: 'medium',
        title: 'High Analysis Cost Detected',
        description: `Analysis cost $${entry.cost.toFixed(2)} is above normal range`,
        affectedAnalysisTypes: [entry.analysisType],
        impact: 'Increased operational costs',
        recommendedAction: 'Consider using more cost-effective model variants'
      })
    }
  }

  private createAlert(alertData: Omit<QualityAlert, 'id' | 'createdAt'>): void {
    const alert: QualityAlert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
      ...alertData
    }
    
    this.alerts.push(alert)
    
    // Emit alert event
    this.emit('alertCreated', alert)
    
    // Keep only recent alerts
    this.alerts = this.alerts.slice(-100)
  }

  private analyzeReviewPatterns(review: HumanReviewRequest): void {
    // Analyze patterns in review to update learning
    this.emit('reviewPatternAnalyzed', {
      analysisType: review.analysisType,
      triggers: review.triggeredBy,
      outcome: review.reviewData.approvalStatus,
      issues: review.reviewData.issues
    })
  }

  private pruneHistory(): void {
    // Keep only last 10,000 entries
    if (this.qualityHistory.length > 10000) {
      this.qualityHistory = this.qualityHistory.slice(-10000)
    }
  }

  private generateEntryId(): string {
    return `entry_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  // Helper methods for complex calculations would continue here...
  // For brevity, I'll include placeholders for the remaining methods

  private createDefaultPrediction(analysisType: AnalysisType): QualityPrediction {
    return {
      analysisType,
      predictedQuality: this.calculateQualityMetricSummary([0.75]),
      confidenceLevel: 0.5,
      riskFactors: [],
      recommendations: [`Insufficient historical data for ${analysisType} predictions`],
      optimizedSettings: {
        provider: 'openai',
        model: 'gpt-4o',
        temperature: 0.7,
        maxTokens: 4000
      }
    }
  }

  private identifyPredictionRiskFactors(analysisType: AnalysisType, history: QualityHistoryEntry[]): PredictionRiskFactor[] {
    // Implementation for risk factor identification
    return []
  }

  private generatePredictionRecommendations(analysisType: AnalysisType, riskFactors: PredictionRiskFactor[]): string[] {
    // Implementation for prediction recommendations
    return []
  }

  private getOptimizedSettings(analysisType: AnalysisType, history: QualityHistoryEntry[]): QualityPrediction['optimizedSettings'] {
    // Implementation for optimized settings
    return {
      provider: 'openai',
      model: 'gpt-4o',
      temperature: 0.7,
      maxTokens: 4000
    }
  }

  private calculatePeriodMetrics(data: QualityHistoryEntry[]): QualityOverview['currentPeriod'] {
    if (data.length === 0) {
      return {
        totalAnalyses: 0,
        averageQuality: 0,
        humanReviewRate: 0,
        slaCompliance: 0,
        costPerAnalysis: 0
      }
    }

    return {
      totalAnalyses: data.length,
      averageQuality: this.calculateAverage(data.map(e => e.qualityMetrics.overallScore)),
      humanReviewRate: data.filter(e => e.humanReviewTriggered).length / data.length,
      slaCompliance: 0.95, // Placeholder
      costPerAnalysis: this.calculateAverage(data.map(e => e.cost))
    }
  }

  private generateIssueFixes(issueType: string, severity: string): string[] {
    // Implementation for issue fix suggestions
    return [`Address ${issueType} issues with ${severity} priority`]
  }

  private determineOverallImpact(impactLevels: any): 'low' | 'medium' | 'high' {
    if (impactLevels.high > impactLevels.medium + impactLevels.low) return 'high'
    if (impactLevels.medium > impactLevels.low) return 'medium'
    return 'low'
  }

  private calculateReviewerInsight(acc: ReviewerAccumulator): ReviewerPerformanceInsight {
    const reviews = acc.reviews
    const reviewTimes = reviews
      .filter(r => r.completedAt && r.assignedAt)
      .map(r => r.completedAt!.getTime() - r.assignedAt!.getTime())

    return {
      reviewerId: acc.reviewerId,
      reviewCount: reviews.length,
      averageReviewTime: reviewTimes.length > 0 ? this.calculateAverage(reviewTimes) / 60000 : 0,
      accuracyScore: 0.9, // Placeholder
      thoroughnessScore: 0.85, // Placeholder
      consistencyScore: 0.88, // Placeholder
      specializations: Array.from(acc.specializations.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([type]) => type),
      workloadEfficiency: 0.92 // Placeholder
    }
  }

  private initializeAnalytics(): void {
    // Initialize analytics configuration and baseline data
    this.emit('analyticsInitialized', {
      trendAnalysisWindow: this.analyticsConfig.trendAnalysisWindow,
      alertThresholds: this.analyticsConfig.alertThresholds
    })
  }

  // =====================================================================
  // PUBLIC API METHODS
  // =====================================================================

  /**
   * Get analytics configuration
   */
  getAnalyticsConfig() {
    return { ...this.analyticsConfig }
  }

  /**
   * Update analytics configuration
   */
  updateAnalyticsConfig(newConfig: Partial<typeof this.analyticsConfig>): void {
    this.analyticsConfig = { ...this.analyticsConfig, ...newConfig }
  }

  /**
   * Get summary statistics
   */
  getSummaryStatistics() {
    return {
      totalAnalyses: this.qualityHistory.length,
      averageQuality: this.calculateAverage(this.qualityHistory.map(e => e.qualityMetrics.overallScore)),
      totalReviews: this.humanReviewData.length,
      activeAlerts: this.alerts.filter(a => !a.resolvedAt).length,
      dataRetentionDays: 30 // Configurable
    }
  }

  /**
   * Clear analytics data
   */
  clearAnalyticsData(): void {
    this.qualityHistory = []
    this.modelPerformanceData.clear()
    this.humanReviewData = []
    this.alerts = []
    this.recommendations = []
  }
}

// Supporting interfaces for internal calculations
interface QualityHistoryEntry {
  id: string
  timestamp: Date
  analysisType: AnalysisType
  result: AIAnalysisResult
  qualityMetrics: AdvancedQualityMetrics
  crossModelResult?: CrossModelResult
  processingTime: number
  cost: number
  provider: AIProvider
  model: string
  humanReviewTriggered: boolean
}

interface ModelPerformanceData {
  provider: AIProvider
  model: string
  entries: QualityHistoryEntry[]
}

interface ReviewIssueAccumulator {
  issueType: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  count: number
  analysisTypes: Set<AnalysisType>
  descriptions: Set<string>
}

interface FeedbackAccumulator {
  category: 'positive' | 'negative' | 'suggestion'
  count: number
  themes: Map<string, number>
  impactLevels: { low: number; medium: number; high: number }
  actionableCount: number
}

interface ReviewerAccumulator {
  reviewerId: string
  reviews: HumanReviewRequest[]
  specializations: Map<AnalysisType, number>
}

interface TriggerAccumulator {
  triggerType: string
  totalTriggers: number
  correctTriggers: number
  totalCost: number
  totalResolutionTime: number
}

// Export singleton instance
export const qualityAnalytics = new QualityAnalytics()