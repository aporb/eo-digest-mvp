// AI integration exports
export * from './types'
export * from './config'
export * from './analysis-engine'
export * from './prompt-engine'
export * from './providers/base'
export * from './providers/openai'
export * from './providers/anthropic'

// Main AI factory
import { AnalysisEngine } from './analysis-engine'

export function createAnalysisEngine(): AnalysisEngine {
  return new AnalysisEngine()
}

// Provider factories
import { OpenAIProvider } from './providers/openai'
import { AnthropicProvider } from './providers/anthropic'

export function createOpenAIProvider(): OpenAIProvider {
  return new OpenAIProvider()
}

export function createAnthropicProvider(): AnthropicProvider {
  return new AnthropicProvider()
}

// Prompt engine factory
import { PromptEngine, promptEngine } from './prompt-engine'

export function createPromptEngine(): PromptEngine {
  return new PromptEngine()
}

export function getPromptEngine(): PromptEngine {
  return promptEngine
}