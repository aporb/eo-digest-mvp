/**
 * Jest Test Setup Configuration
 * Global test configuration and utilities
 */

import { jest } from '@jest/globals'

// Extend Jest timeout for integration tests
jest.setTimeout(60000)

// Mock console methods to reduce test noise
const originalConsoleLog = console.log
const originalConsoleError = console.error
const originalConsoleWarn = console.warn

// Only show logs in verbose mode
if (!process.env.VERBOSE_TESTS) {
  console.log = jest.fn()
  console.warn = jest.fn()
  console.error = jest.fn()
}

// Global test utilities
global.testUtils = {
  // Reset console methods
  resetConsole: () => {
    console.log = originalConsoleLog
    console.error = originalConsoleError
    console.warn = originalConsoleWarn
  },
  
  // Mock console methods
  mockConsole: () => {
    console.log = jest.fn()
    console.error = jest.fn()
    console.warn = jest.fn()
  },
  
  // Wait for async operations
  waitFor: (ms: number) => new Promise(resolve => setTimeout(resolve, ms)),
  
  // Generate test data
  generateTestEO: (id: string = 'test-eo') => ({
    id,
    title: `Test Executive Order ${id}`,
    text: `
      EXECUTIVE ORDER ${id.toUpperCase()}
      Test Executive Order for Quality Assurance Testing
      
      By the authority vested in me as President by the Constitution and the laws of the United States of America, it is hereby ordered as follows:
      
      Section 1. Purpose. This executive order establishes comprehensive testing procedures for AI-powered analysis systems to ensure quality, reliability, and compliance with government contracting requirements.
      
      Section 2. Requirements. All federal agencies shall implement enhanced testing protocols including:
      (a) Automated testing suites with 90% coverage
      (b) Load testing for 30-minute SLA validation
      (c) Chaos engineering for system resilience
      (d) Continuous monitoring and regression testing
      
      Section 3. Implementation. These provisions shall take effect within 30 days and be fully operational within 180 days.
      
      Section 4. Compliance. Agencies must maintain detailed records of testing results and submit quarterly compliance reports.
    `,
    publishedDate: new Date().toISOString(),
    federalRegisterNumber: `FR-${Date.now()}`,
    url: `https://www.federalregister.gov/documents/test-${id}`
  }),
  
  // Mock analysis result
  createMockAnalysisResult: (type: string, quality: number = 0.8) => ({
    content: `Mock ${type} analysis content with comprehensive insights and recommendations`,
    keyPoints: [
      'Key insight 1 related to government contracting',
      'Key insight 2 regarding compliance requirements',
      'Key insight 3 about implementation timeline'
    ],
    confidenceScore: quality,
    metadata: {
      modelUsed: 'gpt-4o',
      processingTimeMs: 2000 + Math.random() * 3000,
      tokenUsage: {
        input: 500 + Math.random() * 1000,
        output: 200 + Math.random() * 500,
        cost: 0.01 + Math.random() * 0.04
      },
      qualityScore: quality,
      reviewRequired: quality < 0.85
    }
  })
}

// Global test constants
global.testConstants = {
  SLA_TIMEOUT_MS: 30 * 60 * 1000, // 30 minutes
  QUALITY_THRESHOLD: 0.85,
  PERFORMANCE_THRESHOLD_MS: 5000,
  LOAD_TEST_CONCURRENCY: [5, 10, 25, 50],
  CHAOS_TEST_DURATION_MS: 10000,
  RETRY_ATTEMPTS: 3,
  BACKOFF_DELAYS: [1000, 2000, 4000]
}

// Mock environment variables for testing
process.env.NODE_ENV = 'test'
process.env.OPENAI_API_KEY = 'test-openai-key'
process.env.ANTHROPIC_API_KEY = 'test-anthropic-key'
process.env.SUPABASE_URL = 'https://test.supabase.co'
process.env.SUPABASE_SERVICE_KEY = 'test-service-key'
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key'
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'

// Setup module mocks for external services
jest.mock('@supabase/supabase-js', () => {
  const actualModule = jest.requireActual('@supabase/supabase-js')
  return {
    ...actualModule,
    createClient: jest.fn(() => {
      const { mockSupabaseClient } = require('./mocks/supabase.mock')
      return mockSupabaseClient
    })
  }
})

jest.mock('@prisma/client', () => {
  const { prismaMock } = require('./mocks/prisma.mock')
  return {
    PrismaClient: jest.fn(() => prismaMock)
  }
})

jest.mock('openai', () => {
  const { mockOpenAIClient } = require('./mocks/openai.mock')
  return {
    default: jest.fn(() => mockOpenAIClient),
    OpenAI: jest.fn(() => mockOpenAIClient)
  }
})

jest.mock('@anthropic-ai/sdk', () => {
  const { mockAnthropicClient } = require('./mocks/anthropic.mock')
  return {
    default: jest.fn(() => mockAnthropicClient),
    Anthropic: jest.fn(() => mockAnthropicClient)
  }
})

// Declare global types
declare global {
  var testUtils: {
    resetConsole: () => void
    mockConsole: () => void
    waitFor: (ms: number) => Promise<void>
    generateTestEO: (id?: string) => any
    createMockAnalysisResult: (type: string, quality?: number) => any
  }
  
  var testConstants: {
    SLA_TIMEOUT_MS: number
    QUALITY_THRESHOLD: number
    PERFORMANCE_THRESHOLD_MS: number
    LOAD_TEST_CONCURRENCY: number[]
    CHAOS_TEST_DURATION_MS: number
    RETRY_ATTEMPTS: number
    BACKOFF_DELAYS: number[]
  }
}

export {}