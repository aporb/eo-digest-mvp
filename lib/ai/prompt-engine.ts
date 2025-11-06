import { z } from 'zod'
import { 
  AnalysisType, 
  AIAnalysisResult, 
  AIAnalysisResultSchema,
  AnalysisValidationError 
} from './types'

// Import all prompt templates
import { SUMMARY_PROMPT_TEMPLATE } from './prompts/summary'
import { GOVCON_IMPACT_PROMPT_TEMPLATE } from './prompts/govcon-impact'
import { COMPLIANCE_PROMPT_TEMPLATE } from './prompts/compliance'
import { POLICY_ANALYSIS_PROMPT_TEMPLATE } from './prompts/policy-analysis'
import { TECHNICAL_IMPLEMENTATION_PROMPT_TEMPLATE } from './prompts/technical-implementation'

/**
 * Template Variable Definition
 */
export interface TemplateVariable {
  name: string
  description: string
  required: boolean
  type: string
  validation?: z.ZodSchema
}

/**
 * Prompt Template Structure
 */
export interface PromptTemplate {
  analysisType: AnalysisType
  systemPrompt: string
  userPrompt: string
  variables: Array<{
    name: string
    description: string
    required: boolean
    type: string
    validation?: z.ZodSchema
  }>
  metadata: {
    targetLength: string
    expectedDuration: string
    optimalModels: string[]
    costTier: string
    qualityThreshold: number
    specialization?: string
  }
}

/**
 * Compiled Prompt Result
 */
export interface CompiledPrompt {
  systemPrompt: string
  userPrompt: string
  combinedPrompt: string
  metadata: {
    templateUsed: AnalysisType
    variablesProcessed: Record<string, any>
    compiledAt: Date
    estimatedTokens: number
    expectedCost: number
    processingTime: number
    optimizations?: {
      modelName: string
      optimizedAt: Date
    }
  }
}

/**
 * Variable Processing Context
 */
export interface VariableContext {
  [key: string]: any
}

/**
 * Prompt Engine Error Classes
 */
export class PromptEngineError extends Error {
  constructor(
    message: string,
    public templateType?: AnalysisType,
    public cause?: Error
  ) {
    super(message)
    this.name = 'PromptEngineError'
  }
}

export class VariableSubstitutionError extends PromptEngineError {
  constructor(
    message: string,
    public missingVariables: string[],
    public templateType: AnalysisType
  ) {
    super(message, templateType)
    this.name = 'VariableSubstitutionError'
  }
}

export class TemplateNotFoundError extends PromptEngineError {
  constructor(analysisType: AnalysisType) {
    super(`Template not found for analysis type: ${analysisType}`, analysisType)
    this.name = 'TemplateNotFoundError'
  }
}

/**
 * Main Prompt Engine Class
 * 
 * Responsible for:
 * - Template loading and management
 * - Variable substitution and validation
 * - Prompt compilation and optimization
 * - Response processing and validation
 * - Integration with AI providers
 */
export class PromptEngine {
  private templates: Map<AnalysisType, PromptTemplate> = new Map()
  private variablePattern = /\{\{(\w+)\}\}/g
  private compilationCache: Map<string, CompiledPrompt> = new Map()
  private maxCacheSize = 100

  constructor() {
    this.initializeTemplates()
  }

  /**
   * Initialize all prompt templates in the registry
   */
  private initializeTemplates(): void {
    const templates = [
      SUMMARY_PROMPT_TEMPLATE,
      GOVCON_IMPACT_PROMPT_TEMPLATE,
      COMPLIANCE_PROMPT_TEMPLATE,
      POLICY_ANALYSIS_PROMPT_TEMPLATE,
      TECHNICAL_IMPLEMENTATION_PROMPT_TEMPLATE
    ]

    for (const template of templates) {
      this.validateTemplate(template)
      this.templates.set(template.analysisType, template)
    }

    console.log(`Initialized ${this.templates.size} prompt templates`)
  }

  /**
   * Validate template structure and requirements
   */
  private validateTemplate(template: any): void {
    if (!template.analysisType || !template.systemPrompt || !template.userPrompt) {
      throw new PromptEngineError(
        'Template must have analysisType, systemPrompt, and userPrompt'
      )
    }

    if (!Array.isArray(template.variables)) {
      throw new PromptEngineError('Template variables must be an array')
    }

    // Validate that all variables in prompts are defined
    const definedVariables = new Set(template.variables.map((v: any) => v.name))
    const usedVariables = this.extractVariablesFromText(
      template.systemPrompt + ' ' + template.userPrompt
    )

    for (const usedVar of usedVariables) {
      if (!definedVariables.has(usedVar)) {
        throw new PromptEngineError(
          `Undefined variable '${usedVar}' used in template ${template.analysisType}`
        )
      }
    }
  }

  /**
   * Get available template types
   */
  getAvailableTemplates(): AnalysisType[] {
    return Array.from(this.templates.keys())
  }

  /**
   * Get template by analysis type
   */
  getTemplate(analysisType: AnalysisType): PromptTemplate {
    const template = this.templates.get(analysisType)
    if (!template) {
      throw new TemplateNotFoundError(analysisType)
    }
    return template
  }

  /**
   * Extract variable names from template text
   */
  private extractVariablesFromText(text: string): string[] {
    const variables: string[] = []
    let match

    // Reset regex state
    this.variablePattern.lastIndex = 0

    while ((match = this.variablePattern.exec(text)) !== null) {
      variables.push(match[1]!)
    }

    return Array.from(new Set(variables)) // Remove duplicates
  }

  /**
   * Validate variables against template requirements
   */
  private validateVariables(
    template: PromptTemplate,
    variables: VariableContext
  ): void {
    const errors: string[] = []

    for (const templateVar of template.variables) {
      const value = variables[templateVar.name]

      // Check required variables
      if (templateVar.required && (value === undefined || value === null)) {
        errors.push(`Required variable '${templateVar.name}' is missing`)
        continue
      }

      // Type validation
      if (value !== undefined && value !== null) {
        const expectedType = templateVar.type
        const actualType = typeof value

        // Only validate if type is one of the basic types
        if (['string', 'number', 'boolean', 'object'].includes(expectedType) && expectedType !== actualType) {
          errors.push(
            `Variable '${templateVar.name}' expected type ${expectedType}, got ${actualType}`
          )
        }

        // Custom validation if provided
        if (templateVar.validation) {
          try {
            templateVar.validation.parse(value)
          } catch (validationError) {
            errors.push(
              `Variable '${templateVar.name}' failed validation: ${
                validationError instanceof z.ZodError
                  ? validationError.errors.map(e => e.message).join(', ')
                  : String(validationError)
              }`
            )
          }
        }
      }
    }

    if (errors.length > 0) {
      throw new VariableSubstitutionError(
        `Variable validation failed: ${errors.join('; ')}`,
        errors.map(e => e.split("'")[1]).filter(Boolean) as string[],
        template.analysisType
      )
    }
  }

  /**
   * Escape special characters for AI safety
   */
  private escapeVariableValue(value: any): string {
    if (typeof value !== 'string') {
      value = String(value)
    }

    // Escape common injection patterns
    return value
      .replace(/\{\{/g, '\\{\\{')
      .replace(/\}\}/g, '\\}\\}')
      .replace(/```/g, '\\`\\`\\`')
      .replace(/<script/gi, '&lt;script')
      .replace(/javascript:/gi, 'javascript\\:')
      .trim()
  }

  /**
   * Substitute variables in template text
   */
  private substituteVariables(
    text: string,
    variables: VariableContext
  ): string {
    return text.replace(this.variablePattern, (_match, variableName) => {
      const value = variables[variableName]
      
      if (value === undefined || value === null) {
        throw new VariableSubstitutionError(
          `Variable '${variableName}' not found in context`,
          [variableName],
          'summary' // Default, will be overridden by caller
        )
      }

      return this.escapeVariableValue(value)
    })
  }

  /**
   * Generate cache key for compiled prompts
   */
  private generateCacheKey(
    analysisType: AnalysisType,
    variables: VariableContext
  ): string {
    const sortedVars = Object.keys(variables)
      .sort()
      .map(key => `${key}:${JSON.stringify(variables[key])}`)
      .join('|')
    
    return `${analysisType}:${sortedVars}`
  }

  /**
   * Estimate token count for text
   */
  private estimateTokens(text: string): number {
    // Conservative estimation: ~4 characters per token
    // More sophisticated implementations could use tiktoken or similar
    return Math.ceil(text.length / 4)
  }

  /**
   * Estimate cost based on token count and model
   */
  private estimateCost(tokens: number, model?: string): number {
    // Default cost estimation - can be refined with actual model costs
    const costPerToken = model?.includes('gpt-4') ? 0.00003 : 0.000015
    return tokens * costPerToken
  }

  /**
   * Compile a prompt template with variables
   * 
   * @param analysisType Type of analysis to compile
   * @param variables Variable context for substitution
   * @param useCache Whether to use compilation cache
   * @returns Compiled prompt ready for AI processing
   */
  compilePrompt(
    analysisType: AnalysisType,
    variables: VariableContext,
    useCache: boolean = true
  ): CompiledPrompt {
    const startTime = Date.now()

    // Check cache first
    const cacheKey = this.generateCacheKey(analysisType, variables)
    if (useCache && this.compilationCache.has(cacheKey)) {
      return this.compilationCache.get(cacheKey)!
    }

    try {
      // Get and validate template
      const template = this.getTemplate(analysisType)
      this.validateVariables(template, variables)

      // Substitute variables
      const systemPrompt = this.substituteVariables(template.systemPrompt, variables)
      const userPrompt = this.substituteVariables(template.userPrompt, variables)
      const combinedPrompt = `${systemPrompt}\n\n${userPrompt}`

      // Calculate metrics
      const estimatedTokens = this.estimateTokens(combinedPrompt)
      const expectedCost = this.estimateCost(estimatedTokens)
      const processingTime = Date.now() - startTime

      const compiledPrompt: CompiledPrompt = {
        systemPrompt,
        userPrompt,
        combinedPrompt,
        metadata: {
          templateUsed: analysisType,
          variablesProcessed: { ...variables },
          compiledAt: new Date(),
          estimatedTokens,
          expectedCost,
          processingTime
        }
      }

      // Cache the result (with size limit)
      if (useCache) {
        if (this.compilationCache.size >= this.maxCacheSize) {
          // Remove oldest entry (simple FIFO)
          const firstKey = this.compilationCache.keys().next().value
          if (firstKey !== undefined) {
            this.compilationCache.delete(firstKey)
          }
        }
        this.compilationCache.set(cacheKey, compiledPrompt)
      }

      return compiledPrompt

    } catch (error) {
      if (error instanceof PromptEngineError) {
        throw error
      }
      
      throw new PromptEngineError(
        `Failed to compile prompt for ${analysisType}: ${error}`,
        analysisType,
        error as Error
      )
    }
  }

  /**
   * Process and validate AI response
   * 
   * @param rawResponse Raw text response from AI
   * @param analysisType Type of analysis performed
   * @returns Validated and typed analysis result
   */
  processResponse(
    rawResponse: string,
    analysisType: AnalysisType
  ): AIAnalysisResult {
    try {
      // Clean and parse JSON response
      const cleanedResponse = this.cleanJsonResponse(rawResponse)
      let parsedResponse: any

      try {
        parsedResponse = JSON.parse(cleanedResponse)
      } catch (parseError) {
        throw new AnalysisValidationError(
          `Invalid JSON response from AI`,
          analysisType,
          parseError as z.ZodError
        )
      }

      // Validate response structure
      const validatedResult = AIAnalysisResultSchema.parse(parsedResponse)

      // Add processing metadata if missing
      if (!validatedResult.metadata) {
        validatedResult.metadata = {
          modelUsed: 'unknown',
          processingTimeMs: 0,
          tokenUsage: { input: 0, output: 0, cost: 0 },
          qualityScore: this.calculateQualityScore(validatedResult),
          reviewRequired: validatedResult.confidenceScore < 0.85
        }
      }

      // Calculate quality score if not provided
      if (!validatedResult.metadata.qualityScore) {
        validatedResult.metadata.qualityScore = this.calculateQualityScore(validatedResult)
      }

      // Determine if human review is required
      validatedResult.metadata.reviewRequired = 
        validatedResult.confidenceScore < 0.85 ||
        validatedResult.metadata.qualityScore < 0.8

      return validatedResult

    } catch (error) {
      if (error instanceof z.ZodError) {
        throw new AnalysisValidationError(
          `Response validation failed for ${analysisType}`,
          analysisType,
          error
        )
      }

      throw new PromptEngineError(
        `Failed to process response for ${analysisType}: ${error}`,
        analysisType,
        error as Error
      )
    }
  }

  /**
   * Clean JSON response from AI (remove markdown, fix common issues)
   */
  private cleanJsonResponse(response: string): string {
    // Remove markdown code blocks
    let cleaned = response.replace(/```json\s*/gi, '').replace(/```\s*/g, '')
    
    // Remove leading/trailing whitespace
    cleaned = cleaned.trim()
    
    // Find the first { and last } to extract JSON
    const firstBrace = cleaned.indexOf('{')
    const lastBrace = cleaned.lastIndexOf('}')
    
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1)
    }
    
    // Fix common JSON issues
    cleaned = cleaned
      .replace(/,\s*}/g, '}') // Remove trailing commas
      .replace(/,\s*]/g, ']') // Remove trailing commas in arrays
      .replace(/\n\s*\n/g, '\n') // Remove extra newlines
    
    return cleaned
  }

  /**
   * Calculate quality score for analysis result
   */
  private calculateQualityScore(result: AIAnalysisResult): number {
    let score = 0.5 // Base score

    // Content quality checks
    if (result.content && result.content.length > 200) score += 0.1
    if (result.keyPoints && result.keyPoints.length >= 4) score += 0.1
    if (result.confidenceScore > 0.8) score += 0.1
    
    // Structured data completeness
    if (result.businessImplications) {
      if (result.businessImplications.opportunities?.length > 0) score += 0.05
      if (result.businessImplications.risks?.length > 0) score += 0.05
      if (result.businessImplications.actionItems?.length > 0) score += 0.05
      if (result.businessImplications.timeline) score += 0.05
    }

    if (result.complianceRequirements) {
      if (result.complianceRequirements.mandatory?.length > 0) score += 0.05
      if (result.complianceRequirements.deadlines?.length > 0) score += 0.05
    }

    if (result.policyAnalysis) {
      if (result.policyAnalysis.stakeholders?.length > 0) score += 0.05
      if (result.policyAnalysis.precedents?.length > 0) score += 0.05
    }

    if (result.technicalImplementation) {
      if (result.technicalImplementation.systems?.length > 0) score += 0.05
      if (result.technicalImplementation.processes?.length > 0) score += 0.05
    }

    // Ensure score is between 0 and 1
    return Math.min(Math.max(score, 0), 1)
  }

  /**
   * Batch compile multiple prompts
   */
  async batchCompilePrompts(
    requests: Array<{
      analysisType: AnalysisType
      variables: VariableContext
    }>
  ): Promise<CompiledPrompt[]> {
    const results: CompiledPrompt[] = []
    const errors: string[] = []

    for (const request of requests) {
      try {
        const compiled = this.compilePrompt(request.analysisType, request.variables)
        results.push(compiled)
      } catch (error) {
        errors.push(`${request.analysisType}: ${error}`)
      }
    }

    if (errors.length > 0) {
      console.warn(`Batch compilation had ${errors.length} errors:`, errors)
    }

    return results
  }

  /**
   * Clear compilation cache
   */
  clearCache(): void {
    this.compilationCache.clear()
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    size: number
    maxSize: number
    hitRate: number
  } {
    // This is a simplified implementation
    // In production, you'd want to track hit/miss ratios
    return {
      size: this.compilationCache.size,
      maxSize: this.maxCacheSize,
      hitRate: 0 // Would need additional tracking to calculate
    }
  }

  /**
   * Optimize template for specific models
   */
  optimizeForModel(
    prompt: CompiledPrompt,
    modelName: string
  ): CompiledPrompt {
    // Model-specific optimizations could include:
    // - Adjusting prompt structure for different models
    // - Adding model-specific instructions
    // - Optimizing token usage
    
    // For now, return the prompt as-is
    // This can be extended with model-specific logic
    return {
      ...prompt,
      metadata: {
        ...prompt.metadata,
        // Add optimization metadata as a separate field
        optimizations: {
          modelName,
          optimizedAt: new Date()
        }
      }
    }
  }

  /**
   * Get template performance metrics
   */
  getTemplateMetrics(analysisType: AnalysisType): {
    averageTokens: number
    averageCost: number
    qualityThreshold: number
    optimalModels: string[]
  } {
    const template = this.getTemplate(analysisType)
    
    return {
      averageTokens: 0, // Would be calculated from historical data
      averageCost: 0, // Would be calculated from historical data
      qualityThreshold: template.metadata.qualityThreshold,
      optimalModels: template.metadata.optimalModels
    }
  }
}

// Singleton instance for application use
export const promptEngine = new PromptEngine()

// Export additional types for external use
export type {
  PromptTemplate as PromptTemplateType,
  CompiledPrompt as CompiledPromptType,
  VariableContext as VariableContextType,
  TemplateVariable as TemplateVariableType
}