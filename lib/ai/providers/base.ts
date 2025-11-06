import { AIProviderInterface, AIProvider, AIModel, AnalysisType, AIAnalysisResult, AIProviderError } from '../types'
import { AI_CONFIG } from '../config'

export abstract class BaseAIProvider implements AIProviderInterface {
  abstract name: AIProvider
  abstract models: AIModel[]

  protected validateInput(text: string, analysisType: AnalysisType): void {
    if (!text || text.trim().length === 0) {
      throw new AIProviderError('Input text cannot be empty', this.name, this.models[0]!, false)
    }

    if (!this.isValidAnalysisType(analysisType)) {
      throw new AIProviderError(`Invalid analysis type: ${analysisType}`, this.name, this.models[0]!, false)
    }

    // Check text length (approximate token count)
    const estimatedTokens = Math.ceil(text.length / 4)
    if (estimatedTokens > 100000) { // Conservative limit
      throw new AIProviderError('Input text is too long', this.name, this.models[0]!, false)
    }
  }

  protected isValidAnalysisType(analysisType: AnalysisType): boolean {
    const validTypes: AnalysisType[] = [
      'summary',
      'govcon_impact',
      'compliance',
      'policy_analysis',
      'technical_implementation'
    ]
    return validTypes.includes(analysisType)
  }

  protected calculateQualityScore(result: AIAnalysisResult): number {
    let score = 0.5 // Base score

    // Content quality checks
    if (result.content && result.content.length > 100) score += 0.1
    if (result.keyPoints && result.keyPoints.length >= 3) score += 0.1
    if (result.confidenceScore > 0.8) score += 0.1
    
    // Structured data completeness
    if (result.businessImplications) {
      if (result.businessImplications.opportunities.length > 0) score += 0.05
      if (result.businessImplications.risks.length > 0) score += 0.05
      if (result.businessImplications.actionItems.length > 0) score += 0.05
    }

    if (result.complianceRequirements) {
      if (result.complianceRequirements.mandatory.length > 0) score += 0.05
      if (result.complianceRequirements.deadlines.length > 0) score += 0.05
    }

    // Ensure score is between 0 and 1
    return Math.min(Math.max(score, 0), 1)
  }

  protected async withRetry<T>(
    operation: () => Promise<T>,
    maxRetries: number = AI_CONFIG.MAX_RETRIES
  ): Promise<T> {
    let lastError: Error
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await operation()
      } catch (error) {
        lastError = error as Error
        
        // Don't retry on certain errors
        if (error instanceof AIProviderError && !error.retryable) {
          throw error
        }
        
        if (attempt < maxRetries) {
          const delay = AI_CONFIG.RETRY_DELAY_MS * Math.pow(2, attempt) // Exponential backoff
          await new Promise(resolve => setTimeout(resolve, delay))
        }
      }
    }
    
    throw lastError!
  }

  protected estimateTokens(text: string): number {
    // Simple estimation: ~4 characters per token
    return Math.ceil(text.length / 4)
  }

  protected requiresHumanReview(result: AIAnalysisResult): boolean {
    return result.metadata.qualityScore < AI_CONFIG.HUMAN_REVIEW_THRESHOLD ||
           result.confidenceScore < AI_CONFIG.HUMAN_REVIEW_THRESHOLD
  }

  // Abstract methods that must be implemented by providers
  abstract generateAnalysis(params: {
    text: string
    analysisType: AnalysisType
    model?: AIModel
    temperature?: number
    maxTokens?: number
  }): Promise<AIAnalysisResult>

  abstract streamAnalysis(params: {
    text: string
    analysisType: AnalysisType
    model?: AIModel
    temperature?: number
    maxTokens?: number
    onChunk?: (chunk: string) => void
    onComplete?: (result: AIAnalysisResult) => void
  }): Promise<ReadableStream>

  abstract validateModel(model: AIModel): boolean
  abstract getCost(inputTokens: number, outputTokens: number, model: AIModel): number
  abstract getEstimatedTime(inputTokens: number, model: AIModel): number
}

// Provider Factory
export class AIProviderFactory {
  private static providers: Map<AIProvider, AIProviderInterface> = new Map()

  static registerProvider(provider: AIProviderInterface): void {
    this.providers.set(provider.name, provider)
  }

  static getProvider(name: AIProvider): AIProviderInterface {
    const provider = this.providers.get(name)
    if (!provider) {
      throw new Error(`AI provider '${name}' not found. Available providers: ${Array.from(this.providers.keys()).join(', ')}`)
    }
    return provider
  }

  static getAvailableProviders(): AIProvider[] {
    return Array.from(this.providers.keys())
  }

  static getAllProviders(): AIProviderInterface[] {
    return Array.from(this.providers.values())
  }
}