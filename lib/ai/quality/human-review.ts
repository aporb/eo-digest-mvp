import { AIAnalysisResult, AnalysisType, AIProvider } from '../types'
import { AdvancedQualityMetrics } from './quality-scorer'
import { CrossModelResult, ConflictReport } from './multi-model-validator'
import { EventEmitter } from 'events'

// Human Review System Types
export interface HumanReviewRequest {
  id: string
  analysisId: string
  executiveOrderId: string
  analysisType: AnalysisType
  priority: ReviewPriority
  status: ReviewStatus
  createdAt: Date
  assignedAt?: Date
  completedAt?: Date
  assignedTo?: string
  triggeredBy: ReviewTrigger[]
  analysisResult: AIAnalysisResult
  qualityMetrics: AdvancedQualityMetrics
  crossModelResults?: CrossModelResult
  reviewData: {
    issues: ReviewIssue[]
    feedback: ReviewFeedback[]
    recommendations: string[]
    approvalStatus: 'approved' | 'rejected' | 'conditional'
    reviewerComments: string
  }
  escalation?: EscalationInfo
}

export type ReviewPriority = 'urgent' | 'high' | 'normal' | 'low'
export type ReviewStatus = 'pending' | 'assigned' | 'in_review' | 'completed' | 'escalated'

export interface ReviewTrigger {
  type: 'quality_threshold' | 'cross_model_conflict' | 'critical_content' | 'novel_topic' | 'stakeholder_impact' | 'manual'
  severity: 'low' | 'medium' | 'high' | 'critical'
  description: string
  metadata?: Record<string, any>
}

export interface ReviewIssue {
  type: 'accuracy' | 'completeness' | 'bias' | 'compliance' | 'formatting' | 'other'
  severity: 'low' | 'medium' | 'high' | 'critical'
  description: string
  location: string // Which part of the analysis
  suggestedFix?: string
}

export interface ReviewFeedback {
  category: 'positive' | 'negative' | 'suggestion'
  text: string
  impact: 'low' | 'medium' | 'high'
  actionable: boolean
}

export interface EscalationInfo {
  reason: string
  escalatedTo: string
  escalatedAt: Date
  priority: 'urgent' | 'critical'
}

export interface ReviewerExpertise {
  reviewerId: string
  name: string
  email: string
  expertise: ExpertiseArea[]
  availability: ReviewerAvailability
  workload: number
  performance: ReviewerPerformance
}

export type ExpertiseArea = 
  | 'government_contracts' 
  | 'compliance_regulations' 
  | 'policy_analysis' 
  | 'technical_implementation' 
  | 'legal_affairs' 
  | 'security_clearance'
  | 'industry_specific'

export interface ReviewerAvailability {
  status: 'available' | 'busy' | 'unavailable'
  currentReviews: number
  maxConcurrentReviews: number
  timezone: string
  workingHours: {
    start: string // HH:mm format
    end: string
  }
}

export interface ReviewerPerformance {
  totalReviews: number
  averageReviewTime: number // in minutes
  accuracy: number // 0-1 scale
  thoroughness: number // 0-1 scale
  timeliness: number // 0-1 scale
}

export interface ReviewWorkflow {
  workflowId: string
  name: string
  triggers: ReviewTrigger[]
  steps: ReviewStep[]
  escalationRules: EscalationRule[]
  slaTargets: {
    assignment: number // minutes
    completion: number // minutes
  }
}

export interface ReviewStep {
  stepId: string
  name: string
  description: string
  required: boolean
  assignTo: 'auto' | 'manual' | 'specific_reviewer'
  template: ReviewTemplate
}

export interface ReviewTemplate {
  templateId: string
  name: string
  analysisTypes: AnalysisType[]
  sections: ReviewSection[]
}

export interface ReviewSection {
  sectionId: string
  title: string
  description: string
  required: boolean
  type: 'checklist' | 'rating' | 'text' | 'choice'
  options?: string[]
  criteria?: string[]
}

export interface EscalationRule {
  condition: string
  action: 'escalate' | 'reassign' | 'notify'
  target: string
  timeout?: number // minutes
}

// Content Detection and Classification
export interface ContentClassifier {
  classifyContent(content: string, analysisType: AnalysisType): Promise<ContentClassification>
  detectCriticalContent(content: string): Promise<CriticalContentResult>
  assessNovelty(content: string, analysisType: AnalysisType): Promise<NoveltyAssessment>
  evaluateStakeholderImpact(result: AIAnalysisResult): Promise<StakeholderImpact>
}

export interface ContentClassification {
  topics: string[]
  sensitivity: 'public' | 'internal' | 'confidential' | 'classified'
  complexity: 'low' | 'medium' | 'high'
  domain: string[]
  requiresSpecialistReview: boolean
}

export interface CriticalContentResult {
  hasCriticalContent: boolean
  criticalAreas: CriticalArea[]
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  immediateReviewRequired: boolean
}

export interface CriticalArea {
  type: 'compliance_violation' | 'security_concern' | 'legal_risk' | 'ethical_issue' | 'accuracy_concern'
  description: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  location: string
}

export interface NoveltyAssessment {
  noveltyScore: number // 0-1, higher means more novel
  novelAspects: string[]
  requiresExpertReview: boolean
  suggestedExperts: ExpertiseArea[]
}

export interface StakeholderImpact {
  impactLevel: 'low' | 'medium' | 'high' | 'critical'
  affectedStakeholders: string[]
  impactAreas: string[]
  requiresPolicyReview: boolean
}

// Main Human Review System
export class HumanReviewSystem extends EventEmitter implements ContentClassifier {
  private reviewQueue: Map<string, HumanReviewRequest> = new Map()
  private reviewers: Map<string, ReviewerExpertise> = new Map()
  private workflows: Map<string, ReviewWorkflow> = new Map()
  private templates: Map<string, ReviewTemplate> = new Map()
  private reviewHistory: HumanReviewRequest[] = []
  
  private reviewStats = {
    totalReviews: 0,
    averageReviewTime: 0,
    approvalRate: 0,
    escalationRate: 0,
    slaCompliance: 0
  }

  constructor() {
    super()
    this.initializeDefaultWorkflows()
    this.initializeReviewTemplates()
    this.initializeReviewers()
  }

  /**
   * Main method to evaluate if human review is required
   */
  async evaluateReviewRequirement(
    analysisResult: AIAnalysisResult,
    analysisType: AnalysisType,
    qualityMetrics: AdvancedQualityMetrics,
    crossModelResults?: CrossModelResult,
    executiveOrderId?: string,
    executiveOrderText?: string
  ): Promise<{
    requiresReview: boolean
    priority: ReviewPriority
    triggers: ReviewTrigger[]
    suggestedWorkflow: string
    estimatedReviewTime: number
  }> {
    
    const triggers: ReviewTrigger[] = []
    let priority: ReviewPriority = 'normal'
    let requiresReview = false

    // Quality Threshold Triggers
    const qualityTriggers = await this.checkQualityThresholds(qualityMetrics)
    triggers.push(...qualityTriggers)
    
    // Cross-Model Conflict Triggers
    if (crossModelResults) {
      const conflictTriggers = await this.checkCrossModelConflicts(crossModelResults)
      triggers.push(...conflictTriggers)
    }
    
    // Critical Content Detection
    if (executiveOrderText || analysisResult.content) {
      const contentTriggers = await this.checkCriticalContent(analysisResult, executiveOrderText)
      triggers.push(...contentTriggers)
    }
    
    // Novel Topic Detection
    const noveltyTriggers = await this.checkNovelTopics(analysisResult, analysisType)
    triggers.push(...noveltyTriggers)
    
    // Stakeholder Impact Assessment
    const stakeholderTriggers = await this.checkStakeholderImpact(analysisResult)
    triggers.push(...stakeholderTriggers)

    // Determine if review is required and priority
    if (triggers.length > 0) {
      requiresReview = true
      
      // Determine priority based on trigger severity
      const criticalTriggers = triggers.filter(t => t.severity === 'critical')
      const highTriggers = triggers.filter(t => t.severity === 'high')
      
      if (criticalTriggers.length > 0) {
        priority = 'urgent'
      } else if (highTriggers.length > 0) {
        priority = 'high'
      } else if (triggers.length > 3) {
        priority = 'high'
      } else {
        priority = 'normal'
      }
    }

    // Select appropriate workflow
    const suggestedWorkflow = this.selectWorkflow(triggers, analysisType, priority)
    
    // Estimate review time
    const estimatedReviewTime = this.estimateReviewTime(triggers, analysisType, priority)

    return {
      requiresReview,
      priority,
      triggers,
      suggestedWorkflow,
      estimatedReviewTime
    }
  }

  /**
   * Create and queue a human review request
   */
  async createReviewRequest(
    analysisResult: AIAnalysisResult,
    analysisType: AnalysisType,
    qualityMetrics: AdvancedQualityMetrics,
    triggers: ReviewTrigger[],
    priority: ReviewPriority = 'normal',
    executiveOrderId?: string,
    crossModelResults?: CrossModelResult
  ): Promise<HumanReviewRequest> {
    
    const reviewId = this.generateReviewId()
    
    const reviewRequest: HumanReviewRequest = {
      id: reviewId,
      analysisId: `analysis_${Date.now()}`,
      executiveOrderId: executiveOrderId || 'unknown',
      analysisType,
      priority,
      status: 'pending',
      createdAt: new Date(),
      triggeredBy: triggers,
      analysisResult,
      qualityMetrics,
      crossModelResults,
      reviewData: {
        issues: [],
        feedback: [],
        recommendations: [],
        approvalStatus: 'approved', // Default, will be updated during review
        reviewerComments: ''
      }
    }

    // Add to queue
    this.reviewQueue.set(reviewId, reviewRequest)
    
    // Attempt automatic assignment
    await this.attemptAutoAssignment(reviewRequest)
    
    // Emit event
    this.emit('reviewCreated', {
      reviewId,
      analysisType,
      priority,
      triggersCount: triggers.length
    })
    
    return reviewRequest
  }

  /**
   * Assign review to a specific reviewer
   */
  async assignReview(reviewId: string, reviewerId?: string): Promise<boolean> {
    const review = this.reviewQueue.get(reviewId)
    if (!review || review.status !== 'pending') {
      return false
    }

    let assignedReviewer: ReviewerExpertise | undefined

    if (reviewerId) {
      assignedReviewer = this.reviewers.get(reviewerId)
    } else {
      assignedReviewer = await this.findOptimalReviewer(review)
    }

    if (!assignedReviewer) {
      // Escalate if no reviewer available
      await this.escalateReview(reviewId, 'No available reviewer found')
      return false
    }

    // Update review status
    review.status = 'assigned'
    review.assignedAt = new Date()
    review.assignedTo = assignedReviewer.reviewerId
    
    // Update reviewer workload
    assignedReviewer.workload++
    assignedReviewer.availability.currentReviews++

    // Emit assignment event
    this.emit('reviewAssigned', {
      reviewId,
      reviewerId: assignedReviewer.reviewerId,
      priority: review.priority
    })

    return true
  }

  /**
   * Submit review feedback and complete review
   */
  async submitReview(
    reviewId: string,
    reviewData: {
      approvalStatus: 'approved' | 'rejected' | 'conditional'
      issues: ReviewIssue[]
      feedback: ReviewFeedback[]
      recommendations: string[]
      reviewerComments: string
    }
  ): Promise<boolean> {
    
    const review = this.reviewQueue.get(reviewId)
    if (!review || !['assigned', 'in_review'].includes(review.status)) {
      return false
    }

    // Update review data
    review.reviewData = reviewData
    review.status = 'completed'
    review.completedAt = new Date()

    // Update reviewer stats
    if (review.assignedTo) {
      this.updateReviewerStats(review.assignedTo, review)
    }

    // Move to history
    this.reviewHistory.push(review)
    this.reviewQueue.delete(reviewId)

    // Update system stats
    this.updateSystemStats(review)

    // Process feedback for learning
    await this.processFeedbackForLearning(review)

    // Emit completion event
    this.emit('reviewCompleted', {
      reviewId,
      approvalStatus: reviewData.approvalStatus,
      reviewTime: review.completedAt!.getTime() - review.createdAt.getTime(),
      issuesFound: reviewData.issues.length
    })

    return true
  }

  /**
   * Escalate review to higher authority
   */
  async escalateReview(reviewId: string, reason: string): Promise<boolean> {
    const review = this.reviewQueue.get(reviewId)
    if (!review) return false

    const escalationTarget = this.determineEscalationTarget(review.priority, reason)
    
    review.escalation = {
      reason,
      escalatedTo: escalationTarget,
      escalatedAt: new Date(),
      priority: review.priority === 'urgent' ? 'critical' : 'urgent'
    }
    
    review.status = 'escalated'
    review.priority = review.escalation.priority

    this.emit('reviewEscalated', {
      reviewId,
      reason,
      escalatedTo: escalationTarget,
      originalPriority: review.priority
    })

    return true
  }

  // =====================================================================
  // CONTENT CLASSIFICATION METHODS
  // =====================================================================

  async classifyContent(content: string, analysisType: AnalysisType): Promise<ContentClassification> {
    const topics = await this.extractTopics(content)
    const sensitivity = this.assessSensitivity(content)
    const complexity = this.assessComplexity(content, analysisType)
    const domain = this.identifyDomain(content, analysisType)
    const requiresSpecialistReview = this.requiresSpecialistReview(topics, sensitivity, complexity)

    return {
      topics,
      sensitivity,
      complexity,
      domain,
      requiresSpecialistReview
    }
  }

  async detectCriticalContent(content: string): Promise<CriticalContentResult> {
    const criticalAreas: CriticalArea[] = []
    
    // Compliance violation detection
    const complianceIssues = this.detectComplianceViolations(content)
    criticalAreas.push(...complianceIssues)
    
    // Security concern detection
    const securityIssues = this.detectSecurityConcerns(content)
    criticalAreas.push(...securityIssues)
    
    // Legal risk detection
    const legalIssues = this.detectLegalRisks(content)
    criticalAreas.push(...legalIssues)
    
    // Ethical issue detection
    const ethicalIssues = this.detectEthicalIssues(content)
    criticalAreas.push(...ethicalIssues)

    const riskLevel = this.calculateRiskLevel(criticalAreas)
    const immediateReviewRequired = riskLevel === 'critical' || criticalAreas.some(area => area.severity === 'critical')

    return {
      hasCriticalContent: criticalAreas.length > 0,
      criticalAreas,
      riskLevel,
      immediateReviewRequired
    }
  }

  async assessNovelty(content: string, analysisType: AnalysisType): Promise<NoveltyAssessment> {
    // Simple novelty assessment based on historical content comparison
    const historicalContent = this.getHistoricalContent(analysisType)
    const noveltyScore = this.calculateNoveltyScore(content, historicalContent)
    
    const novelAspects = this.identifyNovelAspects(content, analysisType)
    const requiresExpertReview = noveltyScore > 0.7 || novelAspects.length > 3
    const suggestedExperts = this.suggestExpertsForNovelContent(novelAspects, analysisType)

    return {
      noveltyScore,
      novelAspects,
      requiresExpertReview,
      suggestedExperts
    }
  }

  async evaluateStakeholderImpact(result: AIAnalysisResult): Promise<StakeholderImpact> {
    const stakeholders = this.extractStakeholders(result)
    const impactAreas = this.identifyImpactAreas(result)
    const impactLevel = this.assessImpactLevel(stakeholders, impactAreas)
    const requiresPolicyReview = impactLevel === 'critical' || impactAreas.includes('policy_change')

    return {
      impactLevel,
      affectedStakeholders: stakeholders,
      impactAreas,
      requiresPolicyReview
    }
  }

  // =====================================================================
  // REVIEW TRIGGERING METHODS
  // =====================================================================

  private async checkQualityThresholds(metrics: AdvancedQualityMetrics): Promise<ReviewTrigger[]> {
    const triggers: ReviewTrigger[] = []

    if (metrics.overallScore < 0.6) {
      triggers.push({
        type: 'quality_threshold',
        severity: 'high',
        description: `Overall quality score ${(metrics.overallScore * 100).toFixed(1)}% below threshold`,
        metadata: { score: metrics.overallScore, threshold: 0.6 }
      })
    }

    // Check individual dimension scores
    Object.entries(metrics.dimensionScores).forEach(([dimension, score]) => {
      if (score < 0.5) {
        triggers.push({
          type: 'quality_threshold',
          severity: score < 0.3 ? 'critical' : 'high',
          description: `${dimension} quality critically low (${(score * 100).toFixed(1)}%)`,
          metadata: { dimension, score, threshold: 0.5 }
        })
      }
    })

    if (metrics.humanReviewRequired) {
      triggers.push({
        type: 'quality_threshold',
        severity: 'medium',
        description: 'Quality assessment indicates human review required',
        metadata: { reasons: metrics.improvementSuggestions }
      })
    }

    return triggers
  }

  private async checkCrossModelConflicts(crossModelResults: CrossModelResult): Promise<ReviewTrigger[]> {
    const triggers: ReviewTrigger[] = []

    if (crossModelResults.agreementScore < 0.7) {
      triggers.push({
        type: 'cross_model_conflict',
        severity: crossModelResults.agreementScore < 0.5 ? 'high' : 'medium',
        description: `Low agreement between AI models (${(crossModelResults.agreementScore * 100).toFixed(1)}%)`,
        metadata: { agreementScore: crossModelResults.agreementScore }
      })
    }

    // Check for critical conflicts
    const criticalConflicts = crossModelResults.conflicts.filter(c => c.severity === 'critical')
    if (criticalConflicts.length > 0) {
      triggers.push({
        type: 'cross_model_conflict',
        severity: 'critical',
        description: `${criticalConflicts.length} critical conflicts detected between AI models`,
        metadata: { conflicts: criticalConflicts }
      })
    }

    return triggers
  }

  private async checkCriticalContent(
    result: AIAnalysisResult, 
    executiveOrderText?: string
  ): Promise<ReviewTrigger[]> {
    const triggers: ReviewTrigger[] = []
    
    const criticalContentResult = await this.detectCriticalContent(result.content)
    
    if (criticalContentResult.hasCriticalContent) {
      triggers.push({
        type: 'critical_content',
        severity: criticalContentResult.riskLevel === 'critical' ? 'critical' : 'high',
        description: `Critical content detected: ${criticalContentResult.criticalAreas.length} issues found`,
        metadata: { criticalAreas: criticalContentResult.criticalAreas }
      })
    }

    return triggers
  }

  private async checkNovelTopics(result: AIAnalysisResult, analysisType: AnalysisType): Promise<ReviewTrigger[]> {
    const triggers: ReviewTrigger[] = []
    
    const noveltyAssessment = await this.assessNovelty(result.content, analysisType)
    
    if (noveltyAssessment.requiresExpertReview) {
      triggers.push({
        type: 'novel_topic',
        severity: noveltyAssessment.noveltyScore > 0.8 ? 'high' : 'medium',
        description: `Novel topic detected (novelty score: ${(noveltyAssessment.noveltyScore * 100).toFixed(1)}%)`,
        metadata: { 
          noveltyScore: noveltyAssessment.noveltyScore,
          novelAspects: noveltyAssessment.novelAspects,
          suggestedExperts: noveltyAssessment.suggestedExperts
        }
      })
    }

    return triggers
  }

  private async checkStakeholderImpact(result: AIAnalysisResult): Promise<ReviewTrigger[]> {
    const triggers: ReviewTrigger[] = []
    
    const stakeholderImpact = await this.evaluateStakeholderImpact(result)
    
    if (stakeholderImpact.impactLevel === 'critical' || stakeholderImpact.impactLevel === 'high') {
      triggers.push({
        type: 'stakeholder_impact',
        severity: stakeholderImpact.impactLevel === 'critical' ? 'critical' : 'high',
        description: `${stakeholderImpact.impactLevel} stakeholder impact detected`,
        metadata: {
          impactLevel: stakeholderImpact.impactLevel,
          affectedStakeholders: stakeholderImpact.affectedStakeholders,
          impactAreas: stakeholderImpact.impactAreas
        }
      })
    }

    return triggers
  }

  // =====================================================================
  // REVIEWER MANAGEMENT METHODS
  // =====================================================================

  private async findOptimalReviewer(review: HumanReviewRequest): Promise<ReviewerExpertise | undefined> {
    const availableReviewers = Array.from(this.reviewers.values()).filter(reviewer => 
      reviewer.availability.status === 'available' &&
      reviewer.availability.currentReviews < reviewer.availability.maxConcurrentReviews
    )

    if (availableReviewers.length === 0) return undefined

    // Score reviewers based on expertise, availability, and workload
    const scoredReviewers = availableReviewers.map(reviewer => ({
      reviewer,
      score: this.calculateReviewerScore(reviewer, review)
    })).sort((a, b) => b.score - a.score)

    return scoredReviewers[0]?.reviewer
  }

  private calculateReviewerScore(reviewer: ReviewerExpertise, review: HumanReviewRequest): number {
    let score = 0

    // Expertise match
    const requiredExpertise = this.determineRequiredExpertise(review)
    const expertiseMatch = reviewer.expertise.filter(exp => requiredExpertise.includes(exp)).length
    score += expertiseMatch * 30

    // Performance metrics
    score += reviewer.performance.accuracy * 25
    score += reviewer.performance.thoroughness * 20
    score += reviewer.performance.timeliness * 15

    // Workload consideration (prefer less busy reviewers)
    const workloadPenalty = (reviewer.workload / reviewer.availability.maxConcurrentReviews) * 10
    score -= workloadPenalty

    return score
  }

  private determineRequiredExpertise(review: HumanReviewRequest): ExpertiseArea[] {
    const expertise: ExpertiseArea[] = []

    switch (review.analysisType) {
      case 'govcon_impact':
        expertise.push('government_contracts')
        break
      case 'compliance':
        expertise.push('compliance_regulations', 'legal_affairs')
        break
      case 'policy_analysis':
        expertise.push('policy_analysis', 'legal_affairs')
        break
      case 'technical_implementation':
        expertise.push('technical_implementation')
        break
    }

    // Add expertise based on triggers
    review.triggeredBy.forEach(trigger => {
      if (trigger.type === 'critical_content') {
        expertise.push('legal_affairs', 'compliance_regulations')
      }
      if (trigger.metadata?.criticalAreas?.some((area: any) => area.type === 'security_concern')) {
        expertise.push('security_clearance')
      }
    })

    return [...new Set(expertise)]
  }

  private async attemptAutoAssignment(review: HumanReviewRequest): Promise<void> {
    if (review.priority === 'urgent' || review.priority === 'high') {
      await this.assignReview(review.id)
    }
  }

  // =====================================================================
  // HELPER METHODS FOR CONTENT ANALYSIS
  // =====================================================================

  private async extractTopics(content: string): Promise<string[]> {
    // Simple topic extraction using keyword matching
    const topicKeywords = {
      'cybersecurity': ['cyber', 'security', 'breach', 'threat', 'vulnerability'],
      'healthcare': ['health', 'medical', 'patient', 'care', 'treatment'],
      'environment': ['environment', 'climate', 'pollution', 'green', 'sustainability'],
      'education': ['education', 'school', 'student', 'learning', 'curriculum'],
      'immigration': ['immigration', 'visa', 'border', 'refugee', 'asylum'],
      'defense': ['defense', 'military', 'national security', 'armed forces'],
      'infrastructure': ['infrastructure', 'transportation', 'roads', 'bridges', 'utilities']
    }

    const contentLower = content.toLowerCase()
    const topics: string[] = []

    Object.entries(topicKeywords).forEach(([topic, keywords]) => {
      if (keywords.some(keyword => contentLower.includes(keyword))) {
        topics.push(topic)
      }
    })

    return topics
  }

  private assessSensitivity(content: string): ContentClassification['sensitivity'] {
    const classifiedKeywords = ['classified', 'secret', 'confidential', 'restricted']
    const sensitiveKeywords = ['internal', 'sensitive', 'proprietary', 'private']
    
    const contentLower = content.toLowerCase()
    
    if (classifiedKeywords.some(keyword => contentLower.includes(keyword))) {
      return 'classified'
    }
    if (sensitiveKeywords.some(keyword => contentLower.includes(keyword))) {
      return 'confidential'
    }
    
    return 'public'
  }

  private assessComplexity(content: string, analysisType: AnalysisType): ContentClassification['complexity'] {
    const wordCount = content.split(/\s+/).length
    const sentenceCount = content.split(/[.!?]+/).length
    const avgWordsPerSentence = wordCount / sentenceCount
    
    // Technical terms and jargon
    const technicalTerms = ['implementation', 'infrastructure', 'compliance', 'regulation', 'framework']
    const technicalTermCount = technicalTerms.filter(term => 
      content.toLowerCase().includes(term)
    ).length

    let complexityScore = 0
    
    if (wordCount > 2000) complexityScore += 1
    if (avgWordsPerSentence > 20) complexityScore += 1
    if (technicalTermCount > 5) complexityScore += 1
    if (analysisType === 'technical_implementation') complexityScore += 1

    if (complexityScore >= 3) return 'high'
    if (complexityScore >= 2) return 'medium'
    return 'low'
  }

  private identifyDomain(content: string, analysisType: AnalysisType): string[] {
    const domains = []
    
    // Base domain from analysis type
    switch (analysisType) {
      case 'govcon_impact':
        domains.push('government_contracting', 'business')
        break
      case 'compliance':
        domains.push('regulatory', 'legal')
        break
      case 'policy_analysis':
        domains.push('policy', 'government')
        break
      case 'technical_implementation':
        domains.push('technology', 'implementation')
        break
    }

    return domains
  }

  private requiresSpecialistReview(
    topics: string[], 
    sensitivity: ContentClassification['sensitivity'], 
    complexity: ContentClassification['complexity']
  ): boolean {
    return sensitivity === 'classified' || 
           complexity === 'high' || 
           topics.includes('cybersecurity') || 
           topics.includes('defense')
  }

  // More helper methods would continue here...
  // For brevity, I'll include key methods and indicate where others would go

  private detectComplianceViolations(content: string): CriticalArea[] {
    const violations: CriticalArea[] = []
    
    // Simple compliance violation detection
    const violationKeywords = ['violation', 'non-compliance', 'breach', 'illegal']
    violationKeywords.forEach(keyword => {
      if (content.toLowerCase().includes(keyword)) {
        violations.push({
          type: 'compliance_violation',
          description: `Potential compliance violation detected: ${keyword}`,
          severity: 'high',
          location: 'content analysis'
        })
      }
    })
    
    return violations
  }

  private detectSecurityConcerns(content: string): CriticalArea[] {
    // Implementation for security detection
    return []
  }

  private detectLegalRisks(content: string): CriticalArea[] {
    // Implementation for legal risk detection
    return []
  }

  private detectEthicalIssues(content: string): CriticalArea[] {
    // Implementation for ethical issue detection
    return []
  }

  private calculateRiskLevel(criticalAreas: CriticalArea[]): CriticalContentResult['riskLevel'] {
    if (criticalAreas.some(area => area.severity === 'critical')) return 'critical'
    if (criticalAreas.some(area => area.severity === 'high')) return 'high'
    if (criticalAreas.some(area => area.severity === 'medium')) return 'medium'
    return 'low'
  }

  private getHistoricalContent(analysisType: AnalysisType): string[] {
    // Get historical content for novelty comparison
    return this.reviewHistory
      .filter(review => review.analysisType === analysisType)
      .map(review => review.analysisResult.content)
      .slice(-100) // Last 100 analyses
  }

  private calculateNoveltyScore(content: string, historicalContent: string[]): number {
    if (historicalContent.length === 0) return 0.5 // Default for no history
    
    // Simple novelty calculation based on content similarity
    const similarities = historicalContent.map(historical => 
      this.calculateTextSimilarity(content, historical)
    )
    
    const avgSimilarity = similarities.reduce((sum, sim) => sum + sim, 0) / similarities.length
    return 1.0 - avgSimilarity // Higher novelty = lower similarity
  }

  private calculateTextSimilarity(text1: string, text2: string): number {
    // Simple word-based similarity
    const words1 = new Set(text1.toLowerCase().split(/\s+/))
    const words2 = new Set(text2.toLowerCase().split(/\s+/))
    
    const intersection = new Set([...words1].filter(word => words2.has(word)))
    const union = new Set([...words1, ...words2])
    
    return intersection.size / union.size
  }

  private identifyNovelAspects(content: string, analysisType: AnalysisType): string[] {
    // Identify what makes this content novel
    const novelAspects: string[] = []
    
    // Check for new terminology, concepts, etc.
    // This would be more sophisticated in practice
    
    return novelAspects
  }

  private suggestExpertsForNovelContent(novelAspects: string[], analysisType: AnalysisType): ExpertiseArea[] {
    const experts: ExpertiseArea[] = []
    
    // Map novel aspects to required expertise
    switch (analysisType) {
      case 'technical_implementation':
        experts.push('technical_implementation')
        break
      case 'policy_analysis':
        experts.push('policy_analysis')
        break
    }
    
    return experts
  }

  private extractStakeholders(result: AIAnalysisResult): string[] {
    const stakeholders: string[] = []
    
    // Extract from policy analysis
    if (result.policyAnalysis?.stakeholders) {
      stakeholders.push(...result.policyAnalysis.stakeholders.map(s => s.name))
    }
    
    // Extract from business implications
    if (result.businessImplications?.stakeholders) {
      stakeholders.push(...result.businessImplications.stakeholders)
    }
    
    return [...new Set(stakeholders)]
  }

  private identifyImpactAreas(result: AIAnalysisResult): string[] {
    const areas: string[] = []
    
    if (result.businessImplications) areas.push('business')
    if (result.complianceRequirements) areas.push('compliance')
    if (result.policyAnalysis) areas.push('policy')
    if (result.technicalImplementation) areas.push('technical')
    
    return areas
  }

  private assessImpactLevel(stakeholders: string[], impactAreas: string[]): StakeholderImpact['impactLevel'] {
    if (stakeholders.length > 10 || impactAreas.length > 3) return 'critical'
    if (stakeholders.length > 5 || impactAreas.length > 2) return 'high'
    if (stakeholders.length > 2 || impactAreas.length > 1) return 'medium'
    return 'low'
  }

  // =====================================================================
  // WORKFLOW AND TEMPLATE MANAGEMENT
  // =====================================================================

  private selectWorkflow(triggers: ReviewTrigger[], analysisType: AnalysisType, priority: ReviewPriority): string {
    // Select appropriate workflow based on triggers and analysis type
    if (triggers.some(t => t.severity === 'critical')) {
      return 'critical_review_workflow'
    }
    
    if (priority === 'urgent') {
      return 'urgent_review_workflow'
    }
    
    return 'standard_review_workflow'
  }

  private estimateReviewTime(triggers: ReviewTrigger[], analysisType: AnalysisType, priority: ReviewPriority): number {
    let baseTime = 30 // minutes
    
    // Adjust based on analysis type
    switch (analysisType) {
      case 'technical_implementation':
        baseTime = 45
        break
      case 'compliance':
        baseTime = 40
        break
      case 'policy_analysis':
        baseTime = 35
        break
    }
    
    // Adjust based on triggers
    baseTime += triggers.length * 10
    
    // Adjust based on priority
    if (priority === 'urgent') baseTime *= 0.8 // Faster review expected
    if (priority === 'low') baseTime *= 1.2
    
    return baseTime
  }

  private determineEscalationTarget(priority: ReviewPriority, reason: string): string {
    if (priority === 'urgent' || reason.includes('critical')) {
      return 'senior_review_manager'
    }
    return 'review_supervisor'
  }

  private updateReviewerStats(reviewerId: string, review: HumanReviewRequest): void {
    const reviewer = this.reviewers.get(reviewerId)
    if (!reviewer) return

    const reviewTime = review.completedAt!.getTime() - review.assignedAt!.getTime()
    
    reviewer.performance.totalReviews++
    
    // Update average review time
    const currentAvg = reviewer.performance.averageReviewTime
    reviewer.performance.averageReviewTime = 
      (currentAvg * (reviewer.performance.totalReviews - 1) + reviewTime) / reviewer.performance.totalReviews
    
    // Update workload
    reviewer.workload--
    reviewer.availability.currentReviews--
  }

  private updateSystemStats(review: HumanReviewRequest): void {
    this.reviewStats.totalReviews++
    
    const reviewTime = review.completedAt!.getTime() - review.createdAt.getTime()
    const currentAvg = this.reviewStats.averageReviewTime
    this.reviewStats.averageReviewTime = 
      (currentAvg * (this.reviewStats.totalReviews - 1) + reviewTime) / this.reviewStats.totalReviews
    
    // Update approval rate
    const approvals = this.reviewHistory.filter(r => r.reviewData.approvalStatus === 'approved').length
    this.reviewStats.approvalRate = approvals / this.reviewStats.totalReviews
  }

  private async processFeedbackForLearning(review: HumanReviewRequest): Promise<void> {
    // Process feedback for model improvement and quality calibration
    this.emit('feedbackProcessed', {
      reviewId: review.id,
      feedback: review.reviewData.feedback,
      improvements: review.reviewData.recommendations
    })
  }

  private generateReviewId(): string {
    return `review_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  // Initialization methods
  private initializeDefaultWorkflows(): void {
    // Initialize default review workflows
    const standardWorkflow: ReviewWorkflow = {
      workflowId: 'standard_review_workflow',
      name: 'Standard Review',
      triggers: [],
      steps: [
        {
          stepId: 'initial_review',
          name: 'Initial Review',
          description: 'Comprehensive analysis review',
          required: true,
          assignTo: 'auto',
          template: this.createStandardReviewTemplate()
        }
      ],
      escalationRules: [],
      slaTargets: {
        assignment: 30,
        completion: 120
      }
    }
    
    this.workflows.set('standard_review_workflow', standardWorkflow)
    
    // Add more workflows...
  }

  private initializeReviewTemplates(): void {
    const standardTemplate = this.createStandardReviewTemplate()
    this.templates.set('standard_review', standardTemplate)
  }

  private createStandardReviewTemplate(): ReviewTemplate {
    return {
      templateId: 'standard_review',
      name: 'Standard Analysis Review',
      analysisTypes: ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation'],
      sections: [
        {
          sectionId: 'content_quality',
          title: 'Content Quality Assessment',
          description: 'Evaluate the quality and accuracy of the analysis content',
          required: true,
          type: 'rating'
        },
        {
          sectionId: 'completeness',
          title: 'Completeness Check',
          description: 'Verify all required sections are complete and comprehensive',
          required: true,
          type: 'checklist'
        },
        {
          sectionId: 'accuracy',
          title: 'Factual Accuracy',
          description: 'Verify factual accuracy and identify any corrections needed',
          required: true,
          type: 'text'
        }
      ]
    }
  }

  private initializeReviewers(): void {
    // Initialize sample reviewers - in practice these would come from a database
    const reviewers: ReviewerExpertise[] = [
      {
        reviewerId: 'reviewer_001',
        name: 'Jane Smith',
        email: 'jane.smith@company.com',
        expertise: ['government_contracts', 'compliance_regulations'],
        availability: {
          status: 'available',
          currentReviews: 0,
          maxConcurrentReviews: 3,
          timezone: 'EST',
          workingHours: { start: '09:00', end: '17:00' }
        },
        workload: 0,
        performance: {
          totalReviews: 150,
          averageReviewTime: 45,
          accuracy: 0.92,
          thoroughness: 0.88,
          timeliness: 0.91
        }
      }
      // Add more reviewers...
    ]
    
    reviewers.forEach(reviewer => {
      this.reviewers.set(reviewer.reviewerId, reviewer)
    })
  }

  // =====================================================================
  // PUBLIC API METHODS
  // =====================================================================

  /**
   * Get review queue status
   */
  getReviewQueueStatus() {
    const queue = Array.from(this.reviewQueue.values())
    
    return {
      totalPending: queue.filter(r => r.status === 'pending').length,
      totalAssigned: queue.filter(r => r.status === 'assigned').length,
      totalInReview: queue.filter(r => r.status === 'in_review').length,
      urgentReviews: queue.filter(r => r.priority === 'urgent').length,
      averageWaitTime: this.calculateAverageWaitTime(queue),
      slaCompliance: this.calculateSLACompliance(queue)
    }
  }

  private calculateAverageWaitTime(queue: HumanReviewRequest[]): number {
    const now = Date.now()
    const pendingReviews = queue.filter(r => r.status === 'pending')
    
    if (pendingReviews.length === 0) return 0
    
    const totalWaitTime = pendingReviews.reduce((sum, review) => 
      sum + (now - review.createdAt.getTime()), 0
    )
    
    return totalWaitTime / pendingReviews.length / 60000 // Convert to minutes
  }

  private calculateSLACompliance(queue: HumanReviewRequest[]): number {
    const completedReviews = this.reviewHistory.slice(-100) // Last 100 reviews
    if (completedReviews.length === 0) return 1.0
    
    const slaCompliant = completedReviews.filter(review => {
      const totalTime = review.completedAt!.getTime() - review.createdAt.getTime()
      const slaTarget = 120 * 60 * 1000 // 2 hours in milliseconds
      return totalTime <= slaTarget
    })
    
    return slaCompliant.length / completedReviews.length
  }

  /**
   * Get reviewer statistics
   */
  getReviewerStatistics() {
    const reviewers = Array.from(this.reviewers.values())
    
    return {
      totalReviewers: reviewers.length,
      availableReviewers: reviewers.filter(r => r.availability.status === 'available').length,
      averageWorkload: reviewers.reduce((sum, r) => sum + r.workload, 0) / reviewers.length,
      averagePerformance: {
        accuracy: reviewers.reduce((sum, r) => sum + r.performance.accuracy, 0) / reviewers.length,
        thoroughness: reviewers.reduce((sum, r) => sum + r.performance.thoroughness, 0) / reviewers.length,
        timeliness: reviewers.reduce((sum, r) => sum + r.performance.timeliness, 0) / reviewers.length
      }
    }
  }

  /**
   * Get system statistics
   */
  getSystemStatistics() {
    return { ...this.reviewStats }
  }
}

// Export singleton instance
export const humanReviewSystem = new HumanReviewSystem()