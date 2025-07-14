import { EventEmitter } from 'events'
import { PrismaClient } from '@prisma/client'
import { AnalysisEngine, ParallelExecutionResult } from './analysis-engine'
import { AnalysisType, AIProvider } from './types'
import { z } from 'zod'

const prisma = new PrismaClient()

// Bulk analysis interfaces
export interface BulkAnalysisJob {
  id: string
  userId: string
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'
  executiveOrders: {
    id: string
    title: string
    priority: 'low' | 'normal' | 'high' | 'urgent'
    status: 'pending' | 'processing' | 'completed' | 'failed'
    jobId?: string
    results?: ParallelExecutionResult
    error?: string
  }[]
  analysisTypes: AnalysisType[]
  batchOptions: {
    priority: 'low' | 'normal' | 'high' | 'urgent'
    maxConcurrency: number
    timeoutPerEO: number
    costBudget?: number
    failureStrategy: 'abort' | 'continue' | 'retry'
  }
  delivery?: {
    format: 'json' | 'csv' | 'pdf'
    webhook?: string
    email?: string
  }
  createdAt: Date
  startedAt?: Date
  completedAt?: Date
  progress: number
  results: {
    completed: number
    failed: number
    totalCost: number
    averageQuality: number
    processingTime: number
  }
  estimatedCompletion?: Date
}

export interface BulkCostEstimate {
  totalCost: number
  costPerEO: number
  estimatedTime: number
  breakdown: {
    analysisType: AnalysisType
    cost: number
    timeMinutes: number
  }[]
  recommendations: string[]
}

export interface BulkAnalysisResult {
  batchId: string
  status: string
  progress: number
  executiveOrders: any[]
  startedAt: Date
  estimatedCompletion: Date
  results: {
    completed: number
    failed: number
    totalCost: number
    averageQuality: number
  }
}

// Bulk analyzer for processing multiple Executive Orders
export class BulkAnalyzer extends EventEmitter {
  private analysisEngine: AnalysisEngine
  private activeBatches: Map<string, BulkAnalysisJob> = new Map()
  private processingQueue: Array<{ batchId: string; eoId: string; priority: number }> = []
  private maxConcurrentBatches = 3
  private activeBatchCount = 0

  constructor() {
    super()
    this.analysisEngine = new AnalysisEngine()
    this.setupEventHandlers()
  }

  /**
   * Setup event handlers
   */
  private setupEventHandlers(): void {
    this.analysisEngine.on('jobCompleted', (result: ParallelExecutionResult) => {
      this.handleJobCompleted(result)
    })

    this.analysisEngine.on('jobFailed', (data: { jobId: string; error: string }) => {
      this.handleJobFailed(data)
    })
  }

  /**
   * Estimate cost for bulk analysis
   */
  async estimateBatchCost(params: {
    executiveOrders: { id: string; fullText: string }[]
    analysisTypes?: AnalysisType[]
    batchOptions?: any
  }): Promise<BulkCostEstimate> {
    const { executiveOrders, analysisTypes = this.getDefaultAnalysisTypes(), batchOptions = {} } = params

    const costPerToken = 0.0001 // Average cost per token across providers
    const avgTokensPerEO = 15000 // Average tokens per Executive Order
    const avgTokensPerAnalysis = 2000 // Average tokens per analysis output

    const breakdown = analysisTypes.map(analysisType => {
      const inputTokens = executiveOrders.length * avgTokensPerEO
      const outputTokens = executiveOrders.length * avgTokensPerAnalysis
      const cost = (inputTokens + outputTokens * 3) * costPerToken // Output tokens cost 3x more
      const timeMinutes = executiveOrders.length * this.getEstimatedTimePerAnalysis(analysisType)

      return {
        analysisType,
        cost,
        timeMinutes
      }
    })

    const totalCost = breakdown.reduce((sum, item) => sum + item.cost, 0)
    const costPerEO = totalCost / executiveOrders.length
    const estimatedTime = Math.max(...breakdown.map(item => item.timeMinutes))

    const recommendations = this.generateCostRecommendations(totalCost, executiveOrders.length, analysisTypes)

    return {
      totalCost,
      costPerEO,
      estimatedTime,
      breakdown,
      recommendations
    }
  }

  /**
   * Create a new batch job
   */
  async createBatchJob(params: {
    userId: string
    executiveOrders: { id: string; title?: string; priority?: 'low' | 'normal' | 'high' | 'urgent' }[]
    analysisTypes?: AnalysisType[]
    batchOptions?: any
    delivery?: any
  }): Promise<BulkAnalysisJob> {
    const batchId = this.generateBatchId()
    
    const batchJob: BulkAnalysisJob = {
      id: batchId,
      userId: params.userId,
      status: 'pending',
      executiveOrders: params.executiveOrders.map(eo => ({
        id: eo.id,
        title: eo.title || '',
        priority: eo.priority || 'normal',
        status: 'pending'
      })),
      analysisTypes: params.analysisTypes || this.getDefaultAnalysisTypes(),
      batchOptions: {
        priority: 'normal',
        maxConcurrency: 5,
        timeoutPerEO: 300000, // 5 minutes
        failureStrategy: 'continue',
        ...params.batchOptions
      },
      delivery: params.delivery,
      createdAt: new Date(),
      progress: 0,
      results: {
        completed: 0,
        failed: 0,
        totalCost: 0,
        averageQuality: 0,
        processingTime: 0
      }
    }

    this.activeBatches.set(batchId, batchJob)

    // Store in database
    await this.storeBatchJob(batchJob)

    return batchJob
  }

  /**
   * Process a batch of Executive Orders
   */
  async processBatch(batchId: string): Promise<BulkAnalysisResult> {
    const batch = this.activeBatches.get(batchId)
    if (!batch) {
      throw new Error(`Batch ${batchId} not found`)
    }

    if (this.activeBatchCount >= this.maxConcurrentBatches) {
      throw new Error('Maximum concurrent batches reached. Please try again later.')
    }

    batch.status = 'processing'
    batch.startedAt = new Date()
    batch.estimatedCompletion = new Date(Date.now() + this.estimateBatchTime(batch))

    this.activeBatchCount++
    this.emit('batchStarted', { batchId, executiveOrders: batch.executiveOrders })

    try {
      // Process Executive Orders based on concurrency settings
      await this.processExecutiveOrders(batch)

      // Mark batch as completed
      batch.status = 'completed'
      batch.completedAt = new Date()
      batch.progress = 100

      this.emit('batchCompleted', {
        batchId,
        results: batch.results,
        performance: this.calculateBatchPerformance(batch)
      })

      // Handle delivery if specified
      if (batch.delivery) {
        await this.handleDelivery(batch)
      }

      return this.createBatchResult(batch)

    } catch (error) {
      batch.status = 'failed'
      batch.completedAt = new Date()
      
      this.emit('batchFailed', { batchId, error: error instanceof Error ? error.message : 'Unknown error' })
      
      throw error
    } finally {
      this.activeBatchCount--
      await this.updateBatchInDatabase(batch)
    }
  }

  /**
   * Process Executive Orders with concurrency control
   */
  private async processExecutiveOrders(batch: BulkAnalysisJob): Promise<void> {
    const concurrency = batch.batchOptions.maxConcurrency
    const pendingEOs = batch.executiveOrders.filter(eo => eo.status === 'pending')
    
    // Process in chunks based on concurrency
    for (let i = 0; i < pendingEOs.length; i += concurrency) {
      const chunk = pendingEOs.slice(i, i + concurrency)
      
      // Process chunk in parallel
      const promises = chunk.map(eo => this.processSingleEO(batch, eo))
      
      try {
        await Promise.all(promises)
      } catch (error) {
        if (batch.batchOptions.failureStrategy === 'abort') {
          throw error
        }
        // Continue processing with other strategies
      }

      // Update progress
      batch.progress = (batch.results.completed + batch.results.failed) / batch.executiveOrders.length * 100
      this.emit('batchProgress', this.createBatchProgressUpdate(batch))
    }
  }

  /**
   * Process a single Executive Order
   */
  private async processSingleEO(batch: BulkAnalysisJob, eo: any): Promise<void> {
    eo.status = 'processing'
    
    try {
      // Get Executive Order text
      const executiveOrder = await prisma.executiveOrder.findUnique({
        where: { id: eo.id },
        select: { id: true, title: true, fullText: true }
      })

      if (!executiveOrder || !executiveOrder.fullText) {
        throw new Error(`Executive Order ${eo.id} not found or has no text`)
      }

      // Start analysis
      const result = await this.analysisEngine.orchestrateParallelAnalysis({
        executiveOrderId: eo.id,
        text: executiveOrder.fullText,
        analysisTypes: batch.analysisTypes,
        priority: eo.priority,
        useCache: true,
        deadline: new Date(Date.now() + batch.batchOptions.timeoutPerEO),
        onProgress: (progress, jobId) => {
          eo.jobId = jobId
          this.emit('batchProgress', this.createBatchProgressUpdate(batch))
        }
      })

      // Store results
      eo.results = result
      eo.status = 'completed'
      batch.results.completed++
      batch.results.totalCost += result.totalCost
      batch.results.averageQuality = (batch.results.averageQuality * (batch.results.completed - 1) + result.qualityScore.overall) / batch.results.completed

    } catch (error) {
      eo.error = error instanceof Error ? error.message : 'Unknown error'
      eo.status = 'failed'
      batch.results.failed++

      // Handle failure strategy
      if (batch.batchOptions.failureStrategy === 'retry') {
        // Implement retry logic
        await this.retryEOProcessing(batch, eo)
      } else if (batch.batchOptions.failureStrategy === 'abort') {
        throw error
      }
      // 'continue' strategy just logs and continues
    }
  }

  /**
   * Retry processing for failed Executive Order
   */
  private async retryEOProcessing(batch: BulkAnalysisJob, eo: any): Promise<void> {
    const maxRetries = 3
    let retryCount = 0

    while (retryCount < maxRetries && eo.status === 'failed') {
      retryCount++
      
      try {
        await new Promise(resolve => setTimeout(resolve, 1000 * retryCount)) // Exponential backoff
        await this.processSingleEO(batch, eo)
        
        if (eo.status === 'completed') {
          batch.results.failed-- // Remove from failed count
          break
        }
      } catch (error) {
        if (retryCount === maxRetries) {
          console.error(`Failed to process EO ${eo.id} after ${maxRetries} retries:`, error)
        }
      }
    }
  }

  /**
   * Handle job completion
   */
  private handleJobCompleted(result: ParallelExecutionResult): void {
    // Find the batch containing this job
    for (const batch of this.activeBatches.values()) {
      const eo = batch.executiveOrders.find(eo => eo.jobId === result.jobId)
      if (eo) {
        eo.results = result
        eo.status = 'completed'
        this.emit('batchProgress', this.createBatchProgressUpdate(batch))
        break
      }
    }
  }

  /**
   * Handle job failure
   */
  private handleJobFailed(data: { jobId: string; error: string }): void {
    for (const batch of this.activeBatches.values()) {
      const eo = batch.executiveOrders.find(eo => eo.jobId === data.jobId)
      if (eo) {
        eo.error = data.error
        eo.status = 'failed'
        this.emit('batchProgress', this.createBatchProgressUpdate(batch))
        break
      }
    }
  }

  /**
   * Get batch status
   */
  async getBatchStatus(batchId: string, userId: string): Promise<BulkAnalysisJob | null> {
    const batch = this.activeBatches.get(batchId)
    if (batch && batch.userId === userId) {
      return batch
    }

    // Try to get from database
    try {
      const dbBatch = await this.getBatchFromDatabase(batchId, userId)
      return dbBatch
    } catch (error) {
      return null
    }
  }

  /**
   * Cancel batch processing
   */
  async cancelBatch(batchId: string, userId: string): Promise<{
    success: boolean
    error?: string
    status?: number
    cancelled?: number
    refund?: number
  }> {
    const batch = this.activeBatches.get(batchId)
    
    if (!batch) {
      return { success: false, error: 'Batch not found', status: 404 }
    }

    if (batch.userId !== userId) {
      return { success: false, error: 'Unauthorized', status: 403 }
    }

    if (batch.status === 'completed') {
      return { success: false, error: 'Cannot cancel completed batch', status: 400 }
    }

    // Cancel ongoing jobs
    let cancelledJobs = 0
    for (const eo of batch.executiveOrders) {
      if (eo.status === 'processing' && eo.jobId) {
        try {
          await this.analysisEngine.cancelJob(eo.jobId)
          cancelledJobs++
        } catch (error) {
          console.error(`Failed to cancel job ${eo.jobId}:`, error)
        }
      }
    }

    // Update batch status
    batch.status = 'cancelled'
    batch.completedAt = new Date()
    await this.updateBatchInDatabase(batch)

    // Calculate refund
    const refund = this.calculateRefund(batch)

    return {
      success: true,
      cancelled: cancelledJobs,
      refund
    }
  }

  /**
   * Get user's batch jobs
   */
  async getUserBatches(userId: string): Promise<BulkAnalysisJob[]> {
    const activeBatches = Array.from(this.activeBatches.values())
      .filter(batch => batch.userId === userId)

    // Also get from database
    const dbBatches = await this.getUserBatchesFromDatabase(userId)

    // Combine and deduplicate
    const allBatches = [...activeBatches]
    for (const dbBatch of dbBatches) {
      if (!allBatches.some(batch => batch.id === dbBatch.id)) {
        allBatches.push(dbBatch)
      }
    }

    return allBatches.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }

  /**
   * Get user batch statistics
   */
  async getUserBatchStats(userId: string): Promise<{
    totalBatches: number
    completedBatches: number
    failedBatches: number
    totalEOsProcessed: number
    totalCost: number
    averageQuality: number
  }> {
    const batches = await this.getUserBatches(userId)
    
    const totalBatches = batches.length
    const completedBatches = batches.filter(b => b.status === 'completed').length
    const failedBatches = batches.filter(b => b.status === 'failed').length
    const totalEOsProcessed = batches.reduce((sum, b) => sum + b.results.completed, 0)
    const totalCost = batches.reduce((sum, b) => sum + b.results.totalCost, 0)
    const averageQuality = totalEOsProcessed > 0 
      ? batches.reduce((sum, b) => sum + b.results.averageQuality * b.results.completed, 0) / totalEOsProcessed
      : 0

    return {
      totalBatches,
      completedBatches,
      failedBatches,
      totalEOsProcessed,
      totalCost,
      averageQuality
    }
  }

  /**
   * Helper methods
   */
  private getDefaultAnalysisTypes(): AnalysisType[] {
    return ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
  }

  private getEstimatedTimePerAnalysis(analysisType: AnalysisType): number {
    const timeMap: Record<AnalysisType, number> = {
      summary: 2,
      govcon_impact: 3,
      compliance: 4,
      policy_analysis: 3,
      technical_implementation: 5
    }
    return timeMap[analysisType] || 3
  }

  private generateCostRecommendations(totalCost: number, eoCount: number, analysisTypes: AnalysisType[]): string[] {
    const recommendations: string[] = []

    if (totalCost > 100) {
      recommendations.push('Consider processing in smaller batches to manage costs')
    }

    if (analysisTypes.length > 3) {
      recommendations.push('Consider reducing analysis types to lower costs')
    }

    if (eoCount > 20) {
      recommendations.push('Large batch detected. Consider using lower priority for cost savings')
    }

    return recommendations
  }

  private generateBatchId(): string {
    return `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private estimateBatchTime(batch: BulkAnalysisJob): number {
    const avgTimePerEO = 5 * 60 * 1000 // 5 minutes per EO
    const totalTime = batch.executiveOrders.length * avgTimePerEO
    const concurrencyFactor = batch.batchOptions.maxConcurrency
    return Math.ceil(totalTime / concurrencyFactor)
  }

  private calculateBatchPerformance(batch: BulkAnalysisJob): any {
    const totalTime = batch.completedAt && batch.startedAt 
      ? batch.completedAt.getTime() - batch.startedAt.getTime()
      : 0

    return {
      totalTime,
      averageTimePerEO: batch.results.completed > 0 ? totalTime / batch.results.completed : 0,
      successRate: batch.executiveOrders.length > 0 ? batch.results.completed / batch.executiveOrders.length : 0,
      costEfficiency: batch.results.totalCost > 0 ? batch.results.averageQuality / batch.results.totalCost : 0
    }
  }

  private createBatchResult(batch: BulkAnalysisJob): BulkAnalysisResult {
    return {
      batchId: batch.id,
      status: batch.status,
      progress: batch.progress,
      executiveOrders: batch.executiveOrders,
      startedAt: batch.startedAt || batch.createdAt,
      estimatedCompletion: batch.estimatedCompletion || new Date(),
      results: batch.results
    }
  }

  private createBatchProgressUpdate(batch: BulkAnalysisJob): any {
    return {
      batchId: batch.id,
      progress: batch.progress,
      completed: batch.results.completed,
      failed: batch.results.failed,
      total: batch.executiveOrders.length,
      status: batch.status,
      individual: batch.executiveOrders.reduce((acc, eo) => {
        acc[eo.id] = {
          progress: eo.status === 'completed' ? 100 : eo.status === 'processing' ? 50 : 0,
          status: eo.status,
          executiveOrderId: eo.id,
          title: eo.title
        }
        return acc
      }, {} as any)
    }
  }

  private calculateRefund(batch: BulkAnalysisJob): number {
    const completedCount = batch.results.completed
    const totalCount = batch.executiveOrders.length
    const refundPercentage = (totalCount - completedCount) / totalCount
    return batch.results.totalCost * refundPercentage
  }

  private async handleDelivery(batch: BulkAnalysisJob): Promise<void> {
    if (!batch.delivery) return

    try {
      switch (batch.delivery.format) {
        case 'json':
          await this.deliverAsJSON(batch)
          break
        case 'csv':
          await this.deliverAsCSV(batch)
          break
        case 'pdf':
          await this.deliverAsPDF(batch)
          break
      }
    } catch (error) {
      console.error('Delivery failed:', error)
    }
  }

  private async deliverAsJSON(batch: BulkAnalysisJob): Promise<void> {
    // Implementation for JSON delivery
  }

  private async deliverAsCSV(batch: BulkAnalysisJob): Promise<void> {
    // Implementation for CSV delivery
  }

  private async deliverAsPDF(batch: BulkAnalysisJob): Promise<void> {
    // Implementation for PDF delivery
  }

  // Database methods
  private async storeBatchJob(batch: BulkAnalysisJob): Promise<void> {
    // Implementation for storing batch in database
  }

  private async updateBatchInDatabase(batch: BulkAnalysisJob): Promise<void> {
    // Implementation for updating batch in database
  }

  private async getBatchFromDatabase(batchId: string, userId: string): Promise<BulkAnalysisJob | null> {
    // Implementation for retrieving batch from database
    return null
  }

  private async getUserBatchesFromDatabase(userId: string): Promise<BulkAnalysisJob[]> {
    // Implementation for retrieving user batches from database
    return []
  }
}