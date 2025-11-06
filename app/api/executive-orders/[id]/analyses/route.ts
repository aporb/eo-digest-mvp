import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'
import { AnalysisEngine } from '@/lib/ai/analysis-engine'
import { workflowIntegration } from '@/lib/ai/workflow-integration'
import { createClient } from '@/lib/supabase/server'
import { withSecurityAndValidation } from '@/lib/security/middleware'
import { schemas } from '@/lib/validation/schemas'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

const analysisEngine = new AnalysisEngine()

// GET /api/executive-orders/[id]/analyses - Get all analyses for an Executive Order
export const GET = withSecurityAndValidation({
  handler: async (request, _validated, context) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
      try {
        const { params } = context
        const { id } = await params
        const { searchParams } = new URL(request.url)
        const analysisType = searchParams.get('type')

        // Verify Executive Order exists
        const executiveOrder = await prisma.executiveOrder.findUnique({
          where: { id },
          select: { id: true, title: true }
        })

        if (!executiveOrder) {
          return NextResponse.json(
            { error: 'Not Found', message: 'Executive Order not found' },
            { status: 404 }
          )
        }

        // Build where clause
        const where: any = { executiveOrderId: id }
        if (analysisType) {
          where.analysisType = analysisType
        }

        const analyses = await prisma.eoAnalysis.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          include: {
            analytics: {
              where: {
                dateRecorded: {
                  gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) // Last 30 days
                }
              }
            }
          }
        })

        return NextResponse.json({
          success: true,
          data: {
            executiveOrder: {
              id: executiveOrder.id,
              title: executiveOrder.title
            },
            analyses
          }
        })

      } catch (error) {
        console.error('Error fetching analyses:', error)
        return NextResponse.json(
          { error: 'Internal Server Error', message: 'Failed to fetch analyses' },
          { status: 500 }
        )
      }
    })
  }
})

// POST /api/executive-orders/[id]/analyses - Create AI-powered or manual analysis
type EnhancedAnalysisBody = z.infer<typeof schemas.enhancedAnalysis>

export const POST = withSecurityAndValidation({
  body: schemas.enhancedAnalysis,
  handler: async (request, { body: requestBody }, context) => {
    const validatedData = requestBody as unknown as EnhancedAnalysisBody
    return withRateLimit(request, RATE_LIMIT_CONFIGS.analysis, async () => {
      try {
        const { params } = context
        const { id } = await params

        // Verify authentication
        const supabase = createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
          return NextResponse.json(
            { error: 'Unauthorized' },
            { status: 401 }
          )
        }

        // Verify Executive Order exists and get full details
        const executiveOrder = await prisma.executiveOrder.findUnique({
          where: { id },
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
            { error: 'Not Found', message: 'Executive Order not found' },
            { status: 404 }
          )
        }

        // validatedData comes from middleware, no need to parse again

        // Handle manual analysis creation (legacy support)
        if (validatedData.manualAnalysis) {
          // Build create data, filtering out undefined values for Prisma strictness
          const createData: any = {
            executiveOrderId: id,
            analysisType: validatedData.manualAnalysis.analysisType,
            content: validatedData.manualAnalysis.content,
            aiModel: validatedData.manualAnalysis.aiModel
          }

          if (validatedData.manualAnalysis.keyPoints !== undefined) {
            createData.keyPoints = validatedData.manualAnalysis.keyPoints
          }
          if (validatedData.manualAnalysis.businessImplications !== undefined) {
            createData.businessImplications = validatedData.manualAnalysis.businessImplications
          }
          if (validatedData.manualAnalysis.complianceRequirements !== undefined) {
            createData.complianceRequirements = validatedData.manualAnalysis.complianceRequirements
          }
          if (validatedData.manualAnalysis.confidenceScore !== undefined) {
            createData.confidenceScore = validatedData.manualAnalysis.confidenceScore
          }

          const analysis = await prisma.eoAnalysis.create({
            data: createData
          })

          return NextResponse.json({
            success: true,
            data: analysis,
            message: 'Manual analysis created successfully',
            type: 'manual'
          }, { status: 201 })
        }

        // Handle AI-powered analysis
        if (!executiveOrder.fullText) {
          return NextResponse.json(
            { error: 'Bad Request', message: 'Executive Order text not available for AI analysis' },
            { status: 400 }
          )
        }

        // Check for recent analyses unless force regeneration is requested
        if (!validatedData.forceRegenerate) {
          const recentAnalyses = await prisma.eoAnalysis.findMany({
            where: {
              executiveOrderId: id,
              analysisType: {
                in: validatedData.analysisTypes || ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
              },
              createdAt: {
                gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
              }
            },
            select: {
              analysisType: true,
              confidenceScore: true,
              createdAt: true
            }
          })

          const highQualityAnalyses = recentAnalyses.filter(a => (a.confidenceScore || 0) > 0.8)
          
          if (highQualityAnalyses.length > 0) {
            return NextResponse.json({
              success: false,
              message: 'Recent high-quality analyses exist',
              existingAnalyses: highQualityAnalyses,
              suggestion: 'Use forceRegenerate=true to create new analyses or retrieve existing ones',
              action: 'use_existing_or_force_regenerate'
            }, { status: 409 })
          }
        }

        // Initiate AI analysis workflow
        if (validatedData.useWorkflowIntegration) {
          // Build workflow parameters, filtering out undefined values
          const workflowParams: any = {
            executiveOrderId: id,
            text: executiveOrder.fullText,
            priority: validatedData.priority,
            userId: user.id
          }

          if (validatedData.analysisTypes !== undefined) {
            workflowParams.analysisTypes = validatedData.analysisTypes
          }

          const workflowResult = await workflowIntegration.initiateAnalysisWorkflow(workflowParams)

          return NextResponse.json({
            success: true,
            message: 'AI analysis workflow initiated',
            type: 'ai_workflow',
            workflow: {
              workflowId: workflowResult.workflowId,
              jobId: workflowResult.jobId,
              estimatedCompletion: workflowResult.estimatedCompletion,
              slaDeadline: workflowResult.slaDeadline
            },
            executiveOrder: {
              id: executiveOrder.id,
              title: executiveOrder.title,
              documentNumber: executiveOrder.documentNumber
            },
            instructions: {
              checkStatus: `/api/ai/analyze?jobId=${workflowResult.jobId}`,
              getResults: `/api/executive-orders/${id}/analyses`
            }
          }, { status: 202 }) // 202 Accepted for async processing
        }

        // Direct AI analysis (without workflow integration)
        // Build analysis parameters, filtering out undefined values
        const analysisParams: any = {
          executiveOrderId: id,
          text: executiveOrder.fullText,
          priority: validatedData.priority,
          useCache: validatedData.useCache
        }

        if (validatedData.analysisTypes !== undefined) {
          analysisParams.analysisTypes = validatedData.analysisTypes
        }

        const analysisResult = await analysisEngine.orchestrateParallelAnalysis(analysisParams)

        return NextResponse.json({
          success: true,
          message: 'AI analysis completed',
          type: 'ai_direct',
          data: {
            jobId: analysisResult.jobId,
            results: analysisResult.results,
            quality: analysisResult.qualityScore,
            performance: {
              processingTime: analysisResult.processingTime,
              totalCost: analysisResult.totalCost,
              slaCompliant: analysisResult.slaCompliant,
              providerUsage: analysisResult.providerUsage
            },
            humanReview: {
              required: analysisResult.humanReviewRequired,
              reasons: analysisResult.qualityScore.reviewReasons
            }
          },
          executiveOrder: {
            id: executiveOrder.id,
            title: executiveOrder.title,
            documentNumber: executiveOrder.documentNumber
          }
        }, { status: 201 })

      } catch (error) {
        console.error('Error creating analysis:', error)

        if (error instanceof z.ZodError) {
          return NextResponse.json(
            {
              error: 'Validation Error',
              message: 'Invalid analysis request data',
              details: error.errors,
              help: 'Check the request format and available options'
            },
            { status: 400 }
          )
        }

        if (error instanceof Error) {
          // Handle specific AI analysis errors
          if (error.message.includes('SLA timeout')) {
            return NextResponse.json(
              {
                error: 'Analysis Timeout',
                message: 'AI analysis could not be completed within time constraints',
                suggestion: 'Try with reduced analysis scope or higher priority'
              },
              { status: 408 }
            )
          }

          if (error.message.includes('providers unavailable')) {
            return NextResponse.json(
              {
                error: 'Service Unavailable',
                message: 'AI analysis services are temporarily unavailable',
                suggestion: 'Try again later or use manual analysis'
              },
              { status: 503 }
            )
          }
        }

        return NextResponse.json(
          {
            error: 'Internal Server Error',
            message: 'Failed to create analysis',
            timestamp: new Date()
          },
          { status: 500 }
        )
      }
    })
  }
})