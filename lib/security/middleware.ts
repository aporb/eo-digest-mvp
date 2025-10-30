/**
 * Security Middleware
 * Comprehensive security middleware for API endpoints
 * Includes CORS, CSP, security headers, and XSS protection
 */

import { NextRequest, NextResponse } from 'next/server'
import { isValidHost } from './url-validation'

/**
 * Security configuration interface
 */
export interface SecurityConfig {
  cors?: {
    allowedOrigins?: string[]
    allowedMethods?: string[]
    allowedHeaders?: string[]
    exposedHeaders?: string[]
    credentials?: boolean
    maxAge?: number
  }
  csp?: {
    enabled?: boolean
    directives?: Record<string, string | string[]>
  }
  headers?: {
    hsts?: boolean
    noSniff?: boolean
    frameOptions?: 'DENY' | 'SAMEORIGIN' | 'ALLOW-FROM'
    xssProtection?: boolean
    referrerPolicy?: string
    permissionsPolicy?: string
  }
}

/**
 * Default security configuration
 */
const defaultSecurityConfig: SecurityConfig = {
  cors: {
    allowedOrigins: [
      process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      'https://eo-digest.com',
      'https://www.eo-digest.com'
    ].filter(Boolean),
    allowedMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-API-Key'],
    exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
    credentials: true,
    maxAge: 86400 // 24 hours
  },
  csp: {
    enabled: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'", "'unsafe-eval'", "'unsafe-inline'"], // Next.js requires unsafe-inline/eval
      'style-src': ["'self'", "'unsafe-inline'"], // Next.js requires unsafe-inline
      'img-src': ["'self'", 'data:', 'https:', 'blob:'],
      'font-src': ["'self'", 'data:'],
      'connect-src': ["'self'", 'https://*.supabase.co', 'https://api.openai.com', 'https://api.anthropic.com'],
      'frame-ancestors': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"]
    }
  },
  headers: {
    hsts: true,
    noSniff: true,
    frameOptions: 'DENY',
    xssProtection: true,
    referrerPolicy: 'strict-origin-when-cross-origin',
    permissionsPolicy: 'geolocation=(), microphone=(), camera=()'
  }
}

/**
 * Add CORS headers to response
 */
export function addCORSHeaders(
  response: NextResponse,
  request: NextRequest,
  config: SecurityConfig['cors'] = defaultSecurityConfig.cors
): NextResponse {
  const origin = request.headers.get('origin')
  const allowedOrigins = config?.allowedOrigins || defaultSecurityConfig.cors!.allowedOrigins!

  // Check if origin is allowed
  if (origin && (allowedOrigins.includes('*') || allowedOrigins.includes(origin))) {
    response.headers.set('Access-Control-Allow-Origin', origin)
  } else if (allowedOrigins.includes('*')) {
    response.headers.set('Access-Control-Allow-Origin', '*')
  }

  // Set other CORS headers
  if (config?.credentials !== false) {
    response.headers.set('Access-Control-Allow-Credentials', 'true')
  }

  response.headers.set(
    'Access-Control-Allow-Methods',
    (config?.allowedMethods || defaultSecurityConfig.cors!.allowedMethods!).join(', ')
  )

  response.headers.set(
    'Access-Control-Allow-Headers',
    (config?.allowedHeaders || defaultSecurityConfig.cors!.allowedHeaders!).join(', ')
  )

  if (config?.exposedHeaders) {
    response.headers.set('Access-Control-Expose-Headers', config.exposedHeaders.join(', '))
  }

  response.headers.set(
    'Access-Control-Max-Age',
    (config?.maxAge || defaultSecurityConfig.cors!.maxAge!).toString()
  )

  return response
}

/**
 * Build Content Security Policy header value
 */
export function buildCSPHeader(directives: Record<string, string | string[]>): string {
  return Object.entries(directives)
    .map(([key, value]) => {
      const values = Array.isArray(value) ? value.join(' ') : value
      return `${key} ${values}`
    })
    .join('; ')
}

/**
 * Add Content Security Policy headers
 */
export function addCSPHeaders(
  response: NextResponse,
  config: SecurityConfig['csp'] = defaultSecurityConfig.csp
): NextResponse {
  if (config?.enabled === false) {
    return response
  }

  const directives = config?.directives || defaultSecurityConfig.csp!.directives!
  const cspValue = buildCSPHeader(directives)

  response.headers.set('Content-Security-Policy', cspValue)
  // Also set report-only for monitoring in production
  if (process.env.NODE_ENV === 'production') {
    response.headers.set('Content-Security-Policy-Report-Only', cspValue)
  }

  return response
}

/**
 * Add security headers to response
 */
export function addSecurityHeaders(
  response: NextResponse,
  config: SecurityConfig['headers'] = defaultSecurityConfig.headers
): NextResponse {
  // HTTP Strict Transport Security (HSTS)
  if (config?.hsts !== false && process.env.NODE_ENV === 'production') {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains; preload'
    )
  }

  // X-Content-Type-Options
  if (config?.noSniff !== false) {
    response.headers.set('X-Content-Type-Options', 'nosniff')
  }

  // X-Frame-Options
  if (config?.frameOptions) {
    response.headers.set('X-Frame-Options', config.frameOptions)
  }

  // X-XSS-Protection
  if (config?.xssProtection !== false) {
    response.headers.set('X-XSS-Protection', '1; mode=block')
  }

  // Referrer-Policy
  if (config?.referrerPolicy) {
    response.headers.set('Referrer-Policy', config.referrerPolicy)
  }

  // Permissions-Policy (formerly Feature-Policy)
  if (config?.permissionsPolicy) {
    response.headers.set('Permissions-Policy', config.permissionsPolicy)
  }

  // X-DNS-Prefetch-Control
  response.headers.set('X-DNS-Prefetch-Control', 'on')

  // X-Download-Options (IE8+)
  response.headers.set('X-Download-Options', 'noopen')

  // X-Permitted-Cross-Domain-Policies
  response.headers.set('X-Permitted-Cross-Domain-Policies', 'none')

  return response
}

/**
 * Add all security headers (CORS, CSP, security headers)
 */
export function addAllSecurityHeaders(
  response: NextResponse,
  request: NextRequest,
  config: SecurityConfig = defaultSecurityConfig
): NextResponse {
  let securedResponse = response

  // Add CORS headers
  securedResponse = addCORSHeaders(securedResponse, request, config.cors)

  // Add CSP headers
  securedResponse = addCSPHeaders(securedResponse, config.csp)

  // Add security headers
  securedResponse = addSecurityHeaders(securedResponse, config.headers)

  return securedResponse
}

/**
 * Handle CORS preflight requests
 */
export function handleCORSPreflight(
  request: NextRequest,
  config: SecurityConfig['cors'] = defaultSecurityConfig.cors
): NextResponse | null {
  // Only handle OPTIONS requests
  if (request.method !== 'OPTIONS') {
    return null
  }

  const response = new NextResponse(null, { status: 204 })
  return addCORSHeaders(response, request, config)
}

/**
 * Validate request origin against allowed origins
 */
export function validateOrigin(
  request: NextRequest,
  allowedOrigins: string[]
): boolean {
  const origin = request.headers.get('origin')

  if (!origin) {
    // Allow requests without origin (same-origin or non-browser clients)
    return true
  }

  // Check if origin is in allowed list
  if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
    return true
  }

  return false
}

/**
 * Validate host header to prevent host header injection
 */
export function validateHostHeader(request: NextRequest): boolean {
  const host = request.headers.get('host')

  if (!host) {
    return false
  }

  return isValidHost(host)
}

/**
 * Security middleware wrapper for API routes
 *
 * @example
 * ```typescript
 * export const GET = withSecurity(async (request) => {
 *   return NextResponse.json({ data: 'secure' })
 * })
 * ```
 */
export function withSecurity(
  handler: (request: NextRequest, context?: any) => Promise<NextResponse>,
  config: SecurityConfig = defaultSecurityConfig
) {
  return async (request: NextRequest, context?: any) => {
    // Handle CORS preflight
    const preflightResponse = handleCORSPreflight(request, config.cors)
    if (preflightResponse) {
      return preflightResponse
    }

    // Validate origin
    const allowedOrigins = config.cors?.allowedOrigins || defaultSecurityConfig.cors!.allowedOrigins!
    if (!validateOrigin(request, allowedOrigins)) {
      return NextResponse.json(
        { error: 'Origin not allowed' },
        { status: 403 }
      )
    }

    // Validate host header
    if (!validateHostHeader(request)) {
      console.warn('Invalid host header detected', {
        timestamp: new Date().toISOString(),
        host: request.headers.get('host'),
        ip: request.ip,
        userAgent: request.headers.get('user-agent'),
        type: 'security_warning',
        attack_type: 'host_header_injection'
      })

      return NextResponse.json(
        { error: 'Invalid host header' },
        { status: 400 }
      )
    }

    // Execute handler
    const response = await handler(request, context)

    // Add security headers to response
    return addAllSecurityHeaders(response, request, config)
  }
}

/**
 * Combined security and validation middleware
 *
 * @example
 * ```typescript
 * export const POST = withSecurityAndValidation({
 *   body: createUserSchema,
 *   handler: async (request, { body }) => {
 *     return NextResponse.json({ user: body })
 *   }
 * })
 * ```
 */
export function withSecurityAndValidation<TBody extends any = undefined>(config: {
  body?: any
  query?: any
  params?: any
  security?: SecurityConfig
  handler: (
    request: NextRequest,
    validated: {
      body: TBody
      query: any
      params: any
    },
    context?: any
  ) => Promise<NextResponse>
}) {
  return withSecurity(
    async (request, context) => {
      // Import validation middleware dynamically to avoid circular deps
      const { withValidation } = await import('../validation/middleware')

      // Create validation wrapper
      const validatedHandler = withValidation({
        body: config.body,
        query: config.query,
        params: config.params,
        handler: config.handler
      })

      return validatedHandler(request, context)
    },
    config.security
  )
}

/**
 * Export default configuration for reuse
 */
export { defaultSecurityConfig }
