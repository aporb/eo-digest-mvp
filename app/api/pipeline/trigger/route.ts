import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { WorkflowOrchestrator } from '@/lib/pipeline/workflow-orchestrator'
import { pipelineMonitor } from '@/lib/pipeline/monitor'
import { PrismaClient } from '@prisma/client'
import { withSecurity } from '@/lib/security/middleware'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'
import { schemas } from '@/lib/validation/schemas'


// Rate limiting - simple in-memory store (use Redis in production)
const rateLimitStore = new Map<string, { count: number; resetTime: number }>()
const RATE_LIMIT_WINDOW = 60 * 1000 // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 30 // 30 requests per minute per IP

// Authentication (simplified - implement proper auth in production)
const API_KEYS = process.env.PIPELINE_API_KEYS?.split(',') || []
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'default-webhook-secret'

// Initialize services
let orchestrator: WorkflowOrchestrator | null = null
let prisma: PrismaClient | null = null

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
  
  if (!prisma) {
    prisma = new PrismaClient()
  }
  
  // Start monitoring if not already running
  await pipelineMonitor.startMonitoring()
}

/**
 * Rate limiting middleware
 */
function checkRateLimit(request: NextRequest): boolean {
  const clientIP = request.headers.get('x-forwarded-for')?.split(',')[0] ||
    request.headers.get('x-real-ip') ||
    'unknown'
  const now = Date.now()
  
  const clientData = rateLimitStore.get(clientIP)
  
  if (!clientData || now > clientData.resetTime) {
    // New window or expired window
    rateLimitStore.set(clientIP, {
      count: 1,
      resetTime: now + RATE_LIMIT_WINDOW
    })
    return true
  }
  
  if (clientData.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false
  }
  
  clientData.count++
  return true
}

/**
 * Authentication middleware
 */
function authenticate(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization')
  if (!authHeader) return false
  
  const token = authHeader.replace('Bearer ', '')
  return API_KEYS.includes(token)
}

/**
 * Webhook signature validation
 */
function validateWebhookSignature(request: NextRequest, body: string): boolean {
  const signature = request.headers.get('x-webhook-signature')
  if (!signature) return false
  
  // Simplified validation - implement proper HMAC validation in production
  const expectedSignature = Buffer.from(WEBHOOK_SECRET + body).toString('base64')
  return signature === expectedSignature
}

/**
 * POST /api/pipeline/trigger
 * Manual trigger endpoint for EO analysis pipeline
 */
export const POST = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      await initializeServices()

      // Rate limiting
      if (!checkRateLimit(request)) {
        return NextResponse.json(
          { error: 'Rate limit exceeded. Please try again later.' },
          { status: 429 }
        )
      }

      // Authentication
      if (!authenticate(request)) {
        return NextResponse.json(
          { error: 'Unauthorized. Valid API key required.' },
          { status: 401 }
        )
      }

      // Parse and validate request body
      const body = await request.json()
      const validatedRequest = schemas.pipelineTriggerRequest.parse(body)
      
      // Verify Executive Order exists
      const executiveOrder = await prisma!.executiveOrder.findUnique({
        where: { id: validatedRequest.executiveOrderId },
        select: { id: true, title: true, documentNumber: true, fullText: true }
      })
      
      if (!executiveOrder) {
        return NextResponse.json(
          { error: `Executive Order ${validatedRequest.executiveOrderId} not found` },
          { status: 404 }
        )
      }
      
      if (!executiveOrder.fullText || executiveOrder.fullText.length < 100) {
        return NextResponse.json(
          { error: 'Executive Order content is insufficient for analysis' },
          { status: 400 }
        )
      }
      
      // Calculate deadline if not provided
      const deadline = validatedRequest.deadline 
        ? new Date(validatedRequest.deadline)
        : new Date(Date.now() + 30 * 60 * 1000) // 30 minutes from now
      
      // Build options, filtering undefined values for TypeScript strictness
      const options: any = {
        forceRegenerate: validatedRequest.options.forceRegenerate
      }
      if (validatedRequest.options.maxCost !== undefined) {
        options.maxCost = validatedRequest.options.maxCost
      }
      if (validatedRequest.options.requesterUserId !== undefined) {
        options.requesterUserId = validatedRequest.options.requesterUserId
      }

      // Submit job to pipeline
      const jobId = await orchestrator!.submitJob({
        executiveOrderId: validatedRequest.executiveOrderId,
        analysisTypes: validatedRequest.analysisTypes,
        priority: validatedRequest.priority,
        deadline,
        options
      })
      
      // Get initial job status
      const jobStatus = await orchestrator!.getJobStatus(jobId)
      const workflowProgress = await orchestrator!.getWorkflowProgress(jobId)
      
      return NextResponse.json({
        success: true,
        jobId,
        message: 'Analysis pipeline triggered successfully',
        executiveOrder: {
          id: executiveOrder.id,
          title: executiveOrder.title,
          documentNumber: executiveOrder.documentNumber
        },
        analysisTypes: validatedRequest.analysisTypes,
        priority: validatedRequest.priority,
        deadline: deadline.toISOString(),
        estimatedCompletionTime: new Date(Date.now() + 25 * 60 * 1000).toISOString(), // Estimate 25 minutes
        status: jobStatus?.status || 'pending',
        progress: workflowProgress,
        monitoringUrl: `/api/pipeline/status/${jobId}`
      }, { status: 201 })
      
    } catch (error) {
      console.error('Pipeline trigger error:', error)

      if (error instanceof z.ZodError) {
        return NextResponse.json(
          {
            error: 'Invalid request data',
            details: error.errors.map(e => `${e.path.join('.')}: ${e.message}`)
          },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: 'Internal server error occurred while triggering pipeline' },
        { status: 500 }
      )
    }
  })
})

/**
 * POST /api/pipeline/trigger?webhook=true
 * Webhook endpoint for automated triggers from Federal Register API
 * TODO: Export this function when webhook routing is implemented
 */
// @ts-expect-error - Unused function reserved for future webhook routing
async function POST_WEBHOOK(request: NextRequest) {
  try {
    await initializeServices()
    
    const body = await request.text()
    
    // Validate webhook signature
    if (!validateWebhookSignature(request, body)) {
      return NextResponse.json(
        { error: 'Invalid webhook signature' },
        { status: 401 }
      )
    }
    
    // Parse webhook payload
    const webhookData = schemas.webhookRequest.parse(JSON.parse(body))
    
    console.log(`Webhook received: ${webhookData.eventType} for EO ${webhookData.executiveOrderId}`)
    
    // Only process new or updated executive orders
    if (!['executive_order.published', 'executive_order.updated'].includes(webhookData.eventType)) {
      return NextResponse.json({ message: 'Event type not processed' })
    }
    
    // Verify Executive Order exists in our database
    const executiveOrder = await prisma!.executiveOrder.findUnique({
      where: { id: webhookData.executiveOrderId },
      select: { id: true, title: true, fullText: true }
    })
    
    if (!executiveOrder) {
      console.warn(`Webhook for unknown EO: ${webhookData.executiveOrderId}`)
      return NextResponse.json(
        { error: 'Executive Order not found in system' },
        { status: 404 }
      )
    }
    
    // Trigger full analysis for new/updated EOs
    const analysisTypes = [
      'summary',
      'govcon_impact',
      'compliance',
      'policy_analysis',
      'technical_implementation'
    ] as const
    
    const jobId = await orchestrator!.submitJob({
      executiveOrderId: webhookData.executiveOrderId,
      analysisTypes: [...analysisTypes],
      priority: webhookData.priority,
      deadline: new Date(Date.now() + 30 * 60 * 1000), // 30-minute SLA
      options: {
        forceRegenerate: webhookData.eventType === 'executive_order.updated',
        requesterUserId: 'webhook-automation'
      }
    })
    
    console.log(`Automated analysis triggered for EO ${webhookData.executiveOrderId}, Job ID: ${jobId}`)
    
    return NextResponse.json({
      success: true,
      jobId,
      message: 'Automated analysis pipeline triggered',
      eventType: webhookData.eventType,
      executiveOrderId: webhookData.executiveOrderId,
      analysisTypes,
      priority: webhookData.priority
    })
    
  } catch (error) {
    console.error('Webhook processing error:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid webhook payload' },
        { status: 400 }
      )
    }
    
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/pipeline/trigger/status/:jobId
 * Get job status and progress
 */
export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      await initializeServices()
      
      const url = new URL(request.url)
      const jobId = url.pathname.split('/').pop()
      
      if (!jobId) {
        return NextResponse.json(
          { error: 'Job ID is required' },
          { status: 400 }
        )
      }
      
      // Authentication for status endpoints
      if (!authenticate(request)) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        )
      }
      
      // Get job status and progress
      const jobStatus = await orchestrator!.getJobStatus(jobId)
      if (!jobStatus) {
        return NextResponse.json(
          { error: 'Job not found' },
          { status: 404 }
        )
      }
      
      const workflowProgress = await orchestrator!.getWorkflowProgress(jobId)
      
      return NextResponse.json({
        jobId,
        status: jobStatus.status,
        priority: jobStatus.priority,
        createdAt: jobStatus.createdAt.toISOString(),
        startedAt: jobStatus.startedAt?.toISOString(),
        completedAt: jobStatus.completedAt?.toISOString(),
        deadline: jobStatus.deadline?.toISOString(),
        progress: workflowProgress,
        analysisTypes: jobStatus.analysisTypes,
        results: Object.keys(jobStatus.results),
        errors: Object.keys(jobStatus.errors),
        metadata: {
          estimatedDuration: jobStatus.metadata.estimatedDuration,
          actualDuration: jobStatus.metadata.actualDuration,
          costEstimate: jobStatus.metadata.costEstimate,
          actualCost: jobStatus.metadata.actualCost,
          retryCount: jobStatus.retryCount
        }
      })

    } catch (error) {
      console.error('Status retrieval error:', error)
      return NextResponse.json(
        { error: 'Failed to retrieve job status' },
        { status: 500 }
      )
    }
  })
})

/**
 * GET /api/pipeline/trigger/health
 * System health and monitoring endpoint
 * TODO: Export this function when health check routing is implemented
 */
// @ts-expect-error - Unused function reserved for future health check routing
async function GET_HEALTH(_request: NextRequest) {
  try {
    await initializeServices()
    
    // Get system health data
    const dashboardData = await pipelineMonitor.getDashboardData()
    const isHealthy = await pipelineMonitor.isHealthy()
    const stats = await orchestrator!.getStats()
    
    return NextResponse.json({
      healthy: isHealthy,
      timestamp: new Date().toISOString(),
      sla: {
        complianceRate: dashboardData.slaMetrics.slaComplianceRate,
        averageProcessingTime: dashboardData.slaMetrics.averageProcessingTime,
        breaches: dashboardData.slaMetrics.slaBreaches
      },
      system: {
        activeJobs: stats.currentLoad,
        queueDepth: stats.queueDepth,
        activeWorkers: stats.activeWorkers,
        successRate: stats.successRate
      },
      alerts: {
        warning: dashboardData.slaMetrics.warningAlerts,
        critical: dashboardData.slaMetrics.criticalAlerts,
        active: dashboardData.activeAlerts.length
      }
    })
    
  } catch (error) {
    console.error('Health check error:', error)
    return NextResponse.json(
      { 
        healthy: false,
        error: 'Health check failed',
        timestamp: new Date().toISOString()
      },
      { status: 500 }
    )
  }
}

/**
 * Route handler that determines the action based on query parameters
 * TODO: Uncomment and export this handler when implementing unified routing
 *
 * async function handler(request: NextRequest) {
 *   const url = new URL(request.url)
 *   const isWebhook = url.searchParams.get('webhook') === 'true'
 *   const isHealth = url.pathname.endsWith('/health')
 *   const isStatus = url.pathname.includes('/status/')
 *
 *   if (request.method === 'POST') {
 *     if (isWebhook) {
 *       return POST_WEBHOOK(request)
 *     } else {
 *       return POST(request)
 *     }
 *   } else if (request.method === 'GET') {
 *     if (isHealth) {
 *       return GET_HEALTH(request)
 *     } else if (isStatus) {
 *       return GET(request)
 *     }
 *   }
 *
 *   return NextResponse.json(
 *     { error: 'Method not allowed' },
 *     { status: 405 }
 *   )
 * }
 */

// Export individual methods for Next.js API routing
// Note: GET and POST are already exported above

// Export configuration
export const runtime = 'nodejs'
export const maxDuration = 30 // 30 seconds for API timeout