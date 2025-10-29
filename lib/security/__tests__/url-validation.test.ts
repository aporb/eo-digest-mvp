import { isValidRedirectUrl, sanitizeRedirectUrl, isValidHost, getValidatedHost, URLSecurityValidator } from '../url-validation'

describe('URL Validation Security Module', () => {
  // Mock process.env for consistent testing
  const originalEnv = process.env

  beforeEach(() => {
    jest.resetModules()
    process.env = { ...originalEnv,
      NEXT_PUBLIC_APP_URL: 'https://test.eo-digest.com',
      VERCEL_URL: 'test-vercel.app'
    }
  })

  afterEach(() => {
    process.env = originalEnv
  })

  describe('isValidRedirectUrl', () => {
    test('should return true for relative URLs', () => {
      expect(isValidRedirectUrl('/dashboard')).toBe(true)
      expect(isValidRedirectUrl('/auth/callback?code=123')).toBe(true)
    })

    test('should return true for URLs from allowed origins', () => {
      expect(isValidRedirectUrl('https://test.eo-digest.com/dashboard')).toBe(true)
      expect(isValidRedirectUrl('https://www.eo-digest.com/home')).toBe(true)
      expect(isValidRedirectUrl('http://localhost:3000/dev')).toBe(true)
      expect(isValidRedirectUrl('http://localhost:3001/dev')).toBe(true)
    })

    test('should return false for URLs from disallowed origins', () => {
      expect(isValidRedirectUrl('https://malicious.com/attack')).toBe(false)
      expect(isValidRedirectUrl('http://another-site.com')).toBe(false)
    })

    test('should return false for URLs with invalid protocols', () => {
      expect(isValidRedirectUrl('ftp://ftp.site.com')).toBe(false)
      expect(isValidRedirectUrl('javascript:alert(1)')).toBe(false)
    })

    test('should return false for malformed URLs', () => {
      // Test the catch block for invalid URL parsing
      expect(isValidRedirectUrl('http://[invalid')).toBe(false)
      expect(isValidRedirectUrl('http://:invalid:url')).toBe(false)
    })

    test('should handle URLs with different base URLs', () => {
      // baseUrl parameter is used for parsing relative URLs, not for allowing arbitrary origins
      // The allowed origins are still checked against the hardcoded list
      expect(isValidRedirectUrl('/path', 'https://test.eo-digest.com')).toBe(true)
      expect(isValidRedirectUrl('https://eo-digest.com/path', 'https://test.eo-digest.com')).toBe(true)
      // Even with a different baseUrl, external origins must still be in the allowed list
      expect(isValidRedirectUrl('https://malicious.com', 'https://another.com')).toBe(false)
    })
  })

  describe('isValidHost', () => {
    test('should return true for allowed hosts', () => {
      expect(isValidHost('eo-digest.com')).toBe(true)
      expect(isValidHost('www.eo-digest.com')).toBe(true)
      expect(isValidHost('localhost:3000')).toBe(true)
      expect(isValidHost('localhost:3001')).toBe(true)
      expect(isValidHost('test-vercel.app')).toBe(true)
    })

    test('should return false for disallowed hosts', () => {
      expect(isValidHost('malicious.com')).toBe(false)
      expect(isValidHost('another-site.com')).toBe(false)
    })
  })

  describe('sanitizeRedirectUrl', () => {
    test('should return the URL if valid', () => {
      expect(sanitizeRedirectUrl('/dashboard')).toBe('/dashboard')
      expect(sanitizeRedirectUrl('https://test.eo-digest.com/home')).toBe('https://test.eo-digest.com/home')
    })

    test('should return fallback for invalid URLs', () => {
      expect(sanitizeRedirectUrl('https://malicious.com/attack')).toBe('/')
      expect(sanitizeRedirectUrl('javascript:alert(1)')).toBe('/')
    })

    test('should remove potential XSS attempts', () => {
      // The code removes < and > characters individually (not entire tags)
      expect(sanitizeRedirectUrl('/path?param=<script>alert(1)</script>')).toBe('/path?param=scriptalert(1)/script')
      expect(sanitizeRedirectUrl('/path?param="onload=alert(1)"')).toBe('/path?param=&quot;onload=alert(1)&quot;')
    })

    test('should return custom fallback if provided', () => {
      // 'invalid' is actually a valid relative URL, so use a clearly invalid one
      expect(sanitizeRedirectUrl('https://malicious.com/attack', '/error')).toBe('/error')
      expect(sanitizeRedirectUrl('javascript:alert(1)', '/custom')).toBe('/custom')
    })

    test('should handle null or undefined input', () => {
      expect(sanitizeRedirectUrl(null as any)).toBe('/')
      expect(sanitizeRedirectUrl(undefined as any)).toBe('/')
    })
  })

  describe('getValidatedHost', () => {
    test('should return the forwarded host if valid', () => {
      expect(getValidatedHost('eo-digest.com', 'fallback.com')).toBe('eo-digest.com')
      expect(getValidatedHost('test-vercel.app', 'fallback.com')).toBe('test-vercel.app')
    })

    test('should return the fallback host if forwarded host is invalid', () => {
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
      expect(getValidatedHost('malicious.com', 'fallback.com')).toBe('fallback.com')
      expect(consoleWarnSpy).toHaveBeenCalled()
      consoleWarnSpy.mockRestore()
    })

    test('should return the fallback host if forwarded host is null or undefined', () => {
      expect(getValidatedHost(null, 'fallback.com')).toBe('fallback.com')
      expect(getValidatedHost(undefined, 'fallback.com')).toBe('fallback.com')
    })
  })

  describe('URLSecurityValidator', () => {
    let validator: URLSecurityValidator

    beforeEach(() => {
      validator = new URLSecurityValidator()
    })

    test('validateRedirect should return valid and sanitized URL', () => {
      const result = validator.validateRedirect('/dashboard')
      expect(result.isValid).toBe(true)
      expect(result.sanitizedUrl).toBe('/dashboard')
    })

    test('validateRedirect should return invalid and fallback URL for malicious input', () => {
      const result = validator.validateRedirect('javascript:alert(1)')
      expect(result.isValid).toBe(false)
      expect(result.sanitizedUrl).toBe('/')
    })

    test('validateRedirect should handle null or invalid input', () => {
      const result1 = validator.validateRedirect(null as any)
      expect(result1.isValid).toBe(false)
      expect(result1.sanitizedUrl).toBe('/')

      const result2 = validator.validateRedirect(undefined as any)
      expect(result2.isValid).toBe(false)
      expect(result2.sanitizedUrl).toBe('/')
    })

    test('validateHost should return valid and validated host', () => {
      const result = validator.validateHost('eo-digest.com')
      expect(result.isValid).toBe(true)
      expect(result.validatedHost).toBe('eo-digest.com')
    })

    test('validateHost should return invalid and fallback host for malicious input', () => {
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
      const result = validator.validateHost('malicious.com')
      expect(result.isValid).toBe(false)
      expect(result.validatedHost).toBe('localhost:3000')
      expect(consoleWarnSpy).toHaveBeenCalled()
      consoleWarnSpy.mockRestore()
    })

    test('should add VERCEL_URL to allowed hosts in development mode', () => {
      // Save original env
      const originalNodeEnv = process.env.NODE_ENV

      // Set development mode
      process.env.NODE_ENV = 'development'
      process.env.VERCEL_URL = 'preview-deploy.vercel.app'

      // Create new validator in development mode
      const devValidator = new URLSecurityValidator()

      // VERCEL_URL should be allowed in development
      const result = devValidator.validateHost('preview-deploy.vercel.app')
      expect(result.isValid).toBe(true)
      expect(result.validatedHost).toBe('preview-deploy.vercel.app')

      // Restore env
      process.env.NODE_ENV = originalNodeEnv
    })
  })
})