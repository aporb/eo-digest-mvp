/**
 * OpenAI API Mock
 * Mock implementation of OpenAI for testing
 */

import { jest } from '@jest/globals'

export const mockOpenAIResponse = {
  id: 'mock-completion-id',
  object: 'chat.completion',
  created: Date.now(),
  model: 'gpt-4o',
  choices: [
    {
      index: 0,
      message: {
        role: 'assistant',
        content: 'This is a mock OpenAI response for testing purposes. The analysis indicates significant implications for government contractors in the areas of compliance and procurement processes.'
      },
      finish_reason: 'stop'
    }
  ],
  usage: {
    prompt_tokens: 500,
    completion_tokens: 250,
    total_tokens: 750
  }
}

export const mockOpenAIClient = {
  chat: {
    completions: {
      create: jest.fn().mockResolvedValue(mockOpenAIResponse)
    }
  }
}

// Helper to customize mock responses
export const setMockOpenAIResponse = (content: string, usage?: any) => {
  mockOpenAIResponse.choices[0].message.content = content
  if (usage) {
    mockOpenAIResponse.usage = usage
  }
}

// Helper to simulate OpenAI errors
export const simulateOpenAIError = (error: string = 'API Error') => {
  mockOpenAIClient.chat.completions.create.mockRejectedValueOnce(
    new Error(error)
  )
}

// Helper to reset mocks
export const resetOpenAIMock = () => {
  mockOpenAIClient.chat.completions.create.mockClear()
  mockOpenAIClient.chat.completions.create.mockResolvedValue(mockOpenAIResponse)
}

export default mockOpenAIClient
