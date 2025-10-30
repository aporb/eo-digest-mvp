import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { AnalysisEngine, ParallelExecutionResult } from '@/lib/ai/analysis-engine'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'
import { withSecurityAndValidation } from '@/lib/security/middleware'
import { schemas } from '@/lib/validation/schemas'

const prisma = new PrismaClient()
const analysisEngine = new AnalysisEngine()

// POST /api/ai/analyze - Initiate comprehensive AI analysis
export const POST = withSecurityAndValidation({
  body: schemas.analyzeRequest,
  handler: async (request, { body: validatedData }) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.analysis, async () => {
      try {
        // Verify authentication
        const supabase = createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
          return NextResponse.json(
            { error: 'Unauthorized' },
            { status: 401 }
          )
        }

        // Verify the executive order exists and get its text
        const executiveOrder = await prisma.executiveOrder.findUnique({
          where: { id: validatedData.executiveOrderId },
          select: {
            id: true,
            title: true,
            fullText: true,
            documentNumber: true,
            publicationDate: true,
            president: true
          }
        })

        if (!executiveOrder) {
          return NextResponse.json(
            { error: 'Executive Order not found' },
            { status: 404 }
          )
        }

        if (!executiveOrder.fullText) {
          return NextResponse.json(
            { error: 'Executive Order text not available for analysis' },
            { status: 400 }
          )
        }

        // Check for existing analyses if not forcing regeneration
        if (!validatedData.forceRegenerate) {
          const existingAnalyses = await prisma.eoAnalysis.findMany({
            where: {
              executiveOrderId: validatedData.executiveOrderId,
              analysisType: {
                in: validatedData.analysisTypes || ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
              }
            },
            select: {
              analysisType: true,
              createdAt: true,
              confidenceScore: true
            },
            orderBy: { createdAt: 'desc' }
          })

          // Check if we have recent, high-quality analyses
          const recentQualityAnalyses = existingAnalyses.filter(analysis => {
            const isRecent = new Date(analysis.createdAt).getTime() > Date.now() - (24 * 60 * 60 * 1000) // 24 hours
            const isHighQuality = (analysis.confidenceScore || 0) > 0.8
            return isRecent && isHighQuality
          })

          if (recentQualityAnalyses.length > 0) {
            return NextResponse.json({
              message: 'Recent high-quality analyses found',
              suggestion: 'Use forceRegenerate=true to create new analyses',
              existingAnalyses: recentQualityAnalyses.map(a => ({
                type: a.analysisType,
                quality: a.confidenceScore,
                created: a.createdAt
              }))
            }, { status: 409 })
          }
        }

        // Prepare deadline for SLA compliance
        const deadline = validatedData.deadline 
          ? new Date(validatedData.deadline)
          : new Date(Date.now() + 20 * 60 * 1000) // 20 minutes default

        // Track progress for streaming response
        const progressTrackers = new Map<string, any>()

        // Initiate parallel analysis orchestration
        const analysisPromise = analysisEngine.orchestrateParallelAnalysis({
          executiveOrderId: validatedData.executiveOrderId,
          text: executiveOrder.fullText,
          analysisTypes: validatedData.analysisTypes || ['summary', 'govcon_impact', 'compliance'],
          priority: validatedData.priority,
          useCache: validatedData.useCache,
          deadline,
          onProgress: (progress, jobId) => {
            progressTrackers.set(jobId, {
              progress,
              timestamp: new Date(),
              status: 'processing'
            })
          }
        })

        // Handle streaming vs. standard response
        if (validatedData.options?.streamResponse) {
          return handleStreamingResponse(analysisPromise, progressTrackers)
        } else {
          // Wait for completion and return full results
          const result = await analysisPromise

          // Format response with comprehensive results
          const response = {
            success: true,
            jobId: result.jobId,
            executiveOrder: {
              id: executiveOrder.id,
              title: executiveOrder.title,
              documentNumber: executiveOrder.documentNumber,
              publicationDate: executiveOrder.publicationDate,
              president: executiveOrder.president
            },
            analysis: {
              results: result.results,
              quality: result.qualityScore,
              performance: {
                processingTime: result.processingTime,
                totalCost: result.totalCost,
                slaCompliant: result.slaCompliant,
                providerUsage: result.providerUsage
              },
              humanReview: {
                required: result.humanReviewRequired,
                reasons: result.qualityScore.reviewReasons
              }
            },
            metadata: {
              timestamp: new Date(),
              userId: user.id,
              analysisEngine: 'enhanced-orchestration-v1',
              slaDeadline: deadline
            }
          }

          return NextResponse.json(response, { status: 201 })
        }

  } catch (error) {
        console.error('Error in AI analysis:', error)
        
        if (error instanceof z.ZodError) {
          return NextResponse.json(
            { 
              error: 'Invalid request data', 
              details: error.errors,
              help: 'Check the request format and required fields'
            },
            { status: 400 }
          )
        }

        if (error instanceof Error) {
          // Check for specific error types
          if (error.message.includes('SLA timeout')) {
            return NextResponse.json(
              { 
                error: 'Analysis timeout', 
                message: 'Analysis could not be completed within the SLA deadline',
                suggestion: 'Try with a longer deadline or reduced analysis scope'
              },
              { status: 408 }
            )
          }

          if (error.message.includes('No AI providers')) {
            return NextResponse.json(
              { 
                error: 'AI providers unavailable', 
                message: 'No AI providers are currently available for analysis',
                suggestion: 'Try again later or contact support'
              },
              { status: 503 }
            )
          }
        }

        return NextResponse.json(
          {
            error: 'Internal server error',
            message: 'An unexpected error occurred during analysis',
            timestamp: new Date()
          },
          { status: 500 }
        )
      } catch (error) {
        console.error('Error in analyze endpoint:', error)
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
      }
    })
  }
})

// GET /api/ai/analyze?jobId=... - Get analysis job status
export const GET = withSecurityAndValidation({
  handler: async (request) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
      try {
        // Verify authentication
        const supabase = createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
          return NextResponse.json(
            { error: 'Unauthorized' },
            { status: 401 }
          )
        }

        const { searchParams } = new URL(request.url)
          const jobId = searchParams.get('jobId')

          if (!jobId) {
            // Return list of active jobs for the user
            const activeJobs = analysisEngine.getActiveJobs()
            const processingStats = analysisEngine.getProcessingStats()

            return NextResponse.json({
              activeJobs: activeJobs.map(job => ({
                jobId: job.jobId,
                status: job.processingState,
                progress: job.progress,
                analysisTypes: job.analysisTypes,
                startedAt: job.startedAt,
                slaDeadline: job.slaDeadline
              })),
              stats: processingStats
            })
          }

          // Get specific job status
          const jobStatus = analysisEngine.getJobStatus(jobId)

          if (!jobStatus) {
            return NextResponse.json(
              { error: 'Job not found' },
              { status: 404 }
            )
          }

          // Format job status response
          const response = {
            jobId: jobStatus.jobId,
            status: jobStatus.processingState,
            progress: jobStatus.progress,
            analysisTypes: jobStatus.analysisTypes,
            completedTypes: Array.from(jobStatus.individualResults.keys()),
            startedAt: jobStatus.startedAt,
            completedAt: jobStatus.completedAt,
            slaDeadline: jobStatus.slaDeadline,
            slaCompliant: jobStatus.completedAt 
              ? jobStatus.completedAt.getTime() <= jobStatus.slaDeadline.getTime()
              : Date.now() <= jobStatus.slaDeadline.getTime(),
            errors: Object.fromEntries(jobStatus.errors),
            quality: jobStatus.processingState === 'completed' ? jobStatus.aggregatedQuality : null,
            retryCount: jobStatus.retryCount
          }

          return NextResponse.json(response)

      } catch (error) {
        console.error('Error fetching job status:', error)
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
      }
    })
  }
})

/**
 * Handle streaming response for real-time progress updates
 */
async function handleStreamingResponse(
  analysisPromise: Promise<ParallelExecutionResult>,
  progressTrackers: Map<string, any>
): Promise<Response> {
  const encoder = new TextEncoder()
  
  const stream = new ReadableStream({
          async start(controller) {
            try {
              // Send initial response
              const initialData = {
                type: 'started',
                timestamp: new Date(),
                message: 'Analysis pipeline initiated'
              }
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(initialData)}\n\n`))

              // Set up progress monitoring
              const progressInterval = setInterval(() => {
                for (const [jobId, progress] of progressTrackers.entries()) {
                  const progressData = {
                    type: 'progress',
                    jobId,
                    progress: progress.progress,
                    timestamp: progress.timestamp,
                    status: progress.status
                  }
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify(progressData)}\n\n`))
                }
              }, 2000) // Update every 2 seconds

              // Wait for analysis completion
              const result = await analysisPromise
              
              // Clear progress interval
              clearInterval(progressInterval)

              // Send completion data
              const completionData = {
                type: 'completed',
                jobId: result.jobId,
                quality: result.qualityScore,
                performance: {
                  processingTime: result.processingTime,
                  totalCost: result.totalCost,
                  slaCompliant: result.slaCompliant
                },
                humanReviewRequired: result.humanReviewRequired,
                timestamp: new Date()
              }
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(completionData)}\n\n`))

              // Close the stream
              controller.close()

            } catch (error) {
              const errorData = {
                type: 'error',
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date()
              }
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorData)}\n\n`))
              controller.close()
            }
          }
  })

  return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Cache-Control'
          }
  })
}

// DELETE /api/ai/analyze?jobId=... - Cancel analysis job
export const DELETE = withSecurityAndValidation({
  handler: async (request) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
      try {
        // Verify authentication
        const supabase = createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        
        if (authError || !user) {
          return NextResponse.json(
            { error: 'Unauthorized' },
            { status: 401 }
          )
        }

        const { searchParams } = new URL(request.url)
        const jobId = searchParams.get('jobId')

        if (!jobId) {
          return NextResponse.json(
            { error: 'Job ID required' },
            { status: 400 }
          )
        }

        const jobStatus = analysisEngine.getJobStatus(jobId)

        if (!jobStatus) {
          return NextResponse.json(
            { error: 'Job not found' },
            { status: 404 }
          )
        }

        if (jobStatus.processingState === 'completed') {
          return NextResponse.json(
            { error: 'Cannot cancel completed job' },
            { status: 400 }
          )
        }

        // Note: In a real implementation, you would need to implement
        // job cancellation logic in the analysis engine
        return NextResponse.json({
          message: 'Job cancellation requested',
          jobId,
          note: 'Cancellation support depends on current processing stage'
        })

      } catch (error) {
        console.error('Error cancelling job:', error)
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
      }
    })
  }
})