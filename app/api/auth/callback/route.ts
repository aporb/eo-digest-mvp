import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { sanitizeRedirectUrl, getValidatedHost } from '@/lib/security/url-validation'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'
import { withSecurity } from '@/lib/security/middleware'

export const GET = withSecurity(async (request: NextRequest) => {
  // Apply rate limiting to prevent brute force attacks
  return withRateLimit(request, RATE_LIMIT_CONFIGS.auth, async () => {
    const { searchParams, origin } = new URL(request.url)
    const code = searchParams.get('code')
    const rawNext = searchParams.get('next') ?? '/'
    
    // SECURITY FIX: Sanitize redirect URL to prevent open redirect attacks
    const next = sanitizeRedirectUrl(rawNext)

    if (code) {
      const supabase = createClient()
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) {
        const forwardedHost = request.headers.get('x-forwarded-host')
        const isLocalEnv = process.env.NODE_ENV === 'development'

        if (isLocalEnv) {
          // Development environment - use origin directly
          return NextResponse.redirect(`${origin}${next}`)
        } else if (forwardedHost) {
          // SECURITY FIX: Validate host header to prevent host header injection
          const validatedHost = getValidatedHost(forwardedHost, new URL(origin).host)
          return NextResponse.redirect(`https://${validatedHost}${next}`)
        } else {
          return NextResponse.redirect(`${origin}${next}`)
        }
      }

      // Log authentication failure for security monitoring
      const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ||
        request.headers.get('x-real-ip') ||
        'unknown'

      console.warn('Authentication callback failed', {
        timestamp: new Date().toISOString(),
        ip,
        userAgent: request.headers.get('user-agent'),
        error: error?.message,
        type: 'auth_failure'
      })
    }

    // return the user to an error page with instructions
    return NextResponse.redirect(`${origin}/auth/auth-code-error`)
  })
})