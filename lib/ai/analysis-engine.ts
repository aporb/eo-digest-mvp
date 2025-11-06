import { AnalysisType, AIAnalysisResult, AIProvider, AIModel } from './types'
import { OpenAIProvider } from './providers/openai'
import { AnthropicProvider } from './providers/anthropic'
import { selectOptimalProvider } from './config'
import { promptEngine, PromptEngine } from './prompt-engine'
import { PrismaClient } from '@prisma/client'
import { EventEmitter } from 'events'

// Analysis Orchestration Interface
export interface AnalysisOrchestration {
  jobId: string
  analysisTypes: AnalysisType[]
  processingState: 'pending' | 'processing' | 'completed' | 'failed'
  individualResults: Map<AnalysisType, AIAnalysisResult>
  aggregatedQuality: QualityScore
  slaDeadline: Date
  startedAt: Date
  completedAt?: Date
  errors: Map<AnalysisType, string>
  retryCount: number
  progress: number // 0-100
}

// Quality Scoring Interface
export interface QualityScore {
  overall: number // 0-1
  completeness: number // 0-1
  accuracy: number // 0-1
  confidence: number // 0-1
  coherence: number // 0-1
  timeliness: number // 0-1
  requiresHumanReview: boolean
  reviewReasons: string[]
}

// Processing Statistics
export interface ProcessingStats {
  totalProcessed: number
  averageTime: number
  successRate: number
  qualityDistribution: Record<string, number>
  providerPerformance: Record<AIProvider, {
    requests: number
    successRate: number
    avgQuality: number
    avgTime: number
  }>
}

// Parallel Execution Result
export interface ParallelExecutionResult {
  jobId: string
  results: Record<AnalysisType, AIAnalysisResult>
  qualityScore: QualityScore
  processingTime: number
  totalCost: number
  slaCompliant: boolean
  humanReviewRequired: boolean
  providerUsage: Record<AIProvider, number>
}

// Main analysis engine that coordinates multiple AI providers with enhanced orchestration
export class AnalysisEngine extends EventEmitter {
  private providers: Map<AIProvider, OpenAIProvider | AnthropicProvider> = new Map()
  private cache: Map<string, AIAnalysisResult> = new Map()
  private promptEngine: PromptEngine
  private prisma: PrismaClient
  private activeJobs: Map<string, AnalysisOrchestration> = new Map()
  private processingStats: ProcessingStats
  private readonly ALL_ANALYSIS_TYPES: AnalysisType[] = ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
  private readonly SLA_TIMEOUT_MS = 20 * 60 * 1000 // 20 minutes
  private readonly MAX_RETRY_ATTEMPTS = 3
  private readonly QUALITY_THRESHOLD = 0.85
  private activeTimeouts: Set<NodeJS.Timeout> = new Set()

  constructor() {
    super()
    this.initializeProviders()
    this.promptEngine = promptEngine
    this.prisma = new PrismaClient()
    this.processingStats = {
      totalProcessed: 0,
      averageTime: 0,
      successRate: 0,
      qualityDistribution: {},
      providerPerformance: {
        openai: { requests: 0, successRate: 0, avgQuality: 0, avgTime: 0 },
        anthropic: { requests: 0, successRate: 0, avgQuality: 0, avgTime: 0 }
      }
    }
  }

  private initializeProviders(): void {
    try {
      this.providers.set('openai', new OpenAIProvider())
    } catch (error) {
      console.warn('OpenAI provider initialization failed:', error)
    }

    try {
      this.providers.set('anthropic', new AnthropicProvider())
    } catch (error) {
      console.warn('Anthropic provider initialization failed:', error)
    }

    if (this.providers.size === 0) {
      throw new Error('No AI providers could be initialized')
    }
  }

  private getCacheKey(text: string, analysisType: AnalysisType, model: AIModel): string {
    const textHash = Buffer.from(text).toString('base64').slice(0, 32)
    return `${analysisType}:${model}:${textHash}`
  }

  private async getFromCache(key: string): Promise<AIAnalysisResult | null> {
    return this.cache.get(key) || null
  }

  private async setCache(key: string, result: AIAnalysisResult): Promise<void> {
    // Simple LRU cache - remove oldest entries if cache gets too large
    if (this.cache.size > 1000) {
      const firstKey = this.cache.keys().next().value
      if (firstKey !== undefined) {
        this.cache.delete(firstKey)
      }
    }
    this.cache.set(key, result)
  }

  async generateSingleAnalysis(params: {
    text: string
    analysisType: AnalysisType
    provider?: AIProvider
    model?: AIModel
    priority?: 'low' | 'normal' | 'high' | 'urgent'
    useCache?: boolean
  }): Promise<AIAnalysisResult> {
    const {
      text,
      analysisType,
      provider: preferredProvider,
      model: _preferredModel,
      priority = 'normal',
      useCache = true
    } = params

    // Input validation
    if (!text.trim()) {
      throw new Error('Empty text provided for analysis')
    }

    if (text.length < 50) {
      throw new Error('Text too short for meaningful analysis')
    }

    // Select best provider and model
    const selectionCriteria: any = {
      urgency: priority === 'urgent' ? 'high' : priority === 'low' ? 'low' : 'normal',
      analysisType,
      requireHighReliability: priority === 'urgent'
    }
    if (preferredProvider !== undefined) {
      selectionCriteria.preferredProviders = [preferredProvider]
    }
    const selectedModel = selectOptimalProvider(selectionCriteria)
    const selectedProvider = selectedModel.includes('gpt') ? 'openai' : 'anthropic'

    // Check cache
    const cacheKey = this.getCacheKey(text, analysisType, selectedModel)
    if (useCache) {
      const cached = await this.getFromCache(cacheKey)
      if (cached) {
        return cached
      }
    }

    // Get provider instance
    const providerInstance = this.providers.get(selectedProvider)
    if (!providerInstance) {
      throw new Error(`Provider ${selectedProvider} not available`)
    }

    // Generate analysis
    const result = await providerInstance.generateAnalysis({
      text,
      analysisType,
      model: selectedModel,
      temperature: priority === 'urgent' ? 0.3 : 0.7, // Lower temperature for urgent requests
      maxTokens: priority === 'urgent' ? 2000 : 4000 // Faster generation for urgent requests
    })

    // Cache result
    if (useCache && result.metadata.qualityScore > 0.7) {
      await this.setCache(cacheKey, result)
    }

    return result
  }

  /**
   * Enhanced orchestration method for parallel analysis execution
   */
  async orchestrateParallelAnalysis(params: {
    executiveOrderId: string
    text: string
    analysisTypes?: AnalysisType[]
    priority?: 'low' | 'normal' | 'high' | 'urgent'
    useCache?: boolean
    deadline?: Date
    onProgress?: (progress: number, jobId: string) => void
  }): Promise<ParallelExecutionResult> {
    const { 
      executiveOrderId,
      text, 
      analysisTypes = this.ALL_ANALYSIS_TYPES,
      priority = 'normal', 
      useCache = true,
      deadline,
      onProgress
    } = params

    const jobId = this.generateJobId()
    const startTime = Date.now()
    const slaDeadline = deadline || new Date(Date.now() + this.SLA_TIMEOUT_MS)

    // Initialize orchestration tracking
    const orchestration: AnalysisOrchestration = {
      jobId,
      analysisTypes,
      processingState: 'pending',
      individualResults: new Map(),
      aggregatedQuality: this.initializeQualityScore(),
      slaDeadline,
      startedAt: new Date(),
      errors: new Map(),
      retryCount: 0,
      progress: 0
    }

    this.activeJobs.set(jobId, orchestration)
    this.emit('jobStarted', { jobId, analysisTypes, executiveOrderId })

    try {
      orchestration.processingState = 'processing'
      
      // Execute all analyses in parallel with retry logic
      const retryParams: any = {
        text,
        analysisTypes,
        priority,
        useCache,
        jobId,
        slaDeadline
      }
      if (onProgress !== undefined) {
        retryParams.onProgress = onProgress
      }
      const results = await this.executeParallelWithRetry(retryParams)

      // Calculate quality scores and validation
      const qualityScore = await this.calculateAggregatedQuality(results, analysisTypes)
      const processingTime = Date.now() - startTime
      const totalCost = this.calculateTotalCost(results)

      // Store results in database
      await this.storeAnalysisResults({
        executiveOrderId,
        jobId,
        results,
        qualityScore,
        processingTime
      })

      orchestration.processingState = 'completed'
      orchestration.completedAt = new Date()
      orchestration.aggregatedQuality = qualityScore
      orchestration.progress = 100

      const finalResult: ParallelExecutionResult = {
        jobId,
        results,
        qualityScore,
        processingTime,
        totalCost,
        slaCompliant: processingTime <= this.SLA_TIMEOUT_MS,
        humanReviewRequired: qualityScore.requiresHumanReview,
        providerUsage: this.calculateProviderUsage(results)
      }

      this.emit('jobCompleted', finalResult)
      this.updateProcessingStats(finalResult)

      return finalResult

    } catch (error) {
      orchestration.processingState = 'failed'
      orchestration.completedAt = new Date()
      
      this.emit('jobFailed', { jobId, error: error instanceof Error ? error.message : 'Unknown error' })
      
      throw error
    } finally {
      // Clean up active job tracking after a delay
      setTimeout(() => this.activeJobs.delete(jobId), 60000)
    }
  }

  async generateMultipleAnalyses(params: {
    text: string
    analysisTypes: AnalysisType[]
    priority?: 'low' | 'normal' | 'high' | 'urgent'
    useCache?: boolean
    parallel?: boolean
  }): Promise<Record<AnalysisType, AIAnalysisResult>> {
    const { text, analysisTypes, priority = 'normal', useCache = true, parallel = true } = params

    if (analysisTypes.length === 0) {
      throw new Error('No analysis types specified')
    }

    const results: Record<AnalysisType, AIAnalysisResult> = {} as Record<AnalysisType, AIAnalysisResult>

    if (parallel && analysisTypes.length > 1) {
      // Parallel execution for faster processing
      const promises = analysisTypes.map(async (analysisType) => {
        try {
          const result = await this.generateSingleAnalysis({
            text,
            analysisType,
            priority,
            useCache
          })
          return { analysisType, result, error: null }
        } catch (error) {
          return { 
            analysisType, 
            result: null, 
            error: error instanceof Error ? error.message : 'Unknown error' 
          }
        }
      })

      const responses = await Promise.all(promises)

      // Process results
      for (const response of responses) {
        if (response.result) {
          results[response.analysisType] = response.result
        } else {
          console.error(`Analysis failed for ${response.analysisType}:`, response.error)
          // Create fallback result for failed analysis
          results[response.analysisType] = this.createFallbackResult(response.analysisType, response.error || 'Unknown error')
        }
      }
    } else {
      // Sequential execution
      for (const analysisType of analysisTypes) {
        try {
          results[analysisType] = await this.generateSingleAnalysis({
            text,
            analysisType,
            priority,
            useCache
          })
        } catch (error) {
          console.error(`Analysis failed for ${analysisType}:`, error)
          results[analysisType] = this.createFallbackResult(
            analysisType, 
            error instanceof Error ? error.message : 'Unknown error'
          )
        }
      }
    }

    return results
  }

  async streamAnalysis(params: {
    text: string
    analysisType: AnalysisType
    provider?: AIProvider
    model?: AIModel
    onChunk?: (chunk: string) => void
    onComplete?: (result: AIAnalysisResult) => void
  }): Promise<ReadableStream> {
    const { text, analysisType, provider: preferredProvider, model: _preferredModel, onChunk, onComplete } = params

    // Select best provider and model
    const selectionCriteria: any = {
      urgency: 'normal',
      analysisType
    }
    if (preferredProvider !== undefined) {
      selectionCriteria.preferredProviders = [preferredProvider]
    }
    const selectedModel = selectOptimalProvider(selectionCriteria)
    const selectedProvider = selectedModel.includes('gpt') ? 'openai' : 'anthropic'

    // Get provider instance
    const providerInstance = this.providers.get(selectedProvider)
    if (!providerInstance) {
      throw new Error(`Provider ${selectedProvider} not available`)
    }

    const streamParams: any = {
      text,
      analysisType,
      model: selectedModel
    }
    if (onChunk !== undefined) {
      streamParams.onChunk = onChunk
    }
    if (onComplete !== undefined) {
      streamParams.onComplete = onComplete
    }
    return await providerInstance.streamAnalysis(streamParams)
  }

  private createFallbackResult(analysisType: AnalysisType, error: string): AIAnalysisResult {
    return {
      content: `Analysis failed: ${error}`,
      keyPoints: [`Error occurred during ${analysisType} analysis`],
      confidenceScore: 0.0,
      metadata: {
        modelUsed: 'gpt-4o-mini',
        processingTimeMs: 0,
        tokenUsage: { input: 0, output: 0, cost: 0 },
        qualityScore: 0.0,
        reviewRequired: true
      }
    }
  }

  async validateAnalysisQuality(result: AIAnalysisResult, analysisType: AnalysisType): Promise<{
    isValid: boolean
    issues: string[]
    recommendations: string[]
  }> {
    const issues: string[] = []
    const recommendations: string[] = []

    // Check content quality
    if (!result.content || result.content.length < 100) {
      issues.push('Content too short or missing')
    }

    // Check key points
    if (!result.keyPoints || result.keyPoints.length < 3) {
      issues.push('Insufficient key points identified')
      recommendations.push('Regenerate with focus on extracting more key insights')
    }

    // Check confidence score
    if (result.confidenceScore < 0.7) {
      issues.push('Low confidence score indicates uncertain analysis')
      recommendations.push('Consider using a different model or manual review')
    }

    // Type-specific validation
    switch (analysisType) {
      case 'govcon_impact':
        if (!result.businessImplications?.opportunities || result.businessImplications.opportunities.length === 0) {
          issues.push('Missing business opportunities analysis')
        }
        if (!result.businessImplications?.risks || result.businessImplications.risks.length === 0) {
          issues.push('Missing risk assessment')
        }
        break

      case 'compliance':
        if (!result.complianceRequirements?.mandatory || result.complianceRequirements.mandatory.length === 0) {
          issues.push('Missing mandatory compliance requirements')
        }
        if (!result.complianceRequirements?.deadlines || result.complianceRequirements.deadlines.length === 0) {
          recommendations.push('Consider adding deadline analysis')
        }
        break

      case 'policy_analysis':
        if (!result.policyAnalysis?.stakeholders || result.policyAnalysis.stakeholders.length === 0) {
          issues.push('Missing stakeholder analysis')
        }
        if (!result.policyAnalysis?.implications || result.policyAnalysis.implications.length === 0) {
          issues.push('Missing policy implications')
        }
        break

      case 'technical_implementation':
        if (!result.technicalImplementation?.systems || result.technicalImplementation.systems.length === 0) {
          issues.push('Missing systems requirements')
        }
        if (!result.technicalImplementation?.timeline) {
          recommendations.push('Add implementation timeline details')
        }
        break
    }

    return {
      isValid: issues.length === 0,
      issues,
      recommendations
    }
  }

  getProviderStats(): Record<AIProvider, {
    available: boolean
    models: string[]
    requestCount: number
    avgResponseTime: number
    successRate: number
  }> {
    const stats: Record<AIProvider, any> = {} as Record<AIProvider, any>

    const providerKeys: AIProvider[] = Array.from(this.providers.keys())
    for (const provider of providerKeys) {
      const instance = this.providers.get(provider)!
      stats[provider] = {
        available: true,
        models: instance.models,
        requestCount: 0, // TODO: Track in actual implementation
        avgResponseTime: 0, // TODO: Track in actual implementation
        successRate: 1.0 // TODO: Track in actual implementation
      }
    }

    return stats
  }

  getCacheStats(): {
    size: number
    hitRate: number
    entries: number
  } {
    return {
      size: this.cache.size,
      hitRate: 0, // TODO: Track in actual implementation
      entries: this.cache.size
    }
  }

  clearCache(): void {
    this.cache.clear()
  }

  /**
   * Enhanced analysis generation using the prompt engine
   * This method demonstrates integration with the new prompt engine
   */
  async generateAnalysisWithPromptEngine(params: {
    executiveOrderText: string
    analysisType: AnalysisType
    provider?: AIProvider
    model?: AIModel
    priority?: 'low' | 'normal' | 'high' | 'urgent'
    additionalContext?: Record<string, any>
  }): Promise<{
    result: AIAnalysisResult
    promptMetadata: {
      estimatedTokens: number
      expectedCost: number
      processingTime: number
      templateUsed: AnalysisType
    }
  }> {
    const {
      executiveOrderText,
      analysisType,
      provider: preferredProvider,
      model: _preferredModel,
      priority = 'normal',
      additionalContext = {}
    } = params

    // Prepare variables for prompt compilation
    const variables = {
      executiveOrderText,
      ...additionalContext
    }

    // Compile the prompt using the prompt engine
    const compiledPrompt = this.promptEngine.compilePrompt(analysisType, variables)

    // Select optimal provider
    const selectionCriteria: any = {
      urgency: priority === 'urgent' ? 'high' : priority === 'low' ? 'low' : 'normal',
      analysisType,
      requireHighReliability: priority === 'urgent'
    }
    if (preferredProvider !== undefined) {
      selectionCriteria.preferredProviders = [preferredProvider]
    }
    const selectedModel = selectOptimalProvider(selectionCriteria)
    const selectedProvider = selectedModel.includes('gpt') ? 'openai' : 'anthropic'

    // Get provider instance
    const providerInstance = this.providers.get(selectedProvider)
    if (!providerInstance) {
      throw new Error(`Provider ${selectedProvider} not available`)
    }

    // Generate analysis using the compiled prompt
    // Note: This would need to be adapted to use the compiled prompt directly
    // For now, we'll use the existing generateAnalysis method
    const result = await providerInstance.generateAnalysis({
      text: executiveOrderText,
      analysisType,
      model: selectedModel,
      temperature: priority === 'urgent' ? 0.3 : 0.7,
      maxTokens: priority === 'urgent' ? 2000 : 4000
    })

    // Process the response through the prompt engine for validation
    const processedResult = this.promptEngine.processResponse(
      JSON.stringify(result), 
      analysisType
    )

    return {
      result: processedResult,
      promptMetadata: {
        estimatedTokens: compiledPrompt.metadata.estimatedTokens,
        expectedCost: compiledPrompt.metadata.expectedCost,
        processingTime: compiledPrompt.metadata.processingTime,
        templateUsed: compiledPrompt.metadata.templateUsed
      }
    }
  }

  /**
   * Get prompt engine statistics and performance metrics
   */
  getPromptEngineStats(): {
    availableTemplates: AnalysisType[]
    cacheStats: {
      size: number
      maxSize: number
      hitRate: number
    }
  } {
    return {
      availableTemplates: this.promptEngine.getAvailableTemplates(),
      cacheStats: this.promptEngine.getCacheStats()
    }
  }

  /**
   * Clear prompt engine cache
   */
  clearPromptCache(): void {
    this.promptEngine.clearCache()
  }

  // =====================================================================
  // ORCHESTRATION SUPPORT METHODS
  // =====================================================================

  /**
   * Execute parallel analysis with retry and error recovery
   */
  private async executeParallelWithRetry(params: {
    text: string
    analysisTypes: AnalysisType[]
    priority: 'low' | 'normal' | 'high' | 'urgent'
    useCache: boolean
    jobId: string
    slaDeadline: Date
    onProgress?: (progress: number, jobId: string) => void
  }): Promise<Record<AnalysisType, AIAnalysisResult>> {
    const { text, analysisTypes, priority, useCache, jobId, slaDeadline, onProgress } = params
    const results: Record<AnalysisType, AIAnalysisResult> = {} as Record<AnalysisType, AIAnalysisResult>

    // Create timeout promise for SLA compliance
    let slaTimeoutHandle: NodeJS.Timeout | null = null
    const timeoutPromise = new Promise<never>((_, reject) => {
      const timeout = slaDeadline.getTime() - Date.now()
      slaTimeoutHandle = setTimeout(() => reject(new Error('SLA timeout exceeded')), timeout)
      this.activeTimeouts.add(slaTimeoutHandle)
    })

    // Execute analyses with exponential backoff retry
    const analysisPromises = analysisTypes.map(async (analysisType, index) => {
      let lastError: Error | null = null
      
      for (let attempt = 1; attempt <= this.MAX_RETRY_ATTEMPTS; attempt++) {
        try {
          // Check if we're approaching SLA deadline
          if (Date.now() > slaDeadline.getTime() - 60000) { // 1 minute buffer
            throw new Error(`SLA deadline approaching for ${analysisType}`)
          }

          const result = await this.generateSingleAnalysisWithProvider({
            text,
            analysisType,
            priority,
            useCache,
            attempt
          })

          // Update progress
          const progress = ((index + 1) / analysisTypes.length) * 100
          if (onProgress) onProgress(progress, jobId)

          return { analysisType, result, error: null }

        } catch (error) {
          lastError = error instanceof Error ? error : new Error('Unknown error')
          
          if (attempt < this.MAX_RETRY_ATTEMPTS) {
            // Exponential backoff
            const backoffMs = Math.min(1000 * Math.pow(2, attempt - 1), 10000)
            await new Promise(resolve => setTimeout(resolve, backoffMs))
            
            console.warn(`Retry ${attempt} for ${analysisType}:`, lastError.message)
          }
        }
      }

      // All retries failed, create fallback result
      console.error(`All retries failed for ${analysisType}:`, lastError?.message)
      const fallbackResult = this.createFallbackResult(analysisType, lastError?.message || 'All retries failed')
      
      return { analysisType, result: fallbackResult, error: lastError?.message || 'Unknown error' }
    })

    // Race between analysis completion and timeout
    try {
      const responses = await Promise.race([
        Promise.all(analysisPromises),
        timeoutPromise
      ])

      // Process successful results
      for (const response of responses) {
        results[response.analysisType] = response.result
      }

      return results

    } catch (error) {
      if (error instanceof Error && error.message.includes('SLA timeout')) {
        console.error('SLA timeout exceeded during parallel execution')
        // Return partial results if available
        for (const response of await Promise.allSettled(analysisPromises)) {
          if (response.status === 'fulfilled') {
            results[response.value.analysisType] = response.value.result
          }
        }
      }
      throw error
    } finally {
      // Clean up timeout to prevent memory leaks
      if (slaTimeoutHandle) {
        clearTimeout(slaTimeoutHandle)
        this.activeTimeouts.delete(slaTimeoutHandle)
      }
    }
  }

  /**
   * Enhanced single analysis with intelligent provider selection
   */
  private async generateSingleAnalysisWithProvider(params: {
    text: string
    analysisType: AnalysisType
    priority: 'low' | 'normal' | 'high' | 'urgent'
    useCache: boolean
    attempt: number
  }): Promise<AIAnalysisResult> {
    const { text, analysisType, priority, useCache: _useCache, attempt } = params

    // Smart provider selection based on analysis type and attempt
    const providerStrategy = this.selectProviderForAnalysis(analysisType, attempt)
    
    return await this.generateAnalysisWithPromptEngine({
      executiveOrderText: text,
      analysisType,
      provider: providerStrategy.provider,
      model: providerStrategy.model,
      priority,
      additionalContext: {
        attempt,
        strategy: providerStrategy.strategy
      }
    }).then(result => result.result)
  }

  /**
   * Smart provider selection based on analysis type and retry attempt
   */
  private selectProviderForAnalysis(analysisType: AnalysisType, attempt: number): {
    provider: AIProvider
    model: AIModel
    strategy: string
  } {
    // Provider optimization for different analysis types
    const providerPreferences: Record<AnalysisType, { primary: AIProvider, secondary: AIProvider }> = {
      'summary': { primary: 'openai', secondary: 'anthropic' },
      'govcon_impact': { primary: 'anthropic', secondary: 'openai' },
      'compliance': { primary: 'anthropic', secondary: 'openai' },
      'policy_analysis': { primary: 'anthropic', secondary: 'openai' },
      'technical_implementation': { primary: 'openai', secondary: 'anthropic' }
    }

    const preferences = providerPreferences[analysisType]
    
    // Use secondary provider on retry attempts
    const selectedProvider = attempt === 1 ? preferences.primary : preferences.secondary
    
    // Model selection based on provider and urgency
    const modelMap: Record<AIProvider, AIModel[]> = {
      'openai': ['gpt-4o', 'gpt-4o-mini'],
      'anthropic': ['claude-sonnet', 'claude-haiku']
    }

    const availableModels = modelMap[selectedProvider]
    const selectedModel = attempt === 1 ? availableModels[0]! : availableModels[1]!

    return {
      provider: selectedProvider,
      model: selectedModel,
      strategy: attempt === 1 ? 'primary-optimal' : 'secondary-fallback'
    }
  }

  /**
   * Calculate aggregated quality score across all analysis types
   */
  private async calculateAggregatedQuality(
    results: Record<AnalysisType, AIAnalysisResult>,
    analysisTypes: AnalysisType[]
  ): Promise<QualityScore> {
    const scores = analysisTypes.map(type => results[type])
    
    // Calculate individual quality dimensions
    const completeness = this.calculateCompleteness(scores, analysisTypes)
    const accuracy = this.calculateAccuracy(scores)
    const confidence = this.calculateConfidence(scores)
    const coherence = this.calculateCoherence(results, analysisTypes)
    const timeliness = 1.0 // Always 1.0 if completed within SLA

    const overall = (completeness + accuracy + confidence + coherence + timeliness) / 5

    // Determine if human review is required
    const reviewReasons: string[] = []
    let requiresHumanReview = false

    if (overall < this.QUALITY_THRESHOLD) {
      requiresHumanReview = true
      reviewReasons.push(`Overall quality score ${overall.toFixed(2)} below threshold ${this.QUALITY_THRESHOLD}`)
    }

    if (confidence < 0.8) {
      requiresHumanReview = true
      reviewReasons.push(`Low confidence score: ${confidence.toFixed(2)}`)
    }

    if (coherence < 0.8) {
      requiresHumanReview = true
      reviewReasons.push(`Low coherence between analysis types: ${coherence.toFixed(2)}`)
    }

    // Check for conflicting analysis
    const hasConflicts = this.detectAnalysisConflicts(results)
    if (hasConflicts) {
      requiresHumanReview = true
      reviewReasons.push('Conflicting analysis detected between types')
    }

    return {
      overall,
      completeness,
      accuracy,
      confidence,
      coherence,
      timeliness,
      requiresHumanReview,
      reviewReasons
    }
  }

  /**
   * Calculate completeness score based on required fields
   */
  private calculateCompleteness(scores: AIAnalysisResult[], _analysisTypes: AnalysisType[]): number {
    let totalFields = 0
    let populatedFields = 0

    for (const result of scores) {
      totalFields += 3 // content, keyPoints, metadata always required
      if (result.content) populatedFields++
      if (result.keyPoints && result.keyPoints.length > 0) populatedFields++
      if (result.metadata) populatedFields++

      // Type-specific field checks
      if (result.businessImplications) {
        totalFields += 3
        if (result.businessImplications.opportunities?.length) populatedFields++
        if (result.businessImplications.risks?.length) populatedFields++
        if (result.businessImplications.actionItems?.length) populatedFields++
      }

      if (result.complianceRequirements) {
        totalFields += 2
        if (result.complianceRequirements.mandatory?.length) populatedFields++
        if (result.complianceRequirements.deadlines?.length) populatedFields++
      }
    }

    return totalFields > 0 ? populatedFields / totalFields : 0
  }

  /**
   * Calculate accuracy based on content quality and relevance
   */
  private calculateAccuracy(scores: AIAnalysisResult[]): number {
    const accuracyScores = scores.map(result => {
      if (!result.content || result.content.length < 100) return 0.2
      if (result.confidenceScore < 0.5) return 0.3
      if (result.metadata.qualityScore < 0.6) return 0.4
      return result.metadata.qualityScore
    })

    return accuracyScores.reduce((sum, score) => sum + score, 0) / accuracyScores.length
  }

  /**
   * Calculate confidence based on AI model confidence scores
   */
  private calculateConfidence(scores: AIAnalysisResult[]): number {
    const confidenceScores = scores.map(result => result.confidenceScore)
    return confidenceScores.reduce((sum, score) => sum + score, 0) / confidenceScores.length
  }

  /**
   * Calculate coherence between different analysis types
   */
  private calculateCoherence(results: Record<AnalysisType, AIAnalysisResult>, _analysisTypes: AnalysisType[]): number {
    // Simple coherence check - could be enhanced with NLP similarity
    let coherenceScore = 1.0

    // Check for major inconsistencies
    if (results['govcon_impact'] && results['compliance']) {
      const impactRisks = results['govcon_impact'].businessImplications?.risks || []
      const complianceReqs = results['compliance'].complianceRequirements?.mandatory || []
      
      // If there are compliance requirements but no related risks mentioned, reduce coherence
      if (complianceReqs.length > 0 && impactRisks.length === 0) {
        coherenceScore -= 0.2
      }
    }

    return Math.max(0, coherenceScore)
  }

  /**
   * Detect conflicts between analysis types
   */
  private detectAnalysisConflicts(results: Record<AnalysisType, AIAnalysisResult>): boolean {
    // Simple conflict detection - could be enhanced
    const summaryContent = results['summary']?.content.toLowerCase() || ''
    const impactContent = results['govcon_impact']?.content.toLowerCase() || ''

    // Check for contradictory statements (basic keyword analysis)
    const positiveKeywords = ['benefit', 'opportunity', 'advantage', 'positive', 'improve']
    const negativeKeywords = ['risk', 'threat', 'disadvantage', 'negative', 'harm']

    const summaryPositive = positiveKeywords.some(keyword => summaryContent.includes(keyword))
    const summaryNegative = negativeKeywords.some(keyword => summaryContent.includes(keyword))
    const impactPositive = positiveKeywords.some(keyword => impactContent.includes(keyword))
    const impactNegative = negativeKeywords.some(keyword => impactContent.includes(keyword))

    // Simple conflict detection
    return (summaryPositive && !impactPositive && impactNegative) || 
           (summaryNegative && !impactNegative && impactPositive)
  }

  /**
   * Calculate total cost for all analyses
   */
  private calculateTotalCost(results: Record<AnalysisType, AIAnalysisResult>): number {
    return Object.values(results).reduce((total, result) => {
      return total + (result.metadata?.tokenUsage?.cost || 0)
    }, 0)
  }

  /**
   * Calculate provider usage distribution
   */
  private calculateProviderUsage(results: Record<AnalysisType, AIAnalysisResult>): Record<AIProvider, number> {
    const usage: Record<AIProvider, number> = { openai: 0, anthropic: 0 }
    
    Object.values(results).forEach(result => {
      const model = result.metadata.modelUsed
      if (model.includes('gpt')) {
        usage.openai++
      } else if (model.includes('claude')) {
        usage.anthropic++
      }
    })

    return usage
  }

  /**
   * Store analysis results in database
   */
  private async storeAnalysisResults(params: {
    executiveOrderId: string
    jobId: string
    results: Record<AnalysisType, AIAnalysisResult>
    qualityScore: QualityScore
    processingTime: number
  }): Promise<void> {
    const { executiveOrderId, jobId: _jobId, results, qualityScore: _qualityScore, processingTime: _processingTime } = params

    try {
      // Store each analysis result
      const analysisPromises = Object.entries(results).map(([analysisType, result]) => {
        return this.prisma.eoAnalysis.create({
          data: {
            executiveOrderId,
            analysisType: analysisType as AnalysisType,
            content: result.content,
            keyPoints: result.keyPoints,
            businessImplications: result.businessImplications as any,
            complianceRequirements: result.complianceRequirements as any,
            aiModel: result.metadata.modelUsed,
            confidenceScore: result.confidenceScore,
            processingTimeMs: result.metadata.processingTimeMs
          }
        })
      })

      await Promise.all(analysisPromises)

    } catch (error) {
      console.error('Failed to store analysis results:', error)
      // Don't throw - this shouldn't fail the entire analysis
    }
  }

  /**
   * Update processing statistics
   */
  private updateProcessingStats(result: ParallelExecutionResult): void {
    this.processingStats.totalProcessed++
    
    // Update average processing time
    const currentAvg = this.processingStats.averageTime
    const newTime = result.processingTime
    this.processingStats.averageTime = (currentAvg * (this.processingStats.totalProcessed - 1) + newTime) / this.processingStats.totalProcessed

    // Update success rate
    const successCount = result.qualityScore.overall >= this.QUALITY_THRESHOLD ? 1 : 0
    this.processingStats.successRate = (this.processingStats.successRate * (this.processingStats.totalProcessed - 1) + successCount) / this.processingStats.totalProcessed

    // Update quality distribution
    const qualityTier = this.getQualityTier(result.qualityScore.overall)
    this.processingStats.qualityDistribution[qualityTier] = (this.processingStats.qualityDistribution[qualityTier] || 0) + 1

    // Update provider performance
    Object.entries(result.providerUsage).forEach(([provider, count]) => {
      const providerStats = this.processingStats.providerPerformance[provider as AIProvider]
      providerStats.requests += count
      // Update other provider metrics...
    })
  }

  /**
   * Helper methods
   */
  private generateJobId(): string {
    return `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private initializeQualityScore(): QualityScore {
    return {
      overall: 0,
      completeness: 0,
      accuracy: 0,
      confidence: 0,
      coherence: 0,
      timeliness: 0,
      requiresHumanReview: false,
      reviewReasons: []
    }
  }

  private getQualityTier(score: number): string {
    if (score >= 0.9) return 'excellent'
    if (score >= 0.8) return 'good'
    if (score >= 0.7) return 'fair'
    return 'poor'
  }

  /**
   * Get active job status
   */
  getJobStatus(jobId: string): AnalysisOrchestration | null {
    return this.activeJobs.get(jobId) || null
  }

  /**
   * Get processing statistics
   */
  getProcessingStats(): ProcessingStats {
    return { ...this.processingStats }
  }

  /**
   * Get all active jobs
   */
  getActiveJobs(): AnalysisOrchestration[] {
    return Array.from(this.activeJobs.values())
  }

  /**
   * Cleanup all active timeouts and resources
   * Call this in test teardown to prevent memory leaks
   */
  cleanup(): void {
    // Clear all active timeouts
    for (const timeout of this.activeTimeouts) {
      clearTimeout(timeout)
    }
    this.activeTimeouts.clear()
  }
}