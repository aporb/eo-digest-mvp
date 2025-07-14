import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { verify, sign } from 'jsonwebtoken'
import { randomBytes, createHash } from 'crypto'
import { z } from 'zod'

const prisma = new PrismaClient()

// API Key interface
export interface APIKey {
  id: string
  userId: string
  name: string
  keyHash: string
  keyPreview: string
  tier: string
  permissions: string[]
  lastUsed?: Date
  expiresAt?: Date
  isActive: boolean
  createdAt: Date
  usage: {
    requests: number
    cost: number
    lastRequest?: Date
  }
}

// User context interface
export interface UserContext {
  id: string
  email: string
  name?: string
  tier: string
  permissions: string[]
  apiKey?: APIKey
  subscription?: {
    id: string
    plan: string
    status: string
    expiresAt: Date
  }
}

// Authentication result
export interface AuthResult {
  success: boolean
  user?: UserContext
  error?: string
  statusCode?: number
}

// JWT payload interface
interface JWTPayload {
  userId: string
  email: string
  tier: string
  permissions: string[]
  type: 'user' | 'api_key'
  keyId?: string
  exp?: number
  iat?: number
}

// Permission levels
export const PERMISSIONS = {
  // Basic permissions
  READ: 'read',
  WRITE: 'write',
  DELETE: 'delete',
  
  // API specific permissions
  ANALYZE: 'analyze',
  BULK_ANALYZE: 'bulk_analyze',
  QUALITY_REVIEW: 'quality_review',
  ADMIN: 'admin',
  
  // Cost-based permissions
  LOW_COST: 'low_cost',
  MEDIUM_COST: 'medium_cost',
  HIGH_COST: 'high_cost',
  UNLIMITED_COST: 'unlimited_cost'
} as const

// Tier configurations
export const TIER_CONFIG = {
  free: {
    name: 'Free',
    permissions: [PERMISSIONS.READ, PERMISSIONS.ANALYZE, PERMISSIONS.LOW_COST],
    maxAPIKeys: 1,
    costLimit: 10
  },
  basic: {
    name: 'Basic',
    permissions: [PERMISSIONS.READ, PERMISSIONS.WRITE, PERMISSIONS.ANALYZE, PERMISSIONS.QUALITY_REVIEW, PERMISSIONS.MEDIUM_COST],
    maxAPIKeys: 3,
    costLimit: 100
  },
  pro: {
    name: 'Pro',
    permissions: [PERMISSIONS.READ, PERMISSIONS.WRITE, PERMISSIONS.ANALYZE, PERMISSIONS.BULK_ANALYZE, PERMISSIONS.QUALITY_REVIEW, PERMISSIONS.HIGH_COST],
    maxAPIKeys: 10,
    costLimit: 1000
  },
  enterprise: {
    name: 'Enterprise',
    permissions: [PERMISSIONS.READ, PERMISSIONS.WRITE, PERMISSIONS.DELETE, PERMISSIONS.ANALYZE, PERMISSIONS.BULK_ANALYZE, PERMISSIONS.QUALITY_REVIEW, PERMISSIONS.UNLIMITED_COST],
    maxAPIKeys: 50,
    costLimit: 10000
  }
} as const

// Authentication class
export class AuthenticationManager {
  private static instance: AuthenticationManager
  private readonly jwtSecret: string
  private readonly jwtExpiry = '7d'

  constructor() {
    this.jwtSecret = process.env.JWT_SECRET || 'fallback-secret-key'
  }

  public static getInstance(): AuthenticationManager {
    if (!AuthenticationManager.instance) {
      AuthenticationManager.instance = new AuthenticationManager()
    }
    return AuthenticationManager.instance
  }

  /**
   * Authenticate request using JWT or API key
   */
  async authenticateRequest(request: NextRequest): Promise<AuthResult> {
    const authHeader = request.headers.get('authorization')
    
    if (!authHeader) {
      return { success: false, error: 'No authorization header', statusCode: 401 }
    }

    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7)
      
      // Check if it's a JWT token
      if (token.includes('.')) {
        return await this.authenticateJWT(token)
      }
      
      // Otherwise, treat as API key
      return await this.authenticateAPIKey(token)
    }

    return { success: false, error: 'Invalid authorization format', statusCode: 401 }
  }

  /**
   * Authenticate using JWT token
   */
  private async authenticateJWT(token: string): Promise<AuthResult> {
    try {
      const payload = verify(token, this.jwtSecret) as JWTPayload
      
      // Get user from database
      const user = await this.getUserById(payload.userId)
      if (!user) {
        return { success: false, error: 'User not found', statusCode: 401 }
      }

      // Check if user is active
      if (!user.isActive) {
        return { success: false, error: 'User account is deactivated', statusCode: 403 }
      }

      return {
        success: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          tier: user.tier,
          permissions: TIER_CONFIG[user.tier as keyof typeof TIER_CONFIG]?.permissions || [],
          subscription: user.subscription
        }
      }
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === 'TokenExpiredError') {
          return { success: false, error: 'Token expired', statusCode: 401 }
        }
        if (error.name === 'JsonWebTokenError') {
          return { success: false, error: 'Invalid token', statusCode: 401 }
        }
      }
      
      return { success: false, error: 'Authentication failed', statusCode: 401 }
    }
  }

  /**
   * Authenticate using API key
   */
  private async authenticateAPIKey(key: string): Promise<AuthResult> {
    try {
      const keyHash = this.hashAPIKey(key)
      
      // Find API key in database
      const apiKey = await prisma.apiKey.findFirst({
        where: {
          keyHash,
          isActive: true,
          OR: [
            { expiresAt: null },
            { expiresAt: { gt: new Date() } }
          ]
        },
        include: {
          user: {
            include: {
              subscription: true
            }
          }
        }
      })

      if (!apiKey) {
        return { success: false, error: 'Invalid API key', statusCode: 401 }
      }

      // Check if user is active
      if (!apiKey.user.isActive) {
        return { success: false, error: 'User account is deactivated', statusCode: 403 }
      }

      // Update last used timestamp
      await prisma.apiKey.update({
        where: { id: apiKey.id },
        data: { lastUsed: new Date() }
      })

      return {
        success: true,
        user: {
          id: apiKey.user.id,
          email: apiKey.user.email,
          name: apiKey.user.name,
          tier: apiKey.tier,
          permissions: apiKey.permissions,
          apiKey: {
            id: apiKey.id,
            userId: apiKey.userId,
            name: apiKey.name,
            keyHash: apiKey.keyHash,
            keyPreview: apiKey.keyPreview,
            tier: apiKey.tier,
            permissions: apiKey.permissions,
            lastUsed: apiKey.lastUsed,
            expiresAt: apiKey.expiresAt,
            isActive: apiKey.isActive,
            createdAt: apiKey.createdAt,
            usage: {
              requests: 0, // Will be populated from usage tracking
              cost: 0,
              lastRequest: apiKey.lastUsed
            }
          },
          subscription: apiKey.user.subscription
        }
      }
    } catch (error) {
      console.error('API key authentication error:', error)
      return { success: false, error: 'Authentication failed', statusCode: 500 }
    }
  }

  /**
   * Generate JWT token for user
   */
  generateJWT(user: UserContext): string {
    const payload: JWTPayload = {
      userId: user.id,
      email: user.email,
      tier: user.tier,
      permissions: user.permissions,
      type: 'user',
      iat: Math.floor(Date.now() / 1000)
    }

    return sign(payload, this.jwtSecret, { expiresIn: this.jwtExpiry })
  }

  /**
   * Create new API key
   */
  async createAPIKey(params: {
    userId: string
    name: string
    tier?: string
    permissions?: string[]
    expiresAt?: Date
  }): Promise<{ apiKey: APIKey; rawKey: string }> {
    const { userId, name, tier, permissions, expiresAt } = params

    // Get user to determine tier and permissions
    const user = await this.getUserById(userId)
    if (!user) {
      throw new Error('User not found')
    }

    // Check if user can create more API keys
    const existingKeys = await prisma.apiKey.count({
      where: { userId, isActive: true }
    })

    const tierConfig = TIER_CONFIG[user.tier as keyof typeof TIER_CONFIG]
    if (existingKeys >= tierConfig.maxAPIKeys) {
      throw new Error(`Maximum API keys reached for ${user.tier} tier`)
    }

    // Generate API key
    const rawKey = this.generateAPIKey()
    const keyHash = this.hashAPIKey(rawKey)
    const keyPreview = `${rawKey.slice(0, 4)}...${rawKey.slice(-4)}`

    // Create in database
    const apiKey = await prisma.apiKey.create({
      data: {
        userId,
        name,
        keyHash,
        keyPreview,
        tier: tier || user.tier,
        permissions: permissions || tierConfig.permissions,
        expiresAt,
        isActive: true
      }
    })

    return {
      apiKey: {
        id: apiKey.id,
        userId: apiKey.userId,
        name: apiKey.name,
        keyHash: apiKey.keyHash,
        keyPreview: apiKey.keyPreview,
        tier: apiKey.tier,
        permissions: apiKey.permissions,
        lastUsed: apiKey.lastUsed,
        expiresAt: apiKey.expiresAt,
        isActive: apiKey.isActive,
        createdAt: apiKey.createdAt,
        usage: {
          requests: 0,
          cost: 0
        }
      },
      rawKey
    }
  }

  /**
   * Revoke API key
   */
  async revokeAPIKey(keyId: string, userId: string): Promise<boolean> {
    try {
      const result = await prisma.apiKey.updateMany({
        where: { id: keyId, userId },
        data: { isActive: false }
      })

      return result.count > 0
    } catch (error) {
      console.error('Error revoking API key:', error)
      return false
    }
  }

  /**
   * Get user's API keys
   */
  async getUserAPIKeys(userId: string): Promise<APIKey[]> {
    try {
      const keys = await prisma.apiKey.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' }
      })

      return keys.map(key => ({
        id: key.id,
        userId: key.userId,
        name: key.name,
        keyHash: key.keyHash,
        keyPreview: key.keyPreview,
        tier: key.tier,
        permissions: key.permissions,
        lastUsed: key.lastUsed,
        expiresAt: key.expiresAt,
        isActive: key.isActive,
        createdAt: key.createdAt,
        usage: {
          requests: 0, // TODO: Get from usage tracking
          cost: 0
        }
      }))
    } catch (error) {
      console.error('Error fetching API keys:', error)
      return []
    }
  }

  /**
   * Check if user has permission
   */
  hasPermission(user: UserContext, permission: string): boolean {
    return user.permissions.includes(permission) || user.permissions.includes(PERMISSIONS.ADMIN)
  }

  /**
   * Check if user has any of the permissions
   */
  hasAnyPermission(user: UserContext, permissions: string[]): boolean {
    return permissions.some(permission => this.hasPermission(user, permission))
  }

  /**
   * Check if user has all permissions
   */
  hasAllPermissions(user: UserContext, permissions: string[]): boolean {
    return permissions.every(permission => this.hasPermission(user, permission))
  }

  /**
   * Rotate API key
   */
  async rotateAPIKey(keyId: string, userId: string): Promise<{ apiKey: APIKey; rawKey: string }> {
    const existingKey = await prisma.apiKey.findFirst({
      where: { id: keyId, userId, isActive: true }
    })

    if (!existingKey) {
      throw new Error('API key not found')
    }

    // Generate new key
    const rawKey = this.generateAPIKey()
    const keyHash = this.hashAPIKey(rawKey)
    const keyPreview = `${rawKey.slice(0, 4)}...${rawKey.slice(-4)}`

    // Update in database
    const apiKey = await prisma.apiKey.update({
      where: { id: keyId },
      data: {
        keyHash,
        keyPreview,
        lastUsed: null // Reset last used
      }
    })

    return {
      apiKey: {
        id: apiKey.id,
        userId: apiKey.userId,
        name: apiKey.name,
        keyHash: apiKey.keyHash,
        keyPreview: apiKey.keyPreview,
        tier: apiKey.tier,
        permissions: apiKey.permissions,
        lastUsed: apiKey.lastUsed,
        expiresAt: apiKey.expiresAt,
        isActive: apiKey.isActive,
        createdAt: apiKey.createdAt,
        usage: {
          requests: 0,
          cost: 0
        }
      },
      rawKey
    }
  }

  /**
   * Helper methods
   */
  private generateAPIKey(): string {
    const prefix = 'eo_digest_'
    const randomPart = randomBytes(32).toString('hex')
    return `${prefix}${randomPart}`
  }

  private hashAPIKey(key: string): string {
    return createHash('sha256').update(key).digest('hex')
  }

  private async getUserById(userId: string): Promise<any> {
    try {
      return await prisma.user.findUnique({
        where: { id: userId },
        include: {
          subscription: true
        }
      })
    } catch (error) {
      console.error('Error fetching user:', error)
      return null
    }
  }
}

// Middleware functions
export async function authenticateMiddleware(request: NextRequest): Promise<AuthResult> {
  const authManager = AuthenticationManager.getInstance()
  return await authManager.authenticateRequest(request)
}

export function requirePermission(permission: string) {
  return (user: UserContext): boolean => {
    const authManager = AuthenticationManager.getInstance()
    return authManager.hasPermission(user, permission)
  }
}

export function requireAnyPermission(permissions: string[]) {
  return (user: UserContext): boolean => {
    const authManager = AuthenticationManager.getInstance()
    return authManager.hasAnyPermission(user, permissions)
  }
}

export function requireAllPermissions(permissions: string[]) {
  return (user: UserContext): boolean => {
    const authManager = AuthenticationManager.getInstance()
    return authManager.hasAllPermissions(user, permissions)
  }
}

// Response helpers
export function createUnauthorizedResponse(message = 'Unauthorized'): NextResponse {
  return NextResponse.json(
    { error: message },
    { status: 401 }
  )
}

export function createForbiddenResponse(message = 'Forbidden'): NextResponse {
  return NextResponse.json(
    { error: message },
    { status: 403 }
  )
}

// Request context helper
export function setUserContext(request: NextRequest, user: UserContext): void {
  (request as any).user = user
}

export function getUserContext(request: NextRequest): UserContext | null {
  return (request as any).user || null
}

// Security headers
export function addSecurityHeaders(response: NextResponse): NextResponse {
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()')
  
  return response
}

// CORS helper
export function addCORSHeaders(response: NextResponse, origin?: string): NextResponse {
  response.headers.set('Access-Control-Allow-Origin', origin || '*')
  response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With')
  response.headers.set('Access-Control-Max-Age', '86400')
  
  return response
}