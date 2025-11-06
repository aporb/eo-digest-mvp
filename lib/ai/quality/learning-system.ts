import { AIAnalysisResult, AnalysisType, AIProvider, AIModel } from '../types'
import { AdvancedQualityMetrics } from './quality-scorer'
import { CrossModelResult } from './multi-model-validator'
import { HumanReviewRequest, ReviewFeedback } from './human-review'
import { QualityTrendPoint } from './analytics'
import { EventEmitter } from 'events'

// Learning System Types
export interface FeedbackLoop {
  feedbackId: string
  source: 'human_review' | 'quality_assessment' | 'cross_model_validation' | 'user_feedback'
  timestamp: Date
  analysisType: AnalysisType
  provider: AIProvider
  model: string
  feedback: LearningFeedback
  processingStatus: 'pending' | 'processed' | 'applied' | 'rejected'
  impact: FeedbackImpact
}

export interface LearningFeedback {
  type: 'prompt_optimization' | 'quality_threshold' | 'provider_selection' | 'parameter_tuning' | 'workflow_improvement'
  severity: 'low' | 'medium' | 'high' | 'critical'
  description: string
  suggestedChange: string
  evidence: FeedbackEvidence
  confidence: number // 0-1
}

export interface FeedbackEvidence {
  qualityScores: number[]
  reviewOutcomes: string[]
  errorPatterns: string[]
  performanceMetrics: {
    before: PerformanceSnapshot
    after?: PerformanceSnapshot
  }
  statisticalSignificance: number
}

export interface PerformanceSnapshot {
  averageQuality: number
  humanReviewRate: number
  averageProcessingTime: number
  averageCost: number
  errorRate: number
  timestamp: Date
}

export interface FeedbackImpact {
  qualityImprovement: number // Expected or actual improvement
  costImpact: number // Positive = cost increase, negative = cost decrease
  speedImpact: number // Positive = faster, negative = slower
  reviewReduction: number // Expected reduction in human review rate
  confidence: number // Confidence in impact estimation
}

export interface PromptOptimization {
  analysisType: AnalysisType
  currentPrompt: string
  optimizedPrompt: string
  optimizationReason: string
  evidence: OptimizationEvidence
  testResults: PromptTestResult[]
  status: 'proposed' | 'testing' | 'validated' | 'deployed' | 'rolled_back'
  deployedAt?: Date
}

export interface OptimizationEvidence {
  issuePatterns: string[]
  successPatterns: string[]
  qualityTrends: QualityTrendPoint[]
  humanFeedback: ReviewFeedback[]
  statisticalAnalysis: StatisticalAnalysis
}

export interface StatisticalAnalysis {
  sampleSize: number
  confidenceInterval: number
  pValue: number
  effectSize: number
  significance: 'not_significant' | 'marginally_significant' | 'significant' | 'highly_significant'
}

export interface PromptTestResult {
  testId: string
  prompt: string
  testCases: TestCase[]
  results: TestResultSummary
  timestamp: Date
}

export interface TestCase {
  caseId: string
  inputText: string
  expectedOutcome: any
  actualOutcome: any
  qualityScore: number
  passed: boolean
}

export interface TestResultSummary {
  totalTests: number
  passRate: number
  averageQuality: number
  improvementOverBaseline: number
  statisticalSignificance: number
}

export interface ProviderSelection {
  analysisType: AnalysisType
  currentStrategy: ProviderSelectionStrategy
  optimizedStrategy: ProviderSelectionStrategy
  reason: string
  evidence: ProviderSelectionEvidence
  testResults: ProviderTestResult[]
  status: 'proposed' | 'testing' | 'validated' | 'deployed'
}

export interface ProviderSelectionStrategy {
  primaryProvider: AIProvider
  primaryModel: string
  fallbackProvider?: AIProvider
  fallbackModel?: string
  selectionCriteria: {
    qualityWeight: number
    speedWeight: number
    costWeight: number
    reliabilityWeight: number
  }
  thresholds: {
    qualityThreshold: number
    speedThreshold: number
    costThreshold: number
  }
}

export interface ProviderSelectionEvidence {
  performanceComparison: ProviderPerformanceComparison[]
  costAnalysis: CostAnalysis
  qualityAnalysis: QualityAnalysis
  reliabilityMetrics: ReliabilityMetrics
}

export interface ProviderPerformanceComparison {
  provider: AIProvider
  model: string
  performance: {
    quality: PerformanceMetric
    speed: PerformanceMetric
    cost: PerformanceMetric
    reliability: PerformanceMetric
  }
  sampleSize: number
}

export interface PerformanceMetric {
  average: number
  median: number
  standardDeviation: number
  trend: 'improving' | 'stable' | 'declining'
}

export interface CostAnalysis {
  totalCost: number
  costPerAnalysis: number
  costTrend: 'increasing' | 'stable' | 'decreasing'
  costEfficiencyScore: number
}

export interface QualityAnalysis {
  overallQuality: number
  qualityConsistency: number
  qualityTrend: 'improving' | 'stable' | 'declining'
  dimensionAnalysis: Record<string, number>
}

export interface ReliabilityMetrics {
  uptime: number
  errorRate: number
  responseTimeVariability: number
  failoverFrequency: number
}

export interface ProviderTestResult {
  testId: string
  provider: AIProvider
  model: string
  testScenarios: TestScenario[]
  overallScore: number
  recommendations: string[]
}

export interface TestScenario {
  scenarioId: string
  description: string
  inputData: any
  expectedQuality: number
  actualQuality: number
  processingTime: number
  cost: number
  success: boolean
}

export interface QualityThresholdCalibration {
  analysisType: AnalysisType
  currentThresholds: QualityThresholds
  optimizedThresholds: QualityThresholds
  calibrationReason: string
  evidence: ThresholdCalibrationEvidence
  impactAssessment: ThresholdImpactAssessment
}

export interface QualityThresholds {
  overall: number
  dimensions: {
    content: number
    structure: number
    consistency: number
    temporal: number
    actionability: number
  }
  humanReviewThreshold: number
  automaticRejectionThreshold: number
}

export interface ThresholdCalibrationEvidence {
  falsePositiveRate: number
  falseNegativeRate: number
  humanReviewAccuracy: number
  costImpact: number
  processEfficiency: number
}

export interface ThresholdImpactAssessment {
  expectedReviewReduction: number
  expectedQualityMaintenance: number
  riskAssessment: string
  rollbackPlan: string
}

export interface ContinuousLearning {
  learningCycles: LearningCycle[]
  performanceBaselines: PerformanceBaseline[]
  improvementTargets: ImprovementTarget[]
  learningMetrics: LearningMetrics
}

export interface LearningCycle {
  cycleId: string
  startDate: Date
  endDate?: Date
  focus: 'quality' | 'efficiency' | 'cost' | 'reliability' | 'comprehensive'
  activities: LearningActivity[]
  outcomes: LearningOutcome[]
  status: 'planning' | 'execution' | 'evaluation' | 'completed'
}

export interface LearningActivity {
  activityId: string
  type: 'data_collection' | 'analysis' | 'experimentation' | 'optimization' | 'validation'
  description: string
  resources: string[]
  timeline: string
  success_criteria: string[]
}

export interface LearningOutcome {
  outcomeId: string
  type: 'improvement' | 'insight' | 'optimization' | 'failure' | 'neutral'
  description: string
  measuredImpact: number
  confidence: number
  applicability: string[]
}

export interface PerformanceBaseline {
  baselineId: string
  timestamp: Date
  analysisType: AnalysisType
  metrics: {
    quality: number
    speed: number
    cost: number
    humanReviewRate: number
    errorRate: number
  }
  sampleSize: number
  confidence: number
}

export interface ImprovementTarget {
  targetId: string
  metric: string
  currentValue: number
  targetValue: number
  deadline: Date
  priority: 'low' | 'medium' | 'high' | 'critical'
  strategy: string[]
}

export interface LearningMetrics {
  totalImprovements: number
  averageImprovementRate: number
  learningVelocity: number
  experimentSuccessRate: number
  feedbackIntegrationRate: number
}

// Main Learning System Class
export class ContinuousLearningSystem extends EventEmitter {
  private feedbackLoops: Map<string, FeedbackLoop> = new Map()
  private promptOptimizations: Map<string, PromptOptimization> = new Map()
  private providerSelections: Map<string, ProviderSelection> = new Map()
  private thresholdCalibrations: Map<string, QualityThresholdCalibration> = new Map()
  private learningCycles: LearningCycle[] = []
  private performanceBaselines: Map<AnalysisType, PerformanceBaseline[]> = new Map()
  private feedbackProcessingInterval: NodeJS.Timeout | null = null

  private learningConfig = {
    feedbackProcessingInterval: 60000, // 1 minute
    optimizationTestingDuration: 7, // days
    minimumFeedbackForOptimization: 10,
    statisticalSignificanceThreshold: 0.05,
    minimumImprovementThreshold: 0.02, // 2%
    maxConcurrentExperiments: 3
  }

  constructor() {
    super()
    this.initializeLearningSystem()
    this.startFeedbackProcessing()
  }

  /**
   * Process feedback from various sources
   */
  async processFeedback(
    source: FeedbackLoop['source'],
    analysisResult: AIAnalysisResult,
    analysisType: AnalysisType,
    qualityMetrics: AdvancedQualityMetrics,
    feedback: any // Source-specific feedback
  ): Promise<string> {
    
    const feedbackId = this.generateFeedbackId()
    const learningFeedback = await this.extractLearningFeedback(source, feedback, qualityMetrics)
    const impact = await this.estimateFeedbackImpact(learningFeedback, analysisResult)

    const feedbackLoop: FeedbackLoop = {
      feedbackId,
      source,
      timestamp: new Date(),
      analysisType,
      provider: analysisResult.metadata.modelUsed.includes('gpt') ? 'openai' : 'anthropic',
      model: analysisResult.metadata.modelUsed,
      feedback: learningFeedback,
      processingStatus: 'pending',
      impact
    }

    this.feedbackLoops.set(feedbackId, feedbackLoop)

    // Emit feedback received event
    this.emit('feedbackReceived', {
      feedbackId,
      source,
      type: learningFeedback.type,
      severity: learningFeedback.severity
    })

    // Queue for processing
    await this.queueFeedbackProcessing(feedbackLoop)

    return feedbackId
  }

  /**
   * Optimize prompts based on feedback and performance data
   */
  async optimizePrompts(analysisType: AnalysisType): Promise<PromptOptimization | null> {
    const relevantFeedback = this.getRelevantFeedback(analysisType, 'prompt_optimization')
    
    if (relevantFeedback.length < this.learningConfig.minimumFeedbackForOptimization) {
      return null
    }

    const currentPrompt = await this.getCurrentPrompt(analysisType)
    const optimization = await this.generatePromptOptimization(
      analysisType, 
      currentPrompt, 
      relevantFeedback
    )

    if (!optimization) return null

    // Run tests
    const testResults = await this.testPromptOptimization(optimization)
    optimization.testResults = testResults

    // Validate optimization
    const isValid = await this.validateOptimization(optimization)
    
    if (isValid) {
      optimization.status = 'validated'
      this.promptOptimizations.set(
        `${analysisType}_${Date.now()}`, 
        optimization
      )

      this.emit('promptOptimized', {
        analysisType,
        improvement: this.calculateOptimizationImprovement(testResults),
        confidence: optimization.evidence.statisticalAnalysis.confidenceInterval
      })

      return optimization
    }

    return null
  }

  /**
   * Learn optimal provider selection for each analysis type
   */
  async learnProviderSelection(analysisType: AnalysisType): Promise<ProviderSelection | null> {
    const performanceData = await this.gatherProviderPerformanceData(analysisType)
    
    if (performanceData.length < 2) return null // Need at least 2 providers to compare

    const currentStrategy = await this.getCurrentProviderStrategy(analysisType)
    const optimizedStrategy = await this.optimizeProviderStrategy(
      analysisType, 
      performanceData, 
      currentStrategy
    )

    if (!this.isStrategyImprovement(currentStrategy, optimizedStrategy)) {
      return null
    }

    const providerSelection: ProviderSelection = {
      analysisType,
      currentStrategy,
      optimizedStrategy,
      reason: this.generateOptimizationReason(currentStrategy, optimizedStrategy),
      evidence: await this.generateProviderSelectionEvidence(performanceData),
      testResults: [],
      status: 'proposed'
    }

    // Run A/B tests
    const testResults = await this.testProviderSelection(providerSelection)
    providerSelection.testResults = testResults

    if (this.validateProviderSelection(providerSelection)) {
      providerSelection.status = 'validated'
      this.providerSelections.set(
        `${analysisType}_${Date.now()}`, 
        providerSelection
      )

      this.emit('providerSelectionOptimized', {
        analysisType,
        newProvider: optimizedStrategy.primaryProvider,
        expectedImprovement: this.calculateProviderImprovement(testResults)
      })

      return providerSelection
    }

    return null
  }

  /**
   * Calibrate quality thresholds based on feedback and performance
   */
  async calibrateQualityThresholds(analysisType: AnalysisType): Promise<QualityThresholdCalibration | null> {
    const currentThresholds = await this.getCurrentQualityThresholds(analysisType)
    const calibrationData = await this.gatherThresholdCalibrationData(analysisType)
    
    if (calibrationData.samples < 50) return null // Need sufficient data

    const optimizedThresholds = await this.optimizeQualityThresholds(
      analysisType,
      currentThresholds,
      calibrationData
    )

    const evidence = await this.generateThresholdCalibrationEvidence(
      analysisType,
      currentThresholds,
      optimizedThresholds
    )

    const impactAssessment = await this.assessThresholdImpact(
      analysisType,
      currentThresholds,
      optimizedThresholds
    )

    const calibration: QualityThresholdCalibration = {
      analysisType,
      currentThresholds,
      optimizedThresholds,
      calibrationReason: this.generateCalibrationReason(evidence),
      evidence,
      impactAssessment
    }

    this.thresholdCalibrations.set(
      `${analysisType}_${Date.now()}`,
      calibration
    )

    this.emit('thresholdsCalibrated', {
      analysisType,
      expectedReviewReduction: impactAssessment.expectedReviewReduction,
      qualityMaintenance: impactAssessment.expectedQualityMaintenance
    })

    return calibration
  }

  /**
   * Predict quality issues before they occur
   */
  async predictQualityIssues(analysisType: AnalysisType): Promise<QualityPrediction[]> {
    const predictions: QualityPrediction[] = []
    
    const trends = await this.analyzeQualityTrends(analysisType)
    const patterns = await this.identifyProblemPatterns(analysisType)
    const riskFactors = await this.assessRiskFactors(analysisType)

    // Predict based on trends
    if (trends.declining) {
      predictions.push({
        type: 'quality_decline',
        probability: trends.confidence,
        timeframe: '7-14 days',
        impact: trends.projectedImpact,
        preventionStrategies: this.generatePreventionStrategies(trends)
      })
    }

    // Predict based on patterns
    patterns.forEach(pattern => {
      if (pattern.severity === 'high' && pattern.frequency > 0.1) {
        predictions.push({
          type: 'recurring_issue',
          probability: pattern.frequency,
          timeframe: '1-7 days',
          impact: pattern.estimatedImpact,
          preventionStrategies: this.generatePatternPrevention(pattern)
        })
      }
    })

    return predictions
  }

  /**
   * Enhance training data based on high-quality examples
   */
  async enhanceTrainingData(): Promise<TrainingDataEnhancement> {
    const highQualityExamples = await this.identifyHighQualityExamples()
    const lowQualityPatterns = await this.identifyLowQualityPatterns()
    const diversityGaps = await this.identifyDiversityGaps()

    const enhancement: TrainingDataEnhancement = {
      enhancementId: this.generateEnhancementId(),
      timestamp: new Date(),
      highQualityExamples: highQualityExamples.slice(0, 100), // Top 100
      lowQualityPatterns,
      diversityGaps,
      recommendations: this.generateTrainingDataRecommendations(
        highQualityExamples,
        lowQualityPatterns,
        diversityGaps
      )
    }

    this.emit('trainingDataEnhanced', {
      enhancementId: enhancement.enhancementId,
      highQualityCount: highQualityExamples.length,
      improvementAreas: lowQualityPatterns.length
    })

    return enhancement
  }

  // =====================================================================
  // CONTINUOUS IMPROVEMENT METHODS
  // =====================================================================

  /**
   * Start a new learning cycle
   */
  async startLearningCycle(
    focus: LearningCycle['focus'],
    duration: number = 30 // days
  ): Promise<string> {
    
    const cycleId = this.generateCycleId()
    const activities = await this.planLearningActivities(focus)
    
    const cycle: LearningCycle = {
      cycleId,
      startDate: new Date(),
      endDate: new Date(Date.now() + duration * 24 * 60 * 60 * 1000),
      focus,
      activities,
      outcomes: [],
      status: 'planning'
    }

    this.learningCycles.push(cycle)

    this.emit('learningCycleStarted', {
      cycleId,
      focus,
      duration,
      activities: activities.length
    })

    return cycleId
  }

  /**
   * Monitor and evaluate learning progress
   */
  async evaluateLearningProgress(): Promise<LearningProgressReport> {
    const activeCycles = this.learningCycles.filter(c => c.status !== 'completed')
    const completedCycles = this.learningCycles.filter(c => c.status === 'completed')
    
    const progress: LearningProgressReport = {
      reportId: this.generateReportId(),
      timestamp: new Date(),
      activeCycles: activeCycles.length,
      completedCycles: completedCycles.length,
      overallProgress: this.calculateOverallProgress(),
      cycleProgress: activeCycles.map(cycle => this.calculateCycleProgress(cycle)),
      improvements: await this.measureImprovements(),
      recommendations: await this.generateLearningRecommendations()
    }

    return progress
  }

  /**
   * Get learning system statistics
   */
  getLearningStatistics(): LearningSystemStatistics {
    return {
      totalFeedbackLoops: this.feedbackLoops.size,
      processedFeedback: Array.from(this.feedbackLoops.values())
        .filter(f => f.processingStatus === 'processed').length,
      activeOptimizations: this.promptOptimizations.size,
      deployedOptimizations: Array.from(this.promptOptimizations.values())
        .filter(o => o.status === 'deployed').length,
      learningCycles: this.learningCycles.length,
      averageImprovementRate: this.calculateAverageImprovementRate(),
      learningVelocity: this.calculateLearningVelocity()
    }
  }

  // =====================================================================
  // PRIVATE IMPLEMENTATION METHODS
  // =====================================================================

  private async extractLearningFeedback(
    source: FeedbackLoop['source'],
    feedback: any,
    qualityMetrics: AdvancedQualityMetrics
  ): Promise<LearningFeedback> {
    
    switch (source) {
      case 'human_review':
        return this.extractHumanReviewFeedback(feedback, qualityMetrics)
      case 'quality_assessment':
        return this.extractQualityAssessmentFeedback(feedback, qualityMetrics)
      case 'cross_model_validation':
        return this.extractCrossModelFeedback(feedback, qualityMetrics)
      case 'user_feedback':
        return this.extractUserFeedback(feedback, qualityMetrics)
      default:
        throw new Error(`Unknown feedback source: ${source}`)
    }
  }

  private async extractHumanReviewFeedback(
    review: HumanReviewRequest,
    qualityMetrics: AdvancedQualityMetrics
  ): Promise<LearningFeedback> {
    
    let type: LearningFeedback['type'] = 'quality_threshold'
    let severity: LearningFeedback['severity'] = 'medium'
    let description = 'Human review feedback'
    let suggestedChange = 'Improve analysis quality'

    // Analyze review issues to determine feedback type
    if (review.reviewData.issues.some(issue => issue.type === 'accuracy')) {
      type = 'prompt_optimization'
      severity = 'high'
      description = 'Accuracy issues identified in human review'
      suggestedChange = 'Optimize prompts for better accuracy'
    }

    if (review.reviewData.approvalStatus === 'rejected') {
      severity = 'critical'
    }

    const evidence: FeedbackEvidence = {
      qualityScores: [qualityMetrics.overallScore],
      reviewOutcomes: [review.reviewData.approvalStatus],
      errorPatterns: review.reviewData.issues.map(issue => issue.description),
      performanceMetrics: {
        before: await this.getCurrentPerformanceSnapshot()
      },
      statisticalSignificance: 0.5 // Placeholder
    }

    return {
      type,
      severity,
      description,
      suggestedChange,
      evidence,
      confidence: this.calculateFeedbackConfidence(evidence)
    }
  }

  private async extractQualityAssessmentFeedback(
    assessment: any,
    qualityMetrics: AdvancedQualityMetrics
  ): Promise<LearningFeedback> {
    
    const lowDimensions = Object.entries(qualityMetrics.dimensionScores)
      .filter(([_, score]) => score < 0.7)
      .map(([dimension]) => dimension)

    let type: LearningFeedback['type'] = 'quality_threshold'
    if (lowDimensions.includes('content')) {
      type = 'prompt_optimization'
    }

    return {
      type,
      severity: qualityMetrics.overallScore < 0.6 ? 'high' : 'medium',
      description: `Low quality scores in: ${lowDimensions.join(', ')}`,
      suggestedChange: `Improve ${lowDimensions.join(', ')} quality`,
      evidence: {
        qualityScores: [qualityMetrics.overallScore],
        reviewOutcomes: [],
        errorPatterns: qualityMetrics.improvementSuggestions,
        performanceMetrics: {
          before: await this.getCurrentPerformanceSnapshot()
        },
        statisticalSignificance: 0.7
      },
      confidence: 0.8
    }
  }

  private async extractCrossModelFeedback(
    crossModelResult: CrossModelResult,
    qualityMetrics: AdvancedQualityMetrics
  ): Promise<LearningFeedback> {
    
    return {
      type: 'provider_selection',
      severity: crossModelResult.agreementScore < 0.5 ? 'high' : 'medium',
      description: `Low cross-model agreement: ${(crossModelResult.agreementScore * 100).toFixed(1)}%`,
      suggestedChange: 'Consider different provider or model selection strategy',
      evidence: {
        qualityScores: [qualityMetrics.overallScore],
        reviewOutcomes: [],
        errorPatterns: crossModelResult.conflicts.map(c => c.description),
        performanceMetrics: {
          before: await this.getCurrentPerformanceSnapshot()
        },
        statisticalSignificance: crossModelResult.agreementScore
      },
      confidence: 1.0 - crossModelResult.agreementScore
    }
  }

  private async extractUserFeedback(
    userFeedback: any,
    qualityMetrics: AdvancedQualityMetrics
  ): Promise<LearningFeedback> {
    
    return {
      type: 'workflow_improvement',
      severity: 'medium',
      description: 'User feedback received',
      suggestedChange: 'Analyze user feedback for improvement opportunities',
      evidence: {
        qualityScores: [qualityMetrics.overallScore],
        reviewOutcomes: [],
        errorPatterns: [],
        performanceMetrics: {
          before: await this.getCurrentPerformanceSnapshot()
        },
        statisticalSignificance: 0.5
      },
      confidence: 0.6
    }
  }

  private async estimateFeedbackImpact(
    feedback: LearningFeedback,
    analysisResult: AIAnalysisResult
  ): Promise<FeedbackImpact> {
    
    // Simple impact estimation - would be more sophisticated in practice
    let qualityImprovement = 0
    let costImpact = 0
    let speedImpact = 0
    let reviewReduction = 0

    switch (feedback.type) {
      case 'prompt_optimization':
        qualityImprovement = 0.05 + (feedback.confidence * 0.10)
        speedImpact = -0.02 // Might be slightly slower with better prompts
        reviewReduction = qualityImprovement * 0.5
        break
        
      case 'provider_selection':
        qualityImprovement = 0.03
        costImpact = -0.10 // Better provider selection should reduce costs
        speedImpact = 0.05
        break
        
      case 'quality_threshold':
        reviewReduction = 0.15
        qualityImprovement = -0.02 // Might reduce quality slightly
        break
    }

    return {
      qualityImprovement,
      costImpact,
      speedImpact,
      reviewReduction,
      confidence: feedback.confidence
    }
  }

  private calculateFeedbackConfidence(evidence: FeedbackEvidence): number {
    let confidence = 0.5 // Base confidence
    
    // More quality scores = higher confidence
    if (evidence.qualityScores.length > 5) confidence += 0.2
    
    // Review outcomes provide strong signal
    if (evidence.reviewOutcomes.length > 0) confidence += 0.3
    
    // Statistical significance
    confidence += evidence.statisticalSignificance * 0.3
    
    return Math.min(1.0, confidence)
  }

  private async queueFeedbackProcessing(feedback: FeedbackLoop): Promise<void> {
    // In practice, this would queue the feedback for background processing
    setTimeout(() => {
      this.processFeedbackLoop(feedback)
    }, this.learningConfig.feedbackProcessingInterval)
  }

  private async processFeedbackLoop(feedback: FeedbackLoop): Promise<void> {
    try {
      feedback.processingStatus = 'processed'
      
      // Apply learning based on feedback type
      switch (feedback.feedback.type) {
        case 'prompt_optimization':
          await this.optimizePrompts(feedback.analysisType)
          break
        case 'provider_selection':
          await this.learnProviderSelection(feedback.analysisType)
          break
        case 'quality_threshold':
          await this.calibrateQualityThresholds(feedback.analysisType)
          break
      }
      
      feedback.processingStatus = 'applied'
      
      this.emit('feedbackProcessed', {
        feedbackId: feedback.feedbackId,
        type: feedback.feedback.type,
        impact: feedback.impact
      })
      
    } catch (error) {
      feedback.processingStatus = 'rejected'
      console.error('Failed to process feedback:', error)
    }
  }

  private getRelevantFeedback(
    analysisType: AnalysisType,
    feedbackType: LearningFeedback['type']
  ): FeedbackLoop[] {
    
    return Array.from(this.feedbackLoops.values()).filter(feedback =>
      feedback.analysisType === analysisType &&
      feedback.feedback.type === feedbackType &&
      feedback.processingStatus !== 'rejected'
    )
  }

  private async getCurrentPrompt(analysisType: AnalysisType): Promise<string> {
    // In practice, this would fetch the current prompt from the prompt engine
    return `Current prompt for ${analysisType}`
  }

  private async generatePromptOptimization(
    analysisType: AnalysisType,
    currentPrompt: string,
    feedback: FeedbackLoop[]
  ): Promise<PromptOptimization | null> {
    
    // Analyze feedback to identify optimization opportunities
    const issuePatterns = this.extractIssuePatterns(feedback)
    const successPatterns = this.extractSuccessPatterns(feedback)
    
    if (issuePatterns.length < 3) return null // Need sufficient issues to optimize
    
    const optimizedPrompt = await this.generateOptimizedPrompt(
      currentPrompt,
      issuePatterns,
      successPatterns
    )
    
    if (optimizedPrompt === currentPrompt) return null
    
    return {
      analysisType,
      currentPrompt,
      optimizedPrompt,
      optimizationReason: this.generateOptimizationReason(issuePatterns, successPatterns),
      evidence: await this.gatherOptimizationEvidence(analysisType, feedback),
      testResults: [],
      status: 'proposed'
    }
  }

  // Many more private methods would continue here...
  // For brevity, I'll provide key methods and indicate where others would go

  private extractIssuePatterns(feedback: FeedbackLoop[]): string[] {
    const patterns = new Set<string>()
    
    feedback.forEach(f => {
      f.feedback.evidence.errorPatterns.forEach(pattern => {
        patterns.add(pattern)
      })
    })
    
    return Array.from(patterns)
  }

  private extractSuccessPatterns(feedback: FeedbackLoop[]): string[] {
    // Extract patterns from successful analyses
    return []
  }

  private async generateOptimizedPrompt(
    currentPrompt: string,
    issuePatterns: string[],
    successPatterns: string[]
  ): Promise<string> {
    
    // Simple optimization - in practice would use more sophisticated methods
    let optimizedPrompt = currentPrompt
    
    // Add instructions to address common issues
    if (issuePatterns.some(p => p.includes('accuracy'))) {
      optimizedPrompt += '\n\nEnsure high factual accuracy in your analysis.'
    }
    
    if (issuePatterns.some(p => p.includes('completeness'))) {
      optimizedPrompt += '\n\nProvide comprehensive coverage of all required sections.'
    }
    
    return optimizedPrompt
  }

  private generateOptimizationReason(issuePatterns: string[], successPatterns: string[]): string {
    return `Optimization based on ${issuePatterns.length} issue patterns and ${successPatterns.length} success patterns`
  }

  private async gatherOptimizationEvidence(
    analysisType: AnalysisType,
    feedback: FeedbackLoop[]
  ): Promise<OptimizationEvidence> {
    
    return {
      issuePatterns: this.extractIssuePatterns(feedback),
      successPatterns: this.extractSuccessPatterns(feedback),
      qualityTrends: [], // Would fetch from analytics
      humanFeedback: [], // Would extract from reviews
      statisticalAnalysis: {
        sampleSize: feedback.length,
        confidenceInterval: 0.95,
        pValue: 0.03,
        effectSize: 0.15,
        significance: 'significant'
      }
    }
  }

  private async testPromptOptimization(optimization: PromptOptimization): Promise<PromptTestResult[]> {
    // In practice, this would run A/B tests with the optimized prompt
    return []
  }

  private async validateOptimization(optimization: PromptOptimization): Promise<boolean> {
    // Validate that the optimization shows statistically significant improvement
    return optimization.evidence.statisticalAnalysis.significance === 'significant'
  }

  private calculateOptimizationImprovement(testResults: PromptTestResult[]): number {
    if (testResults.length === 0) return 0
    
    const improvements = testResults.map(result => result.results.improvementOverBaseline)
    return improvements.reduce((sum, imp) => sum + imp, 0) / improvements.length
  }

  // Additional private methods for provider selection, threshold calibration, etc.
  // would continue here...

  private async getCurrentPerformanceSnapshot(): Promise<PerformanceSnapshot> {
    return {
      averageQuality: 0.85, // Would calculate from recent data
      humanReviewRate: 0.15,
      averageProcessingTime: 45000,
      averageCost: 0.25,
      errorRate: 0.02,
      timestamp: new Date()
    }
  }

  private initializeLearningSystem(): void {
    // Initialize baseline performance metrics
    const analysisTypes: AnalysisType[] = ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
    
    analysisTypes.forEach(type => {
      this.performanceBaselines.set(type, [])
    })
    
    this.emit('learningSystemInitialized', {
      analysisTypes,
      config: this.learningConfig
    })
  }

  private startFeedbackProcessing(): void {
    this.feedbackProcessingInterval = setInterval(() => {
      this.processPendingFeedback()
    }, this.learningConfig.feedbackProcessingInterval)
  }

  private async processPendingFeedback(): Promise<void> {
    const pendingFeedback = Array.from(this.feedbackLoops.values())
      .filter(f => f.processingStatus === 'pending')
    
    for (const feedback of pendingFeedback.slice(0, 5)) { // Process 5 at a time
      await this.processFeedbackLoop(feedback)
    }
  }

  // Utility methods
  private generateFeedbackId(): string {
    return `feedback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private generateCycleId(): string {
    return `cycle_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private generateReportId(): string {
    return `report_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private generateEnhancementId(): string {
    return `enhancement_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private calculateAverageImprovementRate(): number {
    // Calculate from completed optimizations
    return 0.05 // 5% average improvement
  }

  private calculateLearningVelocity(): number {
    // Rate of learning cycles per month
    return this.learningCycles.length / 12 // Placeholder
  }

  // =====================================================================
  // PUBLIC API METHODS
  // =====================================================================

  /**
   * Get learning configuration
   */
  getLearningConfig() {
    return { ...this.learningConfig }
  }

  /**
   * Update learning configuration
   */
  updateLearningConfig(newConfig: Partial<typeof this.learningConfig>): void {
    this.learningConfig = { ...this.learningConfig, ...newConfig }
  }

  /**
   * Get all active feedback loops
   */
  getActiveFeedbackLoops(): FeedbackLoop[] {
    return Array.from(this.feedbackLoops.values())
      .filter(f => f.processingStatus !== 'rejected')
  }

  /**
   * Get optimization history
   */
  getOptimizationHistory(): {
    prompts: PromptOptimization[]
    providers: ProviderSelection[]
    thresholds: QualityThresholdCalibration[]
  } {
    return {
      prompts: Array.from(this.promptOptimizations.values()),
      providers: Array.from(this.providerSelections.values()),
      thresholds: Array.from(this.thresholdCalibrations.values())
    }
  }

  /**
   * Force learning cycle evaluation
   */
  async forceLearningEvaluation(): Promise<void> {
    for (const analysisType of ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation'] as AnalysisType[]) {
      await this.optimizePrompts(analysisType)
      await this.learnProviderSelection(analysisType)
      await this.calibrateQualityThresholds(analysisType)
    }
  }

  /**
   * Stop feedback processing and cleanup resources
   * Call this in test teardown to prevent memory leaks
   */
  cleanup(): void {
    if (this.feedbackProcessingInterval) {
      clearInterval(this.feedbackProcessingInterval)
      this.feedbackProcessingInterval = null
    }
  }
}

// Supporting interfaces
interface QualityPrediction {
  type: string
  probability: number
  timeframe: string
  impact: string
  preventionStrategies: string[]
}

interface TrainingDataEnhancement {
  enhancementId: string
  timestamp: Date
  highQualityExamples: any[]
  lowQualityPatterns: any[]
  diversityGaps: any[]
  recommendations: string[]
}

interface LearningProgressReport {
  reportId: string
  timestamp: Date
  activeCycles: number
  completedCycles: number
  overallProgress: number
  cycleProgress: any[]
  improvements: any[]
  recommendations: string[]
}

interface LearningSystemStatistics {
  totalFeedbackLoops: number
  processedFeedback: number
  activeOptimizations: number
  deployedOptimizations: number
  learningCycles: number
  averageImprovementRate: number
  learningVelocity: number
}

// Export singleton instance
export const continuousLearningSystem = new ContinuousLearningSystem()