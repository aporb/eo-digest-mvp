import OpenAI from 'openai'
import { BaseAIProvider } from './base'
import { AIProvider, AIModel, AnalysisType, AIAnalysisResult, AIProviderError } from '../types'
import { AI_CONFIG, MODEL_COSTS, MODEL_PERFORMANCE } from '../config'

export class OpenAIProvider extends BaseAIProvider {
  name: AIProvider = 'openai'
  models: AIModel[] = ['gpt-4o', 'gpt-4o-mini']
  private client: OpenAI

  constructor() {
    super()
    
    if (!AI_CONFIG.OPENAI_API_KEY) {
      throw new AIProviderError('OpenAI API key not configured', this.name, this.models[0]!, false)
    }

    this.client = new OpenAI({
      apiKey: AI_CONFIG.OPENAI_API_KEY,
      timeout: AI_CONFIG.TIMEOUT_MS,
    })
  }

  validateModel(model: AIModel): boolean {
    return this.models.includes(model)
  }

  getCost(inputTokens: number, outputTokens: number, model: AIModel): number {
    if (!this.validateModel(model)) {
      throw new AIProviderError(`Invalid model: ${model}`, this.name, model, false)
    }

    const costs = MODEL_COSTS[model]
    return (inputTokens * costs.input / 1000) + (outputTokens * costs.output / 1000)
  }

  getEstimatedTime(inputTokens: number, model: AIModel): number {
    if (!this.validateModel(model)) {
      return MODEL_PERFORMANCE[this.models[0]!].avgResponseTimeMs
    }
    
    // Base time + scaling factor for input tokens
    const baseTime = MODEL_PERFORMANCE[model].avgResponseTimeMs
    const scalingFactor = Math.max(1, inputTokens / 1000) // Increase time for larger inputs
    return Math.round(baseTime * scalingFactor)
  }

  private getOpenAIModel(model: AIModel): string {
    const modelMap: Record<AIModel, string> = {
      'gpt-4o': 'gpt-4o',
      'gpt-4o-mini': 'gpt-4o-mini',
      'claude-sonnet': 'gpt-4o', // Fallback
      'claude-haiku': 'gpt-4o-mini' // Fallback
    }
    return modelMap[model] || 'gpt-4o'
  }

  private buildSystemPrompt(analysisType: AnalysisType): string {
    const prompts: Record<AnalysisType, string> = {
      summary: `You are an expert in government policy and executive orders. Provide a clear, concise summary of the given Executive Order focusing on key provisions, affected stakeholders, and implementation timeline. Keep the summary between 200-300 words.`,
      
      govcon_impact: `You are a government contracting expert. Analyze the given Executive Order for its impact on government contractors and the procurement landscape. Focus on:
- Business opportunities and risks
- Compliance requirements for contractors
- Market implications and competitive advantages
- Timeline for implementation and deadlines
- Budget impact and funding implications
Provide actionable insights for GovCon executives.`,
      
      compliance: `You are a regulatory compliance expert. Analyze the given Executive Order to identify:
- Mandatory compliance requirements
- Recommended best practices
- Key deadlines and milestones
- Potential penalties for non-compliance
- Implementation guidance
Structure your response for legal and compliance teams.`,
      
      policy_analysis: `You are a policy analyst with expertise in federal governance. Provide a comprehensive policy analysis of the given Executive Order including:
- Historical precedents and context
- Political and strategic implications
- Stakeholder impact assessment
- Potential challenges and opportunities
- Long-term policy effects
Focus on strategic insights for policy professionals.`,
      
      technical_implementation: `You are a systems and process expert. Analyze the given Executive Order for technical implementation requirements including:
- Systems and technology needs
- Process changes and workflow implications
- Resource requirements (personnel, budget, tools)
- Implementation timeline and phases
- Technical complexity assessment
- Prerequisites and dependencies
Provide practical guidance for implementation teams.`
    }
    
    return prompts[analysisType]
  }

  private buildUserPrompt(text: string, analysisType: AnalysisType): string {
    return `Please analyze the following Executive Order and provide a ${analysisType.replace('_', ' ')} analysis:

Executive Order Content:
${text}

Please structure your response as valid JSON with the following format:
{
  "content": "Main analysis content (string)",
  "keyPoints": ["array", "of", "key", "points"],
  "confidenceScore": 0.95,
  "businessImplications": {
    "opportunities": ["list of opportunities"],
    "risks": ["list of risks"],
    "actionItems": ["list of action items"],
    "timeline": "implementation timeline",
    "budgetImpact": "budget implications",
    "stakeholders": ["affected stakeholders"]
  },
  "complianceRequirements": {
    "mandatory": ["required compliance items"],
    "recommended": ["recommended actions"],
    "deadlines": [{"requirement": "item", "deadline": "date", "criticality": "high|medium|low"}],
    "penalties": ["potential penalties"]
  },
  "policyAnalysis": {
    "precedents": ["historical precedents"],
    "implications": ["policy implications"],
    "stakeholders": [{"name": "stakeholder", "impact": "positive|negative|neutral", "influence": "high|medium|low"}],
    "politicalContext": "political context"
  },
  "technicalImplementation": {
    "systems": ["required systems"],
    "processes": ["process changes"],
    "resources": ["resource needs"],
    "timeline": "implementation timeline",
    "complexity": "low|medium|high",
    "prerequisites": ["prerequisites"]
  }
}

Only include the sections relevant to the analysis type requested. Ensure all fields are properly populated with meaningful content.`
  }

  async generateAnalysis(params: {
    text: string
    analysisType: AnalysisType
    model?: AIModel
    temperature?: number
    maxTokens?: number
  }): Promise<AIAnalysisResult> {
    const { text, analysisType, model = 'gpt-4o', temperature = 0.7, maxTokens = 4000 } = params

    this.validateInput(text, analysisType)

    if (!this.validateModel(model)) {
      throw new AIProviderError(`Invalid model: ${model}`, this.name, model, false)
    }

    const startTime = Date.now()
    const inputTokens = this.estimateTokens(text)
    
    try {
      const response = await this.withRetry(async () => {
        return await this.client.chat.completions.create({
          model: this.getOpenAIModel(model),
          messages: [
            { role: 'system', content: this.buildSystemPrompt(analysisType) },
            { role: 'user', content: this.buildUserPrompt(text, analysisType) }
          ],
          temperature,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' }
        })
      })

      const processingTime = Date.now() - startTime
      const outputTokens = response.usage?.completion_tokens || 0
      const actualInputTokens = response.usage?.prompt_tokens || inputTokens
      const cost = this.getCost(actualInputTokens, outputTokens, model)

      // Parse the JSON response
      let parsedResponse: any
      try {
        parsedResponse = JSON.parse(response.choices[0]?.message?.content || '{}')
      } catch (error) {
        throw new AIProviderError('Invalid JSON response from OpenAI', this.name, model, true)
      }

      // Build result object
      const result: AIAnalysisResult = {
        content: parsedResponse.content || '',
        keyPoints: parsedResponse.keyPoints || [],
        confidenceScore: parsedResponse.confidenceScore || 0.7,
        businessImplications: parsedResponse.businessImplications,
        complianceRequirements: parsedResponse.complianceRequirements,
        policyAnalysis: parsedResponse.policyAnalysis,
        technicalImplementation: parsedResponse.technicalImplementation,
        metadata: {
          modelUsed: model,
          processingTimeMs: processingTime,
          tokenUsage: {
            input: actualInputTokens,
            output: outputTokens,
            cost
          },
          qualityScore: 0, // Will be calculated
          reviewRequired: false // Will be determined
        }
      }

      // Calculate quality score
      result.metadata.qualityScore = this.calculateQualityScore(result)
      result.metadata.reviewRequired = this.requiresHumanReview(result)

      return result

    } catch (error) {
      if (error instanceof AIProviderError) {
        throw error
      }
      
      // Handle OpenAI-specific errors
      if (error instanceof Error) {
        if (error.message.includes('rate limit')) {
          throw new AIProviderError('Rate limit exceeded', this.name, model, true)
        }
        if (error.message.includes('insufficient')) {
          throw new AIProviderError('Insufficient credits', this.name, model, false)
        }
        if (error.message.includes('timeout')) {
          throw new AIProviderError('Request timeout', this.name, model, true)
        }
      }
      
      throw new AIProviderError(
        `OpenAI analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        this.name,
        model,
        true
      )
    }
  }

  async streamAnalysis(params: {
    text: string
    analysisType: AnalysisType
    model?: AIModel
    temperature?: number
    maxTokens?: number
    onChunk?: (chunk: string) => void
    onComplete?: (result: AIAnalysisResult) => void
  }): Promise<ReadableStream> {
    const { text, analysisType, model = 'gpt-4o', temperature = 0.7, maxTokens = 4000, onChunk, onComplete } = params

    this.validateInput(text, analysisType)

    if (!this.validateModel(model)) {
      throw new AIProviderError(`Invalid model: ${model}`, this.name, model, false)
    }

    const startTime = Date.now()
    let accumulatedContent = ''
    let inputTokens = this.estimateTokens(text)

    const stream = new ReadableStream({
      async start(controller) {
        try {
          const openaiStream = await this.client.chat.completions.create({
            model: this.getOpenAIModel(model),
            messages: [
              { role: 'system', content: this.buildSystemPrompt(analysisType) },
              { role: 'user', content: this.buildUserPrompt(text, analysisType) }
            ],
            temperature,
            max_tokens: maxTokens,
            stream: true,
            response_format: { type: 'json_object' }
          })

          for await (const chunk of openaiStream) {
            const content = chunk.choices[0]?.delta?.content || ''
            if (content) {
              accumulatedContent += content
              onChunk?.(content)
              controller.enqueue(new TextEncoder().encode(content))
            }
          }

          // Process complete response
          const processingTime = Date.now() - startTime
          const outputTokens = Math.ceil(accumulatedContent.length / 4)
          const cost = this.getCost(inputTokens, outputTokens, model)

          // Parse accumulated JSON
          let parsedResponse: any
          try {
            parsedResponse = JSON.parse(accumulatedContent)
          } catch (error) {
            parsedResponse = { content: accumulatedContent, keyPoints: [], confidenceScore: 0.5 }
          }

          const result: AIAnalysisResult = {
            content: parsedResponse.content || accumulatedContent,
            keyPoints: parsedResponse.keyPoints || [],
            confidenceScore: parsedResponse.confidenceScore || 0.7,
            businessImplications: parsedResponse.businessImplications,
            complianceRequirements: parsedResponse.complianceRequirements,
            policyAnalysis: parsedResponse.policyAnalysis,
            technicalImplementation: parsedResponse.technicalImplementation,
            metadata: {
              modelUsed: model,
              processingTimeMs: processingTime,
              tokenUsage: { input: inputTokens, output: outputTokens, cost },
              qualityScore: this.calculateQualityScore(parsedResponse),
              reviewRequired: false
            }
          }

          result.metadata.reviewRequired = this.requiresHumanReview(result)
          onComplete?.(result)
          controller.close()

        } catch (error) {
          const aiError = error instanceof AIProviderError ? error : 
            new AIProviderError(`Streaming failed: ${error instanceof Error ? error.message : 'Unknown error'}`, this.name, model, true)
          controller.error(aiError)
        }
      }
    })

    return stream
  }
}