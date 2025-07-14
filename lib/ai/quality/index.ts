// Quality Assurance System - Main Export File
// Comprehensive quality system with multi-model validation, advanced scoring, and human review

export * from './multi-model-validator'
export * from './quality-scorer'
export * from './human-review'
export * from './analytics'
export * from './learning-system'

// Import singleton instances
import { multiModelValidator } from './multi-model-validator'
import { qualityScorer } from './quality-scorer'
import { humanReviewSystem } from './human-review'
import { qualityAnalytics } from './analytics'
import { continuousLearningSystem } from './learning-system'

// Import types for integration
import { AIAnalysisResult, AnalysisType } from '../types'
import type { 
  ValidationResult, 
  QualityAssessment, 
  HumanReviewRequest, 
  QualityDashboardData 
} from './types'

// Integrated Quality Assessment Result
export interface IntegratedQualityResult {
  analysisResult: AIAnalysisResult
  analysisType: AnalysisType
  
  // Multi-model validation
  validation: ValidationResult | null
  
  // Quality assessment
  qualityAssessment: QualityAssessment
  
  // Human review
  humanReview: {
    required: boolean
    priority: 'urgent' | 'high' | 'normal' | 'low'
    triggers: string[]
    estimatedTime: number
    reviewRequest?: HumanReviewRequest
  }
  
  // Analytics tracking
  analytics: {
    recorded: boolean
    feedbackProcessed: boolean
  }
  
  // Learning integration
  learning: {
    feedbackSubmitted: boolean
    optimizationTriggered: boolean
  }
  
  // Final recommendation
  recommendation: QualityRecommendation
}

export interface QualityRecommendation {
  action: 'approve' | 'review' | 'regenerate' | 'escalate'
  confidence: number
  reasoning: string[]
  estimatedTime?: number
  expectedQuality?: number
}

// Main Quality Assurance Orchestrator
export class QualityAssuranceSystem {
  private static instance: QualityAssuranceSystem
  
  private constructor() {
    this.initializeIntegration()
  }
  
  public static getInstance(): QualityAssuranceSystem {
    if (!QualityAssuranceSystem.instance) {
      QualityAssuranceSystem.instance = new QualityAssuranceSystem()
    }
    return QualityAssuranceSystem.instance
  }

  /**
   * Main quality assessment method that orchestrates all quality components
   */
  async assessQuality(
    analysisResult: AIAnalysisResult,
    analysisType: AnalysisType,
    options: {
      enableMultiModelValidation?: boolean
      enableHumanReview?: boolean
      enableLearning?: boolean
      executiveOrderText?: string
      executiveOrderId?: string
      useSecondaryProvider?: string
    } = {}
  ): Promise<IntegratedQualityResult> {
    
    const {
      enableMultiModelValidation = true,
      enableHumanReview = true,
      enableLearning = true,
      executiveOrderText,
      executiveOrderId,
      useSecondaryProvider
    } = options

    // Step 1: Multi-model validation (if enabled)
    let validation: ValidationResult | null = null
    if (enableMultiModelValidation && useSecondaryProvider && executiveOrderText) {
      try {
        validation = await multiModelValidator.dualModelValidation(
          analysisResult,
          useSecondaryProvider,
          {
            text: executiveOrderText,
            analysisType,
            useCache: true
          }
        )
      } catch (error) {
        console.warn('Multi-model validation failed:', error)
      }
    }

    // Step 2: Advanced quality scoring
    const qualityAssessment = await qualityScorer.assessQuality(
      analysisResult,
      analysisType,
      validation?.crossModelResults,
      executiveOrderText
    )

    // Step 3: Human review assessment (if enabled)
    let humanReview = {
      required: false,
      priority: 'normal' as const,
      triggers: [] as string[],
      estimatedTime: 0,
      reviewRequest: undefined as HumanReviewRequest | undefined
    }

    if (enableHumanReview) {
      const reviewAssessment = await humanReviewSystem.evaluateReviewRequirement(
        analysisResult,
        analysisType,
        qualityAssessment.overall,
        validation?.crossModelResults,
        executiveOrderId,
        executiveOrderText
      )

      humanReview = {
        required: reviewAssessment.requiresReview,
        priority: reviewAssessment.priority,
        triggers: reviewAssessment.triggers.map(t => t.description),
        estimatedTime: reviewAssessment.estimatedReviewTime
      }

      // Create review request if needed
      if (reviewAssessment.requiresReview) {
        humanReview.reviewRequest = await humanReviewSystem.createReviewRequest(
          analysisResult,
          analysisType,
          qualityAssessment.overall,
          reviewAssessment.triggers,
          reviewAssessment.priority,
          executiveOrderId,
          validation?.crossModelResults
        )
      }
    }

    // Step 4: Analytics recording
    const analytics = {
      recorded: false,
      feedbackProcessed: false
    }

    try {
      qualityAnalytics.recordAnalysisCompletion(
        analysisResult,
        analysisType,
        qualityAssessment.overall,
        validation?.crossModelResults,
        analysisResult.metadata.processingTimeMs,
        analysisResult.metadata.tokenUsage.cost
      )
      analytics.recorded = true
    } catch (error) {
      console.warn('Analytics recording failed:', error)
    }

    // Step 5: Learning system integration (if enabled)
    const learning = {
      feedbackSubmitted: false,
      optimizationTriggered: false
    }

    if (enableLearning) {
      try {
        // Submit feedback to learning system
        if (humanReview.reviewRequest) {
          await continuousLearningSystem.processFeedback(
            'human_review',
            analysisResult,
            analysisType,
            qualityAssessment.overall,
            humanReview.reviewRequest
          )
          learning.feedbackSubmitted = true
        }

        // Submit quality assessment feedback
        await continuousLearningSystem.processFeedback(
          'quality_assessment',
          analysisResult,
          analysisType,
          qualityAssessment.overall,
          qualityAssessment
        )
        learning.feedbackSubmitted = true

        // Trigger optimization if quality is low
        if (qualityAssessment.overall.overallScore < 0.8) {
          await continuousLearningSystem.optimizePrompts(analysisType)
          learning.optimizationTriggered = true
        }

      } catch (error) {
        console.warn('Learning system integration failed:', error)
      }
    }

    // Step 6: Generate final recommendation
    const recommendation = this.generateQualityRecommendation(
      qualityAssessment,
      validation,
      humanReview
    )

    return {
      analysisResult,
      analysisType,
      validation,
      qualityAssessment,
      humanReview,
      analytics,
      learning,
      recommendation
    }
  }

  /**
   * Generate comprehensive quality dashboard
   */
  async generateQualityDashboard(): Promise<QualityDashboardData> {
    return await qualityAnalytics.generateDashboardData()
  }

  /**
   * Get quality system status
   */
  getSystemStatus() {
    return {
      multiModelValidator: {
        stats: multiModelValidator.getValidationStats(),
        cacheStats: multiModelValidator.getValidationCacheStats()
      },
      qualityScorer: {
        stats: qualityScorer.getQualityStatistics(),
        config: qualityScorer.getConfiguration()
      },
      humanReviewSystem: {
        queueStatus: humanReviewSystem.getReviewQueueStatus(),
        reviewerStats: humanReviewSystem.getReviewerStatistics(),
        systemStats: humanReviewSystem.getSystemStatistics()
      },
      qualityAnalytics: {
        summary: qualityAnalytics.getSummaryStatistics(),
        config: qualityAnalytics.getAnalyticsConfig()
      },
      learningSystem: {
        stats: continuousLearningSystem.getLearningStatistics(),
        config: continuousLearningSystem.getLearningConfig()
      }
    }
  }

  /**
   * Process human review completion and learn from it
   */
  async processReviewCompletion(
    reviewId: string,
    reviewData: {
      approvalStatus: 'approved' | 'rejected' | 'conditional'
      issues: any[]
      feedback: any[]
      recommendations: string[]
      reviewerComments: string
    }
  ): Promise<boolean> {
    
    // Submit review to human review system
    const reviewSuccess = await humanReviewSystem.submitReview(reviewId, reviewData)
    
    if (!reviewSuccess) return false

    // Record review in analytics
    const review = humanReviewSystem.getReviewQueueStatus() // Get review details
    if (review) {
      qualityAnalytics.recordHumanReview(review as any)
    }

    // Process feedback for learning
    if (reviewData.feedback.length > 0) {
      // This would be implemented to extract learning from review feedback
      console.log('Processing review feedback for learning:', reviewData.feedback)
    }

    return true
  }

  /**
   * Trigger quality optimization cycle
   */
  async triggerOptimizationCycle(
    focus: 'quality' | 'efficiency' | 'cost' | 'reliability' | 'comprehensive' = 'comprehensive'
  ): Promise<string> {
    
    return await continuousLearningSystem.startLearningCycle(focus)
  }

  /**
   * Get quality predictions for analysis types
   */
  async getQualityPredictions(analysisType?: AnalysisType) {
    return await qualityAnalytics.predictQualityIssues(analysisType)
  }

  /**
   * Configure quality thresholds
   */
  updateQualityConfiguration(config: {
    scoringWeights?: any
    reviewThresholds?: any
    validationSettings?: any
    learningConfig?: any
  }) {
    
    if (config.scoringWeights) {
      qualityScorer.updateConfiguration(config.scoringWeights)
    }
    
    if (config.learningConfig) {
      continuousLearningSystem.updateLearningConfig(config.learningConfig)
    }
    
    if (config.validationSettings) {
      // Update validation settings if needed
    }
  }

  /**
   * Export quality data for analysis
   */
  async exportQualityData(format: 'json' | 'csv' = 'json') {
    const dashboardData = await this.generateQualityDashboard()
    const systemStatus = this.getSystemStatus()
    
    const exportData = {
      timestamp: new Date().toISOString(),
      dashboard: dashboardData,
      system: systemStatus,
      metadata: {
        format,
        version: '1.0.0',
        exportedBy: 'quality-assurance-system'
      }
    }
    
    if (format === 'json') {
      return JSON.stringify(exportData, null, 2)
    }
    
    // CSV export would be implemented here
    return exportData
  }

  // =====================================================================
  // PRIVATE METHODS
  // =====================================================================

  private generateQualityRecommendation(
    qualityAssessment: QualityAssessment,
    validation: ValidationResult | null,
    humanReview: { required: boolean; priority: string; triggers: string[] }
  ): QualityRecommendation {
    
    const overall = qualityAssessment.overall.overallScore
    const confidence = this.calculateRecommendationConfidence(qualityAssessment, validation)
    const reasoning: string[] = []

    // Determine action based on quality scores and validation
    if (overall >= 0.9 && !humanReview.required) {
      reasoning.push(`High quality score: ${(overall * 100).toFixed(1)}%`)
      if (validation && validation.agreementScore >= 0.85) {
        reasoning.push(`Strong cross-model agreement: ${(validation.agreementScore * 100).toFixed(1)}%`)
      }
      return {
        action: 'approve',
        confidence,
        reasoning,
        expectedQuality: overall
      }
    }

    if (overall >= 0.75 && !humanReview.required) {
      reasoning.push(`Good quality score: ${(overall * 100).toFixed(1)}%`)
      return {
        action: 'approve',
        confidence: confidence * 0.9, // Slightly lower confidence
        reasoning,
        expectedQuality: overall
      }
    }

    if (humanReview.required) {
      reasoning.push('Human review required due to quality concerns')
      reasoning.push(...humanReview.triggers)
      
      if (humanReview.priority === 'urgent') {
        return {
          action: 'escalate',
          confidence,
          reasoning: [...reasoning, 'Urgent priority requires immediate escalation'],
          estimatedTime: 30 // minutes
        }
      }
      
      return {
        action: 'review',
        confidence,
        reasoning,
        estimatedTime: this.estimateReviewTime(humanReview.priority, humanReview.triggers.length)
      }
    }

    if (overall < 0.6) {
      reasoning.push(`Low quality score: ${(overall * 100).toFixed(1)}%`)
      reasoning.push('Regeneration recommended')
      return {
        action: 'regenerate',
        confidence,
        reasoning,
        expectedQuality: Math.min(0.9, overall + 0.2) // Expected improvement
      }
    }

    // Default to review for borderline cases
    return {
      action: 'review',
      confidence: confidence * 0.8,
      reasoning: ['Borderline quality requires review'],
      estimatedTime: 60
    }
  }

  private calculateRecommendationConfidence(
    qualityAssessment: QualityAssessment,
    validation: ValidationResult | null
  ): number {
    
    let confidence = qualityAssessment.overall.confidenceCalibration
    
    // Cross-model validation increases confidence
    if (validation) {
      confidence = (confidence + validation.agreementScore) / 2
    }
    
    // Quality assessment confidence
    if (qualityAssessment.benchmark.category === 'excellent') {
      confidence += 0.1
    } else if (qualityAssessment.benchmark.category === 'poor') {
      confidence -= 0.1
    }
    
    return Math.max(0.1, Math.min(1.0, confidence))
  }

  private estimateReviewTime(priority: string, triggerCount: number): number {
    let baseTime = 45 // minutes
    
    switch (priority) {
      case 'urgent':
        baseTime = 20
        break
      case 'high':
        baseTime = 30
        break
      case 'normal':
        baseTime = 45
        break
      case 'low':
        baseTime = 60
        break
    }
    
    // Add time for each trigger
    baseTime += triggerCount * 10
    
    return baseTime
  }

  private initializeIntegration(): void {
    // Set up event listeners for cross-component communication
    
    // Quality scorer events
    qualityScorer.on('qualityAssessed', (data) => {
      this.handleQualityAssessment(data)
    })
    
    // Human review events
    humanReviewSystem.on('reviewCompleted', (data) => {
      this.handleReviewCompletion(data)
    })
    
    // Analytics events
    qualityAnalytics.on('alertCreated', (alert) => {
      this.handleQualityAlert(alert)
    })
    
    // Learning system events
    continuousLearningSystem.on('feedbackProcessed', (data) => {
      this.handleLearningFeedback(data)
    })
    
    console.log('Quality Assurance System initialized with integrated components')
  }

  private handleQualityAssessment(data: any): void {
    // Handle quality assessment events
    if (data.humanReviewRequired) {
      console.log(`Quality assessment triggered human review for ${data.analysisType}`)
    }
  }

  private handleReviewCompletion(data: any): void {
    // Handle review completion events
    console.log(`Human review completed: ${data.reviewId}, status: ${data.approvalStatus}`)
  }

  private handleQualityAlert(alert: any): void {
    // Handle quality alerts
    console.log(`Quality alert created: ${alert.type}, severity: ${alert.severity}`)
  }

  private handleLearningFeedback(data: any): void {
    // Handle learning feedback processing
    console.log(`Learning feedback processed: ${data.type}, impact: ${JSON.stringify(data.impact)}`)
  }
}

// Export the singleton instance
export const qualityAssuranceSystem = QualityAssuranceSystem.getInstance()

// Export individual components for direct access if needed
export {
  multiModelValidator,
  qualityScorer,
  humanReviewSystem,
  qualityAnalytics,
  continuousLearningSystem
}

// Re-export important types
export type {
  ValidationResult,
  QualityAssessment,
  HumanReviewRequest,
  QualityDashboardData,
  IntegratedQualityResult,
  QualityRecommendation
}