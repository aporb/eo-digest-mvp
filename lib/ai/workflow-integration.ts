import { EventEmitter } from 'events'
import { AnalysisEngine, ParallelExecutionResult, AnalysisOrchestration } from './analysis-engine'
import { AnalysisType, AIAnalysisResult } from './types'
import { PrismaClient } from '@prisma/client'

/**
 * Workflow Integration Service
 * Connects the Analysis Engine with the broader workflow orchestration system
 */
export class WorkflowIntegrationService extends EventEmitter {
  private analysisEngine: AnalysisEngine
  private prisma: PrismaClient
  private workflowCallbacks: Map<string, Function> = new Map()

  constructor(analysisEngine: AnalysisEngine) {
    super()
    this.analysisEngine = analysisEngine
    this.prisma = new PrismaClient()
    this.setupAnalysisEngineListeners()
  }

  /**
   * Setup listeners for analysis engine events
   */
  private setupAnalysisEngineListeners(): void {
    this.analysisEngine.on('jobStarted', this.handleJobStarted.bind(this))
    this.analysisEngine.on('jobCompleted', this.handleJobCompleted.bind(this))
    this.analysisEngine.on('jobFailed', this.handleJobFailed.bind(this))
  }

  /**
   * Initiate analysis with workflow integration
   */
  async initiateAnalysisWorkflow(params: {
    executiveOrderId: string
    text: string
    analysisTypes?: AnalysisType[]
    priority?: 'low' | 'normal' | 'high' | 'urgent'
    workflowId?: string
    userId?: string
    onProgress?: (progress: number, jobId: string) => void
    onStatusUpdate?: (status: string, data: any) => void
  }): Promise<{
    jobId: string
    workflowId: string
    estimatedCompletion: Date
    slaDeadline: Date
  }> {
    const {
      executiveOrderId,
      text,
      analysisTypes,
      priority = 'normal',
      workflowId = this.generateWorkflowId(),
      userId,
      onProgress,
      onStatusUpdate
    } = params

    // Register workflow callbacks
    if (onProgress) this.workflowCallbacks.set(`${workflowId}:progress`, onProgress)
    if (onStatusUpdate) this.workflowCallbacks.set(`${workflowId}:status`, onStatusUpdate)

    // Start analysis orchestration
    const analysisPromise = this.analysisEngine.orchestrateParallelAnalysis({
      executiveOrderId,
      text,
      analysisTypes,
      priority,
      onProgress: (progress, jobId) => {
        const progressCallback = this.workflowCallbacks.get(`${workflowId}:progress`)
        if (progressCallback) progressCallback(progress, jobId)
        
        this.emit('workflowProgress', { workflowId, jobId, progress })
      }
    })

    // Store workflow information
    await this.storeWorkflowInfo({
      workflowId,
      executiveOrderId,
      userId,
      priority,
      analysisTypes: analysisTypes || ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
    })

    // Get job details for response
    const jobId = await this.extractJobIdFromPromise(analysisPromise)
    const slaDeadline = new Date(Date.now() + this.getSLATimeout(priority))
    const estimatedCompletion = new Date(Date.now() + this.getEstimatedDuration(analysisTypes, priority))

    // Handle completion asynchronously
    analysisPromise.then(result => {
      this.handleWorkflowCompletion(workflowId, result)
    }).catch(error => {
      this.handleWorkflowError(workflowId, error)
    })

    return {
      jobId,
      workflowId,
      estimatedCompletion,
      slaDeadline
    }
  }

  /**
   * Get workflow status with comprehensive information
   */
  async getWorkflowStatus(workflowId: string): Promise<{
    workflowId: string
    status: 'pending' | 'processing' | 'completed' | 'failed'
    progress: number
    jobDetails?: AnalysisOrchestration
    results?: Record<AnalysisType, AIAnalysisResult>
    performance?: {
      processingTime: number
      qualityScore: number
      slaCompliant: boolean
    }
    estimatedCompletion?: Date
    lastUpdated: Date
  } | null> {
    try {
      // Get workflow info from database
      const workflowInfo = await this.getStoredWorkflowInfo(workflowId)
      if (!workflowInfo) return null

      // Get current job status from analysis engine
      const jobStatus = this.analysisEngine.getJobStatus(workflowInfo.jobId)
      
      // Compile comprehensive status
      const status = {
        workflowId,
        status: workflowInfo.status as 'pending' | 'processing' | 'completed' | 'failed',
        progress: workflowInfo.progress || 0,
        jobDetails: jobStatus,
        results: workflowInfo.results,
        performance: workflowInfo.performance,
        estimatedCompletion: workflowInfo.estimatedCompletion,
        lastUpdated: workflowInfo.lastUpdated
      }

      return status

    } catch (error) {
      console.error('Error getting workflow status:', error)
      return null
    }
  }

  /**
   * Handle job started event
   */
  private async handleJobStarted(data: { jobId: string, analysisTypes: AnalysisType[], executiveOrderId: string }): Promise<void> {
    this.emit('workflowJobStarted', data)
    
    // Update workflow status
    await this.updateWorkflowStatus({
      jobId: data.jobId,
      status: 'processing',
      analysisTypes: data.analysisTypes
    })
  }

  /**
   * Handle job completed event
   */
  private async handleJobCompleted(result: ParallelExecutionResult): Promise<void> {
    this.emit('workflowJobCompleted', result)
    
    // Update workflow with completion data
    await this.updateWorkflowStatus({
      jobId: result.jobId,
      status: 'completed',
      progress: 100,
      results: result.results,
      performance: {
        processingTime: result.processingTime,
        qualityScore: result.qualityScore.overall,
        slaCompliant: result.slaCompliant,
        totalCost: result.totalCost
      }
    })

    // Trigger downstream workflow steps if needed
    await this.triggerDownstreamWorkflows(result)
  }

  /**
   * Handle job failed event
   */
  private async handleJobFailed(data: { jobId: string, error: string }): Promise<void> {
    this.emit('workflowJobFailed', data)
    
    // Update workflow with failure status
    await this.updateWorkflowStatus({
      jobId: data.jobId,
      status: 'failed',
      error: data.error
    })

    // Trigger error handling workflows
    await this.triggerErrorHandlingWorkflows(data)
  }

  /**
   * Handle workflow completion
   */
  private async handleWorkflowCompletion(workflowId: string, result: ParallelExecutionResult): Promise<void> {
    const statusCallback = this.workflowCallbacks.get(`${workflowId}:status`)
    if (statusCallback) {
      statusCallback('completed', {
        results: result.results,
        quality: result.qualityScore,
        performance: {
          processingTime: result.processingTime,
          slaCompliant: result.slaCompliant
        }
      })
    }

    // Clean up callbacks
    this.workflowCallbacks.delete(`${workflowId}:progress`)
    this.workflowCallbacks.delete(`${workflowId}:status`)

    this.emit('workflowCompleted', { workflowId, result })
  }

  /**
   * Handle workflow error
   */
  private async handleWorkflowError(workflowId: string, error: any): Promise<void> {
    const statusCallback = this.workflowCallbacks.get(`${workflowId}:status`)
    if (statusCallback) {
      statusCallback('failed', { error: error.message || 'Unknown error' })
    }

    // Clean up callbacks
    this.workflowCallbacks.delete(`${workflowId}:progress`)
    this.workflowCallbacks.delete(`${workflowId}:status`)

    this.emit('workflowFailed', { workflowId, error: error.message || 'Unknown error' })
  }

  /**
   * Store workflow information
   */
  private async storeWorkflowInfo(params: {
    workflowId: string
    executiveOrderId: string
    userId?: string
    priority: string
    analysisTypes: AnalysisType[]
  }): Promise<void> {
    try {
      // In a real implementation, this would store to a workflow table
      // For now, we'll use a simple in-memory approach
      console.log('Storing workflow info:', params)
    } catch (error) {
      console.error('Error storing workflow info:', error)
    }
  }

  /**
   * Get stored workflow information
   */
  private async getStoredWorkflowInfo(workflowId: string): Promise<any | null> {
    try {
      // In a real implementation, this would query the workflow table
      // For now, return null to indicate not found
      return null
    } catch (error) {
      console.error('Error getting workflow info:', error)
      return null
    }
  }

  /**
   * Update workflow status
   */
  private async updateWorkflowStatus(params: {
    jobId: string
    status: string
    progress?: number
    results?: Record<AnalysisType, AIAnalysisResult>
    performance?: any
    error?: string
    analysisTypes?: AnalysisType[]
  }): Promise<void> {
    try {
      // In a real implementation, this would update the workflow table
      console.log('Updating workflow status:', params)
    } catch (error) {
      console.error('Error updating workflow status:', error)
    }
  }

  /**
   * Trigger downstream workflows
   */
  private async triggerDownstreamWorkflows(result: ParallelExecutionResult): Promise<void> {
    try {
      // Check if human review is required
      if (result.humanReviewRequired) {
        this.emit('humanReviewRequired', {
          jobId: result.jobId,
          reasons: result.qualityScore.reviewReasons,
          qualityScore: result.qualityScore.overall
        })
      }

      // Check for compliance alerts
      const complianceResult = result.results['compliance']
      if (complianceResult?.complianceRequirements?.mandatory?.length > 0) {
        this.emit('complianceAlertsGenerated', {
          jobId: result.jobId,
          requirements: complianceResult.complianceRequirements.mandatory,
          deadlines: complianceResult.complianceRequirements.deadlines
        })
      }

      // Check for high-impact business implications
      const impactResult = result.results['govcon_impact']
      if (impactResult?.businessImplications?.risks?.length > 0) {
        this.emit('businessRisksIdentified', {
          jobId: result.jobId,
          risks: impactResult.businessImplications.risks,
          opportunities: impactResult.businessImplications.opportunities
        })
      }

    } catch (error) {
      console.error('Error triggering downstream workflows:', error)
    }
  }

  /**
   * Trigger error handling workflows
   */
  private async triggerErrorHandlingWorkflows(data: { jobId: string, error: string }): Promise<void> {
    try {
      // Check if this is a recoverable error
      const isRecoverable = this.isRecoverableError(data.error)
      
      if (isRecoverable) {
        this.emit('retryAnalysisRequested', {
          jobId: data.jobId,
          error: data.error,
          retryStrategy: 'exponential-backoff'
        })
      } else {
        this.emit('criticalAnalysisFailure', {
          jobId: data.jobId,
          error: data.error,
          requiresManualIntervention: true
        })
      }

    } catch (error) {
      console.error('Error triggering error handling workflows:', error)
    }
  }

  /**
   * Helper methods
   */
  private generateWorkflowId(): string {
    return `workflow_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private async extractJobIdFromPromise(analysisPromise: Promise<ParallelExecutionResult>): Promise<string> {
    // This is a simplified approach - in reality, you'd need to extract the job ID
    // from the analysis engine or modify the orchestration to return it immediately
    return `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private getSLATimeout(priority: string): number {
    const timeouts = {
      'urgent': 10 * 60 * 1000,  // 10 minutes
      'high': 15 * 60 * 1000,    // 15 minutes
      'normal': 20 * 60 * 1000,  // 20 minutes
      'low': 30 * 60 * 1000      // 30 minutes
    }
    return timeouts[priority as keyof typeof timeouts] || timeouts.normal
  }

  private getEstimatedDuration(analysisTypes?: AnalysisType[], priority?: string): number {
    const baseTime = (analysisTypes?.length || 5) * 2 * 60 * 1000 // 2 minutes per analysis type
    const priorityMultiplier = priority === 'urgent' ? 0.7 : priority === 'low' ? 1.3 : 1.0
    return baseTime * priorityMultiplier
  }

  private isRecoverableError(error: string): boolean {
    const recoverableErrors = [
      'timeout',
      'rate limit',
      'temporary unavailable',
      'network error',
      'provider overload'
    ]
    return recoverableErrors.some(pattern => error.toLowerCase().includes(pattern))
  }

  /**
   * Get comprehensive workflow metrics
   */
  getWorkflowMetrics(): {
    activeWorkflows: number
    completedToday: number
    averageProcessingTime: number
    successRate: number
    qualityDistribution: Record<string, number>
  } {
    const engineStats = this.analysisEngine.getProcessingStats()
    
    return {
      activeWorkflows: this.analysisEngine.getActiveJobs().length,
      completedToday: engineStats.totalProcessed, // Simplified
      averageProcessingTime: engineStats.averageTime,
      successRate: engineStats.successRate,
      qualityDistribution: engineStats.qualityDistribution
    }
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    this.workflowCallbacks.clear()
    this.removeAllListeners()
    await this.prisma.$disconnect()
  }
}

// Export singleton instance
export const workflowIntegration = new WorkflowIntegrationService(new AnalysisEngine())