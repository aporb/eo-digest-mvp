import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'

const prisma = new PrismaClient()

const updateEOSchema = z.object({
  title: z.string().min(1).optional(),
  summary: z.string().optional(),
  fullText: z.string().min(1).optional(),
  htmlUrl: z.string().url().optional(),
  pdfUrl: z.string().url().optional(),
  qualityScore: z.number().min(0).max(1).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: "At least one field must be provided for update"
})

import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

// GET /api/executive-orders/[id] - Get single Executive Order
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
  try {
    const { id } = await params

    const executiveOrder = await prisma.executiveOrder.findUnique({
      where: { id },
      include: {
        analyses: {
          orderBy: { createdAt: 'desc' }
        },
        sections: {
          orderBy: { sectionNumber: 'asc' }
        },
        emailDeliveries: {
          select: {
            id: true,
            sentAt: true,
            openedAt: true,
            clickedAt: true,
            user: {
              select: {
                email: true,
                subscriptionTier: true
              }
            }
          },
          orderBy: { sentAt: 'desc' }
        },
        analytics: {
          orderBy: { dateRecorded: 'desc' },
          take: 30 // Last 30 days
        }
      }
    })

    if (!executiveOrder) {
      return NextResponse.json(
        { error: 'Executive Order not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(executiveOrder)

  } catch (error) {
    console.error('Error fetching executive order:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PUT /api/executive-orders/[id] - Update Executive Order
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params
    const body = await request.json()
    const validatedData = updateEOSchema.parse(body)

    // Check if EO exists
    const existingEO = await prisma.executiveOrder.findUnique({
      where: { id }
    })

    if (!existingEO) {
      return NextResponse.json(
        { error: 'Executive Order not found' },
        { status: 404 }
      )
    }

    const updatedExecutiveOrder = await prisma.executiveOrder.update({
      where: { id },
      data: {
        ...validatedData,
        processedAt: new Date() // Mark as processed if content updated
      },
      include: {
        analyses: true,
        sections: true,
        _count: {
          select: {
            analyses: true,
            emailDeliveries: true
          }
        }
      }
    })

    return NextResponse.json(updatedExecutiveOrder)

  } catch (error) {
    console.error('Error updating executive order:', error)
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

// DELETE /api/executive-orders/[id] - Delete Executive Order
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params

    // Check if EO exists
    const existingEO = await prisma.executiveOrder.findUnique({
      where: { id }
    })

    if (!existingEO) {
      return NextResponse.json(
        { error: 'Executive Order not found' },
        { status: 404 }
      )
    }

    // Delete the executive order (cascades to related records)
    await prisma.executiveOrder.delete({
      where: { id }
    })

    return NextResponse.json(
      { message: 'Executive Order deleted successfully' },
      { status: 200 }
    )

  } catch (error) {
    console.error('Error deleting executive order:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}