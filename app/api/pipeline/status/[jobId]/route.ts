import { NextRequest, NextResponse } from 'next/server'
import { WorkflowOrchestrator } from '@/lib/pipeline/workflow-orchestrator'
import { withSecurityAndValidation } from '@/lib/security/middleware'

// Initialize orchestrator (should be same instance as trigger endpoint)
let orchestrator: WorkflowOrchestrator | null = null

async function initializeServices() {
  if (!orchestrator) {
    orchestrator = new WorkflowOrchestrator({
      maxConcurrentJobs: 10,
      jobTimeoutMs: 30 * 60 * 1000, // 30 minutes SLA
      enableCaching: true,
      enableQualityControl: true
    })
    await orchestrator.start()
  }
}

/**
 * GET /api/pipeline/status/[jobId]
 * Get detailed job status and progress
 */
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

export const GET = withSecurityAndValidation({
  handler: async (request, _validated, context) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
      const params = await context.params
      try {
        await initializeServices()
        
        const { jobId } = params
        
        if (!jobId) {
          return NextResponse.json(
            { error: 'Job ID is required' },
            { status: 400 }
          )
        }
        
        // Get comprehensive job information
        const jobStatus = await orchestrator!.getJobStatus(jobId)
        if (!jobStatus) {
          return NextResponse.json(
            { error: 'Job not found' },
            { status: 404 }
          )
        }
        
        const workflowProgress = await orchestrator!.getWorkflowProgress(jobId)
        
        // Calculate completion percentage and time metrics
        const now = new Date()
        const elapsedTime = now.getTime() - jobStatus.createdAt.getTime()
        const timeToDeadline = jobStatus.deadline ? jobStatus.deadline.getTime() - now.getTime() : null
        
        // Build detailed response
        const response = {
          jobId,
          executiveOrderId: jobStatus.executiveOrderId,
          status: jobStatus.status,
          priority: jobStatus.priority,
          
          // Time tracking
          timestamps: {
            createdAt: jobStatus.createdAt.toISOString(),
            startedAt: jobStatus.startedAt?.toISOString(),
            completedAt: jobStatus.completedAt?.toISOString(),
            deadline: jobStatus.deadline?.toISOString()
          },
          
          // Progress information
          progress: workflowProgress ? {
            state: workflowProgress.state,
            percentage: workflowProgress.progress,
            completedSteps: workflowProgress.completedSteps,
            totalSteps: workflowProgress.totalSteps,
            timeRemaining: workflowProgress.timeRemaining
          } : null,
          
          // SLA tracking
          sla: {
            deadlineMs: timeToDeadline,
            elapsedTimeMs: elapsedTime,
            estimatedDurationMs: jobStatus.metadata.estimatedDuration,
            actualDurationMs: jobStatus.metadata.actualDuration,
            isWithinSLA: timeToDeadline ? timeToDeadline > 0 : null,
            slaPercentageUsed: jobStatus.deadline ? ((elapsedTime / (30 * 60 * 1000)) * 100) : null
          },
          
          // Analysis details
          analysis: {
            types: jobStatus.analysisTypes,
            completed: Object.keys(jobStatus.results),
            failed: Object.keys(jobStatus.errors),
            pending: jobStatus.analysisTypes.filter(type => 
              !Object.keys(jobStatus.results).includes(type) && 
              !Object.keys(jobStatus.errors).includes(type)
            )
          },
          
          // Quality and cost metrics
          metrics: {
            costEstimate: jobStatus.metadata.costEstimate,
            actualCost: jobStatus.metadata.actualCost,
            qualityThreshold: jobStatus.metadata.qualityThreshold,
            averageQuality: Object.keys(jobStatus.results).length > 0 ? 
              Object.values(jobStatus.results).reduce((sum, result) => sum + result.metadata.qualityScore, 0) / Object.keys(jobStatus.results).length : null
          },
          
          // Retry information
          retry: {
            count: jobStatus.retryCount,
            maxRetries: jobStatus.maxRetries,
            canRetry: jobStatus.retryCount < jobStatus.maxRetries && ['failed', 'timeout'].includes(jobStatus.status)
          },
          
          // Worker assignment
          worker: {
            assignedWorker: jobStatus.assignedWorker,
            assignedAt: jobStatus.startedAt?.toISOString()
          },
          
          // Results summary (without full content)
          results: Object.entries(jobStatus.results).map(([type, result]) => ({
            analysisType: type,
            confidenceScore: result.confidenceScore,
            qualityScore: result.metadata.qualityScore,
            reviewRequired: result.metadata.reviewRequired,
            processingTime: result.metadata.processingTimeMs,
            cost: result.metadata.tokenUsage.cost,
            keyPointsCount: result.keyPoints.length
          })),
          
          // Error details
          errors: Object.entries(jobStatus.errors).map(([type, error]) => ({
            analysisType: type,
            error: error,
            timestamp: now.toISOString() // In real implementation, track error timestamps
          }))
        }
        
        return NextResponse.json(response)
        
      } catch (error) {
        console.error('Status retrieval error:', error)
        return NextResponse.json(
          { error: 'Failed to retrieve job status' },
          { status: 500 }
        )
      }
    })
  }
})

/**
 * POST /api/pipeline/status/[jobId]/retry
 * Retry a failed job
 */
export const POST = withSecurityAndValidation({
  handler: async (request, _validated, context) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
      const params = await context.params
      try {
        await initializeServices()
        
        const { jobId } = params
        const url = new URL(request.url)
        const action = url.searchParams.get('action')
        
        if (action === 'retry') {
          // Retry the job
          await orchestrator!.retryJob(jobId)
          
          const jobStatus = await orchestrator!.getJobStatus(jobId)
          
          return NextResponse.json({
            success: true,
            message: `Job ${jobId} queued for retry`,
            jobId,
            status: jobStatus?.status,
            retryCount: jobStatus?.retryCount
          })
          
        } else if (action === 'cancel') {
          // Cancel the job
          await orchestrator!.cancelJob(jobId)
          
          return NextResponse.json({
            success: true,
            message: `Job ${jobId} cancelled`,
            jobId,
            status: 'cancelled'
          })
          
        } else {
          return NextResponse.json(
            { error: 'Invalid action. Use ?action=retry or ?action=cancel' },
            { status: 400 }
          )
        }
        
      } catch (error) {
        console.error('Job action error:', error)
        const url = new URL(request.url)
        return NextResponse.json(
          { error: `Failed to ${url.searchParams.get('action')} job: ${error instanceof Error ? error.message : 'Unknown error'}` },
          { status: 500 }
        )
      }
    })
  }
})