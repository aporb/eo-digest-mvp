import { cookies } from 'next/headers'
import { supabase } from './supabase'

/**
 * Get the current user from session cookies (server-side only)
 */
export async function getCurrentUser() {
  try {
    const cookieStore = await cookies()
    const accessToken = cookieStore.get('sb-access-token')?.value

    if (!accessToken) {
      return null
    }

    // Get user from Supabase
    const { data, error } = await supabase.auth.getUser(accessToken)

    if (error || !data.user) {
      return null
    }

    return data.user
  } catch (error) {
    console.error('Error getting current user:', error)
    return null
  }
}

/**
 * Check if user is authenticated (server-side only)
 */
export async function isAuthenticated(): Promise<boolean> {
  const user = await getCurrentUser()
  return !!user
}
