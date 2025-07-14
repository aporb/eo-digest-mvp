// Consolidated types for the Quality Assurance System
// This file consolidates all types used across the quality components

// Re-export types from individual components
export type {
  CrossModelResult,
  ValidationResult,
  ConflictReport,
  ConsensusResult,
  ValidationStrategy,
  ResolutionStrategy,
  CalibratedScore
} from './multi-model-validator'

export type {
  AdvancedQualityMetrics,
  QualityDimension,
  QualityFactor,
  QualityAssessment,
  QualityConfiguration,
  QualityHistoryEntry
} from './quality-scorer'

export type {
  HumanReviewRequest,
  ReviewPriority,
  ReviewStatus,
  ReviewTrigger,
  ReviewIssue,
  ReviewFeedback,
  EscalationInfo,
  ReviewerExpertise,
  ExpertiseArea,
  ReviewerAvailability,
  ReviewerPerformance,
  ReviewWorkflow,
  ReviewStep,
  ReviewTemplate,
  ReviewSection,
  EscalationRule,
  ContentClassifier,
  ContentClassification,
  CriticalContentResult,
  CriticalArea,
  NoveltyAssessment,
  StakeholderImpact
} from './human-review'

export type {
  QualityTrend,
  QualityTrendPoint,
  ModelPerformanceAnalysis,
  QualityMetricSummary,
  PerformanceMetric,
  HumanReviewInsights,
  ReviewIssuePattern,
  FeedbackPattern,
  ReviewerPerformanceInsight,
  TriggerAnalysis,
  QualityPrediction,
  PredictionRiskFactor,
  QualityDashboardData,
  QualityOverview,
  QualityAlert,
  QualityRecommendation
} from './analytics'

export type {
  FeedbackLoop,
  LearningFeedback,
  FeedbackEvidence,
  PerformanceSnapshot,
  FeedbackImpact,
  PromptOptimization,
  OptimizationEvidence,
  StatisticalAnalysis,
  PromptTestResult,
  TestCase,
  TestResultSummary,
  ProviderSelection,
  ProviderSelectionStrategy,
  ProviderSelectionEvidence,
  ProviderPerformanceComparison,
  CostAnalysis,
  QualityAnalysis,
  ReliabilityMetrics,
  ProviderTestResult,
  TestScenario,
  QualityThresholdCalibration,
  QualityThresholds,
  ThresholdCalibrationEvidence,
  ThresholdImpactAssessment,
  ContinuousLearning,
  LearningCycle,
  LearningActivity,
  LearningOutcome,
  PerformanceBaseline,
  ImprovementTarget,
  LearningMetrics
} from './learning-system'

// Additional shared types
export interface QualitySystemConfig {
  multiModelValidation: {
    enabled: boolean
    defaultSecondaryProvider: string
    agreementThreshold: number
    conflictResolutionStrategy: 'prefer_primary' | 'prefer_secondary' | 'human_review'
  }
  qualityScoring: {
    weights: {
      content: number
      structure: number
      consistency: number
      temporal: number
      actionability: number
    }
    thresholds: {
      excellent: number
      good: number
      average: number
      review: number
    }
  }
  humanReview: {
    enabled: boolean
    autoAssignment: boolean
    escalationTimeout: number // minutes
    slaTargets: {
      assignment: number // minutes
      completion: number // minutes
    }
  }
  analytics: {
    retentionPeriod: number // days
    trendAnalysisWindow: number // days
    alertThresholds: {
      qualityDegradation: number
      reviewBacklog: number
      slaBreaches: number
      costIncrease: number
    }
  }
  learning: {
    enabled: boolean
    feedbackProcessingInterval: number // milliseconds
    optimizationTestingDuration: number // days
    minimumFeedbackForOptimization: number
    statisticalSignificanceThreshold: number
  }
}

export interface QualitySystemStatus {
  overall: 'healthy' | 'warning' | 'critical'
  components: {
    multiModelValidator: ComponentStatus
    qualityScorer: ComponentStatus
    humanReviewSystem: ComponentStatus
    qualityAnalytics: ComponentStatus
    learningSystem: ComponentStatus
  }
  alerts: QualityAlert[]
  recommendations: QualityRecommendation[]
  lastUpdated: Date
}

export interface ComponentStatus {
  status: 'healthy' | 'warning' | 'critical' | 'offline'
  uptime: number // percentage
  lastError?: string
  performance: {
    averageResponseTime: number
    errorRate: number
    throughput: number
  }
  metrics: Record<string, number>
}

export interface QualityMetrics {
  overall: QualityMetricSummary
  byAnalysisType: Record<string, QualityMetricSummary>
  byProvider: Record<string, QualityMetricSummary>
  trends: {
    daily: QualityTrendPoint[]
    weekly: QualityTrendPoint[]
    monthly: QualityTrendPoint[]
  }
  humanReview: {
    rate: number
    averageTime: number
    approvalRate: number
  }
  crossModelValidation: {
    agreementRate: number
    conflictRate: number
    validationCoverage: number
  }
}

export interface QualityReport {
  reportId: string
  timestamp: Date
  period: {
    start: Date
    end: Date
  }
  summary: QualityReportSummary
  metrics: QualityMetrics
  analysis: QualityAnalysisReport
  recommendations: QualityRecommendation[]
  appendices: {
    detailedMetrics: any
    rawData: any
    methodologyNotes: string[]
  }
}

export interface QualityReportSummary {
  totalAnalyses: number
  averageQuality: number
  qualityTrend: 'improving' | 'stable' | 'declining'
  humanReviewRate: number
  reviewTrend: 'increasing' | 'stable' | 'decreasing'
  majorFindings: string[]
  keyImprovements: string[]
  areasOfConcern: string[]
}

export interface QualityAnalysisReport {
  modelPerformance: {
    bestPerforming: string
    worstPerforming: string
    recommendations: string[]
  }
  qualityDrivers: {
    positiveFactors: string[]
    negativeFactors: string[]
    improvementOpportunities: string[]
  }
  operationalEfficiency: {
    processingTime: {
      average: number
      trend: 'improving' | 'stable' | 'declining'
    }
    costEffectiveness: {
      average: number
      trend: 'improving' | 'stable' | 'declining'
    }
    slaCompliance: number
  }
  riskAssessment: {
    currentRisks: string[]
    emergingRisks: string[]
    mitigationStrategies: string[]
  }
}

// Event types for the quality system
export interface QualitySystemEvents {
  'quality-assessed': {
    analysisType: string
    qualityScore: number
    humanReviewRequired: boolean
  }
  'validation-completed': {
    analysisType: string
    agreementScore: number
    conflicts: number
  }
  'review-assigned': {
    reviewId: string
    reviewerId: string
    priority: string
  }
  'review-completed': {
    reviewId: string
    approvalStatus: string
    reviewTime: number
  }
  'alert-created': {
    alertType: string
    severity: string
    description: string
  }
  'optimization-applied': {
    optimizationType: string
    analysisType: string
    expectedImprovement: number
  }
  'threshold-calibrated': {
    analysisType: string
    oldThreshold: number
    newThreshold: number
  }
  'learning-cycle-completed': {
    cycleId: string
    focus: string
    outcomes: string[]
  }
}

// Utility types
export type QualityScore = number // 0-1
export type ConfidenceScore = number // 0-1
export type AgreementScore = number // 0-1
export type ImprovementRate = number // percentage
export type ProcessingTime = number // milliseconds
export type CostAmount = number // dollars

// Enums for consistent values
export enum QualityCategory {
  EXCELLENT = 'excellent',
  GOOD = 'good',
  AVERAGE = 'average',
  BELOW_AVERAGE = 'below_average',
  POOR = 'poor'
}

export enum AlertSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

export enum ReviewPriorityEnum {
  URGENT = 'urgent',
  HIGH = 'high',
  NORMAL = 'normal',
  LOW = 'low'
}

export enum OptimizationType {
  PROMPT_OPTIMIZATION = 'prompt_optimization',
  PROVIDER_SELECTION = 'provider_selection',
  QUALITY_THRESHOLD = 'quality_threshold',
  PARAMETER_TUNING = 'parameter_tuning',
  WORKFLOW_IMPROVEMENT = 'workflow_improvement'
}

// Default configurations
export const DEFAULT_QUALITY_CONFIG: QualitySystemConfig = {
  multiModelValidation: {
    enabled: true,
    defaultSecondaryProvider: 'anthropic',
    agreementThreshold: 0.75,
    conflictResolutionStrategy: 'human_review'
  },
  qualityScoring: {
    weights: {
      content: 0.3,
      structure: 0.2,
      consistency: 0.2,
      temporal: 0.15,
      actionability: 0.15
    },
    thresholds: {
      excellent: 0.9,
      good: 0.8,
      average: 0.7,
      review: 0.6
    }
  },
  humanReview: {
    enabled: true,
    autoAssignment: true,
    escalationTimeout: 120, // 2 hours
    slaTargets: {
      assignment: 30, // 30 minutes
      completion: 120 // 2 hours
    }
  },
  analytics: {
    retentionPeriod: 90, // 90 days
    trendAnalysisWindow: 30, // 30 days
    alertThresholds: {
      qualityDegradation: 0.1, // 10% drop
      reviewBacklog: 50, // 50 pending reviews
      slaBreaches: 0.2, // 20% breach rate
      costIncrease: 0.15 // 15% increase
    }
  },
  learning: {
    enabled: true,
    feedbackProcessingInterval: 60000, // 1 minute
    optimizationTestingDuration: 7, // 7 days
    minimumFeedbackForOptimization: 10,
    statisticalSignificanceThreshold: 0.05
  }
}

// Error types specific to quality system
export class QualitySystemError extends Error {
  constructor(
    message: string,
    public component: string,
    public errorCode: string,
    public retryable: boolean = false
  ) {
    super(message)
    this.name = 'QualitySystemError'
  }
}

export class ValidationError extends QualitySystemError {
  constructor(message: string, retryable: boolean = true) {
    super(message, 'multiModelValidator', 'VALIDATION_ERROR', retryable)
  }
}

export class QualityScoringError extends QualitySystemError {
  constructor(message: string, retryable: boolean = false) {
    super(message, 'qualityScorer', 'SCORING_ERROR', retryable)
  }
}

export class HumanReviewError extends QualitySystemError {
  constructor(message: string, retryable: boolean = true) {
    super(message, 'humanReviewSystem', 'REVIEW_ERROR', retryable)
  }
}

export class AnalyticsError extends QualitySystemError {
  constructor(message: string, retryable: boolean = false) {
    super(message, 'qualityAnalytics', 'ANALYTICS_ERROR', retryable)
  }
}

export class LearningSystemError extends QualitySystemError {
  constructor(message: string, retryable: boolean = true) {
    super(message, 'learningSystem', 'LEARNING_ERROR', retryable)
  }
}