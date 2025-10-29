/**
 * Prisma Client Mock
 * Mock implementation of Prisma for testing
 */

import { jest } from '@jest/globals'
import { PrismaClient } from '@prisma/client'
import { mockDeep, mockReset, DeepMockProxy } from 'jest-mock-extended'

export type MockPrismaClient = DeepMockProxy<PrismaClient>

// Create a deep mock of PrismaClient
export const prismaMock = mockDeep<PrismaClient>()

// Helper to reset mocks between tests
export const resetPrismaMock = () => {
  mockReset(prismaMock)
}

// Mock Prisma transactions
export const mockPrismaTransaction = (callback: any) => {
  return callback(prismaMock)
}

// Setup default mock responses for common queries
export const setupDefaultPrismaMocks = () => {
  // Executive Orders
  prismaMock.executiveOrder.findMany.mockResolvedValue([])
  prismaMock.executiveOrder.findUnique.mockResolvedValue(null)
  prismaMock.executiveOrder.create.mockImplementation((args: any) =>
    Promise.resolve({
      id: 'mock-eo-id',
      title: 'Mock Executive Order',
      federalRegisterNumber: 'FR-2024-0001',
      ...args.data
    } as any)
  )

  // Analyses
  prismaMock.analysis.findMany.mockResolvedValue([])
  prismaMock.analysis.findUnique.mockResolvedValue(null)
  prismaMock.analysis.create.mockImplementation((args: any) =>
    Promise.resolve({
      id: 'mock-analysis-id',
      type: 'summary',
      content: 'Mock analysis content',
      ...args.data
    } as any)
  )

  // Users
  prismaMock.user.findUnique.mockResolvedValue(null)
  prismaMock.user.create.mockImplementation((args: any) =>
    Promise.resolve({
      id: 'mock-user-id',
      email: 'test@example.com',
      ...args.data
    } as any)
  )

  // Subscriptions
  prismaMock.subscription.findMany.mockResolvedValue([])
  prismaMock.subscription.create.mockImplementation((args: any) =>
    Promise.resolve({
      id: 'mock-subscription-id',
      ...args.data
    } as any)
  )
}

// Initialize default mocks
setupDefaultPrismaMocks()

export { prismaMock as prisma }
