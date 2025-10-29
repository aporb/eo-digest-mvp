/**
 * Authentication Integration Tests
 * Comprehensive tests for the authentication middleware
 * Target: 90%+ code coverage for authentication flows
 */

import { NextRequest } from 'next/server'
import { sign } from 'jsonwebtoken'
import {
  AuthenticationManager,
  authenticateMiddleware,
  requirePermission,
  requireAnyPermission,
  requireAllPermissions,
  PERMISSIONS,
  TIER_CONFIG,
  createUnauthorizedResponse,
  createForbiddenResponse,
  addSecurityHeaders,
  addCORSHeaders,
  type UserContext,
  type APIKey
} from '../auth'
import { prismaMock, resetPrismaMock } from '@/lib/testing/mocks/prisma.mock'

// Helper to create mock NextRequest
function createMockRequest(overrides?: Partial<{
  authHeader: string
  ip: string
  url: string
  headers: Record<string, string>
}>): NextRequest {
  const headers = new Headers(overrides?.headers || {})

  if (overrides?.authHeader) {
    headers.set('authorization', overrides.authHeader)
  }

  return {
    ip: overrides?.ip || '127.0.0.1',
    url: overrides?.url || 'http://localhost:3000/api/test',
    headers,
  } as NextRequest
}

// Mock user data
const mockUser = {
  id: 'user-123',
  email: 'test@example.com',
  name: 'Test User',
  tier: 'pro',
  isActive: true,
  subscription: {
    id: 'sub-123',
    plan: 'pro',
    status: 'active',
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days from now
  }
}

// Mock API key data
const mockAPIKeyData = {
  id: 'key-123',
  userId: 'user-123',
  name: 'Test API Key',
  keyHash: 'mocked-hash',
  keyPreview: 'eo_d...test',
  tier: 'pro',
  permissions: ['read', 'write', 'analyze'],
  lastUsed: new Date(),
  expiresAt: null,
  isActive: true,
  createdAt: new Date(),
  user: mockUser
}

describe('Authentication Integration Tests', () => {
  let authManager: AuthenticationManager
  const jwtSecret = process.env.JWT_SECRET || 'fallback-secret-key'

  beforeEach(() => {
    authManager = AuthenticationManager.getInstance()
    resetPrismaMock()
    jest.clearAllMocks()
  })

  describe('JWT Authentication', () => {
    it('should successfully authenticate with valid JWT token', async () => {
      const user: UserContext = {
        id: mockUser.id,
        email: mockUser.email,
        tier: mockUser.tier,
        permissions: TIER_CONFIG.pro.permissions
      }

      const token = sign(
        {
          userId: user.id,
          email: user.email,
          tier: user.tier,
          permissions: user.permissions,
          type: 'user',
          iat: Math.floor(Date.now() / 1000)
        },
        jwtSecret,
        { expiresIn: '7d' }
      )

      // Mock Prisma user lookup
      prismaMock.user.findUnique.mockResolvedValue(mockUser as any)

      const request = createMockRequest({
        authHeader: `Bearer ${token}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(true)
      expect(result.user).toBeDefined()
      expect(result.user?.id).toBe(mockUser.id)
      expect(result.user?.email).toBe(mockUser.email)
      expect(result.user?.tier).toBe(mockUser.tier)
    })

    it('should reject expired JWT token', async () => {
      const token = sign(
        {
          userId: 'user-123',
          email: 'test@example.com',
          tier: 'pro',
          permissions: [],
          type: 'user'
        },
        jwtSecret,
        { expiresIn: '-1h' } // Expired 1 hour ago
      )

      const request = createMockRequest({
        authHeader: `Bearer ${token}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('Token expired')
      expect(result.statusCode).toBe(401)
    })

    it('should reject invalid JWT token', async () => {
      const request = createMockRequest({
        authHeader: 'Bearer invalid.token.here'
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('Invalid token')
      expect(result.statusCode).toBe(401)
    })

    it('should reject JWT for non-existent user', async () => {
      const token = sign(
        {
          userId: 'non-existent-user',
          email: 'ghost@example.com',
          tier: 'pro',
          permissions: [],
          type: 'user'
        },
        jwtSecret,
        { expiresIn: '7d' }
      )

      prismaMock.user.findUnique.mockResolvedValue(null)

      const request = createMockRequest({
        authHeader: `Bearer ${token}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('User not found')
      expect(result.statusCode).toBe(401)
    })

    it('should reject JWT for deactivated user', async () => {
      const token = sign(
        {
          userId: 'user-123',
          email: 'test@example.com',
          tier: 'pro',
          permissions: [],
          type: 'user'
        },
        jwtSecret,
        { expiresIn: '7d' }
      )

      prismaMock.user.findUnique.mockResolvedValue({
        ...mockUser,
        isActive: false
      } as any)

      const request = createMockRequest({
        authHeader: `Bearer ${token}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('User account is deactivated')
      expect(result.statusCode).toBe(403)
    })

    it('should generate valid JWT token', () => {
      const user: UserContext = {
        id: 'user-123',
        email: 'test@example.com',
        tier: 'pro',
        permissions: TIER_CONFIG.pro.permissions
      }

      const token = authManager.generateJWT(user)

      expect(token).toBeDefined()
      expect(typeof token).toBe('string')
      expect(token.split('.')).toHaveLength(3) // JWT has 3 parts
    })
  })

  describe('API Key Authentication', () => {
    it('should successfully authenticate with valid API key', async () => {
      const apiKey = 'eo_digest_' + 'a'.repeat(64)

      prismaMock.apiKey.findFirst.mockResolvedValue(mockAPIKeyData as any)
      prismaMock.apiKey.update.mockResolvedValue(mockAPIKeyData as any)

      const request = createMockRequest({
        authHeader: `Bearer ${apiKey}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(true)
      expect(result.user).toBeDefined()
      expect(result.user?.id).toBe(mockUser.id)
      expect(result.user?.apiKey).toBeDefined()
      expect(result.user?.apiKey?.id).toBe('key-123')
    })

    it('should reject invalid API key', async () => {
      const apiKey = 'eo_digest_invalid_key'

      prismaMock.apiKey.findFirst.mockResolvedValue(null)

      const request = createMockRequest({
        authHeader: `Bearer ${apiKey}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('Invalid API key')
      expect(result.statusCode).toBe(401)
    })

    it('should reject expired API key', async () => {
      const apiKey = 'eo_digest_' + 'a'.repeat(64)

      // Prisma query filters out expired keys at the database level,
      // so the mock returns null (no key found)
      prismaMock.apiKey.findFirst.mockResolvedValue(null)

      const request = createMockRequest({
        authHeader: `Bearer ${apiKey}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('Invalid API key')
    })

    it('should reject API key for deactivated user', async () => {
      const apiKey = 'eo_digest_' + 'a'.repeat(64)

      prismaMock.apiKey.findFirst.mockResolvedValue({
        ...mockAPIKeyData,
        user: { ...mockUser, isActive: false }
      } as any)

      const request = createMockRequest({
        authHeader: `Bearer ${apiKey}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('User account is deactivated')
      expect(result.statusCode).toBe(403)
    })

    it('should update lastUsed timestamp on successful API key auth', async () => {
      const apiKey = 'eo_digest_' + 'a'.repeat(64)

      prismaMock.apiKey.findFirst.mockResolvedValue(mockAPIKeyData as any)
      prismaMock.apiKey.update.mockResolvedValue(mockAPIKeyData as any)

      const request = createMockRequest({
        authHeader: `Bearer ${apiKey}`
      })

      await authenticateMiddleware(request)

      expect(prismaMock.apiKey.update).toHaveBeenCalledWith({
        where: { id: 'key-123' },
        data: { lastUsed: expect.any(Date) }
      })
    })
  })

  describe('Authentication Errors', () => {
    it('should reject request without authorization header', async () => {
      const request = createMockRequest()

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('No authorization header')
      expect(result.statusCode).toBe(401)
    })

    it('should reject request with invalid authorization format', async () => {
      const request = createMockRequest({
        authHeader: 'InvalidFormat token123'
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('Invalid authorization format')
      expect(result.statusCode).toBe(401)
    })

    it('should handle API key authentication errors gracefully', async () => {
      const apiKey = 'eo_digest_' + 'a'.repeat(64)

      prismaMock.apiKey.findFirst.mockRejectedValue(new Error('Database error'))

      const request = createMockRequest({
        authHeader: `Bearer ${apiKey}`
      })

      const result = await authenticateMiddleware(request)

      expect(result.success).toBe(false)
      expect(result.error).toBe('Authentication failed')
      expect(result.statusCode).toBe(500)
    })
  })

  describe('Permission Checking', () => {
    const user: UserContext = {
      id: 'user-123',
      email: 'test@example.com',
      tier: 'pro',
      permissions: [PERMISSIONS.READ, PERMISSIONS.WRITE, PERMISSIONS.ANALYZE]
    }

    it('should validate user has specific permission', () => {
      expect(authManager.hasPermission(user, PERMISSIONS.READ)).toBe(true)
      expect(authManager.hasPermission(user, PERMISSIONS.WRITE)).toBe(true)
      expect(authManager.hasPermission(user, PERMISSIONS.ANALYZE)).toBe(true)
      expect(authManager.hasPermission(user, PERMISSIONS.DELETE)).toBe(false)
    })

    it('should grant all permissions to admin users', () => {
      const adminUser: UserContext = {
        ...user,
        permissions: [PERMISSIONS.ADMIN]
      }

      expect(authManager.hasPermission(adminUser, PERMISSIONS.DELETE)).toBe(true)
      expect(authManager.hasPermission(adminUser, PERMISSIONS.BULK_ANALYZE)).toBe(true)
      expect(authManager.hasPermission(adminUser, PERMISSIONS.QUALITY_REVIEW)).toBe(true)
    })

    it('should validate user has any of the permissions', () => {
      expect(authManager.hasAnyPermission(user, [PERMISSIONS.READ, PERMISSIONS.DELETE])).toBe(true)
      expect(authManager.hasAnyPermission(user, [PERMISSIONS.DELETE, PERMISSIONS.ADMIN])).toBe(false)
    })

    it('should validate user has all permissions', () => {
      expect(authManager.hasAllPermissions(user, [PERMISSIONS.READ, PERMISSIONS.WRITE])).toBe(true)
      expect(authManager.hasAllPermissions(user, [PERMISSIONS.READ, PERMISSIONS.DELETE])).toBe(false)
    })

    it('should work with permission middleware functions', () => {
      const requireRead = requirePermission(PERMISSIONS.READ)
      const requireDelete = requirePermission(PERMISSIONS.DELETE)

      expect(requireRead(user)).toBe(true)
      expect(requireDelete(user)).toBe(false)
    })

    it('should work with requireAnyPermission middleware', () => {
      const requireReadOrWrite = requireAnyPermission([PERMISSIONS.READ, PERMISSIONS.WRITE])
      const requireDeleteOrAdmin = requireAnyPermission([PERMISSIONS.DELETE, PERMISSIONS.ADMIN])

      expect(requireReadOrWrite(user)).toBe(true)
      expect(requireDeleteOrAdmin(user)).toBe(false)
    })

    it('should work with requireAllPermissions middleware', () => {
      const requireReadAndWrite = requireAllPermissions([PERMISSIONS.READ, PERMISSIONS.WRITE])
      const requireReadAndDelete = requireAllPermissions([PERMISSIONS.READ, PERMISSIONS.DELETE])

      expect(requireReadAndWrite(user)).toBe(true)
      expect(requireReadAndDelete(user)).toBe(false)
    })
  })

  describe('API Key Lifecycle', () => {
    it('should create new API key successfully', async () => {
      prismaMock.user.findUnique.mockResolvedValue(mockUser as any)
      prismaMock.apiKey.count.mockResolvedValue(2) // User has 2 keys
      prismaMock.apiKey.create.mockResolvedValue(mockAPIKeyData as any)

      const result = await authManager.createAPIKey({
        userId: 'user-123',
        name: 'Test API Key'
      })

      expect(result.apiKey).toBeDefined()
      expect(result.rawKey).toBeDefined()
      expect(result.rawKey).toContain('eo_digest_')
      expect(result.apiKey.name).toBe('Test API Key')
    })

    it('should enforce API key limit based on tier', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        ...mockUser,
        tier: 'free'
      } as any)
      prismaMock.apiKey.count.mockResolvedValue(1) // User already has 1 key (limit for free tier)

      await expect(
        authManager.createAPIKey({
          userId: 'user-123',
          name: 'Another Key'
        })
      ).rejects.toThrow('Maximum API keys reached for free tier')
    })

    it('should create API key with custom expiration', async () => {
      const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) // 90 days

      prismaMock.user.findUnique.mockResolvedValue(mockUser as any)
      prismaMock.apiKey.count.mockResolvedValue(0)
      prismaMock.apiKey.create.mockResolvedValue({
        ...mockAPIKeyData,
        expiresAt
      } as any)

      const result = await authManager.createAPIKey({
        userId: 'user-123',
        name: 'Temporary Key',
        expiresAt
      })

      expect(result.apiKey.expiresAt).toEqual(expiresAt)
    })

    it('should rotate API key successfully', async () => {
      prismaMock.apiKey.findFirst.mockResolvedValue(mockAPIKeyData as any)
      prismaMock.apiKey.update.mockResolvedValue({
        ...mockAPIKeyData,
        keyHash: 'new-hash',
        keyPreview: 'eo_d...new',
        lastUsed: null
      } as any)

      const result = await authManager.rotateAPIKey('key-123', 'user-123')

      expect(result.apiKey).toBeDefined()
      expect(result.rawKey).toBeDefined()
      expect(result.rawKey).toContain('eo_digest_')
      expect(result.apiKey.lastUsed).toBeNull()
    })

    it('should fail to rotate non-existent API key', async () => {
      prismaMock.apiKey.findFirst.mockResolvedValue(null)

      await expect(
        authManager.rotateAPIKey('non-existent', 'user-123')
      ).rejects.toThrow('API key not found')
    })

    it('should revoke API key successfully', async () => {
      prismaMock.apiKey.updateMany.mockResolvedValue({ count: 1 } as any)

      const result = await authManager.revokeAPIKey('key-123', 'user-123')

      expect(result).toBe(true)
      expect(prismaMock.apiKey.updateMany).toHaveBeenCalledWith({
        where: { id: 'key-123', userId: 'user-123' },
        data: { isActive: false }
      })
    })

    it('should return false when revoking non-existent key', async () => {
      prismaMock.apiKey.updateMany.mockResolvedValue({ count: 0 } as any)

      const result = await authManager.revokeAPIKey('non-existent', 'user-123')

      expect(result).toBe(false)
    })

    it('should retrieve user API keys', async () => {
      const mockKeys = [
        mockAPIKeyData,
        { ...mockAPIKeyData, id: 'key-456', name: 'Another Key' }
      ]

      prismaMock.apiKey.findMany.mockResolvedValue(mockKeys as any)

      const keys = await authManager.getUserAPIKeys('user-123')

      expect(keys).toHaveLength(2)
      expect(keys[0].id).toBe('key-123')
      expect(keys[1].id).toBe('key-456')
    })
  })

  describe('Security Helpers', () => {
    it('should create unauthorized response', () => {
      const response = createUnauthorizedResponse('Custom message')

      expect(response.status).toBe(401)
    })

    it('should create forbidden response', () => {
      const response = createForbiddenResponse('Custom message')

      expect(response.status).toBe(403)
    })

    it('should add security headers to response', () => {
      const mockResponse = {
        headers: new Headers()
      } as any

      const result = addSecurityHeaders(mockResponse)

      expect(result.headers.get('X-Content-Type-Options')).toBe('nosniff')
      expect(result.headers.get('X-Frame-Options')).toBe('DENY')
      expect(result.headers.get('X-XSS-Protection')).toBe('1; mode=block')
      expect(result.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
      expect(result.headers.get('Permissions-Policy')).toBeDefined()
    })

    it('should add CORS headers to response', () => {
      const mockResponse = {
        headers: new Headers()
      } as any

      const result = addCORSHeaders(mockResponse, 'https://example.com')

      expect(result.headers.get('Access-Control-Allow-Origin')).toBe('https://example.com')
      expect(result.headers.get('Access-Control-Allow-Methods')).toBeDefined()
      expect(result.headers.get('Access-Control-Allow-Headers')).toBeDefined()
    })

    it('should use wildcard for CORS when no origin specified', () => {
      const mockResponse = {
        headers: new Headers()
      } as any

      const result = addCORSHeaders(mockResponse)

      expect(result.headers.get('Access-Control-Allow-Origin')).toBe('*')
    })
  })

  describe('Tier Configurations', () => {
    it('should have correct permissions for each tier', () => {
      expect(TIER_CONFIG.free.permissions).toContain(PERMISSIONS.READ)
      expect(TIER_CONFIG.free.permissions).not.toContain(PERMISSIONS.WRITE)

      expect(TIER_CONFIG.basic.permissions).toContain(PERMISSIONS.WRITE)
      expect(TIER_CONFIG.basic.permissions).not.toContain(PERMISSIONS.DELETE)

      expect(TIER_CONFIG.pro.permissions).toContain(PERMISSIONS.BULK_ANALYZE)
      expect(TIER_CONFIG.pro.permissions).not.toContain(PERMISSIONS.DELETE)

      expect(TIER_CONFIG.enterprise.permissions).toContain(PERMISSIONS.DELETE)
      expect(TIER_CONFIG.enterprise.permissions).toContain(PERMISSIONS.UNLIMITED_COST)
    })

    it('should enforce tier-based API key limits', () => {
      expect(TIER_CONFIG.free.maxAPIKeys).toBe(1)
      expect(TIER_CONFIG.basic.maxAPIKeys).toBe(3)
      expect(TIER_CONFIG.pro.maxAPIKeys).toBe(10)
      expect(TIER_CONFIG.enterprise.maxAPIKeys).toBe(50)
    })

    it('should have tier-based cost limits', () => {
      expect(TIER_CONFIG.free.costLimit).toBe(10)
      expect(TIER_CONFIG.basic.costLimit).toBe(100)
      expect(TIER_CONFIG.pro.costLimit).toBe(1000)
      expect(TIER_CONFIG.enterprise.costLimit).toBe(10000)
    })
  })
})
