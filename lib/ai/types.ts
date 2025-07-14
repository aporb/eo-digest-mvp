import { z } from 'zod'

// AI Provider Types
export type AIProvider = 'openai' | 'anthropic'
export type AIModel = 'gpt-4o' | 'gpt-4o-mini' | 'claude-sonnet' | 'claude-haiku'

// Analysis Types
export const AnalysisTypeSchema = z.enum([
  'summary',
  'govcon_impact',
  'compliance',
  'policy_analysis',
  'technical_implementation'
])

export type AnalysisType = z.infer<typeof AnalysisTypeSchema>

// AI Response Schemas
export const BusinessImplicationsSchema = z.object({
  opportunities: z.array(z.string()),
  risks: z.array(z.string()),
  actionItems: z.array(z.string()),
  timeline: z.string(),
  budgetImpact: z.string().optional(),
  stakeholders: z.array(z.string()).optional()
})

export const ComplianceRequirementsSchema = z.object({
  mandatory: z.array(z.string()),
  recommended: z.array(z.string()),
  deadlines: z.array(z.object({
    requirement: z.string(),
    deadline: z.string(),
    criticality: z.enum(['high', 'medium', 'low'])
  })),
  penalties: z.array(z.string()).optional()
})

export const PolicyAnalysisSchema = z.object({
  precedents: z.array(z.string()),
  implications: z.array(z.string()),
  stakeholders: z.array(z.object({
    name: z.string(),
    impact: z.enum(['positive', 'negative', 'neutral']),
    influence: z.enum(['high', 'medium', 'low'])
  })),
  politicalContext: z.string()
})

export const TechnicalImplementationSchema = z.object({
  systems: z.array(z.string()),
  processes: z.array(z.string()),
  resources: z.array(z.string()),
  timeline: z.string(),
  complexity: z.enum(['low', 'medium', 'high']),
  prerequisites: z.array(z.string())
})

export const AIAnalysisResultSchema = z.object({
  content: z.string(),
  keyPoints: z.array(z.string()),
  confidenceScore: z.number().min(0).max(1),
  businessImplications: BusinessImplicationsSchema.optional(),
  complianceRequirements: ComplianceRequirementsSchema.optional(),
  policyAnalysis: PolicyAnalysisSchema.optional(),
  technicalImplementation: TechnicalImplementationSchema.optional(),
  metadata: z.object({
    modelUsed: z.string(),
    processingTimeMs: z.number(),
    tokenUsage: z.object({
      input: z.number(),
      output: z.number(),
      cost: z.number()
    }),
    qualityScore: z.number().min(0).max(1),
    reviewRequired: z.boolean()
  })
})

export type AIAnalysisResult = z.infer<typeof AIAnalysisResultSchema>

// AI Provider Interface
export interface AIProviderInterface {
  name: AIProvider
  models: AIModel[]
  
  generateAnalysis(params: {
    text: string
    analysisType: AnalysisType
    model?: AIModel
    temperature?: number
    maxTokens?: number
  }): Promise<AIAnalysisResult>
  
  streamAnalysis(params: {
    text: string
    analysisType: AnalysisType
    model?: AIModel
    temperature?: number
    maxTokens?: number
    onChunk?: (chunk: string) => void
    onComplete?: (result: AIAnalysisResult) => void
  }): Promise<ReadableStream>
  
  validateModel(model: AIModel): boolean
  getCost(inputTokens: number, outputTokens: number, model: AIModel): number
  getEstimatedTime(inputTokens: number, model: AIModel): number
}

// Provider Configuration
export interface AIProviderConfig {
  provider: AIProvider
  model: AIModel
  temperature: number
  maxTokens: number
  costPerInputToken: number
  costPerOutputToken: number
  avgResponseTimeMs: number
  reliability: number // 0-1 scale
}

// Analysis Request
export interface AnalysisRequest {
  executiveOrderId: string
  analysisTypes: AnalysisType[]
  priority: 'high' | 'normal' | 'low'
  deadline?: Date
  preferredProviders?: AIProvider[]
  options?: {
    forceRegenerate?: boolean
    requireHumanReview?: boolean
    maxCostPerAnalysis?: number
  }
}

// Analysis Job
export interface AnalysisJob {
  id: string
  request: AnalysisRequest
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'
  startedAt?: Date
  completedAt?: Date
  results?: Record<AnalysisType, AIAnalysisResult>
  errors?: Record<AnalysisType, string>
  totalCost: number
  provider: AIProvider
  model: AIModel
  qualityScore?: number
  slaCompliant?: boolean
  humanReviewRequired?: boolean
  retryCount?: number
  progress?: number
}

// Performance Metrics
export interface PerformanceMetrics {
  analysisCount: number
  averageProcessingTime: number
  successRate: number
  averageCost: number
  averageQualityScore: number
  providerPerformance: Record<AIProvider, {
    requests: number
    successRate: number
    avgResponseTime: number
    avgCost: number
    avgQuality: number
  }>
}

// Error Types
export class AIProviderError extends Error {
  constructor(
    message: string,
    public provider: AIProvider,
    public model: AIModel,
    public retryable: boolean = true
  ) {
    super(message)
    this.name = 'AIProviderError'
  }
}

export class AnalysisValidationError extends Error {
  constructor(
    message: string,
    public analysisType: AnalysisType,
    public validationErrors: z.ZodError
  ) {
    super(message)
    this.name = 'AnalysisValidationError'
  }
}