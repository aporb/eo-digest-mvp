import { z } from 'zod'

// Executive Order validation schemas
export const ExecutiveOrderSchema = z.object({
  documentNumber: z.string().min(1, 'Document number is required'),
  title: z.string().min(1, 'Title is required'),
  signingDate: z.string().or(z.date()),
  publicationDate: z.string().or(z.date()),
  president: z.string().min(1, 'President is required'),
  fullText: z.string().min(100, 'Full text must be at least 100 characters'),
  summary: z.string().optional(),
  htmlUrl: z.string().url().optional(),
  pdfUrl: z.string().url().optional(),
  sourceSystem: z.string().min(1, 'Source system is required'),
})

export const CreateExecutiveOrderSchema = ExecutiveOrderSchema

export const UpdateExecutiveOrderSchema = ExecutiveOrderSchema.partial()

// AI Analysis validation schemas
export const EoAnalysisSchema = z.object({
  executiveOrderId: z.string().cuid(),
  analysisType: z.enum(['summary', 'govcon_impact', 'compliance', 'stakeholders', 'strategic_actions']),
  content: z.string().min(50, 'Analysis content must be at least 50 characters'),
  keyPoints: z.array(z.string()).optional(),
  businessImplications: z.record(z.unknown()).optional(),
  complianceRequirements: z.record(z.unknown()).optional(),
  aiModel: z.string().min(1, 'AI model is required'),
  confidenceScore: z.number().min(0).max(1).optional(),
  processingTimeMs: z.number().positive().optional(),
})

export const CreateAnalysisSchema = EoAnalysisSchema

// User validation schemas
export const UserSchema = z.object({
  email: z.string().email('Invalid email address'),
  subscriptionTier: z.enum(['free', 'premium', 'enterprise']).default('free'),
  organization: z.string().optional(),
  notificationPreferences: z.record(z.unknown()).default({}),
  contentPreferences: z.record(z.unknown()).default({}),
})

export const CreateUserSchema = UserSchema
export const UpdateUserSchema = UserSchema.partial()

// API request validation schemas
export const PaginationSchema = z.object({
  page: z.string().transform(Number).pipe(z.number().min(1)).default('1'),
  limit: z.string().transform(Number).pipe(z.number().min(1).max(100)).default('10'),
})

export const SearchQuerySchema = z.object({
  q: z.string().min(1, 'Search query is required'),
  type: z.enum(['all', 'orders', 'analyses']).default('all'),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  president: z.string().optional(),
}).merge(PaginationSchema)

export const FederalRegisterDocumentSchema = z.object({
  document_number: z.string(),
  title: z.string(),
  publication_date: z.string(),
  signing_date: z.string().optional(),
  full_text_xml_url: z.string().url().optional(),
  pdf_url: z.string().url().optional(),
  html_url: z.string().url().optional(),
  body_html_url: z.string().url().optional(),
  abstract: z.string().optional(),
  agencies: z.array(z.object({
    name: z.string(),
    id: z.number(),
  })).optional(),
  president: z.object({
    name: z.string(),
  }).optional(),
})

export const FederalRegisterResponseSchema = z.object({
  count: z.number(),
  description: z.string(),
  total_pages: z.number(),
  page: z.number(),
  per_page: z.number(),
  results: z.array(FederalRegisterDocumentSchema),
})

// Email tracking schemas
export const EmailDeliverySchema = z.object({
  userId: z.string().cuid(),
  executiveOrderId: z.string().cuid().optional(),
  subject: z.string().min(1, 'Subject is required'),
  templateUsed: z.string().optional(),
})

// Performance metrics schema
export const PerformanceMetricSchema = z.object({
  metricName: z.string().min(1, 'Metric name is required'),
  metricValue: z.number(),
  metricUnit: z.string().optional(),
  component: z.enum(['ingestion', 'analysis', 'delivery', 'api']).optional(),
  environment: z.enum(['development', 'staging', 'production']).default('production'),
})

// Error response schema
export const ErrorResponseSchema = z.object({
  error: z.string(),
  message: z.string(),
  details: z.record(z.unknown()).optional(),
})

// Success response schema
export const SuccessResponseSchema = z.object({
  success: z.boolean().default(true),
  data: z.unknown(),
  message: z.string().optional(),
})

export type ExecutiveOrder = z.infer<typeof ExecutiveOrderSchema>
export type CreateExecutiveOrder = z.infer<typeof CreateExecutiveOrderSchema>
export type UpdateExecutiveOrder = z.infer<typeof UpdateExecutiveOrderSchema>
export type EoAnalysis = z.infer<typeof EoAnalysisSchema>
export type CreateAnalysis = z.infer<typeof CreateAnalysisSchema>
export type User = z.infer<typeof UserSchema>
export type CreateUser = z.infer<typeof CreateUserSchema>
export type UpdateUser = z.infer<typeof UpdateUserSchema>
export type PaginationQuery = z.infer<typeof PaginationSchema>
export type SearchQuery = z.infer<typeof SearchQuerySchema>
export type FederalRegisterDocument = z.infer<typeof FederalRegisterDocumentSchema>
export type FederalRegisterResponse = z.infer<typeof FederalRegisterResponseSchema>
export type EmailDelivery = z.infer<typeof EmailDeliverySchema>
export type PerformanceMetric = z.infer<typeof PerformanceMetricSchema>
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>
export type SuccessResponse = z.infer<typeof SuccessResponseSchema>