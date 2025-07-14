import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'

const prisma = new PrismaClient()

// Validation schemas
const createAnalysisSchema = z.object({
  executiveOrderId: z.string().min(1),
  analysisType: z.enum(['summary', 'govcon_impact', 'compliance', 'business_impact', 'technical_analysis']),
  content: z.string().min(1),
  keyPoints: z.array(z.string()).optional(),
  businessImplications: z.object({
    opportunities: z.array(z.string()).optional(),
    risks: z.array(z.string()).optional(),
    actionItems: z.array(z.string()).optional(),
    timeline: z.string().optional(),
    budgetImpact: z.string().optional(),
  }).optional(),
  complianceRequirements: z.object({
    mandatory: z.array(z.string()).optional(),
    recommended: z.array(z.string()).optional(),
    deadlines: z.array(z.object({
      requirement: z.string(),
      deadline: z.string().datetime(),
    })).optional(),
  }).optional(),
  aiModel: z.string().default('manual'),
  confidenceScore: z.number().min(0).max(1).optional(),
  processingTimeMs: z.number().int().positive().optional(),
})

const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  executiveOrderId: z.string().optional(),
  analysisType: z.string().optional(),
  aiModel: z.string().optional(),
  minConfidence: z.coerce.number().min(0).max(1).optional(),
})

// GET /api/analyses - List AI analyses with filtering
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const query = querySchema.parse({
      page: searchParams.get('page'),
      limit: searchParams.get('limit'),
      executiveOrderId: searchParams.get('executiveOrderId'),
      analysisType: searchParams.get('analysisType'),
      aiModel: searchParams.get('aiModel'),
      minConfidence: searchParams.get('minConfidence'),
    })

    const offset = (query.page - 1) * query.limit

    // Build where clause
    const where: any = {}
    
    if (query.executiveOrderId) {
      where.executiveOrderId = query.executiveOrderId
    }
    
    if (query.analysisType) {
      where.analysisType = query.analysisType
    }
    
    if (query.aiModel) {
      where.aiModel = {
        contains: query.aiModel,
        mode: 'insensitive'
      }
    }
    
    if (query.minConfidence) {
      where.confidenceScore = {
        gte: query.minConfidence
      }
    }

    // Execute queries
    const [analyses, totalCount] = await Promise.all([
      prisma.eoAnalysis.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: query.limit,
        include: {
          executiveOrder: {
            select: {
              id: true,
              documentNumber: true,
              title: true,
              president: true,
              publicationDate: true,
            }
          },
          analytics: {
            select: {
              views: true,
              shares: true,
              feedbackScore: true,
            }
          }
        }
      }),
      prisma.eoAnalysis.count({ where })
    ])

    const response = {
      data: analyses,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: totalCount,
        totalPages: Math.ceil(totalCount / query.limit),
        hasNext: query.page < Math.ceil(totalCount / query.limit),
        hasPrev: query.page > 1
      }
    }

    return NextResponse.json(response)

  } catch (error) {
    console.error('Error fetching analyses:', error)
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// POST /api/analyses - Create new analysis
export async function POST(request: NextRequest) {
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
    const validatedData = createAnalysisSchema.parse(body)

    // Verify the executive order exists
    const executiveOrder = await prisma.executiveOrder.findUnique({
      where: { id: validatedData.executiveOrderId }
    })

    if (!executiveOrder) {
      return NextResponse.json(
        { error: 'Executive Order not found' },
        { status: 404 }
      )
    }

    // Remove undefined fields to comply with exactOptionalPropertyTypes
    const createData: any = {
      executiveOrderId: validatedData.executiveOrderId,
      analysisType: validatedData.analysisType,
      content: validatedData.content,
      aiModel: validatedData.aiModel,
      humanReviewed: false
    }

    // Only add optional fields if they exist
    if (validatedData.keyPoints !== undefined) createData.keyPoints = validatedData.keyPoints
    if (validatedData.businessImplications !== undefined) createData.businessImplications = validatedData.businessImplications
    if (validatedData.complianceRequirements !== undefined) createData.complianceRequirements = validatedData.complianceRequirements
    if (validatedData.confidenceScore !== undefined) createData.confidenceScore = validatedData.confidenceScore
    if (validatedData.processingTimeMs !== undefined) createData.processingTimeMs = validatedData.processingTimeMs
    // Remove accuracyRating since it's not in schema

    const analysis = await prisma.eoAnalysis.create({
      data: createData,
      include: {
        executiveOrder: {
          select: {
            id: true,
            documentNumber: true,
            title: true,
            president: true,
            publicationDate: true,
          }
        }
      }
    })

    return NextResponse.json(analysis, { status: 201 })

  } catch (error) {
    console.error('Error creating analysis:', error)
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.errors },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}