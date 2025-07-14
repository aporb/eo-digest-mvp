import { AIAnalysisResult, AnalysisType } from '../types'
import { CrossModelResult } from './multi-model-validator'
import { EventEmitter } from 'events'

// Advanced Quality Metrics Interface
export interface AdvancedQualityMetrics {
  overallScore: number // 0-1, weighted composite
  dimensionScores: {
    content: number
    structure: number
    consistency: number
    temporal: number
    actionability: number
  }
  crossModelAgreement: number
  humanReviewRequired: boolean
  improvementSuggestions: string[]
  confidenceCalibration: number
  riskFactors: string[]
  qualityTrend: 'improving' | 'stable' | 'declining'
}

export interface QualityDimension {
  name: string
  weight: number
  score: number
  factors: QualityFactor[]
}

export interface QualityFactor {
  name: string
  score: number
  impact: number
  description: string
  improvementHint?: string
}

export interface QualityAssessment {
  overall: AdvancedQualityMetrics
  dimensions: QualityDimension[]
  detailedAnalysis: {
    strengths: string[]
    weaknesses: string[]
    criticalIssues: string[]
    recommendations: string[]
  }
  benchmark: {
    percentile: number
    category: 'poor' | 'below_average' | 'average' | 'good' | 'excellent'
    similarAnalyses: number
  }
}

export interface QualityConfiguration {
  weights: {
    content: number
    structure: number
    consistency: number
    temporal: number
    actionability: number
  }
  thresholds: {
    excellentThreshold: number
    goodThreshold: number
    averageThreshold: number
    reviewThreshold: number
  }
  analysisTypeWeights: Record<AnalysisType, Partial<QualityConfiguration['weights']>>
}

// Quality History Tracking
export interface QualityHistoryEntry {
  timestamp: Date
  analysisType: AnalysisType
  overallScore: number
  dimensionScores: AdvancedQualityMetrics['dimensionScores']
  modelUsed: string
  provider: string
  executiveOrderId?: string
}

// Advanced Quality Scoring Engine
export class QualityScorer extends EventEmitter {
  private qualityHistory: QualityHistoryEntry[] = []
  private qualityBenchmarks: Map<AnalysisType, QualityBenchmark> = new Map()
  private configuration: QualityConfiguration
  
  constructor(config?: Partial<QualityConfiguration>) {
    super()
    
    this.configuration = {
      weights: {
        content: 0.3,
        structure: 0.2,
        consistency: 0.2,
        temporal: 0.15,
        actionability: 0.15
      },
      thresholds: {
        excellentThreshold: 0.9,
        goodThreshold: 0.8,
        averageThreshold: 0.7,
        reviewThreshold: 0.6
      },
      analysisTypeWeights: {
        summary: { content: 0.4, structure: 0.3, consistency: 0.3 },
        govcon_impact: { actionability: 0.3, content: 0.25, structure: 0.2, consistency: 0.15, temporal: 0.1 },
        compliance: { structure: 0.3, temporal: 0.3, content: 0.25, consistency: 0.1, actionability: 0.05 },
        policy_analysis: { content: 0.3, consistency: 0.25, structure: 0.2, temporal: 0.15, actionability: 0.1 },
        technical_implementation: { actionability: 0.35, structure: 0.25, content: 0.2, consistency: 0.15, temporal: 0.05 }
      },
      ...config
    }
    
    this.initializeBenchmarks()
  }

  /**
   * Main quality assessment method
   */
  async assessQuality(
    result: AIAnalysisResult,
    analysisType: AnalysisType,
    crossModelResult?: CrossModelResult,
    executiveOrderText?: string
  ): Promise<QualityAssessment> {
    
    // Calculate dimension scores
    const dimensionScores = await this.calculateDimensionScores(result, analysisType, executiveOrderText)
    
    // Calculate overall score with analysis-type-specific weights
    const overallScore = this.calculateWeightedOverallScore(dimensionScores, analysisType)
    
    // Assess cross-model agreement if available
    const crossModelAgreement = crossModelResult ? crossModelResult.agreementScore : 1.0
    
    // Determine human review requirement
    const humanReviewRequired = this.determineHumanReviewRequirement(
      overallScore, 
      dimensionScores, 
      crossModelResult
    )
    
    // Generate improvement suggestions
    const improvementSuggestions = this.generateImprovementSuggestions(dimensionScores, result, analysisType)
    
    // Identify risk factors
    const riskFactors = this.identifyRiskFactors(result, dimensionScores, crossModelResult)
    
    // Calculate quality trend
    const qualityTrend = this.calculateQualityTrend(analysisType, overallScore)
    
    // Build advanced metrics
    const advancedMetrics: AdvancedQualityMetrics = {
      overallScore,
      dimensionScores,
      crossModelAgreement,
      humanReviewRequired,
      improvementSuggestions,
      confidenceCalibration: this.calculateConfidenceCalibration(result, crossModelResult),
      riskFactors,
      qualityTrend
    }
    
    // Create detailed dimension analysis
    const dimensions = this.createDimensionAnalysis(dimensionScores, analysisType)
    
    // Generate detailed analysis
    const detailedAnalysis = this.generateDetailedAnalysis(result, dimensionScores, analysisType)
    
    // Calculate benchmark position
    const benchmark = this.calculateBenchmarkPosition(overallScore, analysisType)
    
    // Record quality history
    this.recordQualityHistory(result, analysisType, advancedMetrics)
    
    // Emit quality assessment event
    this.emit('qualityAssessed', {
      analysisType,
      overallScore,
      humanReviewRequired,
      qualityCategory: benchmark.category
    })
    
    return {
      overall: advancedMetrics,
      dimensions,
      detailedAnalysis,
      benchmark
    }
  }

  /**
   * Calculate dimension-specific quality scores
   */
  private async calculateDimensionScores(
    result: AIAnalysisResult,
    analysisType: AnalysisType,
    executiveOrderText?: string
  ): Promise<AdvancedQualityMetrics['dimensionScores']> {
    
    return {
      content: await this.assessContentQuality(result, analysisType, executiveOrderText),
      structure: this.assessStructuralQuality(result, analysisType),
      consistency: this.assessConsistencyQuality(result, analysisType),
      temporal: this.assessTemporalQuality(result, analysisType),
      actionability: this.assessActionabilityQuality(result, analysisType)
    }
  }

  /**
   * Content Quality Assessment - Factual accuracy, relevance, depth
   */
  private async assessContentQuality(
    result: AIAnalysisResult,
    analysisType: AnalysisType,
    executiveOrderText?: string
  ): Promise<number> {
    let contentScore = 0.5 // Base score
    
    // Content length and depth assessment
    const contentLength = result.content.length
    if (contentLength < 200) {
      contentScore = 0.2
    } else if (contentLength < 500) {
      contentScore = 0.4
    } else if (contentLength < 1000) {
      contentScore = 0.6
    } else if (contentLength < 2000) {
      contentScore = 0.8
    } else {
      contentScore = 1.0
    }
    
    // Relevance assessment (basic keyword matching)
    if (executiveOrderText) {
      const relevanceScore = this.calculateRelevanceScore(result.content, executiveOrderText)
      contentScore = (contentScore + relevanceScore) / 2
    }
    
    // Key points quality
    const keyPointsQuality = this.assessKeyPointsQuality(result.keyPoints, result.content)
    contentScore = (contentScore * 0.7) + (keyPointsQuality * 0.3)
    
    // Analysis type specific content assessment
    const typeSpecificScore = this.assessTypeSpecificContent(result, analysisType)
    contentScore = (contentScore * 0.8) + (typeSpecificScore * 0.2)
    
    return Math.max(0, Math.min(1, contentScore))
  }

  /**
   * Structural Quality Assessment - Completeness, format compliance
   */
  private assessStructuralQuality(result: AIAnalysisResult, analysisType: AnalysisType): number {
    let structureScore = 0
    let totalChecks = 0
    
    // Basic structure checks
    if (result.content && result.content.trim().length > 0) {
      structureScore++
    }
    totalChecks++
    
    if (result.keyPoints && result.keyPoints.length >= 3) {
      structureScore++
    }
    totalChecks++
    
    if (result.confidenceScore >= 0 && result.confidenceScore <= 1) {
      structureScore++
    }
    totalChecks++
    
    if (result.metadata && result.metadata.modelUsed) {
      structureScore++
    }
    totalChecks++
    
    // Analysis type specific structure checks
    switch (analysisType) {
      case 'govcon_impact':
        if (result.businessImplications) {
          if (result.businessImplications.opportunities && result.businessImplications.opportunities.length > 0) {
            structureScore++
          }
          if (result.businessImplications.risks && result.businessImplications.risks.length > 0) {
            structureScore++
          }
          if (result.businessImplications.actionItems && result.businessImplications.actionItems.length > 0) {
            structureScore++
          }
          totalChecks += 3
        }
        break
        
      case 'compliance':
        if (result.complianceRequirements) {
          if (result.complianceRequirements.mandatory && result.complianceRequirements.mandatory.length > 0) {
            structureScore++
          }
          if (result.complianceRequirements.deadlines && result.complianceRequirements.deadlines.length > 0) {
            structureScore++
          }
          totalChecks += 2
        }
        break
        
      case 'policy_analysis':
        if (result.policyAnalysis) {
          if (result.policyAnalysis.stakeholders && result.policyAnalysis.stakeholders.length > 0) {
            structureScore++
          }
          if (result.policyAnalysis.implications && result.policyAnalysis.implications.length > 0) {
            structureScore++
          }
          totalChecks += 2
        }
        break
        
      case 'technical_implementation':
        if (result.technicalImplementation) {
          if (result.technicalImplementation.systems && result.technicalImplementation.systems.length > 0) {
            structureScore++
          }
          if (result.technicalImplementation.timeline) {
            structureScore++
          }
          totalChecks += 2
        }
        break
    }
    
    return totalChecks > 0 ? structureScore / totalChecks : 0
  }

  /**
   * Consistency Quality Assessment - Internal coherence
   */
  private assessConsistencyQuality(result: AIAnalysisResult, analysisType: AnalysisType): number {
    let consistencyScore = 0.8 // Base assumption of consistency
    
    // Check for contradictory key points
    const contradictionScore = this.detectContradictions(result.keyPoints, result.content)
    consistencyScore *= contradictionScore
    
    // Check alignment between content and structured data
    if (result.businessImplications) {
      const alignmentScore = this.checkContentAlignment(
        result.content,
        [...(result.businessImplications.opportunities || []), ...(result.businessImplications.risks || [])]
      )
      consistencyScore = (consistencyScore + alignmentScore) / 2
    }
    
    // Check confidence score alignment with content quality
    const confidenceAlignment = this.assessConfidenceAlignment(result)
    consistencyScore = (consistencyScore * 0.8) + (confidenceAlignment * 0.2)
    
    return Math.max(0, Math.min(1, consistencyScore))
  }

  /**
   * Temporal Quality Assessment - Timeliness and currency
   */
  private assessTemporalQuality(result: AIAnalysisResult, analysisType: AnalysisType): number {
    let temporalScore = 1.0 // Base score for timeliness
    
    // Check processing time - penalize very slow processing
    const processingTime = result.metadata.processingTimeMs
    if (processingTime > 60000) { // > 1 minute
      temporalScore *= 0.8
    }
    if (processingTime > 180000) { // > 3 minutes
      temporalScore *= 0.6
    }
    
    // Check for timeline-related content quality
    if (analysisType === 'compliance' && result.complianceRequirements?.deadlines) {
      const timelineQuality = this.assessTimelineQuality(result.complianceRequirements.deadlines)
      temporalScore = (temporalScore + timelineQuality) / 2
    }
    
    if (analysisType === 'technical_implementation' && result.technicalImplementation?.timeline) {
      const implementationTimelineScore = result.technicalImplementation.timeline.length > 20 ? 1.0 : 0.5
      temporalScore = (temporalScore + implementationTimelineScore) / 2
    }
    
    return Math.max(0, Math.min(1, temporalScore))
  }

  /**
   * Actionability Quality Assessment - Practical value and implementability
   */
  private assessActionabilityQuality(result: AIAnalysisResult, analysisType: AnalysisType): number {
    let actionabilityScore = 0.5 // Base score
    
    // Analysis type specific actionability
    switch (analysisType) {
      case 'govcon_impact':
        if (result.businessImplications?.actionItems) {
          actionabilityScore = Math.min(1.0, result.businessImplications.actionItems.length * 0.2)
          
          // Quality of action items
          const actionItemQuality = this.assessActionItemQuality(result.businessImplications.actionItems)
          actionabilityScore = (actionabilityScore + actionItemQuality) / 2
        }
        break
        
      case 'compliance':
        if (result.complianceRequirements?.mandatory) {
          actionabilityScore = Math.min(1.0, result.complianceRequirements.mandatory.length * 0.15)
          
          // Check for specific deadlines
          if (result.complianceRequirements.deadlines && result.complianceRequirements.deadlines.length > 0) {
            actionabilityScore += 0.2
          }
        }
        break
        
      case 'technical_implementation':
        if (result.technicalImplementation) {
          let techScore = 0
          if (result.technicalImplementation.systems?.length) techScore += 0.3
          if (result.technicalImplementation.processes?.length) techScore += 0.3
          if (result.technicalImplementation.timeline) techScore += 0.2
          if (result.technicalImplementation.resources?.length) techScore += 0.2
          actionabilityScore = techScore
        }
        break
        
      default:
        // For summary and policy analysis, check for concrete recommendations
        const recommendationCount = this.countRecommendations(result.content)
        actionabilityScore = Math.min(1.0, recommendationCount * 0.25)
    }
    
    return Math.max(0, Math.min(1, actionabilityScore))
  }

  /**
   * Calculate weighted overall score based on analysis type
   */
  private calculateWeightedOverallScore(
    dimensionScores: AdvancedQualityMetrics['dimensionScores'],
    analysisType: AnalysisType
  ): number {
    const weights = {
      ...this.configuration.weights,
      ...(this.configuration.analysisTypeWeights[analysisType] || {})
    }
    
    return (
      dimensionScores.content * weights.content +
      dimensionScores.structure * weights.structure +
      dimensionScores.consistency * weights.consistency +
      dimensionScores.temporal * weights.temporal +
      dimensionScores.actionability * weights.actionability
    )
  }

  /**
   * Determine if human review is required
   */
  private determineHumanReviewRequirement(
    overallScore: number,
    dimensionScores: AdvancedQualityMetrics['dimensionScores'],
    crossModelResult?: CrossModelResult
  ): boolean {
    // Overall score threshold
    if (overallScore < this.configuration.thresholds.reviewThreshold) {
      return true
    }
    
    // Any dimension critically low
    const criticalThreshold = 0.4
    if (Object.values(dimensionScores).some(score => score < criticalThreshold)) {
      return true
    }
    
    // Cross-model conflicts
    if (crossModelResult && crossModelResult.agreementScore < 0.7) {
      return true
    }
    
    // Critical conflicts in cross-model validation
    if (crossModelResult?.conflicts.some(c => c.severity === 'critical')) {
      return true
    }
    
    return false
  }

  /**
   * Generate improvement suggestions
   */
  private generateImprovementSuggestions(
    dimensionScores: AdvancedQualityMetrics['dimensionScores'],
    result: AIAnalysisResult,
    analysisType: AnalysisType
  ): string[] {
    const suggestions: string[] = []
    
    // Content improvements
    if (dimensionScores.content < 0.7) {
      if (result.content.length < 500) {
        suggestions.push('Expand content depth with more detailed analysis')
      }
      if (result.keyPoints.length < 5) {
        suggestions.push('Extract more comprehensive key points from the analysis')
      }
      suggestions.push('Improve relevance and factual accuracy of content')
    }
    
    // Structure improvements
    if (dimensionScores.structure < 0.7) {
      suggestions.push('Ensure all required analysis sections are completed')
      suggestions.push('Improve formatting and organization of structured data')
    }
    
    // Consistency improvements
    if (dimensionScores.consistency < 0.7) {
      suggestions.push('Review and resolve internal contradictions')
      suggestions.push('Ensure alignment between content and structured outputs')
    }
    
    // Temporal improvements
    if (dimensionScores.temporal < 0.7) {
      suggestions.push('Add more specific timeline information')
      suggestions.push('Include deadline-focused analysis where applicable')
    }
    
    // Actionability improvements
    if (dimensionScores.actionability < 0.7) {
      switch (analysisType) {
        case 'govcon_impact':
          suggestions.push('Add more specific and actionable business recommendations')
          break
        case 'compliance':
          suggestions.push('Include clearer compliance deadlines and requirements')
          break
        case 'technical_implementation':
          suggestions.push('Provide more detailed implementation steps and resources')
          break
        default:
          suggestions.push('Include more concrete and actionable recommendations')
      }
    }
    
    return suggestions
  }

  /**
   * Identify risk factors in the analysis
   */
  private identifyRiskFactors(
    result: AIAnalysisResult,
    dimensionScores: AdvancedQualityMetrics['dimensionScores'],
    crossModelResult?: CrossModelResult
  ): string[] {
    const riskFactors: string[] = []
    
    // Low confidence score
    if (result.confidenceScore < 0.6) {
      riskFactors.push(`Low AI confidence score (${(result.confidenceScore * 100).toFixed(1)}%)`)
    }
    
    // Processing time concerns
    if (result.metadata.processingTimeMs > 180000) {
      riskFactors.push('Unusually long processing time may indicate complexity issues')
    }
    
    // Cross-model disagreement
    if (crossModelResult && crossModelResult.agreementScore < 0.6) {
      riskFactors.push(`Significant disagreement between AI models (${(crossModelResult.agreementScore * 100).toFixed(1)}% agreement)`)
    }
    
    // Critical structural issues
    if (dimensionScores.structure < 0.5) {
      riskFactors.push('Critical structural deficiencies in analysis output')
    }
    
    // Content quality concerns
    if (dimensionScores.content < 0.5) {
      riskFactors.push('Significant content quality issues detected')
    }
    
    // Consistency problems
    if (dimensionScores.consistency < 0.6) {
      riskFactors.push('Internal consistency issues may affect reliability')
    }
    
    return riskFactors
  }

  // =====================================================================
  // HELPER METHODS
  // =====================================================================

  private calculateRelevanceScore(content: string, sourceText: string): number {
    // Simple relevance calculation using word overlap
    const contentWords = new Set(content.toLowerCase().split(/\s+/))
    const sourceWords = new Set(sourceText.toLowerCase().split(/\s+/))
    
    const overlap = new Set([...contentWords].filter(word => sourceWords.has(word)))
    return overlap.size / Math.max(contentWords.size, sourceWords.size)
  }

  private assessKeyPointsQuality(keyPoints: string[], content: string): number {
    if (keyPoints.length === 0) return 0
    
    let qualityScore = 0
    
    // Check if key points are substantive (not too short)
    const substantivePoints = keyPoints.filter(kp => kp.length > 20).length
    qualityScore += (substantivePoints / keyPoints.length) * 0.5
    
    // Check if key points are present in content
    const contentLower = content.toLowerCase()
    const representedPoints = keyPoints.filter(kp => {
      const keyWords = kp.toLowerCase().split(/\s+/).filter(word => word.length > 3)
      return keyWords.some(word => contentLower.includes(word))
    }).length
    
    qualityScore += (representedPoints / keyPoints.length) * 0.5
    
    return qualityScore
  }

  private assessTypeSpecificContent(result: AIAnalysisResult, analysisType: AnalysisType): number {
    switch (analysisType) {
      case 'govcon_impact':
        return this.assessBusinessImpactContent(result.businessImplications)
      case 'compliance':
        return this.assessComplianceContent(result.complianceRequirements)
      case 'policy_analysis':
        return this.assessPolicyContent(result.policyAnalysis)
      case 'technical_implementation':
        return this.assessTechnicalContent(result.technicalImplementation)
      default:
        return 0.8 // Base score for summary
    }
  }

  private assessBusinessImpactContent(implications: any): number {
    if (!implications) return 0.3
    
    let score = 0
    if (implications.opportunities?.length > 0) score += 0.3
    if (implications.risks?.length > 0) score += 0.3
    if (implications.actionItems?.length > 0) score += 0.2
    if (implications.timeline) score += 0.1
    if (implications.budgetImpact) score += 0.1
    
    return score
  }

  private assessComplianceContent(requirements: any): number {
    if (!requirements) return 0.3
    
    let score = 0
    if (requirements.mandatory?.length > 0) score += 0.4
    if (requirements.deadlines?.length > 0) score += 0.3
    if (requirements.recommended?.length > 0) score += 0.2
    if (requirements.penalties?.length > 0) score += 0.1
    
    return score
  }

  private assessPolicyContent(analysis: any): number {
    if (!analysis) return 0.3
    
    let score = 0
    if (analysis.stakeholders?.length > 0) score += 0.3
    if (analysis.implications?.length > 0) score += 0.3
    if (analysis.precedents?.length > 0) score += 0.2
    if (analysis.politicalContext) score += 0.2
    
    return score
  }

  private assessTechnicalContent(implementation: any): number {
    if (!implementation) return 0.3
    
    let score = 0
    if (implementation.systems?.length > 0) score += 0.25
    if (implementation.processes?.length > 0) score += 0.25
    if (implementation.resources?.length > 0) score += 0.2
    if (implementation.timeline) score += 0.15
    if (implementation.prerequisites?.length > 0) score += 0.15
    
    return score
  }

  private detectContradictions(keyPoints: string[], content: string): number {
    // Simple contradiction detection
    const positiveTerms = ['benefit', 'positive', 'improve', 'advantage', 'opportunity']
    const negativeTerms = ['risk', 'negative', 'harm', 'disadvantage', 'threat']
    
    const contentLower = content.toLowerCase()
    const hasPositive = positiveTerms.some(term => contentLower.includes(term))
    const hasNegative = negativeTerms.some(term => contentLower.includes(term))
    
    // If both positive and negative terms are present, that's actually good (balanced)
    if (hasPositive && hasNegative) return 1.0
    
    // Check for obvious contradictions in key points
    const contradictoryPairs = keyPoints.filter((kp, i) => {
      return keyPoints.slice(i + 1).some(otherKp => {
        return this.areContradictory(kp, otherKp)
      })
    })
    
    return Math.max(0.5, 1.0 - (contradictoryPairs.length * 0.2))
  }

  private areContradictory(text1: string, text2: string): boolean {
    // Very simple contradiction detection
    const t1Lower = text1.toLowerCase()
    const t2Lower = text2.toLowerCase()
    
    return (t1Lower.includes('not') && t2Lower.includes('will')) ||
           (t1Lower.includes('no') && t2Lower.includes('yes')) ||
           (t1Lower.includes('increase') && t2Lower.includes('decrease'))
  }

  private checkContentAlignment(content: string, structuredItems: string[]): number {
    if (structuredItems.length === 0) return 1.0
    
    const contentLower = content.toLowerCase()
    const alignedItems = structuredItems.filter(item => {
      const itemWords = item.toLowerCase().split(/\s+/).filter(word => word.length > 3)
      return itemWords.some(word => contentLower.includes(word))
    })
    
    return alignedItems.length / structuredItems.length
  }

  private assessConfidenceAlignment(result: AIAnalysisResult): number {
    const confidence = result.confidenceScore
    const qualityScore = result.metadata.qualityScore
    
    // Confidence and quality should be reasonably aligned
    const difference = Math.abs(confidence - qualityScore)
    return Math.max(0, 1.0 - (difference * 2))
  }

  private assessTimelineQuality(deadlines: any[]): number {
    if (deadlines.length === 0) return 0.5
    
    let qualityScore = 0
    deadlines.forEach(deadline => {
      if (deadline.deadline && deadline.deadline.length > 5) qualityScore += 0.3
      if (deadline.requirement && deadline.requirement.length > 10) qualityScore += 0.4
      if (deadline.criticality) qualityScore += 0.3
    })
    
    return Math.min(1.0, qualityScore / deadlines.length)
  }

  private assessActionItemQuality(actionItems: string[]): number {
    if (actionItems.length === 0) return 0
    
    // Quality based on specificity and actionability
    const qualityScores = actionItems.map(item => {
      let score = 0.3 // Base score
      
      if (item.length > 30) score += 0.2 // Detailed enough
      if (item.includes('should') || item.includes('must') || item.includes('need')) score += 0.2 // Action-oriented
      if (item.includes('by') || item.includes('within') || item.includes('before')) score += 0.3 // Time-bound
      
      return Math.min(1.0, score)
    })
    
    return qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length
  }

  private countRecommendations(content: string): number {
    const recommendationPatterns = [
      /recommend/gi,
      /should/gi,
      /must/gi,
      /needs? to/gi,
      /ought to/gi,
      /consider/gi
    ]
    
    return recommendationPatterns.reduce((count, pattern) => {
      const matches = content.match(pattern)
      return count + (matches ? matches.length : 0)
    }, 0)
  }

  private calculateConfidenceCalibration(
    result: AIAnalysisResult,
    crossModelResult?: CrossModelResult
  ): number {
    let calibration = result.confidenceScore
    
    if (crossModelResult) {
      // Adjust based on cross-model agreement
      calibration *= crossModelResult.agreementScore
      
      // Penalize for conflicts
      const conflictPenalty = crossModelResult.conflicts.length * 0.1
      calibration = Math.max(0, calibration - conflictPenalty)
    }
    
    return calibration
  }

  private calculateQualityTrend(analysisType: AnalysisType, currentScore: number): 'improving' | 'stable' | 'declining' {
    const recentHistory = this.qualityHistory
      .filter(entry => entry.analysisType === analysisType)
      .slice(-5) // Last 5 analyses
    
    if (recentHistory.length < 3) return 'stable'
    
    const trend = recentHistory.reduce((acc, entry, index) => {
      if (index > 0) {
        const prev = recentHistory[index - 1]
        return acc + (entry.overallScore - prev.overallScore)
      }
      return acc
    }, 0)
    
    if (trend > 0.05) return 'improving'
    if (trend < -0.05) return 'declining'
    return 'stable'
  }

  private createDimensionAnalysis(
    dimensionScores: AdvancedQualityMetrics['dimensionScores'],
    analysisType: AnalysisType
  ): QualityDimension[] {
    const weights = {
      ...this.configuration.weights,
      ...(this.configuration.analysisTypeWeights[analysisType] || {})
    }
    
    return Object.entries(dimensionScores).map(([name, score]) => ({
      name,
      weight: weights[name as keyof typeof weights] || 0.2,
      score,
      factors: this.generateDimensionFactors(name, score)
    }))
  }

  private generateDimensionFactors(dimensionName: string, score: number): QualityFactor[] {
    // Generate specific factors for each dimension
    const factors: QualityFactor[] = []
    
    switch (dimensionName) {
      case 'content':
        factors.push({
          name: 'Depth',
          score: score,
          impact: 0.4,
          description: 'Content comprehensiveness and analytical depth'
        })
        factors.push({
          name: 'Relevance',
          score: score,
          impact: 0.3,
          description: 'Relevance to source material and analysis type'
        })
        factors.push({
          name: 'Accuracy',
          score: score,
          impact: 0.3,
          description: 'Factual accuracy and logical consistency'
        })
        break
        
      case 'structure':
        factors.push({
          name: 'Completeness',
          score: score,
          impact: 0.5,
          description: 'All required fields and sections present'
        })
        factors.push({
          name: 'Organization',
          score: score,
          impact: 0.3,
          description: 'Logical organization and formatting'
        })
        factors.push({
          name: 'Format Compliance',
          score: score,
          impact: 0.2,
          description: 'Adherence to expected output format'
        })
        break
        
      // Add more dimension factors...
    }
    
    return factors
  }

  private generateDetailedAnalysis(
    result: AIAnalysisResult,
    dimensionScores: AdvancedQualityMetrics['dimensionScores'],
    analysisType: AnalysisType
  ): QualityAssessment['detailedAnalysis'] {
    const strengths: string[] = []
    const weaknesses: string[] = []
    const criticalIssues: string[] = []
    const recommendations: string[] = []
    
    // Analyze strengths
    Object.entries(dimensionScores).forEach(([dimension, score]) => {
      if (score >= 0.8) {
        strengths.push(`Strong ${dimension} quality (${(score * 100).toFixed(1)}%)`)
      } else if (score < 0.5) {
        criticalIssues.push(`Critical ${dimension} deficiency (${(score * 100).toFixed(1)}%)`)
      } else if (score < 0.7) {
        weaknesses.push(`${dimension} needs improvement (${(score * 100).toFixed(1)}%)`)
      }
    })
    
    // Generate recommendations based on analysis
    if (dimensionScores.content < 0.7) {
      recommendations.push('Regenerate with focus on depth and relevance')
    }
    if (dimensionScores.actionability < 0.7) {
      recommendations.push('Add more specific and actionable recommendations')
    }
    
    return { strengths, weaknesses, criticalIssues, recommendations }
  }

  private calculateBenchmarkPosition(overallScore: number, analysisType: AnalysisType): QualityAssessment['benchmark'] {
    const benchmark = this.qualityBenchmarks.get(analysisType)
    
    let category: QualityAssessment['benchmark']['category']
    let percentile = 50 // Default
    
    if (overallScore >= this.configuration.thresholds.excellentThreshold) {
      category = 'excellent'
      percentile = 90
    } else if (overallScore >= this.configuration.thresholds.goodThreshold) {
      category = 'good'
      percentile = 75
    } else if (overallScore >= this.configuration.thresholds.averageThreshold) {
      category = 'average'
      percentile = 50
    } else if (overallScore >= this.configuration.thresholds.reviewThreshold) {
      category = 'below_average'
      percentile = 25
    } else {
      category = 'poor'
      percentile = 10
    }
    
    return {
      percentile,
      category,
      similarAnalyses: benchmark?.totalAnalyses || 0
    }
  }

  private recordQualityHistory(
    result: AIAnalysisResult,
    analysisType: AnalysisType,
    metrics: AdvancedQualityMetrics
  ): void {
    const entry: QualityHistoryEntry = {
      timestamp: new Date(),
      analysisType,
      overallScore: metrics.overallScore,
      dimensionScores: metrics.dimensionScores,
      modelUsed: result.metadata.modelUsed,
      provider: result.metadata.modelUsed.includes('gpt') ? 'openai' : 'anthropic'
    }
    
    this.qualityHistory.push(entry)
    
    // Keep only last 1000 entries
    if (this.qualityHistory.length > 1000) {
      this.qualityHistory = this.qualityHistory.slice(-1000)
    }
    
    // Update benchmarks
    this.updateBenchmarks(analysisType, metrics.overallScore)
  }

  private initializeBenchmarks(): void {
    // Initialize with baseline benchmarks for each analysis type
    const analysisTypes: AnalysisType[] = ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
    
    analysisTypes.forEach(type => {
      this.qualityBenchmarks.set(type, {
        averageScore: 0.75,
        standardDeviation: 0.15,
        totalAnalyses: 0,
        scoreBuckets: {
          excellent: 0,
          good: 0,
          average: 0,
          below_average: 0,
          poor: 0
        }
      })
    })
  }

  private updateBenchmarks(analysisType: AnalysisType, score: number): void {
    const benchmark = this.qualityBenchmarks.get(analysisType)
    if (!benchmark) return
    
    benchmark.totalAnalyses++
    
    // Update score buckets
    if (score >= this.configuration.thresholds.excellentThreshold) {
      benchmark.scoreBuckets.excellent++
    } else if (score >= this.configuration.thresholds.goodThreshold) {
      benchmark.scoreBuckets.good++
    } else if (score >= this.configuration.thresholds.averageThreshold) {
      benchmark.scoreBuckets.average++
    } else if (score >= this.configuration.thresholds.reviewThreshold) {
      benchmark.scoreBuckets.below_average++
    } else {
      benchmark.scoreBuckets.poor++
    }
    
    // Update rolling average
    const currentAvg = benchmark.averageScore
    benchmark.averageScore = (currentAvg * (benchmark.totalAnalyses - 1) + score) / benchmark.totalAnalyses
  }

  // =====================================================================
  // PUBLIC API METHODS
  // =====================================================================

  /**
   * Get quality statistics and trends
   */
  getQualityStatistics() {
    return {
      totalAssessments: this.qualityHistory.length,
      averageScores: this.calculateAverageScores(),
      qualityTrends: this.calculateQualityTrends(),
      benchmarks: Object.fromEntries(this.qualityBenchmarks)
    }
  }

  private calculateAverageScores() {
    const byType: Record<AnalysisType, number> = {} as Record<AnalysisType, number>
    const typeCounts: Record<AnalysisType, number> = {} as Record<AnalysisType, number>
    
    this.qualityHistory.forEach(entry => {
      byType[entry.analysisType] = (byType[entry.analysisType] || 0) + entry.overallScore
      typeCounts[entry.analysisType] = (typeCounts[entry.analysisType] || 0) + 1
    })
    
    Object.keys(byType).forEach(type => {
      byType[type as AnalysisType] /= typeCounts[type as AnalysisType]
    })
    
    return byType
  }

  private calculateQualityTrends() {
    const trends: Record<AnalysisType, 'improving' | 'stable' | 'declining'> = {} as Record<AnalysisType, 'improving' | 'stable' | 'declining'>
    
    const analysisTypes: AnalysisType[] = ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
    
    analysisTypes.forEach(type => {
      trends[type] = this.calculateQualityTrend(type, 0) // Using 0 as placeholder
    })
    
    return trends
  }

  /**
   * Update quality configuration
   */
  updateConfiguration(newConfig: Partial<QualityConfiguration>): void {
    this.configuration = { ...this.configuration, ...newConfig }
  }

  /**
   * Get current configuration
   */
  getConfiguration(): QualityConfiguration {
    return { ...this.configuration }
  }

  /**
   * Clear quality history
   */
  clearQualityHistory(): void {
    this.qualityHistory = []
    this.initializeBenchmarks()
  }
}

// Quality Benchmark Interface
interface QualityBenchmark {
  averageScore: number
  standardDeviation: number
  totalAnalyses: number
  scoreBuckets: {
    excellent: number
    good: number
    average: number
    below_average: number
    poor: number
  }
}

// Export singleton instance
export const qualityScorer = new QualityScorer()