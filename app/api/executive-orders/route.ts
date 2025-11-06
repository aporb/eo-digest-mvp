import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

const prisma = new PrismaClient()

// Validation schemas
const createEOSchema = z.object({
  documentNumber: z.string().min(1),
  title: z.string().min(1),
  signingDate: z.string().datetime(),
  publicationDate: z.string().datetime(),
  president: z.string().min(1),
  fullText: z.string().min(1),
  summary: z.string().optional(),
  htmlUrl: z.string().url().optional(),
  pdfUrl: z.string().url().optional(),
  sourceSystem: z.string().default('federal-register'),
})

const querySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  president: z.string().optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
  search: z.string().optional(),
})

// GET /api/executive-orders - List Executive Orders with filtering
export async function GET(request: NextRequest) {
  // Apply rate limiting to prevent API abuse
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      const { searchParams } = new URL(request.url)
      const query = querySchema.parse({
        page: searchParams.get('page'),
        limit: searchParams.get('limit'),
        president: searchParams.get('president'),
        fromDate: searchParams.get('fromDate'),
        toDate: searchParams.get('toDate'),
        search: searchParams.get('search'),
      })

      const offset = (query.page - 1) * query.limit

      // Build where clause
      const where: any = {}

      if (query.president) {
        where.president = {
          contains: query.president,
          mode: 'insensitive'
        }
      }

      if (query.fromDate || query.toDate) {
        where.publicationDate = {}
        if (query.fromDate) where.publicationDate.gte = new Date(query.fromDate)
        if (query.toDate) where.publicationDate.lte = new Date(query.toDate)
      }

      if (query.search) {
        where.OR = [
          { title: { contains: query.search, mode: 'insensitive' } },
          { summary: { contains: query.search, mode: 'insensitive' } },
          { fullText: { contains: query.search, mode: 'insensitive' } }
        ]
      }

      // Execute queries
      const [executiveOrders, totalCount] = await Promise.all([
        prisma.executiveOrder.findMany({
          where,
          orderBy: { publicationDate: 'desc' },
          skip: offset,
          take: query.limit,
          include: {
            analyses: {
              select: {
                id: true,
                analysisType: true,
                confidenceScore: true,
                createdAt: true
              }
            },
            _count: {
              select: {
                analyses: true,
                emailDeliveries: true
              }
            }
          }
        }),
        prisma.executiveOrder.count({ where })
      ])

      const response = {
        data: executiveOrders,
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
      // SECURITY FIX: Sanitize error messages to prevent information leakage
      console.error('Error fetching executive orders:', error)
      
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Invalid query parameters', details: error.errors },
          { status: 400 }
        )
      }
      
      // Don't expose internal error details in production
      const isProduction = process.env.NODE_ENV === 'production'
      return NextResponse.json(
        { 
          error: isProduction ? 'Internal server error' : error instanceof Error ? error.message : 'Unknown error'
        },
        { status: 500 }
      )
    }
  })
}

// POST /api/executive-orders - Create new Executive Order
export async function POST(request: NextRequest) {
  // Apply stricter rate limiting for write operations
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
      const validatedData = createEOSchema.parse(body)

      // Convert date strings to Date objects and filter undefined values for Prisma strictness
      const executiveOrderData: any = {
        documentNumber: validatedData.documentNumber,
        title: validatedData.title,
        signingDate: new Date(validatedData.signingDate),
        publicationDate: new Date(validatedData.publicationDate),
        president: validatedData.president,
        fullText: validatedData.fullText,
        sourceSystem: validatedData.sourceSystem,
        qualityScore: 0.8, // Default quality score
      }

      // Only add optional fields if they are not undefined
      if (validatedData.summary !== undefined) executiveOrderData.summary = validatedData.summary
      if (validatedData.htmlUrl !== undefined) executiveOrderData.htmlUrl = validatedData.htmlUrl
      if (validatedData.pdfUrl !== undefined) executiveOrderData.pdfUrl = validatedData.pdfUrl

      const executiveOrder = await prisma.executiveOrder.create({
        data: executiveOrderData,
        include: {
          analyses: true,
          _count: {
            select: {
              analyses: true,
              emailDeliveries: true
            }
          }
        }
      })

      return NextResponse.json(executiveOrder, { status: 201 })

    } catch (error) {
      // SECURITY FIX: Enhanced error logging and sanitization
      const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ||
        request.headers.get('x-real-ip') ||
        'unknown'

      console.error('Error creating executive order:', {
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error',
        ip,
        userAgent: request.headers.get('user-agent'),
        type: 'create_eo_error'
      })
      
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Invalid request data', details: error.errors },
          { status: 400 }
        )
      }
      
      // Don't expose internal error details in production
      const isProduction = process.env.NODE_ENV === 'production'
      return NextResponse.json(
        { 
          error: isProduction ? 'Internal server error' : error instanceof Error ? error.message : 'Unknown error'
        },
        { status: 500 }
      )
    }
  })
}