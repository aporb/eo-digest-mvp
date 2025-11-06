// Set environment variables BEFORE any imports
process.env.OPENAI_API_KEY = 'sk-test-key-1234567890abcdefghijklmnopqrstuvwxyz'
process.env.ANTHROPIC_API_KEY = 'sk-ant-test-key-1234567890abcdefghijklmnopqrstuvwxyz'

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals'
import { NextRequest, NextResponse } from 'next/server'
import { createMocks } from 'node-mocks-http'
import { PrismaClient } from '@prisma/client'
import { AnalysisEngine } from '@/lib/ai/analysis-engine'
import { BulkAnalyzer } from '@/lib/ai/bulk-analyzer'
import { checkRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'
import { AuthenticationManager } from '@/lib/api/middleware/auth'
import { EODigestSDK } from '@/lib/sdk/eo-digest-sdk'

// Test setup
const prisma = new PrismaClient()
let analysisEngine: AnalysisEngine
let bulkAnalyzer: BulkAnalyzer
const authManager = AuthenticationManager.getInstance()

// Mock data
const mockExecutiveOrder = {
  id: 'test-eo-123',
  title: 'Test Executive Order',
  documentNumber: 'EO-14028',
  publicationDate: new Date('2023-01-01'),
  president: 'Test President',
  fullText: 'This is a test executive order text for analysis testing purposes. It contains various policy directives and implementation requirements that should be analyzed by the AI system.'
}

const mockUser = {
  id: 'test-user-123',
  email: 'test@example.com',
  name: 'Test User',
  tier: 'pro',
  permissions: ['read', 'write', 'analyze', 'bulk_analyze', 'quality_review'],
  isActive: true
}

const mockAPIKey = {
  id: 'test-key-123',
  userId: 'test-user-123',
  name: 'Test API Key',
  keyHash: 'hashed-key-value',
  keyPreview: 'eo_d...123',
  tier: 'pro',
  permissions: ['read', 'write', 'analyze'],
  isActive: true,
  createdAt: new Date(),
  lastUsed: null,
  expiresAt: null
}

describe('API Integration Tests', () => {
  beforeAll(async () => {
    // Initialize services
    analysisEngine = new AnalysisEngine()
    bulkAnalyzer = new BulkAnalyzer()

    // Setup test database
    await prisma.user.create({
      data: mockUser
    })

    await prisma.executiveOrder.create({
      data: mockExecutiveOrder
    })

    await prisma.apiKey.create({
      data: mockAPIKey
    })
  })

  afterAll(async () => {
    // Cleanup test database
    await prisma.apiKey.deleteMany({})
    await prisma.eoAnalysis.deleteMany({})
    await prisma.executiveOrder.deleteMany({})
    await prisma.user.deleteMany({})
    await prisma.$disconnect()
  })

  beforeEach(() => {
    // Reset any test state
    jest.clearAllMocks()
  })

  describe('Authentication & Authorization', () => {
    it('should authenticate with valid JWT token', async () => {
      const token = authManager.generateJWT(mockUser as any)
      const request = new NextRequest('http://localhost/api/test', {
        headers: { authorization: `Bearer ${token}` }
      })

      const result = await authManager.authenticateRequest(request)
      
      expect(result.success).toBe(true)
      expect(result.user?.id).toBe(mockUser.id)
      expect(result.user?.email).toBe(mockUser.email)
    })

    it('should authenticate with valid API key', async () => {
      const request = new NextRequest('http://localhost/api/test', {
        headers: { authorization: `Bearer ${mockAPIKey.keyHash}` }
      })

      const result = await authManager.authenticateRequest(request)
      
      expect(result.success).toBe(true)
      expect(result.user?.id).toBe(mockUser.id)
      expect(result.user?.apiKey?.id).toBe(mockAPIKey.id)
    })

    it('should reject invalid authentication', async () => {
      const request = new NextRequest('http://localhost/api/test', {
        headers: { authorization: 'Bearer invalid-token' }
      })

      const result = await authManager.authenticateRequest(request)
      
      expect(result.success).toBe(false)
      expect(result.statusCode).toBe(401)
    })

    it('should reject missing authorization header', async () => {
      const request = new NextRequest('http://localhost/api/test')

      const result = await authManager.authenticateRequest(request)
      
      expect(result.success).toBe(false)
      expect(result.statusCode).toBe(401)
    })
  })

  describe('Rate Limiting', () => {
    it('should allow requests within rate limit', async () => {
      const request = new NextRequest('http://localhost/api/test', {
        headers: { 'x-forwarded-for': mockUser.id }
      })

      const result = checkRateLimit(request, RATE_LIMIT_CONFIGS.api)

      expect(result.allowed).toBe(true)
      expect(result.remaining).toBeGreaterThan(0)
      expect(result.resetTime).toBeGreaterThan(Date.now())
    })

    it('should reject requests exceeding rate limit', async () => {
      const request = new NextRequest('http://localhost/api/test', {
        headers: { 'x-forwarded-for': 'rate-limit-test-ip' }
      })

      // Make requests up to the limit
      for (let i = 0; i < RATE_LIMIT_CONFIGS.api.maxRequests; i++) {
        checkRateLimit(request, RATE_LIMIT_CONFIGS.api)
      }

      // This should be rejected
      const result = checkRateLimit(request, RATE_LIMIT_CONFIGS.api)

      expect(result.allowed).toBe(false)
      expect(result.remaining).toBeLessThanOrEqual(0)
    })

    it('should handle burst limits', async () => {
      const request = new NextRequest('http://localhost/api/test', {
        headers: { 'x-forwarded-for': 'burst-test-ip' }
      })

      // Make burst requests
      const results = []
      for (let i = 0; i < 10; i++) {
        results.push(checkRateLimit(request, RATE_LIMIT_CONFIGS.api))
      }

      const allowedCount = results.filter(r => r.allowed).length

      // All should be allowed since we're under the limit (100 requests per 15 min)
      expect(allowedCount).toBe(10)
      expect(results[0].allowed).toBe(true)
    })
  })

  describe('Analysis API', () => {
    it('should initiate single analysis successfully', async () => {
      const request = new NextRequest('http://localhost/api/ai/analyze', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          executiveOrderId: mockExecutiveOrder.id,
          analysisTypes: ['summary', 'compliance'],
          priority: 'normal'
        })
      })

      // Mock the analysis engine
      const mockResult = {
        jobId: 'test-job-123',
        results: {
          summary: {
            content: 'Test summary',
            keyPoints: ['Key point 1', 'Key point 2'],
            confidenceScore: 0.85,
            metadata: {
              modelUsed: 'gpt-4o',
              processingTimeMs: 5000,
              tokenUsage: { input: 1000, output: 500, cost: 0.05 },
              qualityScore: 0.85,
              reviewRequired: false
            }
          }
        },
        qualityScore: {
          overall: 0.85,
          completeness: 0.9,
          accuracy: 0.8,
          confidence: 0.85,
          coherence: 0.85,
          timeliness: 1.0,
          requiresHumanReview: false,
          reviewReasons: []
        },
        processingTime: 10000,
        totalCost: 0.1,
        slaCompliant: true,
        humanReviewRequired: false,
        providerUsage: { openai: 1, anthropic: 0 }
      }

      jest.spyOn(analysisEngine, 'orchestrateParallelAnalysis').mockResolvedValue(mockResult as any)

      // Test the API endpoint
      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.jobId).toBe(mockResult.jobId)
    })

    it('should handle missing executive order', async () => {
      const request = new NextRequest('http://localhost/api/ai/analyze', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          executiveOrderId: 'non-existent-eo',
          analysisTypes: ['summary'],
          priority: 'normal'
        })
      })

      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(404)
      const data = await response.json()
      expect(data.error).toBe('Executive Order not found')
    })

    it('should validate request parameters', async () => {
      const request = new NextRequest('http://localhost/api/ai/analyze', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          // Missing required executiveOrderId
          analysisTypes: ['summary'],
          priority: 'invalid-priority'
        })
      })

      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Invalid request data')
      expect(data.details).toBeDefined()
    })
  })

  describe('Bulk Analysis API', () => {
    it('should initiate bulk analysis successfully', async () => {
      const request = new NextRequest('http://localhost/api/ai/bulk-analyze', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          executiveOrders: [
            { id: mockExecutiveOrder.id, title: mockExecutiveOrder.title, priority: 'normal' }
          ],
          analysisTypes: ['summary', 'compliance'],
          batchOptions: {
            priority: 'normal',
            maxConcurrency: 3,
            failureStrategy: 'continue'
          }
        })
      })

      // Mock the bulk analyzer
      const mockBatchJob = {
        id: 'batch-123',
        userId: mockUser.id,
        status: 'pending',
        executiveOrders: [
          { id: mockExecutiveOrder.id, title: mockExecutiveOrder.title, priority: 'normal', status: 'pending' }
        ],
        analysisTypes: ['summary', 'compliance'],
        batchOptions: {
          priority: 'normal',
          maxConcurrency: 3,
          timeoutPerEO: 300000,
          failureStrategy: 'continue'
        },
        createdAt: new Date(),
        progress: 0,
        results: {
          completed: 0,
          failed: 0,
          totalCost: 0,
          averageQuality: 0,
          processingTime: 0
        }
      }

      const mockBatchResult = {
        batchId: 'batch-123',
        status: 'processing',
        progress: 0,
        executiveOrders: mockBatchJob.executiveOrders,
        startedAt: new Date(),
        estimatedCompletion: new Date(Date.now() + 600000),
        results: mockBatchJob.results
      }

      jest.spyOn(bulkAnalyzer, 'createBatchJob').mockResolvedValue(mockBatchJob as any)
      jest.spyOn(bulkAnalyzer, 'processBatch').mockResolvedValue(mockBatchResult as any)

      const response = await fetch('/api/ai/bulk-analyze', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.batch.id).toBe(mockBatchJob.id)
    })

    it('should handle cost budget validation', async () => {
      const request = new NextRequest('http://localhost/api/ai/bulk-analyze', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          executiveOrders: [
            { id: mockExecutiveOrder.id, title: mockExecutiveOrder.title, priority: 'normal' }
          ],
          batchOptions: {
            costBudget: 0.01 // Very low budget
          }
        })
      })

      // Mock cost estimate that exceeds budget
      jest.spyOn(bulkAnalyzer, 'estimateBatchCost').mockResolvedValue({
        totalCost: 1.00,
        costPerEO: 1.00,
        estimatedTime: 300,
        breakdown: [],
        recommendations: []
      })

      const response = await fetch('/api/ai/bulk-analyze', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Estimated cost exceeds budget')
    })
  })

  describe('Quality Review API', () => {
    it('should submit quality review successfully', async () => {
      // First create an analysis to review
      const analysisId = 'test-analysis-123'
      await prisma.eoAnalysis.create({
        data: {
          id: analysisId,
          executiveOrderId: mockExecutiveOrder.id,
          analysisType: 'summary',
          content: 'Test analysis content',
          keyPoints: ['Key point 1'],
          confidenceScore: 0.8,
          aiModel: 'gpt-4o',
          processingTimeMs: 5000,
          metadata: {
            jobId: 'test-job-123',
            qualityScore: 0.8,
            reviewRequired: false
          }
        }
      })

      const request = new NextRequest('http://localhost/api/ai/quality/review', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          jobId: 'test-job-123',
          analysisType: 'summary',
          review: {
            rating: 4,
            feedback: 'Good analysis overall but could be more detailed',
            corrections: {
              content: 'Improved analysis content'
            },
            recommendedActions: ['approve']
          },
          metadata: {
            reviewerRole: 'analyst',
            timeSpent: 10,
            difficulty: 'medium',
            confidence: 0.9
          }
        })
      })

      const response = await fetch('/api/ai/quality/review', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.review.rating).toBe(4)
    })

    it('should validate review data', async () => {
      const request = new NextRequest('http://localhost/api/ai/quality/review', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          jobId: 'test-job-123',
          analysisType: 'summary',
          review: {
            rating: 6, // Invalid rating (should be 1-5)
            feedback: 'Too short' // Too short feedback
          }
        })
      })

      const response = await fetch('/api/ai/quality/review', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Invalid request data')
    })
  })

  describe('Provider Status API', () => {
    it('should get provider status successfully', async () => {
      const request = new NextRequest('http://localhost/api/ai/providers/status', {
        headers: { 'x-user-id': mockUser.id }
      })

      const response = await fetch('/api/ai/providers/status', {
        headers: request.headers
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.providers).toBeDefined()
      expect(data.overall).toBeDefined()
      expect(data.recommendations).toBeDefined()
    })

    it('should trigger health check', async () => {
      const request = new NextRequest('http://localhost/api/ai/providers/status', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          provider: 'openai',
          fullCheck: true
        })
      })

      const response = await fetch('/api/ai/providers/status', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(200)
      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.checks).toBeDefined()
    })
  })

  describe('SDK Integration', () => {
    it('should create SDK instance successfully', () => {
      const sdk = new EODigestSDK({
        apiKey: 'test-api-key',
        baseUrl: 'http://localhost:3000'
      })

      expect(sdk).toBeDefined()
      expect(sdk.getVersion()).toBe('1.0.0')
    })

    it('should handle authentication errors', async () => {
      const sdk = new EODigestSDK({
        apiKey: 'invalid-key',
        baseUrl: 'http://localhost:3000'
      })

      await expect(sdk.analyzeExecutiveOrder('test-eo')).rejects.toThrow('Unauthorized')
    })

    it('should handle rate limiting', async () => {
      const sdk = new EODigestSDK({
        apiKey: 'rate-limited-key',
        baseUrl: 'http://localhost:3000'
      })

      // Mock rate limit response
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ error: 'Rate limit exceeded' })
      })

      await expect(sdk.analyzeExecutiveOrder('test-eo')).rejects.toThrow('Rate limit exceeded')
    })
  })

  describe('Error Handling', () => {
    it('should handle validation errors consistently', async () => {
      const request = new NextRequest('http://localhost/api/ai/analyze', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          invalidField: 'invalid-value'
        })
      })

      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(400)
      const data = await response.json()
      expect(data.error).toBe('Invalid request data')
      expect(data.details).toBeDefined()
    })

    it('should handle server errors gracefully', async () => {
      // Mock a server error
      jest.spyOn(analysisEngine, 'orchestrateParallelAnalysis').mockRejectedValue(new Error('Internal server error'))

      const request = new NextRequest('http://localhost/api/ai/analyze', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          executiveOrderId: mockExecutiveOrder.id,
          analysisTypes: ['summary']
        })
      })

      const response = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(500)
      const data = await response.json()
      expect(data.error).toBe('Internal server error')
    })
  })

  describe('Performance Tests', () => {
    it('should handle concurrent requests', async () => {
      const concurrentRequests = 10
      const results = []

      for (let i = 0; i < concurrentRequests; i++) {
        const request = new NextRequest('http://localhost/api/test', {
          headers: { 'x-forwarded-for': `concurrent-ip-${i}` }
        })
        results.push(checkRateLimit(request, RATE_LIMIT_CONFIGS.api))
      }

      // All requests should be allowed for different IPs
      expect(results.every(r => r.allowed)).toBe(true)
    })

    it('should handle large batch analysis', async () => {
      const largeEOList = Array.from({ length: 20 }, (_, i) => ({
        id: `large-eo-${i}`,
        title: `Large EO ${i}`,
        priority: 'normal' as const
      }))

      // Mock cost estimate
      jest.spyOn(bulkAnalyzer, 'estimateBatchCost').mockResolvedValue({
        totalCost: 10.00,
        costPerEO: 0.50,
        estimatedTime: 3600,
        breakdown: [],
        recommendations: []
      })

      const request = new NextRequest('http://localhost/api/ai/bulk-analyze', {
        method: 'POST',
        headers: { 
          'content-type': 'application/json',
          'x-user-id': mockUser.id
        },
        body: JSON.stringify({
          executiveOrders: largeEOList,
          batchOptions: {
            maxConcurrency: 5,
            costBudget: 15.00
          }
        })
      })

      const response = await fetch('/api/ai/bulk-analyze', {
        method: 'POST',
        headers: request.headers,
        body: request.body
      })

      expect(response.status).toBe(201)
      const data = await response.json()
      expect(data.success).toBe(true)
      expect(data.batch.executiveOrders).toHaveLength(20)
    })
  })
})

// Helper functions
function mockApiResponse(status: number, data: any) {
  return {
    ok: status < 400,
    status,
    json: async () => data,
    headers: new Headers()
  }
}

function createMockRequest(method: string, url: string, body?: any, headers?: Record<string, string>) {
  return new NextRequest(url, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined
  })
}

// Test utilities
export const testUtils = {
  mockApiResponse,
  createMockRequest,
  mockExecutiveOrder,
  mockUser,
  mockAPIKey
}