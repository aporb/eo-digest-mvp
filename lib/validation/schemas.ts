/**
 * Centralized Zod Validation Schemas
 * Provides consistent input validation across all API endpoints
 */

import { z } from 'zod'

/**
 * Common/Reusable Schemas
 */

// UUID validation
export const uuidSchema = z.string().uuid('Invalid UUID format')

// Email validation
export const emailSchema = z.string().email('Invalid email format')

// URL validation
export const urlSchema = z.string().url('Invalid URL format')

// Date/time validation
export const dateTimeSchema = z.string().datetime('Invalid datetime format')
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)')

// Pagination
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().min(1).max(100).default(20)
})

// Common query parameters
export const searchQuerySchema = z.object({
  search: z.string().min(1).max(500).optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
})

/**
 * Executive Order Schemas
 */

export const createExecutiveOrderSchema = z.object({
  documentNumber: z.string()
    .min(1, 'Document number is required')
    .max(100, 'Document number too long')
    .regex(/^[A-Z0-9-]+$/, 'Document number must contain only uppercase letters, numbers, and hyphens'),
  title: z.string()
    .min(1, 'Title is required')
    .max(1000, 'Title too long'),
  signingDate: dateTimeSchema,
  publicationDate: dateTimeSchema,
  president: z.string()
    .min(1, 'President name is required')
    .max(200, 'President name too long'),
  fullText: z.string()
    .min(10, 'Full text must be at least 10 characters')
    .max(500000, 'Full text exceeds maximum length'),
  summary: z.string()
    .max(5000, 'Summary too long')
    .optional(),
  htmlUrl: urlSchema.optional(),
  pdfUrl: urlSchema.optional(),
  sourceSystem: z.string()
    .max(50, 'Source system name too long')
    .default('federal-register')
})

export const updateExecutiveOrderSchema = createExecutiveOrderSchema.partial()

export const executiveOrderQuerySchema = paginationSchema.extend({
  president: z.string().max(200).optional(),
  fromDate: dateTimeSchema.optional(),
  toDate: dateTimeSchema.optional(),
  search: z.string().min(1).max(500).optional(),
  hasAnalysis: z.coerce.boolean().optional()
})

/**
 * AI Analysis Schemas
 */

export const analysisTypeSchema = z.enum([
  'summary',
  'govcon_impact',
  'compliance',
  'policy_analysis',
  'technical_implementation'
])

export const aiProviderSchema = z.enum(['openai', 'anthropic'])

export const prioritySchema = z.enum(['low', 'normal', 'high', 'urgent'])

export const analyzeRequestSchema = z.object({
  executiveOrderId: z.string().min(1, 'Executive Order ID is required'),
  analysisTypes: z.array(analysisTypeSchema)
    .min(1, 'At least one analysis type is required')
    .max(5, 'Maximum 5 analysis types allowed')
    .optional(),
  priority: prioritySchema.default('normal'),
  useCache: z.boolean().default(true),
  forceRegenerate: z.boolean().default(false),
  deadline: dateTimeSchema.optional(),
  preferredProviders: z.array(aiProviderSchema)
    .min(1, 'At least one provider required if specified')
    .max(2, 'Maximum 2 providers allowed')
    .optional(),
  options: z.object({
    requireHumanReview: z.boolean().optional(),
    maxCostPerAnalysis: z.number()
      .positive('Cost must be positive')
      .max(100, 'Cost limit too high')
      .optional(),
    streamResponse: z.boolean().optional()
  }).optional()
}).refine(data => {
  // If deadline is provided, ensure it's in the future
  if (data.deadline) {
    const deadlineDate = new Date(data.deadline)
    return deadlineDate > new Date()
  }
  return true
}, {
  message: 'Deadline must be in the future',
  path: ['deadline']
})

export const bulkAnalyzeRequestSchema = z.object({
  executiveOrderIds: z.array(z.string().min(1))
    .min(1, 'At least one Executive Order ID required')
    .max(50, 'Maximum 50 Executive Orders per bulk request'),
  analysisTypes: z.array(analysisTypeSchema)
    .min(1, 'At least one analysis type is required')
    .optional(),
  priority: prioritySchema.default('normal'),
  options: z.object({
    maxConcurrent: z.number()
      .int()
      .positive()
      .max(10, 'Maximum 10 concurrent analyses')
      .default(5),
    stopOnError: z.boolean().default(false),
    requireHumanReview: z.boolean().optional()
  }).optional()
})

// Enhanced analysis schema for /api/executive-orders/[id]/analyses
export const enhancedAnalysisSchema = z.object({
  analysisTypes: z.array(analysisTypeSchema).optional(),
  priority: prioritySchema.default('normal'),
  useCache: z.boolean().default(true),
  forceRegenerate: z.boolean().default(false),
  preferredProviders: z.array(aiProviderSchema).optional(),
  useWorkflowIntegration: z.boolean().default(true),
  streamResponse: z.boolean().default(false),
  // Legacy support for manual analysis creation
  manualAnalysis: z.object({
    analysisType: analysisTypeSchema,
    content: z.string().min(1, 'Analysis content required'),
    keyPoints: z.array(z.string()).optional(),
    businessImplications: z.any().optional(),
    complianceRequirements: z.any().optional(),
    policyAnalysis: z.any().optional(),
    technicalImplementation: z.any().optional(),
    aiModel: z.string().default('manual'),
    confidenceScore: z.number().min(0).max(1).optional()
  }).optional()
})

// Analysis creation schema for /api/analyses POST
export const createAnalysisSchema = z.object({
  executiveOrderId: z.string().min(1, 'Executive Order ID required'),
  analysisType: analysisTypeSchema,
  content: z.string().min(1, 'Analysis content required'),
  keyPoints: z.array(z.string()).optional(),
  businessImplications: z.object({
    opportunities: z.array(z.string()).optional(),
    risks: z.array(z.string()).optional(),
    actionItems: z.array(z.string()).optional(),
    timeline: z.string().optional(),
    budgetImpact: z.string().optional(),
  }).optional(),
  complianceRequirements: z.object({
    mandatory: z.array(z.string()).optional(),
    recommended: z.array(z.string()).optional(),
    deadlines: z.array(z.object({
      requirement: z.string(),
      deadline: dateTimeSchema,
    })).optional(),
  }).optional(),
  aiModel: z.string().default('manual'),
  confidenceScore: z.number().min(0).max(1).optional(),
  processingTimeMs: z.number().int().positive().optional(),
})

// Analysis query schema for /api/analyses GET
export const analysisQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  executiveOrderId: z.string().optional(),
  analysisType: z.string().optional(),
  aiModel: z.string().optional(),
  minConfidence: z.coerce.number().min(0).max(1).optional(),
})

// Federal Register sync schema
export const federalRegisterSyncSchema = z.object({
  startDate: dateTimeSchema.optional(),
  endDate: dateTimeSchema.optional(),
  forceSync: z.coerce.boolean().default(false),
  limit: z.coerce.number().int().positive().max(1000).default(100),
})

/**
 * Monitoring Schemas
 */

export const alertQuerySchema = z.object({
  includeResolved: z.coerce.boolean().default(false),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  type: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).default(50),
})

/**
 * User Profile Schemas
 */

export const updateUserProfileSchema = z.object({
  organization: z.string()
    .min(1, 'Organization name required')
    .max(200, 'Organization name too long')
    .optional(),
  notificationPreferences: z.object({
    email: z.boolean().optional(),
    frequency: z.enum(['immediate', 'daily', 'weekly']).optional(),
    analysisComplete: z.boolean().optional(),
    newExecutiveOrder: z.boolean().optional()
  }).optional(),
  contentPreferences: z.object({
    favoriteTopics: z.array(z.string().max(100))
      .max(20, 'Maximum 20 favorite topics')
      .optional(),
    excludedTopics: z.array(z.string().max(100))
      .max(20, 'Maximum 20 excluded topics')
      .optional()
  }).optional()
})

/**
 * Subscription Schemas
 */

export const tierSchema = z.enum(['free', 'basic', 'pro', 'enterprise'])

export const createSubscriptionSchema = z.object({
  userId: z.string().min(1, 'User ID required'),
  tier: tierSchema,
  billingPeriod: z.enum(['monthly', 'annual']).default('monthly'),
  autoRenew: z.boolean().default(true)
})

/**
 * Monitoring & Quality Schemas
 */

export const qualityReviewSchema = z.object({
  analysisId: z.string().min(1, 'Analysis ID required'),
  reviewerNotes: z.string()
    .min(1, 'Reviewer notes required')
    .max(5000, 'Notes too long'),
  qualityScore: z.number()
    .min(0, 'Score must be between 0 and 1')
    .max(1, 'Score must be between 0 and 1'),
  approved: z.boolean(),
  issuesFound: z.array(z.object({
    category: z.enum(['accuracy', 'completeness', 'clarity', 'bias', 'other']),
    description: z.string().max(1000),
    severity: z.enum(['low', 'medium', 'high', 'critical'])
  })).optional()
})

export const dateRangeSchema = z.object({
  startDate: dateTimeSchema,
  endDate: dateTimeSchema
}).refine(data => {
  const start = new Date(data.startDate)
  const end = new Date(data.endDate)
  return start < end
}, {
  message: 'Start date must be before end date',
  path: ['endDate']
})

/**
 * API Key Schemas
 */

export const createAPIKeySchema = z.object({
  name: z.string()
    .min(1, 'API key name required')
    .max(100, 'Name too long'),
  tier: tierSchema.optional(),
  permissions: z.array(z.string().max(50))
    .min(1, 'At least one permission required')
    .max(20, 'Maximum 20 permissions')
    .optional(),
  expiresAt: dateTimeSchema.optional()
})

export const rotateAPIKeySchema = z.object({
  keyId: z.string().min(1, 'Key ID required')
})

/**
 * Federal Register Sync Schema
 */

export const syncFederalRegisterSchema = z.object({
  fromDate: dateSchema.optional(),
  toDate: dateSchema.optional(),
  forceRefresh: z.boolean().default(false),
  president: z.string().max(200).optional()
})

/**
 * Pipeline Trigger Schema
 */

export const triggerPipelineSchema = z.object({
  executiveOrderIds: z.array(z.string().min(1))
    .min(1, 'At least one Executive Order ID required')
    .max(100, 'Maximum 100 Executive Orders per pipeline'),
  stages: z.array(z.enum([
    'ingestion',
    'preprocessing',
    'analysis',
    'quality_check',
    'delivery'
  ])).optional(),
  priority: prioritySchema.default('normal'),
  options: z.object({
    skipCache: z.boolean().default(false),
    notifyOnComplete: z.boolean().default(true),
    webhookUrl: urlSchema.optional()
  }).optional()
})

export const pipelineTriggerRequestSchema = z.object({
  executiveOrderId: z.string().min(1, 'Executive Order ID is required'),
  analysisTypes: z.array(z.enum(['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']))
    .min(1, 'At least one analysis type is required')
    .max(5, 'Maximum 5 analysis types allowed'),
  priority: z.enum(['urgent', 'high', 'normal', 'low']).optional().default('normal'),
  deadline: z.string().datetime().optional(),
  options: z.object({
    forceRegenerate: z.boolean().optional().default(false),
    maxCost: z.number().positive().optional(),
    requesterUserId: z.string().optional()
  }).optional().default({})
})

export const webhookRequestSchema = z.object({
  eventType: z.enum(['executive_order.published', 'executive_order.updated']),
  executiveOrderId: z.string().min(1),
  priority: z.enum(['urgent', 'high', 'normal', 'low']).optional().default('normal'),
  timestamp: z.string().datetime(),
  source: z.string().default('federal_register'),
  metadata: z.record(z.unknown()).optional()
})

/**
 * Export all schemas
 */
export const schemas = {
  // Common
  uuid: uuidSchema,
  email: emailSchema,
  url: urlSchema,
  dateTime: dateTimeSchema,
  date: dateSchema,
  pagination: paginationSchema,
  searchQuery: searchQuerySchema,
  dateRange: dateRangeSchema,

  // Executive Orders
  createExecutiveOrder: createExecutiveOrderSchema,
  updateExecutiveOrder: updateExecutiveOrderSchema,
  executiveOrderQuery: executiveOrderQuerySchema,
  federalRegisterSync: federalRegisterSyncSchema,

  // AI Analysis
  analyzeRequest: analyzeRequestSchema,
  bulkAnalyzeRequest: bulkAnalyzeRequestSchema,
  enhancedAnalysis: enhancedAnalysisSchema,
  createAnalysis: createAnalysisSchema,
  analysisQuery: analysisQuerySchema,
  analysisType: analysisTypeSchema,
  aiProvider: aiProviderSchema,
  priority: prioritySchema,

  // Monitoring
  alertQuery: alertQuerySchema,

  // User Profile
  updateUserProfile: updateUserProfileSchema,

  // Subscription
  createSubscription: createSubscriptionSchema,
  tier: tierSchema,

  // Monitoring & Quality
  qualityReview: qualityReviewSchema,

  // API Keys
  createAPIKey: createAPIKeySchema,
  rotateAPIKey: rotateAPIKeySchema,

  // Federal Register
  syncFederalRegister: syncFederalRegisterSchema,

  // Pipeline
  triggerPipeline: triggerPipelineSchema,
  pipelineTriggerRequest: pipelineTriggerRequestSchema,
  webhookRequest: webhookRequestSchema
}

export default schemas
