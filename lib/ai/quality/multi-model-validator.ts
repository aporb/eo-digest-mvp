import { AIAnalysisResult, AnalysisType, AIProvider, AIModel } from '../types'
import { OpenAIProvider } from '../providers/openai'
import { AnthropicProvider } from '../providers/anthropic'
import { EventEmitter } from 'events'

// Cross-Model Validation Types
export interface CrossModelResult {
  primaryResult: AIAnalysisResult
  secondaryResult: AIAnalysisResult
  agreementScore: number
  conflicts: ConflictReport[]
  consensusResult?: AIAnalysisResult
  confidenceCalibration: number
}

export interface ValidationResult {
  isValid: boolean
  agreementScore: number
  conflicts: ConflictReport[]
  recommendedResult: AIAnalysisResult
  validationMetadata: {
    primaryProvider: AIProvider
    secondaryProvider: AIProvider
    validationTime: number
    cost: number
  }
}

export interface ConflictReport {
  type: 'content' | 'structure' | 'confidence' | 'keypoints' | 'implications'
  severity: 'low' | 'medium' | 'high' | 'critical'
  description: string
  primaryValue: any
  secondaryValue: any
  resolutionStrategy: string
}

export interface ConsensusResult {
  consensusAnalysis: AIAnalysisResult
  confidenceScore: number
  participatingModels: string[]
  consensusMetrics: {
    agreementLevel: number
    conflictCount: number
    resolutionSuccessRate: number
  }
}

export interface ValidationStrategy {
  dualModelValidation: (primaryResult: AIAnalysisResult, secondaryProvider: string) => Promise<ValidationResult>
  consensusAnalysis: (results: AIAnalysisResult[]) => Promise<ConsensusResult>
  conflictResolution: (conflicts: ConflictReport[]) => Promise<ResolutionStrategy>
  confidenceCalibration: (crossModelResults: CrossModelResult) => CalibratedScore
}

export interface ResolutionStrategy {
  strategy: 'prefer_primary' | 'prefer_secondary' | 'merge' | 'human_review' | 'rerun'
  confidence: number
  reasoning: string
  mergedResult?: AIAnalysisResult
}

export interface CalibratedScore {
  originalScore: number
  calibratedScore: number
  adjustmentFactor: number
  crossModelAgreement: number
  reliability: number
}

// Multi-Model Validation Engine
export class MultiModelValidator extends EventEmitter implements ValidationStrategy {
  private providers: Map<AIProvider, OpenAIProvider | AnthropicProvider> = new Map()
  private validationCache: Map<string, ValidationResult> = new Map()
  private validationStats = {
    totalValidations: 0,
    averageAgreement: 0,
    conflictResolutionSuccessRate: 0,
    validationTime: 0,
    costSavings: 0
  }

  constructor() {
    super()
    this.initializeProviders()
  }

  private initializeProviders(): void {
    try {
      this.providers.set('openai', new OpenAIProvider())
      this.providers.set('anthropic', new AnthropicProvider())
    } catch (error) {
      console.error('Failed to initialize providers for validation:', error)
    }
  }

  /**
   * Dual Model Validation - Compare primary result with secondary provider
   */
  async dualModelValidation(
    primaryResult: AIAnalysisResult, 
    secondaryProvider: string,
    analysisParams: {
      text: string
      analysisType: AnalysisType
      useCache?: boolean
    }
  ): Promise<ValidationResult> {
    const startTime = Date.now()
    const { text, analysisType, useCache = true } = analysisParams

    // Generate cache key
    const cacheKey = this.generateValidationCacheKey(primaryResult, secondaryProvider, analysisType)
    
    if (useCache && this.validationCache.has(cacheKey)) {
      return this.validationCache.get(cacheKey)!
    }

    try {
      // Get secondary provider instance
      const secondaryProviderInstance = this.providers.get(secondaryProvider as AIProvider)
      if (!secondaryProviderInstance) {
        throw new Error(`Secondary provider ${secondaryProvider} not available`)
      }

      // Generate secondary analysis
      const secondaryResult = await secondaryProviderInstance.generateAnalysis({
        text,
        analysisType,
        model: this.selectValidationModel(secondaryProvider as AIProvider),
        temperature: 0.3, // Lower temperature for consistency
        maxTokens: 4000
      })

      // Perform cross-model comparison
      const crossModelResult = await this.performCrossModelComparison(
        primaryResult, 
        secondaryResult,
        primaryResult.metadata.modelUsed.includes('gpt') ? 'openai' : 'anthropic',
        secondaryProvider as AIProvider
      )

      // Determine recommended result
      const recommendedResult = this.selectRecommendedResult(crossModelResult)

      const validationResult: ValidationResult = {
        isValid: crossModelResult.agreementScore >= 0.75,
        agreementScore: crossModelResult.agreementScore,
        conflicts: crossModelResult.conflicts,
        recommendedResult,
        validationMetadata: {
          primaryProvider: primaryResult.metadata.modelUsed.includes('gpt') ? 'openai' : 'anthropic',
          secondaryProvider: secondaryProvider as AIProvider,
          validationTime: Date.now() - startTime,
          cost: secondaryResult.metadata.tokenUsage.cost
        }
      }

      // Cache result
      if (useCache) {
        this.validationCache.set(cacheKey, validationResult)
      }

      // Update statistics
      this.updateValidationStats(validationResult)

      // Emit validation event
      this.emit('validationCompleted', {
        analysisType,
        agreementScore: crossModelResult.agreementScore,
        conflicts: crossModelResult.conflicts.length,
        recommended: recommendedResult === primaryResult ? 'primary' : 'secondary'
      })

      return validationResult

    } catch (error) {
      console.error('Dual model validation failed:', error)
      
      // Return fallback validation result
      return {
        isValid: false,
        agreementScore: 0,
        conflicts: [{
          type: 'content',
          severity: 'critical',
          description: `Validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
          primaryValue: primaryResult.content,
          secondaryValue: null,
          resolutionStrategy: 'prefer_primary'
        }],
        recommendedResult: primaryResult,
        validationMetadata: {
          primaryProvider: primaryResult.metadata.modelUsed.includes('gpt') ? 'openai' : 'anthropic',
          secondaryProvider: secondaryProvider as AIProvider,
          validationTime: Date.now() - startTime,
          cost: 0
        }
      }
    }
  }

  /**
   * Consensus Analysis - Generate consensus from multiple results
   */
  async consensusAnalysis(results: AIAnalysisResult[]): Promise<ConsensusResult> {
    if (results.length < 2) {
      throw new Error('Consensus analysis requires at least 2 results')
    }

    const participatingModels = results.map(r => r.metadata.modelUsed)
    const conflicts = await this.identifyAllConflicts(results)
    
    // Generate consensus content
    const consensusContent = await this.generateConsensusContent(results)
    
    // Calculate consensus metrics
    const agreementLevel = this.calculateOverallAgreement(results)
    const conflictCount = conflicts.length
    
    // Build consensus result
    const consensusAnalysis: AIAnalysisResult = {
      content: consensusContent.content,
      keyPoints: this.mergeKeyPoints(results),
      confidenceScore: this.calculateConsensusConfidence(results, agreementLevel),
      businessImplications: this.mergeBusinessImplications(results),
      complianceRequirements: this.mergeComplianceRequirements(results),
      policyAnalysis: this.mergePolicyAnalysis(results),
      technicalImplementation: this.mergeTechnicalImplementation(results),
      metadata: {
        modelUsed: 'consensus-multi-model',
        processingTimeMs: results.reduce((sum, r) => sum + r.metadata.processingTimeMs, 0),
        tokenUsage: {
          input: results.reduce((sum, r) => sum + r.metadata.tokenUsage.input, 0),
          output: results.reduce((sum, r) => sum + r.metadata.tokenUsage.output, 0),
          cost: results.reduce((sum, r) => sum + r.metadata.tokenUsage.cost, 0)
        },
        qualityScore: agreementLevel,
        reviewRequired: agreementLevel < 0.8 || conflicts.some(c => c.severity === 'critical')
      }
    }

    return {
      consensusAnalysis,
      confidenceScore: this.calculateConsensusConfidence(results, agreementLevel),
      participatingModels,
      consensusMetrics: {
        agreementLevel,
        conflictCount,
        resolutionSuccessRate: this.calculateResolutionSuccessRate(conflicts)
      }
    }
  }

  /**
   * Conflict Resolution - Resolve conflicts between models
   */
  async conflictResolution(conflicts: ConflictReport[]): Promise<ResolutionStrategy> {
    if (conflicts.length === 0) {
      return {
        strategy: 'prefer_primary',
        confidence: 1.0,
        reasoning: 'No conflicts detected'
      }
    }

    // Analyze conflict severity and types
    const criticalConflicts = conflicts.filter(c => c.severity === 'critical')
    const highSeverityConflicts = conflicts.filter(c => c.severity === 'high')
    
    // Determine resolution strategy
    if (criticalConflicts.length > 0) {
      return {
        strategy: 'human_review',
        confidence: 0.0,
        reasoning: `Critical conflicts detected: ${criticalConflicts.map(c => c.description).join(', ')}`
      }
    }

    if (highSeverityConflicts.length > 2) {
      return {
        strategy: 'rerun',
        confidence: 0.3,
        reasoning: `Multiple high-severity conflicts detected, recommend rerunning analysis`
      }
    }

    // Attempt automated resolution
    const mergeAttempt = await this.attemptAutomatedMerge(conflicts)
    if (mergeAttempt.success) {
      return {
        strategy: 'merge',
        confidence: mergeAttempt.confidence,
        reasoning: 'Successfully merged conflicting results',
        mergedResult: mergeAttempt.result
      }
    }

    // Fallback to provider preference
    const providerPreference = this.determineProviderPreference(conflicts)
    return {
      strategy: providerPreference.strategy,
      confidence: providerPreference.confidence,
      reasoning: providerPreference.reasoning
    }
  }

  /**
   * Confidence Calibration - Adjust confidence based on cross-model agreement
   */
  confidenceCalibration(crossModelResults: CrossModelResult): CalibratedScore {
    const originalScore = crossModelResults.primaryResult.confidenceScore
    const agreementScore = crossModelResults.agreementScore
    
    // Calculate adjustment factor based on agreement
    let adjustmentFactor = 1.0
    
    if (agreementScore >= 0.9) {
      adjustmentFactor = 1.1 // Boost confidence for high agreement
    } else if (agreementScore >= 0.75) {
      adjustmentFactor = 1.0 // Maintain confidence for good agreement
    } else if (agreementScore >= 0.5) {
      adjustmentFactor = 0.8 // Reduce confidence for poor agreement
    } else {
      adjustmentFactor = 0.6 // Significantly reduce confidence for very poor agreement
    }

    // Consider conflict severity
    const criticalConflicts = crossModelResults.conflicts.filter(c => c.severity === 'critical').length
    if (criticalConflicts > 0) {
      adjustmentFactor *= 0.5
    }

    const calibratedScore = Math.min(1.0, Math.max(0.0, originalScore * adjustmentFactor))
    
    return {
      originalScore,
      calibratedScore,
      adjustmentFactor,
      crossModelAgreement: agreementScore,
      reliability: this.calculateReliability(crossModelResults)
    }
  }

  // =====================================================================
  // PRIVATE HELPER METHODS
  // =====================================================================

  private async performCrossModelComparison(
    primaryResult: AIAnalysisResult,
    secondaryResult: AIAnalysisResult,
    primaryProvider: AIProvider,
    secondaryProvider: AIProvider
  ): Promise<CrossModelResult> {
    const conflicts = await this.identifyConflicts(primaryResult, secondaryResult)
    const agreementScore = this.calculateAgreementScore(primaryResult, secondaryResult, conflicts)
    const confidenceCalibration = this.calculateConfidenceCalibration(agreementScore, conflicts)

    return {
      primaryResult,
      secondaryResult,
      agreementScore,
      conflicts,
      confidenceCalibration
    }
  }

  private async identifyConflicts(
    primaryResult: AIAnalysisResult,
    secondaryResult: AIAnalysisResult
  ): Promise<ConflictReport[]> {
    const conflicts: ConflictReport[] = []

    // Content conflict analysis
    const contentSimilarity = this.calculateTextSimilarity(primaryResult.content, secondaryResult.content)
    if (contentSimilarity < 0.7) {
      conflicts.push({
        type: 'content',
        severity: contentSimilarity < 0.4 ? 'high' : 'medium',
        description: `Content similarity is low (${(contentSimilarity * 100).toFixed(1)}%)`,
        primaryValue: primaryResult.content.substring(0, 200) + '...',
        secondaryValue: secondaryResult.content.substring(0, 200) + '...',
        resolutionStrategy: 'manual_review'
      })
    }

    // Confidence score conflict
    const confidenceDiff = Math.abs(primaryResult.confidenceScore - secondaryResult.confidenceScore)
    if (confidenceDiff > 0.3) {
      conflicts.push({
        type: 'confidence',
        severity: confidenceDiff > 0.5 ? 'high' : 'medium',
        description: `Significant confidence difference (${(confidenceDiff * 100).toFixed(1)}%)`,
        primaryValue: primaryResult.confidenceScore,
        secondaryValue: secondaryResult.confidenceScore,
        resolutionStrategy: 'prefer_higher_confidence'
      })
    }

    // Key points conflict
    const keyPointsOverlap = this.calculateKeyPointsOverlap(primaryResult.keyPoints, secondaryResult.keyPoints)
    if (keyPointsOverlap < 0.5) {
      conflicts.push({
        type: 'keypoints',
        severity: keyPointsOverlap < 0.3 ? 'high' : 'medium',
        description: `Low key points overlap (${(keyPointsOverlap * 100).toFixed(1)}%)`,
        primaryValue: primaryResult.keyPoints,
        secondaryValue: secondaryResult.keyPoints,
        resolutionStrategy: 'merge_unique'
      })
    }

    // Business implications conflict (if both exist)
    if (primaryResult.businessImplications && secondaryResult.businessImplications) {
      const opportunitiesOverlap = this.calculateArrayOverlap(
        primaryResult.businessImplications.opportunities,
        secondaryResult.businessImplications.opportunities
      )
      
      if (opportunitiesOverlap < 0.4) {
        conflicts.push({
          type: 'implications',
          severity: 'medium',
          description: 'Significant differences in business opportunities',
          primaryValue: primaryResult.businessImplications.opportunities,
          secondaryValue: secondaryResult.businessImplications.opportunities,
          resolutionStrategy: 'merge_comprehensive'
        })
      }
    }

    return conflicts
  }

  private async identifyAllConflicts(results: AIAnalysisResult[]): Promise<ConflictReport[]> {
    const conflicts: ConflictReport[] = []
    
    // Compare each pair of results
    for (let i = 0; i < results.length; i++) {
      for (let j = i + 1; j < results.length; j++) {
        const pairConflicts = await this.identifyConflicts(results[i], results[j])
        conflicts.push(...pairConflicts)
      }
    }
    
    return conflicts
  }

  private calculateAgreementScore(
    primaryResult: AIAnalysisResult,
    secondaryResult: AIAnalysisResult,
    conflicts: ConflictReport[]
  ): number {
    // Base agreement on content similarity
    const contentSimilarity = this.calculateTextSimilarity(primaryResult.content, secondaryResult.content)
    
    // Adjust for conflicts
    let agreementScore = contentSimilarity
    
    conflicts.forEach(conflict => {
      switch (conflict.severity) {
        case 'critical':
          agreementScore *= 0.3
          break
        case 'high':
          agreementScore *= 0.6
          break
        case 'medium':
          agreementScore *= 0.8
          break
        case 'low':
          agreementScore *= 0.95
          break
      }
    })

    return Math.max(0, Math.min(1, agreementScore))
  }

  private calculateTextSimilarity(text1: string, text2: string): number {
    // Simple word-based similarity calculation
    const words1 = text1.toLowerCase().split(/\s+/)
    const words2 = text2.toLowerCase().split(/\s+/)
    
    const set1 = new Set(words1)
    const set2 = new Set(words2)
    
    const intersection = new Set([...set1].filter(word => set2.has(word)))
    const union = new Set([...set1, ...set2])
    
    return intersection.size / union.size
  }

  private calculateKeyPointsOverlap(keyPoints1: string[], keyPoints2: string[]): number {
    if (keyPoints1.length === 0 && keyPoints2.length === 0) return 1.0
    if (keyPoints1.length === 0 || keyPoints2.length === 0) return 0.0
    
    return this.calculateArrayOverlap(keyPoints1, keyPoints2)
  }

  private calculateArrayOverlap(arr1: string[], arr2: string[]): number {
    const set1 = new Set(arr1.map(item => item.toLowerCase().trim()))
    const set2 = new Set(arr2.map(item => item.toLowerCase().trim()))
    
    const intersection = new Set([...set1].filter(item => set2.has(item)))
    const union = new Set([...set1, ...set2])
    
    return intersection.size / union.size
  }

  private selectRecommendedResult(crossModelResult: CrossModelResult): AIAnalysisResult {
    const { primaryResult, secondaryResult, agreementScore, conflicts } = crossModelResult
    
    // If high agreement, prefer primary (less cost)
    if (agreementScore >= 0.85) {
      return primaryResult
    }
    
    // If critical conflicts, require human review
    const criticalConflicts = conflicts.filter(c => c.severity === 'critical')
    if (criticalConflicts.length > 0) {
      // For now, return primary but mark for review
      return {
        ...primaryResult,
        metadata: {
          ...primaryResult.metadata,
          reviewRequired: true
        }
      }
    }
    
    // Prefer higher confidence score
    if (Math.abs(primaryResult.confidenceScore - secondaryResult.confidenceScore) > 0.2) {
      return primaryResult.confidenceScore > secondaryResult.confidenceScore ? primaryResult : secondaryResult
    }
    
    // Prefer result with higher quality score
    return primaryResult.metadata.qualityScore > secondaryResult.metadata.qualityScore ? primaryResult : secondaryResult
  }

  private selectValidationModel(provider: AIProvider): AIModel {
    const modelMap: Record<AIProvider, AIModel> = {
      'openai': 'gpt-4o-mini', // Use cheaper model for validation
      'anthropic': 'claude-haiku' // Use cheaper model for validation
    }
    
    return modelMap[provider]
  }

  private generateValidationCacheKey(
    primaryResult: AIAnalysisResult,
    secondaryProvider: string,
    analysisType: AnalysisType
  ): string {
    const contentHash = this.hashString(primaryResult.content)
    return `validation:${contentHash}:${secondaryProvider}:${analysisType}`
  }

  private hashString(str: string): string {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32bit integer
    }
    return hash.toString(16)
  }

  private updateValidationStats(result: ValidationResult): void {
    this.validationStats.totalValidations++
    
    // Update average agreement
    const currentAvg = this.validationStats.averageAgreement
    const newAgreement = result.agreementScore
    this.validationStats.averageAgreement = (currentAvg * (this.validationStats.totalValidations - 1) + newAgreement) / this.validationStats.totalValidations
    
    // Update validation time
    const currentAvgTime = this.validationStats.validationTime
    const newTime = result.validationMetadata.validationTime
    this.validationStats.validationTime = (currentAvgTime * (this.validationStats.totalValidations - 1) + newTime) / this.validationStats.totalValidations
  }

  // Consensus generation methods
  private async generateConsensusContent(results: AIAnalysisResult[]): Promise<{ content: string }> {
    // Simple consensus: take the longest content that appears most similar to others
    let bestContent = results[0].content
    let bestScore = 0
    
    for (const result of results) {
      let similaritySum = 0
      for (const otherResult of results) {
        if (result !== otherResult) {
          similaritySum += this.calculateTextSimilarity(result.content, otherResult.content)
        }
      }
      
      const avgSimilarity = similaritySum / (results.length - 1)
      if (avgSimilarity > bestScore) {
        bestScore = avgSimilarity
        bestContent = result.content
      }
    }
    
    return { content: bestContent }
  }

  private mergeKeyPoints(results: AIAnalysisResult[]): string[] {
    const allKeyPoints = results.flatMap(r => r.keyPoints)
    const uniqueKeyPoints = [...new Set(allKeyPoints)]
    
    // Sort by frequency of appearance
    const keyPointCounts = uniqueKeyPoints.map(kp => ({
      keyPoint: kp,
      count: allKeyPoints.filter(akp => akp === kp).length
    }))
    
    return keyPointCounts
      .sort((a, b) => b.count - a.count)
      .slice(0, 10) // Limit to top 10
      .map(kpc => kpc.keyPoint)
  }

  private mergeBusinessImplications(results: AIAnalysisResult[]): any {
    const implications = results
      .map(r => r.businessImplications)
      .filter(Boolean)
    
    if (implications.length === 0) return undefined
    
    return {
      opportunities: [...new Set(implications.flatMap(i => i.opportunities || []))],
      risks: [...new Set(implications.flatMap(i => i.risks || []))],
      actionItems: [...new Set(implications.flatMap(i => i.actionItems || []))],
      timeline: implications[0]?.timeline || '',
      budgetImpact: implications[0]?.budgetImpact,
      stakeholders: [...new Set(implications.flatMap(i => i.stakeholders || []))]
    }
  }

  private mergeComplianceRequirements(results: AIAnalysisResult[]): any {
    const requirements = results
      .map(r => r.complianceRequirements)
      .filter(Boolean)
    
    if (requirements.length === 0) return undefined
    
    return {
      mandatory: [...new Set(requirements.flatMap(r => r.mandatory || []))],
      recommended: [...new Set(requirements.flatMap(r => r.recommended || []))],
      deadlines: requirements.flatMap(r => r.deadlines || []),
      penalties: [...new Set(requirements.flatMap(r => r.penalties || []))]
    }
  }

  private mergePolicyAnalysis(results: AIAnalysisResult[]): any {
    const analyses = results
      .map(r => r.policyAnalysis)
      .filter(Boolean)
    
    if (analyses.length === 0) return undefined
    
    return {
      precedents: [...new Set(analyses.flatMap(a => a.precedents || []))],
      implications: [...new Set(analyses.flatMap(a => a.implications || []))],
      stakeholders: analyses.flatMap(a => a.stakeholders || []),
      politicalContext: analyses[0]?.politicalContext || ''
    }
  }

  private mergeTechnicalImplementation(results: AIAnalysisResult[]): any {
    const implementations = results
      .map(r => r.technicalImplementation)
      .filter(Boolean)
    
    if (implementations.length === 0) return undefined
    
    return {
      systems: [...new Set(implementations.flatMap(i => i.systems || []))],
      processes: [...new Set(implementations.flatMap(i => i.processes || []))],
      resources: [...new Set(implementations.flatMap(i => i.resources || []))],
      timeline: implementations[0]?.timeline || '',
      complexity: implementations[0]?.complexity || 'medium',
      prerequisites: [...new Set(implementations.flatMap(i => i.prerequisites || []))]
    }
  }

  private calculateConsensusConfidence(results: AIAnalysisResult[], agreementLevel: number): number {
    const avgConfidence = results.reduce((sum, r) => sum + r.confidenceScore, 0) / results.length
    return avgConfidence * agreementLevel // Weight by agreement level
  }

  private calculateOverallAgreement(results: AIAnalysisResult[]): number {
    if (results.length < 2) return 1.0
    
    let totalAgreement = 0
    let comparisons = 0
    
    for (let i = 0; i < results.length; i++) {
      for (let j = i + 1; j < results.length; j++) {
        totalAgreement += this.calculateTextSimilarity(results[i].content, results[j].content)
        comparisons++
      }
    }
    
    return comparisons > 0 ? totalAgreement / comparisons : 0
  }

  private calculateResolutionSuccessRate(conflicts: ConflictReport[]): number {
    const resolvableConflicts = conflicts.filter(c => 
      c.resolutionStrategy !== 'human_review' && c.severity !== 'critical'
    )
    
    return conflicts.length > 0 ? resolvableConflicts.length / conflicts.length : 1.0
  }

  private calculateConfidenceCalibration(agreementScore: number, conflicts: ConflictReport[]): number {
    let calibration = agreementScore
    
    // Penalize for conflicts
    const criticalConflicts = conflicts.filter(c => c.severity === 'critical').length
    const highConflicts = conflicts.filter(c => c.severity === 'high').length
    
    calibration *= Math.pow(0.5, criticalConflicts)
    calibration *= Math.pow(0.8, highConflicts)
    
    return Math.max(0, Math.min(1, calibration))
  }

  private calculateReliability(crossModelResults: CrossModelResult): number {
    const { agreementScore, conflicts } = crossModelResults
    
    let reliability = agreementScore
    
    // Penalize for unresolved conflicts
    const unresolvedConflicts = conflicts.filter(c => 
      c.resolutionStrategy === 'human_review' || c.severity === 'critical'
    ).length
    
    reliability *= Math.pow(0.7, unresolvedConflicts)
    
    return Math.max(0, Math.min(1, reliability))
  }

  private async attemptAutomatedMerge(conflicts: ConflictReport[]): Promise<{
    success: boolean
    confidence: number
    result?: AIAnalysisResult
  }> {
    // Simple merge attempt - in practice this would be more sophisticated
    const resolvableConflicts = conflicts.filter(c => 
      ['merge_unique', 'merge_comprehensive', 'prefer_higher_confidence'].includes(c.resolutionStrategy)
    )
    
    const success = resolvableConflicts.length === conflicts.length
    const confidence = success ? 0.8 : 0.3
    
    return { success, confidence }
  }

  private determineProviderPreference(conflicts: ConflictReport[]): {
    strategy: 'prefer_primary' | 'prefer_secondary'
    confidence: number
    reasoning: string
  } {
    // Simple heuristic: prefer primary if fewer high-severity conflicts from primary
    const primaryHighSeverity = conflicts.filter(c => 
      ['high', 'critical'].includes(c.severity) && 
      c.description.includes('primary')
    ).length
    
    const secondaryHighSeverity = conflicts.filter(c => 
      ['high', 'critical'].includes(c.severity) && 
      c.description.includes('secondary')
    ).length
    
    if (primaryHighSeverity <= secondaryHighSeverity) {
      return {
        strategy: 'prefer_primary',
        confidence: 0.6,
        reasoning: 'Primary result has fewer high-severity issues'
      }
    } else {
      return {
        strategy: 'prefer_secondary',
        confidence: 0.6,
        reasoning: 'Secondary result has fewer high-severity issues'
      }
    }
  }

  // =====================================================================
  // PUBLIC API METHODS
  // =====================================================================

  /**
   * Get validation statistics
   */
  getValidationStats() {
    return { ...this.validationStats }
  }

  /**
   * Clear validation cache
   */
  clearValidationCache(): void {
    this.validationCache.clear()
  }

  /**
   * Get cache statistics
   */
  getValidationCacheStats() {
    return {
      size: this.validationCache.size,
      maxSize: 1000, // Could be configurable
      hitRate: 0 // TODO: Track cache hits
    }
  }
}

// Export singleton instance
export const multiModelValidator = new MultiModelValidator()