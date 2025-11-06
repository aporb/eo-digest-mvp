import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { withSecurityAndValidation } from '@/lib/security/middleware'
import { schemas } from '@/lib/validation/schemas'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

const prisma = new PrismaClient()

// GET /api/analyses - List AI analyses with filtering
export const GET = withSecurityAndValidation({
  handler: async (request) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
      try {
        const { searchParams } = new URL(request.url)
        const query = schemas.analysisQuery.parse({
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
    })
  }
})

// POST /api/analyses - Create new analysis
type CreateAnalysisBody = z.infer<typeof schemas.createAnalysis>

export const POST = withSecurityAndValidation({
  body: schemas.createAnalysis,
  handler: async (request, { body: requestBody }) => {
    const validatedData = requestBody as unknown as CreateAnalysisBody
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

        // validatedData comes from middleware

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
    })
  }
})