import { AnalysisType, AIAnalysisResult, AnalysisJob, AIProvider } from '../ai/types'

// SDK Configuration
export interface EODigestSDKConfig {
  apiKey: string
  baseUrl?: string
  timeout?: number
  retryAttempts?: number
  retryDelay?: number
  enableLogging?: boolean
}

// SDK Method Options
export interface AnalysisOptions {
  analysisTypes?: AnalysisType[]
  priority?: 'low' | 'normal' | 'high' | 'urgent'
  useCache?: boolean
  forceRegenerate?: boolean
  deadline?: Date
  preferredProviders?: AIProvider[]
  streamResponse?: boolean
  requireHumanReview?: boolean
  maxCostPerAnalysis?: number
}

export interface BulkAnalysisOptions {
  analysisTypes?: AnalysisType[]
  priority?: 'low' | 'normal' | 'high' | 'urgent'
  maxConcurrency?: number
  timeoutPerEO?: number
  costBudget?: number
  notificationWebhook?: string
  failureStrategy?: 'abort' | 'continue' | 'retry'
  delivery?: {
    format: 'json' | 'csv' | 'pdf'
    webhook?: string
    email?: string
  }
}

export interface QualityReview {
  rating: number
  feedback: string
  corrections?: any
  tags?: string[]
  recommendedActions?: string[]
}

export interface TimeRange {
  start: Date
  end: Date
}

// SDK Response Types
export interface AnalysisResult {
  jobId: string
  executiveOrder: {
    id: string
    title: string
    documentNumber: string
    publicationDate: Date
    president: string
  }
  analysis: {
    results: Record<AnalysisType, AIAnalysisResult>
    quality: QualityScore
    performance: PerformanceMetrics
    humanReview: {
      required: boolean
      reasons: string[]
    }
  }
  metadata: {
    timestamp: Date
    userId: string
    analysisEngine: string
    slaDeadline: Date
  }
}

export interface BulkAnalysisResult {
  batchId: string
  status: string
  progress: number
  executiveOrders: ExecutiveOrder[]
  estimates: BulkCostEstimate
  startedAt: Date
  estimatedCompletion: Date
  tracking: {
    statusUrl: string
    websocketUrl: string
  }
}

export interface JobStatus {
  jobId: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  progress: number
  analysisTypes: AnalysisType[]
  completedTypes: AnalysisType[]
  executiveOrder: any
  startedAt: Date
  completedAt?: Date
  slaDeadline: Date
  slaCompliant: boolean
  quality?: QualityScore
  retryCount: number
  errors: Record<string, string>
  performance: {
    processingTime: number
    estimatedCompletion?: Date
  }
  results?: Record<AnalysisType, AIAnalysisResult>
}

export interface QualityScore {
  overall: number
  completeness: number
  accuracy: number
  confidence: number
  coherence: number
  timeliness: number
  requiresHumanReview: boolean
  reviewReasons: string[]
}

export interface PerformanceMetrics {
  processingTime: number
  totalCost: number
  slaCompliant: boolean
  providerUsage: Record<AIProvider, number>
}

export interface BulkCostEstimate {
  totalCost: number
  costPerEO: number
  estimatedTime: number
  breakdown: any[]
  recommendations: string[]
}

export interface ExecutiveOrder {
  id: string
  title: string
  priority: 'low' | 'normal' | 'high' | 'urgent'
  status: string
}

export interface QualityMetrics {
  totalReviews: number
  averageRating: number
  reviewsByType: Record<AnalysisType, number>
  recentActivity: any[]
}

// Progress callback types
export type ProgressCallback = (progress: ProgressUpdate) => void
export type JobUpdateCallback = (update: JobUpdate) => void

export interface ProgressUpdate {
  type: 'progress'
  jobId: string
  timestamp: Date
  overall: {
    progress: number
    eta: Date
    status: string
    phase: string
  }
  analyses: Record<AnalysisType, {
    progress: number
    status: string
    quality: number
    provider: string
    model: string
    timeElapsed: number
    estimatedTimeRemaining: number
  }>
  performance: {
    processingTime: number
    slaRemaining: number
    costAccumulated: number
    throughput: number
    errorsCount: number
  }
}

export interface JobUpdate {
  type: 'job_started' | 'job_completed' | 'job_failed' | 'batch_started' | 'batch_completed'
  jobId?: string
  batchId?: string
  timestamp: Date
  data: any
}

// SDK Error Types
export class EODigestSDKError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public errorCode?: string,
    public details?: any
  ) {
    super(message)
    this.name = 'EODigestSDKError'
  }
}

export class AuthenticationError extends EODigestSDKError {
  constructor(message = 'Authentication failed') {
    super(message, 401, 'AUTH_ERROR')
  }
}

export class RateLimitError extends EODigestSDKError {
  constructor(message = 'Rate limit exceeded') {
    super(message, 429, 'RATE_LIMIT_ERROR')
  }
}

export class ValidationError extends EODigestSDKError {
  constructor(message: string, details?: any) {
    super(message, 400, 'VALIDATION_ERROR', details)
  }
}

// Main SDK Class
export class EODigestSDK {
  private config: Required<EODigestSDKConfig>
  private wsConnections: Map<string, WebSocket> = new Map()

  constructor(config: EODigestSDKConfig) {
    this.config = {
      baseUrl: 'https://api.eo-digest.com',
      timeout: 30000,
      retryAttempts: 3,
      retryDelay: 1000,
      enableLogging: false,
      ...config
    }

    this.validateConfig()
  }

  // =============================================================================
  // ANALYSIS METHODS
  // =============================================================================

  /**
   * Analyze a single Executive Order
   */
  async analyzeExecutiveOrder(
    executiveOrderId: string,
    options: AnalysisOptions = {}
  ): Promise<AnalysisResult> {
    const payload = {
      executiveOrderId,
      ...options
    }

    const response = await this.makeRequest('POST', '/ai/analyze', payload)
    return response as AnalysisResult
  }

  /**
   * Bulk analyze multiple Executive Orders
   */
  async bulkAnalyze(
    executiveOrders: ExecutiveOrder[],
    options: BulkAnalysisOptions = {}
  ): Promise<BulkAnalysisResult> {
    const payload = {
      executiveOrders,
      ...options
    }

    const response = await this.makeRequest('POST', '/ai/bulk-analyze', payload)
    return response as BulkAnalysisResult
  }

  /**
   * Get analysis job status
   */
  async getAnalysisStatus(jobId: string): Promise<JobStatus> {
    const response = await this.makeRequest('GET', `/ai/analysis-status/${jobId}`)
    return response as JobStatus
  }

  /**
   * Get bulk analysis status
   */
  async getBulkAnalysisStatus(batchId: string): Promise<any> {
    const response = await this.makeRequest('GET', `/ai/bulk-analyze?batchId=${batchId}`)
    return response
  }

  /**
   * Cancel analysis job
   */
  async cancelAnalysisJob(jobId: string): Promise<{ success: boolean; message: string }> {
    const response = await this.makeRequest('DELETE', `/ai/analysis-status/${jobId}`)
    return response as { success: boolean; message: string }
  }

  /**
   * Cancel bulk analysis
   */
  async cancelBulkAnalysis(batchId: string): Promise<{ success: boolean; message: string }> {
    const response = await this.makeRequest('DELETE', `/ai/bulk-analyze?batchId=${batchId}`)
    return response as { success: boolean; message: string }
  }

  /**
   * Retry failed analysis
   */
  async retryAnalysis(jobId: string, options?: { analysisTypes?: AnalysisType[]; priority?: string }): Promise<any> {
    const payload = {
      action: 'retry',
      options
    }

    const response = await this.makeRequest('PUT', `/ai/analysis-status/${jobId}`, payload)
    return response
  }

  // =============================================================================
  // REAL-TIME METHODS
  // =============================================================================

  /**
   * Subscribe to analysis progress updates
   */
  subscribeToProgress(jobId: string, callback: ProgressCallback): WebSocket {
    const wsUrl = `${this.config.baseUrl.replace('http', 'ws')}/api/ws/analysis?token=${this.config.apiKey}`
    const ws = new WebSocket(wsUrl)

    ws.onopen = () => {
      if (this.config.enableLogging) {
        console.log(`Connected to WebSocket for job ${jobId}`)
      }
      
      ws.send(JSON.stringify({
        type: 'subscribe',
        jobId
      }))
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'progress' && data.jobId === jobId) {
          callback(data as ProgressUpdate)
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error)
      }
    }

    ws.onerror = (error) => {
      console.error('WebSocket error:', error)
    }

    ws.onclose = () => {
      if (this.config.enableLogging) {
        console.log(`WebSocket connection closed for job ${jobId}`)
      }
      this.wsConnections.delete(jobId)
    }

    this.wsConnections.set(jobId, ws)
    return ws
  }

  /**
   * Subscribe to general job updates
   */
  subscribeToJobUpdates(callback: JobUpdateCallback): WebSocket {
    const wsUrl = `${this.config.baseUrl.replace('http', 'ws')}/api/ws/analysis?token=${this.config.apiKey}`
    const ws = new WebSocket(wsUrl)

    ws.onopen = () => {
      if (this.config.enableLogging) {
        console.log('Connected to job updates WebSocket')
      }
    }

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (['job_started', 'job_completed', 'job_failed', 'batch_started', 'batch_completed'].includes(data.type)) {
          callback(data as JobUpdate)
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error)
      }
    }

    ws.onerror = (error) => {
      console.error('WebSocket error:', error)
    }

    const connectionId = 'global_updates'
    this.wsConnections.set(connectionId, ws)
    return ws
  }

  /**
   * Unsubscribe from WebSocket connection
   */
  unsubscribe(jobId: string): void {
    const ws = this.wsConnections.get(jobId)
    if (ws) {
      ws.send(JSON.stringify({
        type: 'unsubscribe',
        jobId
      }))
      ws.close()
      this.wsConnections.delete(jobId)
    }
  }

  // =============================================================================
  // QUALITY METHODS
  // =============================================================================

  /**
   * Submit human review
   */
  async submitReview(
    jobId: string,
    analysisType: AnalysisType,
    review: QualityReview
  ): Promise<{ success: boolean; reviewId: string }> {
    const payload = {
      jobId,
      analysisType,
      review
    }

    const response = await this.makeRequest('POST', '/ai/quality/review', payload)
    return response as { success: boolean; reviewId: string }
  }

  /**
   * Get quality metrics
   */
  async getQualityMetrics(timeRange?: TimeRange): Promise<QualityMetrics> {
    const params = timeRange ? `?start=${timeRange.start.toISOString()}&end=${timeRange.end.toISOString()}` : ''
    const response = await this.makeRequest('GET', `/ai/quality/review${params}`)
    return response.stats as QualityMetrics
  }

  /**
   * Get reviews
   */
  async getReviews(filters?: {
    jobId?: string
    analysisType?: AnalysisType
    status?: string
    limit?: number
    offset?: number
  }): Promise<{ reviews: any[]; pagination: any; stats: any }> {
    const params = new URLSearchParams()
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined) {
          params.append(key, value.toString())
        }
      })
    }

    const response = await this.makeRequest('GET', `/ai/quality/review?${params}`)
    return response as { reviews: any[]; pagination: any; stats: any }
  }

  // =============================================================================
  // SYSTEM METHODS
  // =============================================================================

  /**
   * Get AI provider status
   */
  async getProviderStatus(provider?: AIProvider): Promise<{
    providers: any[]
    overall: any
    performance?: any
    recommendations: string[]
  }> {
    const params = provider ? `?provider=${provider}` : ''
    const response = await this.makeRequest('GET', `/ai/providers/status${params}`)
    return response as any
  }

  /**
   * Trigger provider health check
   */
  async triggerHealthCheck(provider?: AIProvider, fullCheck = false): Promise<{
    success: boolean
    checks: any[]
    timestamp: Date
  }> {
    const payload = { provider, fullCheck }
    const response = await this.makeRequest('POST', '/ai/providers/status', payload)
    return response as any
  }

  /**
   * Get system metrics
   */
  async getSystemMetrics(): Promise<{
    processing: any
    performance: any
    quality: any
    costs: any
  }> {
    const response = await this.makeRequest('GET', '/monitoring/dashboard')
    return response as any
  }

  // =============================================================================
  // UTILITY METHODS
  // =============================================================================

  /**
   * Validate configuration
   */
  private validateConfig(): void {
    if (!this.config.apiKey) {
      throw new AuthenticationError('API key is required')
    }

    if (!this.config.baseUrl) {
      throw new ValidationError('Base URL is required')
    }
  }

  /**
   * Make HTTP request with retry logic
   */
  private async makeRequest(
    method: string,
    endpoint: string,
    payload?: any
  ): Promise<any> {
    const url = `${this.config.baseUrl}/api${endpoint}`
    let lastError: Error

    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        const response = await this.executeRequest(method, url, payload)
        return response
      } catch (error) {
        lastError = error as Error

        if (error instanceof AuthenticationError || error instanceof ValidationError) {
          throw error // Don't retry auth or validation errors
        }

        if (attempt < this.config.retryAttempts) {
          await this.delay(this.config.retryDelay * attempt)
          continue
        }
      }
    }

    throw lastError!
  }

  /**
   * Execute HTTP request
   */
  private async executeRequest(
    method: string,
    url: string,
    payload?: any
  ): Promise<any> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.config.apiKey}`,
      'User-Agent': 'EO-Digest-SDK/1.0.0'
    }

    const options: RequestInit = {
      method,
      headers,
      body: payload ? JSON.stringify(payload) : undefined
    }

    if (this.config.enableLogging) {
      console.log(`${method} ${url}`, payload ? payload : '')
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), this.config.timeout)

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal
      })

      clearTimeout(timeoutId)

      if (!response.ok) {
        await this.handleErrorResponse(response)
      }

      const data = await response.json()

      if (this.config.enableLogging) {
        console.log(`Response:`, data)
      }

      return data
    } catch (error) {
      clearTimeout(timeoutId)
      
      if (error instanceof Error && error.name === 'AbortError') {
        throw new EODigestSDKError('Request timeout', 408, 'TIMEOUT_ERROR')
      }
      
      throw error
    }
  }

  /**
   * Handle error response
   */
  private async handleErrorResponse(response: Response): Promise<never> {
    let errorData: any = {}
    
    try {
      errorData = await response.json()
    } catch {
      // Response might not be JSON
    }

    const message = errorData.error || errorData.message || response.statusText
    const details = errorData.details || errorData.help

    switch (response.status) {
      case 401:
        throw new AuthenticationError(message)
      case 429:
        throw new RateLimitError(message)
      case 400:
        throw new ValidationError(message, details)
      default:
        throw new EODigestSDKError(message, response.status, errorData.code, details)
    }
  }

  /**
   * Delay utility
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Close all WebSocket connections
   */
  closeAllConnections(): void {
    for (const [jobId, ws] of this.wsConnections.entries()) {
      ws.close()
    }
    this.wsConnections.clear()
  }

  /**
   * Get SDK version
   */
  getVersion(): string {
    return '1.0.0'
  }

  /**
   * Get connection stats
   */
  getConnectionStats(): {
    activeConnections: number
    connections: string[]
  } {
    return {
      activeConnections: this.wsConnections.size,
      connections: Array.from(this.wsConnections.keys())
    }
  }
}

// Export convenience function
export function createEODigestSDK(config: EODigestSDKConfig): EODigestSDK {
  return new EODigestSDK(config)
}

// Export types for TypeScript users
export type {
  EODigestSDKConfig,
  AnalysisOptions,
  BulkAnalysisOptions,
  AnalysisResult,
  BulkAnalysisResult,
  JobStatus,
  QualityReview,
  QualityMetrics,
  ProgressUpdate,
  JobUpdate,
  TimeRange
}