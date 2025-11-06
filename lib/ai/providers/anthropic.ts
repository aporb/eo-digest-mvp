import Anthropic from '@anthropic-ai/sdk'
import { BaseAIProvider } from './base'
import { AIProvider, AIModel, AnalysisType, AIAnalysisResult, AIProviderError } from '../types'
import { AI_CONFIG, MODEL_COSTS, MODEL_PERFORMANCE } from '../config'

export class AnthropicProvider extends BaseAIProvider {
  name: AIProvider = 'anthropic'
  models: AIModel[] = ['claude-sonnet', 'claude-haiku']
  private client: Anthropic

  constructor() {
    super()
    
    if (!AI_CONFIG.ANTHROPIC_API_KEY) {
      throw new AIProviderError('Anthropic API key not configured', this.name, this.models[0]!, false)
    }

    this.client = new Anthropic({
      apiKey: AI_CONFIG.ANTHROPIC_API_KEY,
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
    
    const baseTime = MODEL_PERFORMANCE[model].avgResponseTimeMs
    const scalingFactor = Math.max(1, inputTokens / 1000)
    return Math.round(baseTime * scalingFactor)
  }

  private getAnthropicModel(model: AIModel): string {
    const modelMap: Record<AIModel, string> = {
      'claude-sonnet': 'claude-3-5-sonnet-20241022',
      'claude-haiku': 'claude-3-haiku-20240307',
      'gpt-4o': 'claude-3-5-sonnet-20241022', // Fallback
      'gpt-4o-mini': 'claude-3-haiku-20240307' // Fallback
    }
    return modelMap[model] || 'claude-3-5-sonnet-20241022'
  }

  private buildSystemPrompt(analysisType: AnalysisType): string {
    const prompts: Record<AnalysisType, string> = {
      summary: `You are an expert in government policy and executive orders. Your task is to provide a clear, comprehensive summary of the given Executive Order. Focus on:
- Key provisions and policy changes
- Affected stakeholders and agencies
- Implementation timeline and requirements
- Potential impact and significance

Keep your summary between 200-300 words and ensure it captures the essential elements that government contractors and policy professionals need to understand.`,
      
      govcon_impact: `You are a senior government contracting consultant with deep expertise in federal procurement and policy. Analyze the given Executive Order specifically for its impact on the government contracting ecosystem. Provide insights on:

BUSINESS OPPORTUNITIES:
- New contracting opportunities that may emerge
- Market segments that will be affected
- Competitive advantages for different types of contractors

BUSINESS RISKS:
- Compliance challenges and requirements
- Potential disruptions to existing contracts
- Market shifts that could impact revenue

ACTIONABLE INSIGHTS:
- Specific steps contractors should take
- Timeline for implementation and key deadlines
- Budget implications and cost considerations
- Strategic positioning recommendations

Structure your analysis to help GovCon executives make informed business decisions.`,
      
      compliance: `You are a regulatory compliance expert specializing in federal contracting and government regulations. Analyze the given Executive Order to identify all compliance implications. Focus on:

MANDATORY REQUIREMENTS:
- Legal obligations that must be met
- Specific compliance standards and criteria
- Regulatory framework changes

IMPLEMENTATION GUIDANCE:
- Step-by-step compliance procedures
- Required documentation and reporting
- Timeline for compliance activities

RISK ASSESSMENT:
- Potential penalties for non-compliance
- Enforcement mechanisms and oversight
- Areas of regulatory uncertainty

Provide practical guidance that legal and compliance teams can use to ensure full regulatory adherence.`,
      
      policy_analysis: `You are a senior policy analyst with expertise in federal governance and executive branch operations. Provide a comprehensive policy analysis of the given Executive Order including:

STRATEGIC CONTEXT:
- Historical precedents and policy evolution
- Political and administrative motivations
- Relationship to broader policy initiatives

STAKEHOLDER IMPACT:
- Federal agencies and departments affected
- Private sector implications
- State and local government considerations
- Public interest and citizen impact

IMPLEMENTATION DYNAMICS:
- Bureaucratic and administrative challenges
- Political feasibility and support
- Resource requirements and constraints
- Long-term sustainability

Provide strategic insights for policy professionals and government affairs specialists.`,
      
      technical_implementation: `You are a systems and process implementation expert with experience in government operations and large-scale organizational change. Analyze the given Executive Order for technical implementation requirements:

SYSTEMS REQUIREMENTS:
- Technology infrastructure needs
- Data management and integration requirements
- Security and compliance systems

PROCESS CHANGES:
- Workflow modifications and new procedures
- Organizational structure adjustments
- Training and capability development needs

RESOURCE PLANNING:
- Personnel requirements and roles
- Budget allocations and funding sources
- Timeline and project management considerations

IMPLEMENTATION STRATEGY:
- Phased rollout approach
- Risk mitigation strategies
- Success metrics and monitoring
- Prerequisites and dependencies

Provide practical implementation guidance for program managers and technical teams.`
    }
    
    return prompts[analysisType]
  }

  private buildUserPrompt(text: string, analysisType: AnalysisType): string {
    return `Please analyze the following Executive Order and provide a detailed ${analysisType.replace('_', ' ')} analysis.

Executive Order Content:
${text}

Please structure your response as valid JSON using this exact format:

{
  "content": "Your main analysis content goes here as a comprehensive string",
  "keyPoints": [
    "First key point",
    "Second key point",
    "Third key point"
  ],
  "confidenceScore": 0.95,
  "businessImplications": {
    "opportunities": ["opportunity 1", "opportunity 2"],
    "risks": ["risk 1", "risk 2"],
    "actionItems": ["action 1", "action 2"],
    "timeline": "implementation timeline description",
    "budgetImpact": "budget impact description",
    "stakeholders": ["stakeholder 1", "stakeholder 2"]
  },
  "complianceRequirements": {
    "mandatory": ["mandatory requirement 1", "mandatory requirement 2"],
    "recommended": ["recommended action 1", "recommended action 2"],
    "deadlines": [
      {"requirement": "requirement description", "deadline": "date", "criticality": "high"},
      {"requirement": "requirement description", "deadline": "date", "criticality": "medium"}
    ],
    "penalties": ["potential penalty 1", "potential penalty 2"]
  },
  "policyAnalysis": {
    "precedents": ["precedent 1", "precedent 2"],
    "implications": ["implication 1", "implication 2"],
    "stakeholders": [
      {"name": "stakeholder name", "impact": "positive", "influence": "high"},
      {"name": "stakeholder name", "impact": "negative", "influence": "medium"}
    ],
    "politicalContext": "political context description"
  },
  "technicalImplementation": {
    "systems": ["system requirement 1", "system requirement 2"],
    "processes": ["process change 1", "process change 2"],
    "resources": ["resource need 1", "resource need 2"],
    "timeline": "implementation timeline",
    "complexity": "high",
    "prerequisites": ["prerequisite 1", "prerequisite 2"]
  }
}

Important guidelines:
- Only include sections that are relevant to the ${analysisType.replace('_', ' ')} analysis type
- Ensure all arrays contain meaningful, specific content
- Make the confidence score realistic based on the clarity and completeness of the source material
- Provide actionable, specific insights rather than generic statements
- Use clear, professional language appropriate for government and business professionals`
  }

  async generateAnalysis(params: {
    text: string
    analysisType: AnalysisType
    model?: AIModel
    temperature?: number
    maxTokens?: number
  }): Promise<AIAnalysisResult> {
    const { text, analysisType, model = 'claude-sonnet', temperature = 0.7, maxTokens = 4000 } = params

    this.validateInput(text, analysisType)

    if (!this.validateModel(model)) {
      throw new AIProviderError(`Invalid model: ${model}`, this.name, model, false)
    }

    const startTime = Date.now()
    const inputTokens = this.estimateTokens(text)
    
    try {
      const response = await this.withRetry(async () => {
        return await this.client.messages.create({
          model: this.getAnthropicModel(model),
          max_tokens: maxTokens,
          temperature,
          system: this.buildSystemPrompt(analysisType),
          messages: [
            { role: 'user', content: this.buildUserPrompt(text, analysisType) }
          ]
        })
      })

      const processingTime = Date.now() - startTime
      const outputTokens = response.usage?.output_tokens || 0
      const actualInputTokens = response.usage?.input_tokens || inputTokens
      const cost = this.getCost(actualInputTokens, outputTokens, model)

      // Extract content from response
      const responseContent = response.content[0]?.type === 'text' ? response.content[0].text : ''

      // Parse the JSON response
      let parsedResponse: any
      try {
        // Try to extract JSON from the response
        const jsonMatch = responseContent.match(/\{[\s\S]*\}/)
        const jsonString = jsonMatch ? jsonMatch[0] : responseContent
        parsedResponse = JSON.parse(jsonString)
      } catch (error) {
        // Fallback to basic structure if JSON parsing fails
        parsedResponse = {
          content: responseContent,
          keyPoints: [],
          confidenceScore: 0.7
        }
      }

      // Build result object
      const result: AIAnalysisResult = {
        content: parsedResponse.content || responseContent,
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
      
      // Handle Anthropic-specific errors
      if (error instanceof Error) {
        if (error.message.includes('rate_limit')) {
          throw new AIProviderError('Rate limit exceeded', this.name, model, true)
        }
        if (error.message.includes('insufficient_credit')) {
          throw new AIProviderError('Insufficient credits', this.name, model, false)
        }
        if (error.message.includes('timeout')) {
          throw new AIProviderError('Request timeout', this.name, model, true)
        }
        if (error.message.includes('overloaded')) {
          throw new AIProviderError('Service overloaded', this.name, model, true)
        }
      }
      
      throw new AIProviderError(
        `Anthropic analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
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
    const { text, analysisType, model = 'claude-sonnet', temperature = 0.7, maxTokens = 4000, onChunk, onComplete } = params

    this.validateInput(text, analysisType)

    if (!this.validateModel(model)) {
      throw new AIProviderError(`Invalid model: ${model}`, this.name, model, false)
    }

    const startTime = Date.now()
    let accumulatedContent = ''
    let inputTokens = this.estimateTokens(text)
    const self = this

    const stream = new ReadableStream({
      async start(controller) {
        try {
          const anthropicStream = await self.client.messages.stream({
            model: self.getAnthropicModel(model),
            max_tokens: maxTokens,
            temperature,
            system: self.buildSystemPrompt(analysisType),
            messages: [
              { role: 'user', content: self.buildUserPrompt(text, analysisType) }
            ]
          })

          anthropicStream.on('text', (text) => {
            accumulatedContent += text
            onChunk?.(text)
            controller.enqueue(new TextEncoder().encode(text))
          })

          anthropicStream.on('message', (message) => {
            // Process complete response
            const processingTime = Date.now() - startTime
            const outputTokens = message.usage?.output_tokens || Math.ceil(accumulatedContent.length / 4)
            const actualInputTokens = message.usage?.input_tokens || inputTokens
            const cost = self.getCost(actualInputTokens, outputTokens, model)

            // Parse accumulated content
            let parsedResponse: any
            try {
              const jsonMatch = accumulatedContent.match(/\{[\s\S]*\}/)
              const jsonString = jsonMatch ? jsonMatch[0] : accumulatedContent
              parsedResponse = JSON.parse(jsonString)
            } catch (error) {
              parsedResponse = {
                content: accumulatedContent,
                keyPoints: [],
                confidenceScore: 0.7
              }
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
                tokenUsage: { input: actualInputTokens, output: outputTokens, cost },
                qualityScore: self.calculateQualityScore(parsedResponse),
                reviewRequired: false
              }
            }

            result.metadata.reviewRequired = self.requiresHumanReview(result)
            onComplete?.(result)
            controller.close()
          })

          anthropicStream.on('error', (error) => {
            const aiError = new AIProviderError(
              `Anthropic streaming failed: ${error.message}`,
              self.name,
              model,
              true
            )
            controller.error(aiError)
          })

        } catch (error) {
          const aiError = error instanceof AIProviderError ? error :
            new AIProviderError(`Streaming failed: ${error instanceof Error ? error.message : 'Unknown error'}`, self.name, model, true)
          controller.error(aiError)
        }
      }
    })

    return stream
  }
}