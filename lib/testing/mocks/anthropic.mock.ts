/**
 * Anthropic API Mock
 * Mock implementation of Anthropic Claude for testing
 */

import { jest } from '@jest/globals'

export const mockAnthropicResponse = {
  id: 'mock-msg-id',
  type: 'message',
  role: 'assistant',
  content: [
    {
      type: 'text',
      text: 'This is a mock Anthropic Claude response for testing. The executive order presents key considerations for federal contractors regarding implementation timelines and compliance requirements.'
    }
  ],
  model: 'claude-3-5-sonnet-20241022',
  stop_reason: 'end_turn',
  usage: {
    input_tokens: 450,
    output_tokens: 300
  }
}

export const mockAnthropicClient = {
  messages: {
    create: jest.fn().mockResolvedValue(mockAnthropicResponse)
  }
}

// Helper to customize mock responses
export const setMockAnthropicResponse = (text: string, usage?: any) => {
  mockAnthropicResponse.content[0].text = text
  if (usage) {
    mockAnthropicResponse.usage = usage
  }
}

// Helper to simulate Anthropic errors
export const simulateAnthropicError = (error: string = 'API Error') => {
  mockAnthropicClient.messages.create.mockRejectedValueOnce(
    new Error(error)
  )
}

// Helper to reset mocks
export const resetAnthropicMock = () => {
  mockAnthropicClient.messages.create.mockClear()
  mockAnthropicClient.messages.create.mockResolvedValue(mockAnthropicResponse)
}

export default mockAnthropicClient
