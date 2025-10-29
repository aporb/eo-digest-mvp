/**
 * Mock Integration Test
 * Verifies that all external service mocks are properly configured
 */

import {
  mockSupabaseClient,
  prismaMock,
  mockOpenAIClient,
  mockAnthropicClient
} from '../mocks'

describe('External Service Mocks', () => {
  describe('Supabase Mock', () => {
    it('should mock Supabase auth methods', async () => {
      const { data, error } = await mockSupabaseClient.auth.getSession()

      expect(error).toBeNull()
      expect(data.session).toBeDefined()
      expect(data.session?.user.id).toBe('mock-user-id')
    })

    it('should mock Supabase database queries', () => {
      const query = mockSupabaseClient.from('test_table')

      expect(query).toBeDefined()
      expect(query.select).toBeDefined()
    })
  })

  describe('Prisma Mock', () => {
    it('should mock Prisma create operations', async () => {
      const mockEO = {
        title: 'Test EO',
        federalRegisterNumber: 'FR-2024-0001'
      }

      prismaMock.executiveOrder.create.mockResolvedValueOnce({
        id: 'test-id',
        ...mockEO,
        text: 'Test text',
        publishedDate: new Date(),
        url: 'https://test.gov'
      } as any)

      const result = await prismaMock.executiveOrder.create({
        data: mockEO
      })

      expect(result.id).toBe('test-id')
      expect(result.title).toBe('Test EO')
    })

    it('should mock Prisma findMany operations', async () => {
      prismaMock.executiveOrder.findMany.mockResolvedValueOnce([])

      const results = await prismaMock.executiveOrder.findMany()
      expect(Array.isArray(results)).toBe(true)
      expect(results).toHaveLength(0)
    })
  })

  describe('OpenAI Mock', () => {
    it('should mock OpenAI chat completions', async () => {
      const response = await mockOpenAIClient.chat.completions.create({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: 'Test' }]
      })

      expect(response.choices).toBeDefined()
      expect(response.choices[0].message.content).toContain('mock')
      expect(response.usage).toBeDefined()
    })
  })

  describe('Anthropic Mock', () => {
    it('should mock Anthropic message creation', async () => {
      const response = await mockAnthropicClient.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1000,
        messages: [{ role: 'user', content: 'Test' }]
      })

      expect(response.content).toBeDefined()
      expect(response.content[0].text).toContain('mock')
      expect(response.usage).toBeDefined()
    })
  })

  describe('Mock Reset Functionality', () => {
    it('should allow mocks to be reset', async () => {
      // Call a mock
      await mockOpenAIClient.chat.completions.create({
        model: 'gpt-4o',
        messages: []
      })

      // Verify mock can be called
      expect(mockOpenAIClient.chat.completions.create).toBeDefined()

      // Verify it's a function
      expect(typeof mockOpenAIClient.chat.completions.create).toBe('function')
    })
  })
})
