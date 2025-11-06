import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function POST(request: NextRequest) {
  try {
    // Get tokens from cookies
    const accessToken = request.cookies.get('sb-access-token')?.value

    if (accessToken) {
      // Sign out from Supabase
      await supabase.auth.signOut()
    }

    // Create response
    const response = NextResponse.json(
      { success: true, message: 'Signed out successfully' },
      { status: 200 }
    )

    // Clear session cookies
    response.cookies.delete('sb-access-token')
    response.cookies.delete('sb-refresh-token')

    return response
  } catch (error) {
    console.error('Sign out error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}
