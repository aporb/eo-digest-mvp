import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { withSecurityAndValidation } from '@/lib/security/middleware'
import { schemas } from '@/lib/validation/schemas'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'
import { z } from 'zod'

const prisma = new PrismaClient()

// GET /api/auth/user - Get current user profile
export const GET = withSecurityAndValidation({
  handler: async (request) => {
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

        // Get or create user profile in our database
        let userProfile = await prisma.user.findUnique({
          where: { email: user.email! },
          include: {
            subscriptions: {
              where: { status: 'active' },
              orderBy: { createdAt: 'desc' },
              take: 1
            }
          }
        })

        if (!userProfile) {
          // Create user profile if it doesn't exist
          userProfile = await prisma.user.create({
            data: {
              email: user.email!,
              subscriptionTier: 'free',
              emailVerified: user.email_confirmed_at ? true : false,
              lastLogin: new Date(),
            },
            include: {
              subscriptions: {
                where: { status: 'active' },
                orderBy: { createdAt: 'desc' },
                take: 1
              }
            }
          })
        } else {
          // Update last login
          await prisma.user.update({
            where: { id: userProfile.id },
            data: { lastLogin: new Date() }
          })
        }

        // Return user profile with Supabase auth data
        return NextResponse.json({
          id: userProfile.id,
          email: userProfile.email,
          subscriptionTier: userProfile.subscriptionTier,
          organization: userProfile.organization,
          emailVerified: userProfile.emailVerified,
          lastLogin: userProfile.lastLogin,
          createdAt: userProfile.createdAt,
          preferences: {
            notifications: userProfile.notificationPreferences,
            content: userProfile.contentPreferences,
          },
          subscription: userProfile.subscriptions[0] || null,
          supabaseUser: {
            id: user.id,
            email: user.email,
            emailConfirmed: user.email_confirmed_at,
            lastSignIn: user.last_sign_in_at,
            createdAt: user.created_at,
          }
        })

      } catch (error) {
        console.error('Error fetching user profile:', error)
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
      }
    })
  }
})

// PUT /api/auth/user - Update user profile
type UpdateUserProfileBody = z.infer<typeof schemas.updateUserProfile>

export const PUT = withSecurityAndValidation({
  body: schemas.updateUserProfile,
  handler: async (request, { body: requestBody }) => {
    const validatedData = requestBody as unknown as UpdateUserProfileBody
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

        // Use validated data from middleware
        const { organization, notificationPreferences, contentPreferences } = validatedData

        // Build update data, filtering out undefined values for Prisma strictness
        const updateData: any = {}
        if (organization !== undefined) updateData.organization = organization
        if (notificationPreferences !== undefined) updateData.notificationPreferences = notificationPreferences
        if (contentPreferences !== undefined) updateData.contentPreferences = contentPreferences

        // Update user profile
        const updatedUser = await prisma.user.update({
          where: { email: user.email! },
          data: updateData,
          include: {
            subscriptions: {
              where: { status: 'active' },
              orderBy: { createdAt: 'desc' },
              take: 1
            }
          }
        })

        return NextResponse.json({
          id: updatedUser.id,
          email: updatedUser.email,
          subscriptionTier: updatedUser.subscriptionTier,
          organization: updatedUser.organization,
          emailVerified: updatedUser.emailVerified,
          lastLogin: updatedUser.lastLogin,
          createdAt: updatedUser.createdAt,
          preferences: {
            notifications: updatedUser.notificationPreferences,
            content: updatedUser.contentPreferences,
          },
          subscription: updatedUser.subscriptions[0] || null,
        })

      } catch (error) {
        console.error('Error updating user profile:', error)
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
      }
    })
  }
})