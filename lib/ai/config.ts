import { AIProvider, AIModel, AIProviderConfig, AnalysisType } from './types'

// Provider Models Configuration
export const AI_MODELS: Record<AIProvider, AIModel[]> = {
  openai: ['gpt-4o', 'gpt-4o-mini'],
  anthropic: ['claude-sonnet', 'claude-haiku']
}

// Cost Configuration (per 1K tokens)
export const MODEL_COSTS: Record<AIModel, { input: number; output: number }> = {
  'gpt-4o': { input: 0.03, output: 0.06 },
  'gpt-4o-mini': { input: 0.0015, output: 0.006 },
  'claude-sonnet': { input: 0.03, output: 0.15 },
  'claude-haiku': { input: 0.0025, output: 0.0125 }
}

// Performance Configuration
export const MODEL_PERFORMANCE: Record<AIModel, { avgResponseTimeMs: number; reliability: number }> = {
  'gpt-4o': { avgResponseTimeMs: 3000, reliability: 0.98 },
  'gpt-4o-mini': { avgResponseTimeMs: 1500, reliability: 0.96 },
  'claude-sonnet': { avgResponseTimeMs: 4000, reliability: 0.99 },
  'claude-haiku': { avgResponseTimeMs: 2000, reliability: 0.97 }
}

// Default Provider Configurations
export const DEFAULT_PROVIDER_CONFIGS: Record<AIModel, AIProviderConfig> = {
  'gpt-4o': {
    provider: 'openai',
    model: 'gpt-4o',
    temperature: 0.7,
    maxTokens: 4000,
    costPerInputToken: MODEL_COSTS['gpt-4o'].input / 1000,
    costPerOutputToken: MODEL_COSTS['gpt-4o'].output / 1000,
    avgResponseTimeMs: MODEL_PERFORMANCE['gpt-4o'].avgResponseTimeMs,
    reliability: MODEL_PERFORMANCE['gpt-4o'].reliability
  },
  'gpt-4o-mini': {
    provider: 'openai',
    model: 'gpt-4o-mini',
    temperature: 0.7,
    maxTokens: 4000,
    costPerInputToken: MODEL_COSTS['gpt-4o-mini'].input / 1000,
    costPerOutputToken: MODEL_COSTS['gpt-4o-mini'].output / 1000,
    avgResponseTimeMs: MODEL_PERFORMANCE['gpt-4o-mini'].avgResponseTimeMs,
    reliability: MODEL_PERFORMANCE['gpt-4o-mini'].reliability
  },
  'claude-sonnet': {
    provider: 'anthropic',
    model: 'claude-sonnet',
    temperature: 0.7,
    maxTokens: 4000,
    costPerInputToken: MODEL_COSTS['claude-sonnet'].input / 1000,
    costPerOutputToken: MODEL_COSTS['claude-sonnet'].output / 1000,
    avgResponseTimeMs: MODEL_PERFORMANCE['claude-sonnet'].avgResponseTimeMs,
    reliability: MODEL_PERFORMANCE['claude-sonnet'].reliability
  },
  'claude-haiku': {
    provider: 'anthropic',
    model: 'claude-haiku',
    temperature: 0.7,
    maxTokens: 4000,
    costPerInputToken: MODEL_COSTS['claude-haiku'].input / 1000,
    costPerOutputToken: MODEL_COSTS['claude-haiku'].output / 1000,
    avgResponseTimeMs: MODEL_PERFORMANCE['claude-haiku'].avgResponseTimeMs,
    reliability: MODEL_PERFORMANCE['claude-haiku'].reliability
  }
}

// Analysis Type to Model Mapping (optimized for quality vs cost)
export const ANALYSIS_TYPE_MODEL_PREFERENCES: Record<AnalysisType, AIModel[]> = {
  summary: ['gpt-4o-mini', 'claude-haiku', 'gpt-4o'], // Fast and cheap for summaries
  govcon_impact: ['gpt-4o', 'claude-sonnet', 'gpt-4o-mini'], // Business reasoning
  compliance: ['claude-sonnet', 'gpt-4o', 'claude-haiku'], // Legal reasoning
  policy_analysis: ['claude-sonnet', 'gpt-4o', 'gpt-4o-mini'], // Complex reasoning
  technical_implementation: ['gpt-4o', 'claude-sonnet', 'gpt-4o-mini'] // Technical detail
}

// Provider Selection Algorithm
export interface ProviderSelectionCriteria {
  urgency: 'high' | 'normal' | 'low'
  maxCost?: number
  analysisType: AnalysisType
  preferredProviders?: AIProvider[]
  requireHighReliability?: boolean
}

export function selectOptimalProvider(criteria: ProviderSelectionCriteria): AIModel {
  const { urgency, maxCost, analysisType, preferredProviders, requireHighReliability } = criteria
  
  // Get preferred models for this analysis type
  let candidateModels = ANALYSIS_TYPE_MODEL_PREFERENCES[analysisType]
  
  // Filter by preferred providers if specified
  if (preferredProviders?.length) {
    candidateModels = candidateModels.filter(model => {
      const config = DEFAULT_PROVIDER_CONFIGS[model]
      return preferredProviders.includes(config.provider)
    })
  }
  
  // Filter by reliability if required
  if (requireHighReliability) {
    candidateModels = candidateModels.filter(model => {
      const config = DEFAULT_PROVIDER_CONFIGS[model]
      return config.reliability >= 0.98
    })
  }
  
  // Filter by cost if specified
  if (maxCost) {
    candidateModels = candidateModels.filter(model => {
      const config = DEFAULT_PROVIDER_CONFIGS[model]
      // Estimate cost for typical analysis (2000 input + 1000 output tokens)
      const estimatedCost = (config.costPerInputToken * 2000) + (config.costPerOutputToken * 1000)
      return estimatedCost <= maxCost
    })
  }
  
  if (candidateModels.length === 0) {
    // Fallback to cheapest available model
    candidateModels = ['gpt-4o-mini']
  }
  
  // Select based on urgency
  switch (urgency) {
    case 'high':
      // Prioritize speed
      return candidateModels.reduce((fastest, current) => {
        const fastestConfig = DEFAULT_PROVIDER_CONFIGS[fastest]
        const currentConfig = DEFAULT_PROVIDER_CONFIGS[current]
        return currentConfig.avgResponseTimeMs < fastestConfig.avgResponseTimeMs ? current : fastest
      })
      
    case 'low':
      // Prioritize cost
      return candidateModels.reduce((cheapest, current) => {
        const cheapestConfig = DEFAULT_PROVIDER_CONFIGS[cheapest]
        const currentConfig = DEFAULT_PROVIDER_CONFIGS[current]
        const cheapestCost = cheapestConfig.costPerInputToken + cheapestConfig.costPerOutputToken
        const currentCost = currentConfig.costPerInputToken + currentConfig.costPerOutputToken
        return currentCost < cheapestCost ? current : cheapest
      })
      
    case 'normal':
    default:
      // Balance cost and speed
      return candidateModels.reduce((best, current) => {
        const bestConfig = DEFAULT_PROVIDER_CONFIGS[best]
        const currentConfig = DEFAULT_PROVIDER_CONFIGS[current]
        
        // Simple scoring: lower cost + faster response = better score
        const bestScore = (bestConfig.costPerInputToken + bestConfig.costPerOutputToken) * 1000 + 
                         bestConfig.avgResponseTimeMs / 1000
        const currentScore = (currentConfig.costPerInputToken + currentConfig.costPerOutputToken) * 1000 + 
                           currentConfig.avgResponseTimeMs / 1000
        
        return currentScore < bestScore ? current : best
      })
  }
}

// Environment Configuration
export const AI_CONFIG = {
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  DEFAULT_TEMPERATURE: 0.7,
  DEFAULT_MAX_TOKENS: 4000,
  MAX_RETRIES: 3,
  RETRY_DELAY_MS: 1000,
  TIMEOUT_MS: 30000,
  QUALITY_THRESHOLD: 0.8, // Minimum acceptable quality score
  HUMAN_REVIEW_THRESHOLD: 0.85 // Below this score requires human review
} as const

// Validate Configuration
export function validateAIConfig(): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  
  if (!AI_CONFIG.OPENAI_API_KEY) {
    errors.push('OPENAI_API_KEY environment variable is required')
  }
  
  if (!AI_CONFIG.ANTHROPIC_API_KEY) {
    errors.push('ANTHROPIC_API_KEY environment variable is required')
  }
  
  return {
    valid: errors.length === 0,
    errors
  }
}