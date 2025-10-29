/**
 * Supabase Client Mock
 * Mock implementation of Supabase for testing
 */

import { jest } from '@jest/globals'

export const mockSupabaseClient = {
  auth: {
    getSession: jest.fn().mockResolvedValue({
      data: {
        session: {
          access_token: 'mock-access-token',
          user: {
            id: 'mock-user-id',
            email: 'test@example.com',
            user_metadata: {}
          }
        }
      },
      error: null
    }),
    getUser: jest.fn().mockResolvedValue({
      data: {
        user: {
          id: 'mock-user-id',
          email: 'test@example.com',
          user_metadata: {}
        }
      },
      error: null
    }),
    signUp: jest.fn().mockResolvedValue({
      data: {
        user: {
          id: 'mock-new-user-id',
          email: 'newuser@example.com'
        },
        session: null
      },
      error: null
    }),
    signInWithPassword: jest.fn().mockResolvedValue({
      data: {
        user: {
          id: 'mock-user-id',
          email: 'test@example.com'
        },
        session: {
          access_token: 'mock-access-token'
        }
      },
      error: null
    }),
    signOut: jest.fn().mockResolvedValue({
      error: null
    }),
    refreshSession: jest.fn().mockResolvedValue({
      data: {
        session: {
          access_token: 'mock-refreshed-token'
        }
      },
      error: null
    })
  },
  from: jest.fn().mockReturnValue({
    select: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({
      data: {},
      error: null
    })
  })
}

export const createMockSupabaseClient = () => mockSupabaseClient

// Mock for Next.js server component Supabase client
export const mockCreateServerClient = jest.fn(() => mockSupabaseClient)

// Mock for client component Supabase client
export const mockCreateBrowserClient = jest.fn(() => mockSupabaseClient)
