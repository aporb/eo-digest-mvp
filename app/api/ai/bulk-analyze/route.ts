import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { BulkAnalyzer } from '@/lib/ai/bulk-analyzer'
import { withSecurity } from '@/lib/security/middleware'

const prisma = new PrismaClient()
const bulkAnalyzer = new BulkAnalyzer()

// Request validation schema
const bulkAnalyzeRequestSchema = z.object({
  executiveOrders: z.array(z.object({
    id: z.string().min(1),
    title: z.string().optional(),
    priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal')
  })).min(1).max(50), // Maximum 50 EOs per batch
  analysisTypes: z.array(z.enum(['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation'])).optional(),
  batchOptions: z.object({
    priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
    maxConcurrency: z.number().min(1).max(10).default(5),
    timeoutPerEO: z.number().min(60000).max(1200000).default(300000), // 5-20 minutes per EO
    costBudget: z.number().positive().optional(),
    notificationWebhook: z.string().url().optional(),
    failureStrategy: z.enum(['abort', 'continue', 'retry']).default('continue')
  }).optional(),
  delivery: z.object({
    format: z.enum(['json', 'csv', 'pdf']).default('json'),
    webhook: z.string().url().optional(),
    email: z.string().email().optional()
  }).optional()
})


import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

// POST /api/ai/bulk-analyze - Initiate bulk analysis
export const POST = withSecurity(async (request: NextRequest) => {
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

      const body = await request.json()
      const validatedData = bulkAnalyzeRequestSchema.parse(body)

      // Validate that all executive orders exist
      const executiveOrderIds = validatedData.executiveOrders.map(eo => eo.id)
      const existingOrders = await prisma.executiveOrder.findMany({
        where: { id: { in: executiveOrderIds } },
        select: { id: true, title: true, fullText: true }
      })

      if (existingOrders.length !== executiveOrderIds.length) {
        const missingIds = executiveOrderIds.filter(id => 
          !existingOrders.some(eo => eo.id === id)
        )
        return NextResponse.json(
          { 
            error: 'Executive Orders not found', 
            missing: missingIds 
          },
          { status: 404 }
        )
      }

      // Check for orders without full text
      const ordersWithoutText = existingOrders.filter(eo => !eo.fullText)
      if (ordersWithoutText.length > 0) {
        return NextResponse.json(
          { 
            error: 'Some Executive Orders lack full text for analysis',
            ordersWithoutText: ordersWithoutText.map(eo => ({ id: eo.id, title: eo.title }))
          },
          { status: 400 }
        )
      }

      // Estimate cost and processing time
      const costEstimate = await bulkAnalyzer.estimateBatchCost({
        executiveOrders: existingOrders,
        analysisTypes: validatedData.analysisTypes || ['summary', 'govcon_impact', 'compliance'],
        batchOptions: validatedData.batchOptions
      })

      // Check budget if specified
      if (validatedData.batchOptions?.costBudget && costEstimate.totalCost > validatedData.batchOptions.costBudget) {
        return NextResponse.json(
          { 
            error: 'Estimated cost exceeds budget',
            estimate: costEstimate,
            budget: validatedData.batchOptions.costBudget
          },
          { status: 400 }
        )
      }

      // Create batch analysis job
      const batchJob = await bulkAnalyzer.createBatchJob({
        userId: user.id,
        executiveOrders: validatedData.executiveOrders.map(eo => ({
          id: eo.id,
          title: eo.title || 'Executive Order',
          priority: eo.priority
        })),
        analysisTypes: validatedData.analysisTypes || ['summary', 'govcon_impact', 'compliance'],
        batchOptions: validatedData.batchOptions,
        delivery: validatedData.delivery
      })

      // Start batch processing
      const batchResult = await bulkAnalyzer.processBatch(batchJob.id)

      return NextResponse.json({
        success: true,
        batch: {
          id: batchJob.id,
          status: batchResult.status,
          progress: batchResult.progress,
          executiveOrders: batchResult.executiveOrders,
          estimates: costEstimate,
          startedAt: batchResult.startedAt,
          estimatedCompletion: batchResult.estimatedCompletion
        },
        tracking: {
          statusUrl: `/api/ai/bulk-analyze?batchId=${batchJob.id}`,
          websocketUrl: `/api/ws/bulk-analysis?batchId=${batchJob.id}`
        }
      }, { status: 201 })

  } catch (error) {
      console.error('Error in bulk analysis:', error)
      
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { 
            error: 'Invalid request data', 
            details: error.errors 
          },
          { status: 400 }
        )
      }

      if (error instanceof Error) {
        if (error.message.includes('Rate limit')) {
          return NextResponse.json(
            { 
              error: 'Rate limit exceeded', 
              message: 'Too many batch requests. Please try again later.' 
            },
            { status: 429 }
          )
        }

        if (error.message.includes('Budget exceeded')) {
          return NextResponse.json(
            { 
              error: 'Budget exceeded', 
              message: 'Batch processing would exceed cost budget.' 
            },
            { status: 400 }
          )
        }
      }

      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  })
})

// GET /api/ai/bulk-analyze?batchId=... - Get batch status
export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
        const supabase = createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        
        if (authError || !user) {
          return NextResponse.json(
            { error: 'Unauthorized' },
            { status: 401 }
          )
        }

        const { searchParams } = new URL(request.url)
        const batchId = searchParams.get('batchId')

        if (!batchId) {
          // Return list of user's batch jobs
          const userBatches = await bulkAnalyzer.getUserBatches(user.id)
          return NextResponse.json({
            batches: userBatches,
            stats: await bulkAnalyzer.getUserBatchStats(user.id)
          })
        }

        // Get specific batch status
        const batchStatus = await bulkAnalyzer.getBatchStatus(batchId, user.id)

        if (!batchStatus) {
          return NextResponse.json(
            { error: 'Batch not found' },
            { status: 404 }
          )
        }

        return NextResponse.json(batchStatus)

    } catch (error) {
        console.error('Error fetching batch status:', error)
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
    }
  })
})

// DELETE /api/ai/bulk-analyze?batchId=... - Cancel batch job
export const DELETE = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
        const supabase = createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        
        if (authError || !user) {
          return NextResponse.json(
            { error: 'Unauthorized' },
            { status: 401 }
          )
        }

        const { searchParams } = new URL(request.url)
        const batchId = searchParams.get('batchId')

        if (!batchId) {
          return NextResponse.json(
            { error: 'Batch ID required' },
            { status: 400 }
          )
        }

        const result = await bulkAnalyzer.cancelBatch(batchId, user.id)

        if (!result.success) {
          return NextResponse.json(
            { error: result.error },
            { status: result.status || 400 }
          )
        }

        return NextResponse.json({
          message: 'Batch cancelled successfully',
          batchId,
          cancelled: result.cancelled,
          refund: result.refund
        })

    } catch (error) {
        console.error('Error cancelling batch:', error)
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
    }
  })
})