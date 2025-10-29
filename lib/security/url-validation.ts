/**
 * URL Validation Security Module
 * Prevents open redirect and host header injection vulnerabilities
 */

/**
 * Validates if a redirect URL is safe to use
 * Prevents open redirect attacks by ensuring URLs are within allowed domains
 */
export function isValidRedirectUrl(url: string, baseUrl?: string): boolean {
  try {
    const effectiveBaseUrl = baseUrl || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const parsed = new URL(url, effectiveBaseUrl)
    
    // Allow only relative URLs or URLs from the same origin
    if (url.startsWith('/')) {
      return true // Relative URLs are safe
    }
    
    // Check if the URL is from an allowed origin
    const allowedOrigins = [
      process.env.NEXT_PUBLIC_APP_URL,
      'https://eo-digest.com',
      'https://www.eo-digest.com',
      'http://localhost:3000', // Development
      'http://localhost:3001'  // Development alternate
    ].filter(Boolean)
    
    return allowedOrigins.includes(parsed.origin)
  } catch (error) {
    // Invalid URL format
    return false
  }
}

/**
 * Validates if a host header is from an allowed domain
 * Prevents host header injection attacks
 */
export function isValidHost(host: string): boolean {
  const allowedHosts = [
    'eo-digest.com',
    'www.eo-digest.com',
    'localhost:3000',
    'localhost:3001',
    process.env.VERCEL_URL, // Vercel preview deployments
  ].filter(Boolean)
  
  return allowedHosts.includes(host)
}

/**
 * Sanitizes a redirect URL to ensure it's safe
 * Returns a safe URL or falls back to the default
 */
export function sanitizeRedirectUrl(url: string, fallback = '/'): string {
  if (!url || typeof url !== 'string') {
    return fallback
  }
  
  // Remove any potential XSS attempts (only < and >)
  let cleaned = url.replace(/[<>]/g, '')
  
  // Encode quotes to prevent attribute-based XSS
  cleaned = cleaned.replace(/"/g, '&quot;').replace(/'/g, '&#39;')

  if (isValidRedirectUrl(cleaned)) {
    return cleaned
  }

  return fallback
}

/**
 * Validates and sanitizes the x-forwarded-host header
 * Prevents host header injection in production environments
 */
export function getValidatedHost(forwardedHost: string | null, fallbackHost: string): string {
  if (!forwardedHost) {
    return fallbackHost
  }
  
  if (isValidHost(forwardedHost)) {
    return forwardedHost
  }
  
  // Log potential attack attempt
  console.warn(`Invalid host header detected: ${forwardedHost}`, {
    timestamp: new Date().toISOString(),
    type: 'security_warning',
    attack_type: 'host_header_injection'
  })
  
  return fallbackHost
}

/**
 * Security middleware for URL validation
 */
export class URLSecurityValidator {
  private allowedOrigins: Set<string>
  private allowedHosts: Set<string>
  
  constructor() {
    this.allowedOrigins = new Set([
      process.env.NEXT_PUBLIC_APP_URL,
      'https://eo-digest.com',
      'https://www.eo-digest.com'
    ].filter(Boolean))
    
    this.allowedHosts = new Set([
      'eo-digest.com',
      'www.eo-digest.com',
      'localhost:3000',
      'localhost:3001'
    ])
    
    // Add Vercel preview URLs in development
    if (process.env.NODE_ENV === 'development' && process.env.VERCEL_URL) {
      this.allowedHosts.add(process.env.VERCEL_URL)
    }
  }
  
  validateRedirect(url: string): { isValid: boolean; sanitizedUrl: string } {
    if (!url || typeof url !== 'string') {
      return { isValid: false, sanitizedUrl: '/' }
    }

    // Clean the URL (same logic as sanitizeRedirectUrl)
    let cleaned = url.replace(/[<>]/g, '')
    cleaned = cleaned.replace(/"/g, '&quot;').replace(/'/g, '&#39;')

    // Check if the cleaned URL is valid
    const isValid = isValidRedirectUrl(cleaned)

    return {
      isValid,
      sanitizedUrl: isValid ? cleaned : '/'
    }
  }
  
  validateHost(host: string): { isValid: boolean; validatedHost: string } {
    const isValid = this.allowedHosts.has(host)
    
    if (!isValid) {
      console.warn(`Blocked invalid host: ${host}`, {
        timestamp: new Date().toISOString(),
        type: 'security_block',
        attack_type: 'host_header_injection'
      })
    }
    
    return {
      isValid,
      validatedHost: isValid ? host : 'localhost:3000'
    }
  }
}

// Export singleton instance
export const urlValidator = new URLSecurityValidator()
