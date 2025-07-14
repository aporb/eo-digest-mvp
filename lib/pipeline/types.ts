import { AnalysisType, AnalysisJob, AIAnalysisResult } from '../ai/types'

// Pipeline Job Status
export type PipelineJobStatus = 
  | 'pending'      // Job created, waiting to start
  | 'validating'   // Input validation in progress
  | 'queued'       // Validated and queued for processing
  | 'processing'   // AI analysis in progress
  | 'reviewing'    // Quality review in progress
  | 'completed'    // Successfully completed
  | 'failed'       // Failed with errors
  | 'cancelled'    // Manually cancelled
  | 'timeout'      // Timed out during processing

// Pipeline Priority Levels
export type PipelinePriority = 'urgent' | 'high' | 'normal' | 'low'

// Pipeline Job Interface
export interface PipelineJob {
  id: string
  executiveOrderId: string
  analysisTypes: AnalysisType[]
  status: PipelineJobStatus
  priority: PipelinePriority
  
  // Timestamps
  createdAt: Date
  startedAt?: Date
  completedAt?: Date
  deadline?: Date
  
  // Processing details
  assignedWorker?: string
  retryCount: number
  maxRetries: number
  
  // Results and errors
  results: Partial<Record<AnalysisType, AIAnalysisResult>>
  errors: Partial<Record<AnalysisType, string>>
  
  // Metadata
  metadata: {
    requesterUserId?: string
    source: 'auto' | 'manual' | 'api' | 'webhook'
    estimatedDuration: number
    actualDuration?: number
    costEstimate: number
    actualCost: number
    qualityThreshold: number
  }
}

// Pipeline Configuration
export interface PipelineConfig {
  maxConcurrentJobs: number
  jobTimeoutMs: number
  retryDelayMs: number
  maxRetries: number
  qualityThreshold: number
  humanReviewThreshold: number
  costLimit: number
  enableAutoRetry: boolean
  enableQualityControl: boolean
  enableCaching: boolean
}

// Pipeline Statistics
export interface PipelineStats {
  totalJobs: number
  completedJobs: number
  failedJobs: number
  averageProcessingTime: number
  averageCost: number
  averageQualityScore: number
  successRate: number
  currentLoad: number
  queueDepth: number
  activeWorkers: number
}

// Pipeline Event Types
export type PipelineEventType = 
  | 'job.created'
  | 'job.started'
  | 'job.progress'
  | 'job.completed'
  | 'job.failed'
  | 'job.cancelled'
  | 'job.timeout'
  | 'job.retry'
  | 'worker.assigned'
  | 'worker.released'
  | 'queue.full'
  | 'queue.empty'
  | 'system.overload'
  | 'system.recovery'

// Pipeline Event
export interface PipelineEvent {
  id: string
  type: PipelineEventType
  timestamp: Date
  jobId?: string
  workerId?: string
  data: Record<string, any>
  severity: 'info' | 'warning' | 'error' | 'critical'
}

// Pipeline Worker Interface
export interface PipelineWorker {
  id: string
  status: 'idle' | 'busy' | 'error' | 'offline'
  currentJobId?: string
  assignedAt?: Date
  capabilities: AnalysisType[]
  performance: {
    jobsCompleted: number
    averageTime: number
    successRate: number
    lastActivity: Date
  }
}

// Queue Management
export interface QueueManager {
  enqueue(job: PipelineJob): Promise<void>
  dequeue(workerId: string): Promise<PipelineJob | null>
  peek(): Promise<PipelineJob | null>
  size(): Promise<number>
  getJob(jobId: string): Promise<PipelineJob | null>
  updateJob(jobId: string, updates: Partial<PipelineJob>): Promise<void>
  removeJob(jobId: string): Promise<void>
  getJobsByStatus(status: PipelineJobStatus): Promise<PipelineJob[]>
  getPriorityJobs(priority: PipelinePriority): Promise<PipelineJob[]>
  cleanup(): Promise<void>
}

// State Manager Interface
export interface StateManager {
  getJob(jobId: string): Promise<PipelineJob | null>
  saveJob(job: PipelineJob): Promise<void>
  updateJobStatus(jobId: string, status: PipelineJobStatus, metadata?: Record<string, any>): Promise<void>
  addJobResult(jobId: string, analysisType: AnalysisType, result: AIAnalysisResult): Promise<void>
  addJobError(jobId: string, analysisType: AnalysisType, error: string): Promise<void>
  getJobHistory(jobId: string): Promise<PipelineEvent[]>
  recordEvent(event: PipelineEvent): Promise<void>
  getStats(timeWindow?: { start: Date; end: Date }): Promise<PipelineStats>
  cleanup(olderThan: Date): Promise<void>
}

// Orchestrator Interface
export interface PipelineOrchestrator {
  start(): Promise<void>
  stop(): Promise<void>
  submitJob(request: {
    executiveOrderId: string
    analysisTypes: AnalysisType[]
    priority?: PipelinePriority
    deadline?: Date
    options?: {
      forceRegenerate?: boolean
      maxCost?: number
      requesterUserId?: string
    }
  }): Promise<string>
  cancelJob(jobId: string): Promise<void>
  getJobStatus(jobId: string): Promise<PipelineJob | null>
  getStats(): Promise<PipelineStats>
  getActiveJobs(): Promise<PipelineJob[]>
  retryJob(jobId: string): Promise<void>
}

// Performance Monitor Interface
export interface PerformanceMonitor {
  recordJobStart(jobId: string): void
  recordJobComplete(jobId: string, results: Record<AnalysisType, AIAnalysisResult>): void
  recordJobError(jobId: string, error: string): void
  getMetrics(timeWindow?: { start: Date; end: Date }): Promise<{
    throughput: number
    latency: {
      p50: number
      p95: number
      p99: number
    }
    errorRate: number
    qualityScore: number
    costEfficiency: number
  }>
  isHealthy(): Promise<boolean>
  getAlerts(): Promise<Array<{
    type: string
    message: string
    severity: 'warning' | 'error' | 'critical'
    timestamp: Date
  }>>
}

// Cache Manager Interface
export interface CacheManager {
  get(key: string): Promise<AIAnalysisResult | null>
  set(key: string, value: AIAnalysisResult, ttl?: number): Promise<void>
  invalidate(pattern: string): Promise<void>
  clear(): Promise<void>
  getStats(): Promise<{
    hitRate: number
    missRate: number
    totalRequests: number
    cacheSize: number
  }>
}

// Notification Manager Interface
export interface NotificationManager {
  sendJobComplete(job: PipelineJob): Promise<void>
  sendJobFailed(job: PipelineJob, error: string): Promise<void>
  sendSystemAlert(alert: {
    type: string
    message: string
    severity: 'warning' | 'error' | 'critical'
    data?: Record<string, any>
  }): Promise<void>
  sendQualityAlert(job: PipelineJob, qualityScore: number): Promise<void>
}

// Pipeline Error Types
export class PipelineError extends Error {
  constructor(
    message: string,
    public jobId?: string,
    public type: 'validation' | 'processing' | 'timeout' | 'system' = 'system',
    public retryable: boolean = true
  ) {
    super(message)
    this.name = 'PipelineError'
  }
}

export class QueueFullError extends PipelineError {
  constructor(queueSize: number) {
    super(`Queue is full (${queueSize} jobs)`, undefined, 'system', true)
    this.name = 'QueueFullError'
  }
}

export class WorkerUnavailableError extends PipelineError {
  constructor() {
    super('No workers available to process job', undefined, 'system', true)
    this.name = 'WorkerUnavailableError'
  }
}

export class JobTimeoutError extends PipelineError {
  constructor(jobId: string, timeoutMs: number) {
    super(`Job ${jobId} timed out after ${timeoutMs}ms`, jobId, 'timeout', false)
    this.name = 'JobTimeoutError'
  }
}