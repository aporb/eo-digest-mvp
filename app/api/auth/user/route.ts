import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// GET /api/auth/user - Get current user profile
export async function GET(_request: NextRequest) {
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
}

// PUT /api/auth/user - Update user profile
export async function PUT(request: NextRequest) {
  try {
    const supabase = createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { organization, notificationPreferences, contentPreferences } = body

    // Update user profile
    const updatedUser = await prisma.user.update({
      where: { email: user.email! },
      data: {
        organization,
        notificationPreferences: notificationPreferences || {},
        contentPreferences: contentPreferences || {},
      },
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
}