import { 
  PipelineOrchestrator, 
  PipelineJob, 
  PipelineJobStatus, 
  PipelinePriority, 
  PipelineStats,
  PipelineConfig,
  PipelineError,
  QueueFullError,
  WorkerUnavailableError,
  JobTimeoutError
} from './types'
import { AnalysisType, AIAnalysisResult } from '../ai/types'
import { AnalysisEngine } from '../ai/analysis-engine'
import { MemoryQueueManager } from './queue'
import { DatabaseStateManager } from './state-manager'
import { PrismaClient } from '@prisma/client'

// Enhanced Workflow States for 30-minute SLA compliance
export type WorkflowState = 'pending' | 'validated' | 'prioritized' | 'analyzing' | 'reviewing' | 'published' | 'failed'

export interface WorkflowProgress {
  jobId: string
  state: WorkflowState
  progress: number // 0-100
  analysisResults: Partial<Record<AnalysisType, AIAnalysisResult>>
  slaDeadline: Date
  timeRemaining: number
  completedSteps: number
  totalSteps: number
}

export class WorkflowOrchestrator implements PipelineOrchestrator {
  private isRunning = false
  private workers: Map<string, NodeJS.Timeout> = new Map()
  private analysisEngine: AnalysisEngine
  private queueManager: MemoryQueueManager
  private stateManager: DatabaseStateManager
  private config: PipelineConfig
  private prisma: PrismaClient

  // SLA tracking and monitoring
  private slaTracker: Map<string, {
    deadline: Date
    startTime: Date
    checkpoints: Record<WorkflowState, Date>
    warningThresholds: number[]
  }> = new Map()

  constructor(config?: Partial<PipelineConfig>) {
    this.config = {
      maxConcurrentJobs: 10, // Increased for parallel processing
      jobTimeoutMs: 1800000, // 30 minutes total SLA
      retryDelayMs: 3000, // Faster retry for SLA compliance
      maxRetries: 2, // Fewer retries to stay within SLA
      qualityThreshold: 0.7,
      humanReviewThreshold: 0.85,
      costLimit: 15.0,
      enableAutoRetry: true,
      enableQualityControl: true,
      enableCaching: true,
      ...config
    }

    this.analysisEngine = new AnalysisEngine()
    this.queueManager = new MemoryQueueManager(1000)
    this.stateManager = new DatabaseStateManager()
    this.prisma = new PrismaClient()
  }

  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('Workflow orchestrator already running')
      return
    }

    console.log('Starting workflow orchestrator...')
    
    // Initialize queue manager with persisted jobs
    await this.queueManager.initialize()
    
    this.isRunning = true

    // Start worker processes
    for (let i = 0; i < this.config.maxConcurrentJobs; i++) {
      const workerId = `worker-${i + 1}`
      this.startWorker(workerId)
    }

    // Start monitoring and cleanup processes
    this.startMonitoring()
    this.startCleanup()

    console.log(`Workflow orchestrator started with ${this.config.maxConcurrentJobs} workers`)
  }

  async stop(): Promise<void> {
    if (!this.isRunning) {
      return
    }

    console.log('Stopping workflow orchestrator...')
    this.isRunning = false

    // Stop all workers
    for (const [workerId, timer] of this.workers) {
      clearInterval(timer)
      console.log(`Stopped worker: ${workerId}`)
    }
    this.workers.clear()

    console.log('Workflow orchestrator stopped')
  }

  async submitJob(request: {
    executiveOrderId: string
    analysisTypes: AnalysisType[]
    priority?: PipelinePriority
    deadline?: Date
    options?: {
      forceRegenerate?: boolean
      maxCost?: number
      requesterUserId?: string
    }
  }): Promise<string> {
    const jobId = `job-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    const now = new Date()
    
    // Calculate SLA deadline (30 minutes from now or provided deadline)
    const slaDeadline = request.deadline || new Date(now.getTime() + this.config.jobTimeoutMs)
    
    // Create pipeline job
    const job: PipelineJob = {
      id: jobId,
      executiveOrderId: request.executiveOrderId,
      analysisTypes: request.analysisTypes,
      status: 'pending',
      priority: request.priority || 'normal',
      createdAt: now,
      deadline: slaDeadline,
      retryCount: 0,
      maxRetries: this.config.maxRetries,
      results: {},
      errors: {},
      metadata: {
        requesterUserId: request.options?.requesterUserId,
        source: 'api',
        estimatedDuration: this.estimateJobDuration(request.analysisTypes),
        costEstimate: this.estimateJobCost(request.analysisTypes),
        actualCost: 0,
        qualityThreshold: this.config.qualityThreshold
      }
    }

    // Initialize SLA tracking
    this.initializeSLATracking(jobId, slaDeadline)

    // Validate job
    await this.validateJob(job)

    // Save job state
    await this.stateManager.saveJob(job)

    // Add to queue with prioritization
    try {
      await this.queueManager.enqueue(job)
      
      // Record job creation event
      await this.stateManager.recordEvent({
        id: `${jobId}_created`,
        type: 'job.created',
        timestamp: now,
        jobId,
        data: { 
          analysisTypes: request.analysisTypes, 
          priority: job.priority,
          estimatedDuration: job.metadata.estimatedDuration,
          slaDeadline: slaDeadline.toISOString()
        },
        severity: 'info'
      })

      console.log(`Job ${jobId} submitted successfully with SLA deadline: ${slaDeadline.toISOString()}`)
      return jobId

    } catch (error) {
      if (error instanceof QueueFullError) {
        throw new PipelineError('Queue is full, please try again later', jobId, 'system', true)
      }
      throw error
    }
  }

  /**
   * Initialize SLA tracking for a new job
   */
  private initializeSLATracking(jobId: string, deadline: Date): void {
    const now = new Date()
    const timeToDeadline = deadline.getTime() - now.getTime()
    
    this.slaTracker.set(jobId, {
      deadline,
      startTime: now,
      checkpoints: {} as Record<WorkflowState, Date>,
      warningThresholds: [
        timeToDeadline * 0.75, // 75% threshold
        timeToDeadline * 0.90, // 90% threshold
        timeToDeadline * 0.95  // 95% threshold
      ]
    })
  }

  /**
   * Get workflow progress for a job
   */
  async getWorkflowProgress(jobId: string): Promise<WorkflowProgress | null> {
    const job = await this.stateManager.getJob(jobId)
    if (!job) return null

    const slaInfo = this.slaTracker.get(jobId)
    if (!slaInfo) return null

    const now = new Date()
    const timeRemaining = slaInfo.deadline.getTime() - now.getTime()
    
    // Map pipeline status to workflow state
    const workflowState = this.mapPipelineStatusToWorkflowState(job.status)
    
    // Calculate progress based on completed analyses
    const completedAnalyses = Object.keys(job.results).length
    const totalAnalyses = job.analysisTypes.length
    const progress = totalAnalyses > 0 ? (completedAnalyses / totalAnalyses) * 100 : 0

    return {
      jobId,
      state: workflowState,
      progress,
      analysisResults: job.results,
      slaDeadline: slaInfo.deadline,
      timeRemaining: Math.max(0, timeRemaining),
      completedSteps: completedAnalyses,
      totalSteps: totalAnalyses
    }
  }

  /**
   * Map pipeline status to workflow state
   */
  private mapPipelineStatusToWorkflowState(status: PipelineJobStatus): WorkflowState {
    switch (status) {
      case 'pending':
      case 'validating':
        return 'pending'
      case 'queued':
        return 'validated'
      case 'processing':
        return 'analyzing'
      case 'reviewing':
        return 'reviewing'
      case 'completed':
        return 'published'
      case 'failed':
      case 'cancelled':
      case 'timeout':
        return 'failed'
      default:
        return 'pending'
    }
  }

  async cancelJob(jobId: string): Promise<void> {
    const job = await this.queueManager.getJob(jobId)
    if (!job) {
      throw new PipelineError(`Job ${jobId} not found`, jobId, 'validation', false)
    }

    if (['completed', 'failed', 'cancelled'].includes(job.status)) {
      throw new PipelineError(`Job ${jobId} cannot be cancelled (status: ${job.status})`, jobId, 'validation', false)
    }

    // Update job status
    await this.stateManager.updateJobStatus(jobId, 'cancelled', {
      cancelledAt: new Date().toISOString(),
      cancelledBy: 'user'
    })

    // Remove from queue if still queued
    if (job.status === 'queued') {
      await this.queueManager.removeJob(jobId)
    }

    console.log(`Job ${jobId} cancelled`)
  }

  async getJobStatus(jobId: string): Promise<PipelineJob | null> {
    return await this.stateManager.getJob(jobId)
  }

  async getStats(): Promise<PipelineStats> {
    return await this.stateManager.getStats()
  }

  async getActiveJobs(): Promise<PipelineJob[]> {
    return await this.queueManager.getJobsByStatus('processing')
  }

  async retryJob(jobId: string): Promise<void> {
    const job = await this.stateManager.getJob(jobId)
    if (!job) {
      throw new PipelineError(`Job ${jobId} not found`, jobId, 'validation', false)
    }

    if (job.status !== 'failed') {
      throw new PipelineError(`Job ${jobId} is not in failed state`, jobId, 'validation', false)
    }

    if (job.retryCount >= job.maxRetries) {
      throw new PipelineError(`Job ${jobId} has exceeded max retries`, jobId, 'validation', false)
    }

    // Reset job for retry
    job.status = 'queued'
    job.retryCount++
    job.startedAt = undefined
    job.completedAt = undefined
    job.assignedWorker = undefined
    job.errors = {}

    await this.stateManager.saveJob(job)
    await this.queueManager.enqueue(job)

    console.log(`Job ${jobId} queued for retry (attempt ${job.retryCount})`)
  }

  private startWorker(workerId: string): void {
    const processJob = async () => {
      if (!this.isRunning) return

      try {
        // Get next job from queue
        const job = await this.queueManager.dequeue(workerId)
        if (!job) return

        console.log(`Worker ${workerId} processing job ${job.id}`)

        // Set timeout for job processing
        const timeoutId = setTimeout(() => {
          this.handleJobTimeout(job.id, workerId)
        }, this.config.jobTimeoutMs)

        try {
          // Process the job
          await this.processJob(job, workerId)
          clearTimeout(timeoutId)
        } catch (error) {
          clearTimeout(timeoutId)
          await this.handleJobError(job, error instanceof Error ? error.message : 'Unknown error')
        }

      } catch (error) {
        console.error(`Worker ${workerId} error:`, error)
      }
    }

    // Run worker every 2 seconds
    const timer = setInterval(processJob, 2000)
    this.workers.set(workerId, timer)
  }

  private async processJob(job: PipelineJob, workerId: string): Promise<void> {
    try {
      console.log(`Worker ${workerId} starting workflow for job ${job.id}`)
      
      // Execute workflow state machine
      await this.executeWorkflowStateMachine(job, workerId)

    } catch (error) {
      console.error(`Workflow failed for job ${job.id}:`, error)
      
      // Update SLA tracker
      const slaInfo = this.slaTracker.get(job.id)
      if (slaInfo) {
        slaInfo.checkpoints['failed'] = new Date()
      }
      
      throw error
    }
  }

  /**
   * Execute the complete workflow state machine
   */
  private async executeWorkflowStateMachine(job: PipelineJob, workerId: string): Promise<void> {
    try {
      // Step 1: Validate
      await this.executeValidationStep(job, workerId)
      
      // Step 2: Prioritize
      await this.executePrioritizationStep(job, workerId)
      
      // Step 3: Analyze (parallel execution of all 5 analysis types)
      await this.executeAnalysisStep(job, workerId)
      
      // Step 4: Review
      await this.executeReviewStep(job, workerId)
      
      // Step 5: Publish
      await this.executePublishStep(job, workerId)

      console.log(`Workflow completed successfully for job ${job.id} in ${this.getElapsedTime(job)}ms`)

    } catch (error) {
      await this.handleWorkflowError(job, workerId, error as Error)
      throw error
    }
  }

  /**
   * Step 1: Validation - Validate EO content and analysis requirements
   */
  private async executeValidationStep(job: PipelineJob, workerId: string): Promise<void> {
    console.log(`Job ${job.id}: Starting validation step`)
    
    // Update job status and SLA checkpoint
    await this.updateWorkflowState(job.id, 'validating', 'validated')
    
    // Get Executive Order content from database
    const executiveOrderText = await this.getExecutiveOrderContent(job.executiveOrderId)
    
    // Validate content quality and analysis requirements
    if (!executiveOrderText || executiveOrderText.length < 100) {
      throw new PipelineError('Executive Order content is insufficient for analysis', job.id, 'validation')
    }

    // Store validated content for next steps
    job.metadata.validatedContent = executiveOrderText
    await this.stateManager.saveJob(job)
    
    console.log(`Job ${job.id}: Validation completed`)
  }

  /**
   * Step 2: Prioritization - Determine processing priority and resource allocation
   */
  private async executePrioritizationStep(job: PipelineJob, workerId: string): Promise<void> {
    console.log(`Job ${job.id}: Starting prioritization step`)
    
    await this.updateWorkflowState(job.id, 'queued', 'prioritized')
    
    // Check SLA urgency and adjust priority if needed
    const slaInfo = this.slaTracker.get(job.id)
    if (slaInfo) {
      const timeRemaining = slaInfo.deadline.getTime() - Date.now()
      const totalTime = slaInfo.deadline.getTime() - slaInfo.startTime.getTime()
      const timeUsedPercentage = ((totalTime - timeRemaining) / totalTime) * 100
      
      // Escalate priority if approaching SLA deadline
      if (timeUsedPercentage > 75 && job.priority !== 'urgent') {
        job.priority = timeUsedPercentage > 90 ? 'urgent' : 'high'
        console.log(`Job ${job.id}: Priority escalated to ${job.priority} due to SLA pressure`)
      }
    }
    
    await this.stateManager.saveJob(job)
    console.log(`Job ${job.id}: Prioritization completed with priority: ${job.priority}`)
  }

  /**
   * Step 3: Analysis - Execute all 5 analysis types in parallel
   */
  private async executeAnalysisStep(job: PipelineJob, workerId: string): Promise<void> {
    console.log(`Job ${job.id}: Starting parallel analysis of ${job.analysisTypes.length} types`)
    
    await this.updateWorkflowState(job.id, 'processing', 'analyzing')
    
    const executiveOrderText = job.metadata.validatedContent as string
    
    // Configure parallel processing based on priority
    const useHighPerformance = job.priority === 'urgent' || job.priority === 'high'
    const priority = job.priority === 'urgent' ? 'urgent' : 
                    job.priority === 'high' ? 'high' : 'normal'

    // Execute all analyses in parallel for maximum speed
    const results = await this.analysisEngine.generateMultipleAnalyses({
      text: executiveOrderText,
      analysisTypes: job.analysisTypes,
      priority,
      useCache: this.config.enableCaching,
      parallel: true // Always use parallel for SLA compliance
    })

    // Save results as they complete
    for (const [analysisType, result] of Object.entries(results)) {
      await this.stateManager.addJobResult(job.id, analysisType as AnalysisType, result)
      console.log(`Job ${job.id}: Completed ${analysisType} analysis`)
    }

    const totalCost = Object.values(results).reduce((sum, result) => sum + result.metadata.tokenUsage.cost, 0)
    job.metadata.actualCost = totalCost
    
    await this.stateManager.saveJob(job)
    console.log(`Job ${job.id}: All analyses completed. Total cost: $${totalCost.toFixed(2)}`)
  }

  /**
   * Step 4: Review - Quality control and human review triggers
   */
  private async executeReviewStep(job: PipelineJob, workerId: string): Promise<void> {
    console.log(`Job ${job.id}: Starting review step`)
    
    await this.updateWorkflowState(job.id, 'reviewing', 'reviewing')
    
    if (this.config.enableQualityControl) {
      // Quality control check
      for (const [analysisType, result] of Object.entries(job.results)) {
        const validation = await this.analysisEngine.validateAnalysisQuality(result, analysisType as AnalysisType)
        
        if (!validation.isValid) {
          console.warn(`Quality issues detected for ${job.id} (${analysisType}):`, validation.issues)
          
          // Mark for human review if quality is below threshold
          if (result.metadata.qualityScore < this.config.humanReviewThreshold) {
            result.metadata.reviewRequired = true
            
            await this.stateManager.recordEvent({
              id: `${job.id}_quality_alert_${analysisType}`,
              type: 'job.progress',
              timestamp: new Date(),
              jobId: job.id,
              data: { 
                analysisType, 
                qualityScore: result.metadata.qualityScore,
                issues: validation.issues,
                recommendations: validation.recommendations
              },
              severity: 'warning'
            })
          }
        }
      }
    }

    await this.stateManager.saveJob(job)
    console.log(`Job ${job.id}: Review completed`)
  }

  /**
   * Step 5: Publish - Finalize and publish results
   */
  private async executePublishStep(job: PipelineJob, workerId: string): Promise<void> {
    console.log(`Job ${job.id}: Starting publish step`)
    
    // Store analyses in database
    await this.publishAnalysesToDatabase(job)
    
    // Update final status
    await this.updateWorkflowState(job.id, 'completed', 'published')
    
    // Clean up SLA tracker
    this.slaTracker.delete(job.id)
    
    const elapsedTime = this.getElapsedTime(job)
    const averageQuality = this.calculateAverageQuality(job)
    
    await this.stateManager.updateJobStatus(job.id, 'completed', {
      completedBy: workerId,
      totalCost: job.metadata.actualCost,
      averageQuality,
      elapsedTimeMs: elapsedTime
    })

    console.log(`Job ${job.id}: Published successfully in ${elapsedTime}ms with avg quality ${averageQuality.toFixed(2)}`)
  }

  /**
   * Update workflow state and SLA checkpoint
   */
  private async updateWorkflowState(jobId: string, pipelineStatus: PipelineJobStatus, workflowState: WorkflowState): Promise<void> {
    // Update pipeline status
    await this.stateManager.updateJobStatus(jobId, pipelineStatus)
    
    // Update SLA checkpoint
    const slaInfo = this.slaTracker.get(jobId)
    if (slaInfo) {
      slaInfo.checkpoints[workflowState] = new Date()
    }
  }

  /**
   * Publish analyses to database
   */
  private async publishAnalysesToDatabase(job: PipelineJob): Promise<void> {
    try {
      const analyses = Object.entries(job.results).map(([analysisType, result]) => ({
        executiveOrderId: job.executiveOrderId,
        analysisType,
        content: result.content,
        keyPoints: result.keyPoints,
        businessImplications: result.businessImplications || null,
        complianceRequirements: result.complianceRequirements || null,
        aiModel: result.metadata.modelUsed,
        confidenceScore: result.confidenceScore,
        processingTimeMs: result.metadata.processingTimeMs
      }))

      // Batch insert analyses
      await this.prisma.eoAnalysis.createMany({
        data: analyses,
        skipDuplicates: true
      })

      console.log(`Job ${job.id}: Published ${analyses.length} analyses to database`)
      
    } catch (error) {
      console.error(`Failed to publish analyses for job ${job.id}:`, error)
      throw new PipelineError('Failed to publish analyses to database', job.id, 'system')
    }
  }

  /**
   * Handle workflow errors
   */
  private async handleWorkflowError(job: PipelineJob, workerId: string, error: Error): Promise<void> {
    const slaInfo = this.slaTracker.get(job.id)
    const timeRemaining = slaInfo ? slaInfo.deadline.getTime() - Date.now() : 0
    
    console.error(`Workflow error for job ${job.id} (${timeRemaining}ms remaining):`, error.message)
    
    // Add error to job
    await this.stateManager.addJobError(job.id, job.analysisTypes[0], error.message)
    
    // Check if retry is viable within SLA
    if (this.config.enableAutoRetry && job.retryCount < job.maxRetries && timeRemaining > 300000) { // 5 min buffer
      setTimeout(() => {
        this.retryJob(job.id).catch(console.error)
      }, this.config.retryDelayMs)
      
      console.log(`Job ${job.id}: Scheduled for retry (${job.retryCount + 1}/${job.maxRetries})`)
    } else {
      // Mark as failed if no time for retry
      if (slaInfo) {
        slaInfo.checkpoints['failed'] = new Date()
      }
      console.error(`Job ${job.id}: Failed - no time for retry or max retries exceeded`)
    }
  }

  /**
   * Calculate elapsed time for a job
   */
  private getElapsedTime(job: PipelineJob): number {
    const startTime = job.startedAt || job.createdAt
    return Date.now() - startTime.getTime()
  }

  /**
   * Calculate average quality score for a job
   */
  private calculateAverageQuality(job: PipelineJob): number {
    const results = Object.values(job.results)
    if (results.length === 0) return 0
    
    const totalQuality = results.reduce((sum, result) => sum + result.metadata.qualityScore, 0)
    return totalQuality / results.length
  }

  private async performQualityControl(job: PipelineJob, results: Record<AnalysisType, AIAnalysisResult>): Promise<void> {
    for (const [analysisType, result] of Object.entries(results)) {
      const validation = await this.analysisEngine.validateAnalysisQuality(result, analysisType as AnalysisType)
      
      if (!validation.isValid) {
        console.warn(`Quality issues detected for ${job.id} (${analysisType}):`, validation.issues)
        
        // Mark for human review if quality is below threshold
        if (result.metadata.qualityScore < this.config.humanReviewThreshold) {
          result.metadata.reviewRequired = true
          
          await this.stateManager.recordEvent({
            id: `${job.id}_quality_alert`,
            type: 'job.progress',
            timestamp: new Date(),
            jobId: job.id,
            data: { 
              analysisType, 
              qualityScore: result.metadata.qualityScore,
              issues: validation.issues,
              recommendations: validation.recommendations
            },
            severity: 'warning'
          })
        }
      }
    }
  }

  private async handleJobTimeout(jobId: string, workerId: string): Promise<void> {
    console.error(`Job ${jobId} timed out (worker: ${workerId})`)
    
    try {
      await this.stateManager.updateJobStatus(jobId, 'timeout', {
        timeoutBy: workerId,
        timeoutAt: new Date().toISOString()
      })

      // Decide whether to retry
      const job = await this.stateManager.getJob(jobId)
      if (job && this.config.enableAutoRetry && job.retryCount < job.maxRetries) {
        setTimeout(() => {
          this.retryJob(jobId).catch(console.error)
        }, this.config.retryDelayMs)
      }

    } catch (error) {
      console.error(`Failed to handle timeout for job ${jobId}:`, error)
    }
  }

  private async handleJobError(job: PipelineJob, error: string): Promise<void> {
    console.error(`Job ${job.id} failed:`, error)

    // Add error to job
    await this.stateManager.addJobError(job.id, job.analysisTypes[0], error)

    // Decide whether to retry
    if (this.config.enableAutoRetry && job.retryCount < job.maxRetries) {
      setTimeout(() => {
        this.retryJob(job.id).catch(console.error)
      }, this.config.retryDelayMs)
    }
  }

  private async validateJob(job: PipelineJob): Promise<void> {
    if (!job.executiveOrderId) {
      throw new PipelineError('Executive Order ID is required', job.id, 'validation', false)
    }

    if (!job.analysisTypes || job.analysisTypes.length === 0) {
      throw new PipelineError('At least one analysis type is required', job.id, 'validation', false)
    }

    // Check cost limits
    if (job.metadata.costEstimate > this.config.costLimit) {
      throw new PipelineError(`Estimated cost ($${job.metadata.costEstimate}) exceeds limit ($${this.config.costLimit})`, job.id, 'validation', false)
    }

    // Check if EO exists (simplified check)
    if (!await this.executiveOrderExists(job.executiveOrderId)) {
      throw new PipelineError(`Executive Order ${job.executiveOrderId} not found`, job.id, 'validation', false)
    }
  }

  private estimateJobDuration(analysisTypes: AnalysisType[]): number {
    // Base estimate: 30 seconds per analysis type
    const baseTimePerAnalysis = 30000
    const parallelFactor = analysisTypes.length > 1 ? 0.7 : 1.0 // Parallel processing efficiency
    return Math.round(analysisTypes.length * baseTimePerAnalysis * parallelFactor)
  }

  private estimateJobCost(analysisTypes: AnalysisType[]): number {
    // Base estimate: $0.50 per analysis
    const baseCostPerAnalysis = 0.50
    return analysisTypes.length * baseCostPerAnalysis
  }

  private async getExecutiveOrderContent(executiveOrderId: string): Promise<string> {
    try {
      const executiveOrder = await this.prisma.executiveOrder.findUnique({
        where: { id: executiveOrderId },
        select: { fullText: true, title: true, documentNumber: true }
      })

      if (!executiveOrder) {
        throw new PipelineError(`Executive Order ${executiveOrderId} not found`, executiveOrderId, 'validation')
      }

      if (!executiveOrder.fullText || executiveOrder.fullText.length < 100) {
        throw new PipelineError(`Executive Order ${executiveOrderId} has insufficient content`, executiveOrderId, 'validation')
      }

      return executiveOrder.fullText
    } catch (error) {
      if (error instanceof PipelineError) {
        throw error
      }
      throw new PipelineError(`Failed to retrieve Executive Order ${executiveOrderId}: ${error}`, executiveOrderId, 'system')
    }
  }

  private async executiveOrderExists(executiveOrderId: string): Promise<boolean> {
    // TODO: Implement actual database check
    return true
  }

  private startMonitoring(): void {
    setInterval(async () => {
      if (!this.isRunning) return

      try {
        const stats = await this.getStats()
        
        // Check for system overload
        if (stats.currentLoad > this.config.maxConcurrentJobs * 0.8) {
          await this.stateManager.recordEvent({
            id: `system_overload_${Date.now()}`,
            type: 'system.overload',
            timestamp: new Date(),
            data: { 
              currentLoad: stats.currentLoad,
              maxConcurrentJobs: this.config.maxConcurrentJobs,
              queueDepth: stats.queueDepth
            },
            severity: 'warning'
          })
        }

        // Log stats periodically
        console.log(`Pipeline Stats - Active: ${stats.currentLoad}, Queue: ${stats.queueDepth}, Success Rate: ${(stats.successRate * 100).toFixed(1)}%`)

      } catch (error) {
        console.error('Monitoring error:', error)
      }
    }, 60000) // Every minute
  }

  private startCleanup(): void {
    setInterval(async () => {
      if (!this.isRunning) return

      try {
        // Clean up old completed/failed jobs (older than 24 hours)
        const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000)
        
        await this.queueManager.cleanup()
        await this.stateManager.cleanup(cutoffTime)

        console.log('Periodic cleanup completed')

      } catch (error) {
        console.error('Cleanup error:', error)
      }
    }, 3600000) // Every hour
  }
}