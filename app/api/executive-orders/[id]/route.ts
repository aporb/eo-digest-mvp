import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { withSecurityAndValidation } from '@/lib/security/middleware'
import { schemas } from '@/lib/validation/schemas'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'
import { z } from 'zod'

const prisma = new PrismaClient()

// GET /api/executive-orders/[id] - Get single Executive Order
export const GET = withSecurityAndValidation({
  handler: async (request, _validated, context) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
      try {
        const { params } = context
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
    })
  }
})

// PUT /api/executive-orders/[id] - Update Executive Order
type UpdateExecutiveOrderBody = z.infer<typeof schemas.updateExecutiveOrder>

export const PUT = withSecurityAndValidation({
  body: schemas.updateExecutiveOrder,
  handler: async (request, { body: requestBody }, context) => {
    const validatedData = requestBody as unknown as UpdateExecutiveOrderBody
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

        const { params } = context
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

        // Build update data, filtering out undefined values for Prisma strictness
        const updateData: any = {
          processedAt: new Date() // Mark as processed if content updated
        }

        // Only add fields that are not undefined
        if (validatedData.documentNumber !== undefined) updateData.documentNumber = validatedData.documentNumber
        if (validatedData.title !== undefined) updateData.title = validatedData.title
        if (validatedData.signingDate !== undefined) updateData.signingDate = validatedData.signingDate
        if (validatedData.publicationDate !== undefined) updateData.publicationDate = validatedData.publicationDate
        if (validatedData.president !== undefined) updateData.president = validatedData.president
        if (validatedData.fullText !== undefined) updateData.fullText = validatedData.fullText
        if (validatedData.summary !== undefined) updateData.summary = validatedData.summary
        if (validatedData.htmlUrl !== undefined) updateData.htmlUrl = validatedData.htmlUrl
        if (validatedData.pdfUrl !== undefined) updateData.pdfUrl = validatedData.pdfUrl
        if (validatedData.sourceSystem !== undefined) updateData.sourceSystem = validatedData.sourceSystem

        const updatedExecutiveOrder = await prisma.executiveOrder.update({
          where: { id },
          data: updateData,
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
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
      }
    })
  }
})

// DELETE /api/executive-orders/[id] - Delete Executive Order
export const DELETE = withSecurityAndValidation({
  handler: async (request, _validated, context) => {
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

        const { params } = context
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
    })
  }
})