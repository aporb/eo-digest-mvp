import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals'
import { AnalysisEngine, ParallelExecutionResult } from '../analysis-engine'
import { AnalysisType, AIAnalysisResult } from '../types'

// Mock dependencies
jest.mock('../providers/openai')
jest.mock('../providers/anthropic')
jest.mock('../prompt-engine')
jest.mock('@prisma/client')

describe('AnalysisEngine Enhanced Orchestration', () => {
  let analysisEngine: AnalysisEngine

  beforeEach(() => {
    jest.clearAllMocks()
    analysisEngine = new AnalysisEngine()
  })

  afterEach(() => {
    analysisEngine.removeAllListeners()
    analysisEngine.cleanup() // Clean up timeouts to prevent memory leaks
  })

  describe('Parallel Analysis Orchestration', () => {
    test('should orchestrate all 5 analysis types in parallel', async () => {
      const mockExecutiveOrderText = `
        EXECUTIVE ORDER 14028
        Improving the Nation's Cybersecurity
        
        By the authority vested in me as President by the Constitution and the laws of the United States of America, it is hereby ordered as follows:
        
        Section 1. Policy. The United States faces persistent and increasingly sophisticated malicious cyber campaigns that threaten the public sector, the private sector, and ultimately the American people's security and privacy.
      `

      const result = await analysisEngine.orchestrateParallelAnalysis({
        executiveOrderId: 'test-eo-123',
        text: mockExecutiveOrderText,
        priority: 'normal'
      })

      expect(result).toBeDefined()
      expect(result.jobId).toBeDefined()
      expect(result.results).toBeDefined()
      expect(result.qualityScore).toBeDefined()
      expect(result.slaCompliant).toBe(true)
      
      // Verify all 5 analysis types were processed
      const expectedTypes: AnalysisType[] = ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
      expectedTypes.forEach(type => {
        expect(result.results[type]).toBeDefined()
      })
    }, 30000) // 30 second timeout for integration test

    test('should handle partial failures gracefully', async () => {
      // Mock one provider to fail
      const mockText = 'Test executive order text for failure handling'
      
      // Mock the analysis engine to simulate partial failure
      jest.spyOn(analysisEngine as any, 'generateSingleAnalysisWithProvider')
        .mockImplementationOnce(() => Promise.reject(new Error('Provider failure')))
        .mockImplementation(() => Promise.resolve(createMockAnalysisResult()))

      const result = await analysisEngine.orchestrateParallelAnalysis({
        executiveOrderId: 'test-eo-456',
        text: mockText,
        analysisTypes: ['summary', 'govcon_impact'],
        priority: 'normal'
      })

      expect(result).toBeDefined()
      expect(result.results['summary']).toBeDefined()
      expect(result.results['govcon_impact']).toBeDefined()
      
      // Should have fallback results even for failed analyses
      expect(result.results['summary'].metadata.qualityScore).toBeGreaterThanOrEqual(0)
    })

    test('should respect SLA deadlines', async () => {
      const shortDeadline = new Date(Date.now() + 1000) // 1 second
      const mockText = 'Test executive order text'

      const startTime = Date.now()
      
      try {
        await analysisEngine.orchestrateParallelAnalysis({
          executiveOrderId: 'test-eo-789',
          text: mockText,
          deadline: shortDeadline,
          priority: 'urgent'
        })
      } catch (error) {
        const endTime = Date.now()
        const duration = endTime - startTime
        
        // Should fail quickly due to SLA timeout
        expect(duration).toBeLessThan(5000) // Should fail within 5 seconds
        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toContain('SLA')
      }
    })
  })

  describe('Quality Validation Pipeline', () => {
    test('should calculate comprehensive quality scores', async () => {
      const mockResults: Record<AnalysisType, AIAnalysisResult> = {
        summary: createMockAnalysisResult('summary', 0.9),
        govcon_impact: createMockAnalysisResult('govcon_impact', 0.85),
        compliance: createMockAnalysisResult('compliance', 0.8),
        policy_analysis: createMockAnalysisResult('policy_analysis', 0.9),
        technical_implementation: createMockAnalysisResult('technical_implementation', 0.75)
      }

      const qualityScore = await (analysisEngine as any).calculateAggregatedQuality(
        mockResults,
        Object.keys(mockResults) as AnalysisType[]
      )

      expect(qualityScore.overall).toBeGreaterThan(0.8)
      expect(qualityScore.completeness).toBeGreaterThan(0.7)
      expect(qualityScore.accuracy).toBeGreaterThan(0.7)
      expect(qualityScore.confidence).toBeGreaterThan(0.8)
      expect(qualityScore.coherence).toBeGreaterThan(0.7)
      expect(qualityScore.timeliness).toBe(1.0)
    })

    test('should trigger human review for low quality scores', async () => {
      const lowQualityResults: Record<AnalysisType, AIAnalysisResult> = {
        summary: createMockAnalysisResult('summary', 0.5),
        govcon_impact: createMockAnalysisResult('govcon_impact', 0.4),
        compliance: createMockAnalysisResult('compliance', 0.3),
        policy_analysis: createMockAnalysisResult('policy_analysis', 0.5),
        technical_implementation: createMockAnalysisResult('technical_implementation', 0.4)
      }

      const qualityScore = await (analysisEngine as any).calculateAggregatedQuality(
        lowQualityResults,
        Object.keys(lowQualityResults) as AnalysisType[]
      )

      expect(qualityScore.requiresHumanReview).toBe(true)
      expect(qualityScore.reviewReasons.length).toBeGreaterThan(0)
      expect(qualityScore.overall).toBeLessThan(0.85)
    })

    test('should detect analysis conflicts', async () => {
      const conflictingResults: Record<AnalysisType, AIAnalysisResult> = {
        summary: {
          ...createMockAnalysisResult('summary'),
          content: 'This executive order brings significant benefits and opportunities'
        },
        govcon_impact: {
          ...createMockAnalysisResult('govcon_impact'),
          content: 'This order poses major risks and threats to business operations'
        },
        compliance: createMockAnalysisResult('compliance'),
        policy_analysis: createMockAnalysisResult('policy_analysis'),
        technical_implementation: createMockAnalysisResult('technical_implementation')
      }

      const hasConflicts = (analysisEngine as any).detectAnalysisConflicts(conflictingResults)
      expect(hasConflicts).toBe(true)
    })
  })

  describe('Provider Intelligence and Routing', () => {
    test('should select optimal providers for different analysis types', () => {
      const summaryStrategy = (analysisEngine as any).selectProviderForAnalysis('summary', 1)
      const complianceStrategy = (analysisEngine as any).selectProviderForAnalysis('compliance', 1)
      const techStrategy = (analysisEngine as any).selectProviderForAnalysis('technical_implementation', 1)

      expect(summaryStrategy.provider).toBe('openai')
      expect(complianceStrategy.provider).toBe('anthropic')
      expect(techStrategy.provider).toBe('openai')
      
      // Check that retry attempts use secondary providers
      const summaryRetry = (analysisEngine as any).selectProviderForAnalysis('summary', 2)
      expect(summaryRetry.provider).toBe('anthropic')
    })

    test('should implement retry logic with exponential backoff', async () => {
      const mockText = 'Test executive order for retry logic'
      
      // Mock to fail first two attempts, succeed on third
      let attemptCount = 0
      jest.spyOn(analysisEngine as any, 'generateAnalysisWithPromptEngine')
        .mockImplementation(() => {
          attemptCount++
          if (attemptCount < 3) {
            return Promise.reject(new Error('Temporary failure'))
          }
          return Promise.resolve({ result: createMockAnalysisResult() })
        })

      const startTime = Date.now()
      
      const result = await (analysisEngine as any).generateSingleAnalysisWithProvider({
        text: mockText,
        analysisType: 'summary',
        priority: 'normal',
        useCache: false,
        attempt: 1
      })

      const duration = Date.now() - startTime
      
      expect(result).toBeDefined()
      expect(attemptCount).toBe(3) // Should have made 3 attempts
      expect(duration).toBeGreaterThan(1000) // Should have backoff delays
    })
  })

  describe('Performance and Statistics Tracking', () => {
    test('should track processing statistics accurately', async () => {
      const initialStats = analysisEngine.getProcessingStats()
      
      const mockResult: ParallelExecutionResult = {
        jobId: 'test-job-123',
        results: {
          summary: createMockAnalysisResult('summary', 0.9)
        },
        qualityScore: {
          overall: 0.9,
          completeness: 0.9,
          accuracy: 0.9,
          confidence: 0.9,
          coherence: 0.9,
          timeliness: 1.0,
          requiresHumanReview: false,
          reviewReasons: []
        },
        processingTime: 5000,
        totalCost: 0.05,
        slaCompliant: true,
        humanReviewRequired: false,
        providerUsage: { openai: 1, anthropic: 0 }
      }

      // Simulate processing completion
      ;(analysisEngine as any).updateProcessingStats(mockResult)
      
      const updatedStats = analysisEngine.getProcessingStats()
      
      expect(updatedStats.totalProcessed).toBe(initialStats.totalProcessed + 1)
      expect(updatedStats.successRate).toBeGreaterThanOrEqual(initialStats.successRate)
    })

    test('should maintain active job tracking', () => {
      const activeJobs = analysisEngine.getActiveJobs()
      expect(Array.isArray(activeJobs)).toBe(true)
      
      // Test job status retrieval
      const nonExistentJob = analysisEngine.getJobStatus('non-existent-job')
      expect(nonExistentJob).toBeNull()
    })
  })

  describe('Integration with Prompt Engine', () => {
    test('should integrate with prompt engine for template processing', async () => {
      const mockText = 'Test executive order text'
      
      const result = await analysisEngine.generateAnalysisWithPromptEngine({
        executiveOrderText: mockText,
        analysisType: 'summary',
        priority: 'normal'
      })

      expect(result.result).toBeDefined()
      expect(result.promptMetadata).toBeDefined()
      expect(result.promptMetadata.templateUsed).toBe('summary')
    })
  })

  describe('Error Handling and Recovery', () => {
    test('should handle provider failures gracefully', async () => {
      // Mock all providers to be unavailable
      jest.spyOn(analysisEngine as any, 'providers', 'get')
        .mockReturnValue(new Map())

      const mockText = 'Test executive order text'
      
      try {
        await analysisEngine.generateSingleAnalysis({
          text: mockText,
          analysisType: 'summary'
        })
      } catch (error) {
        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toContain('not available')
      }
    })

    test('should create fallback results for failed analyses', () => {
      const fallbackResult = (analysisEngine as any).createFallbackResult('summary', 'Test error')
      
      expect(fallbackResult.content).toContain('Analysis failed')
      expect(fallbackResult.confidenceScore).toBe(0.0)
      expect(fallbackResult.metadata.reviewRequired).toBe(true)
      expect(fallbackResult.metadata.qualityScore).toBe(0.0)
    })
  })
})

// Helper function to create mock analysis results
function createMockAnalysisResult(
  analysisType: AnalysisType = 'summary',
  qualityScore: number = 0.8
): AIAnalysisResult {
  const baseResult: AIAnalysisResult = {
    content: `Mock ${analysisType} analysis content for testing purposes`,
    keyPoints: [
      'Key point 1',
      'Key point 2',
      'Key point 3'
    ],
    confidenceScore: qualityScore,
    metadata: {
      modelUsed: 'gpt-4o',
      processingTimeMs: 2000,
      tokenUsage: {
        input: 500,
        output: 200,
        cost: 0.01
      },
      qualityScore,
      reviewRequired: qualityScore < 0.85
    }
  }

  // Add type-specific fields
  switch (analysisType) {
    case 'govcon_impact':
      baseResult.businessImplications = {
        opportunities: ['Opportunity 1', 'Opportunity 2'],
        risks: ['Risk 1', 'Risk 2'],
        actionItems: ['Action 1', 'Action 2'],
        timeline: '6-12 months'
      }
      break
    
    case 'compliance':
      baseResult.complianceRequirements = {
        mandatory: ['Requirement 1', 'Requirement 2'],
        recommended: ['Recommendation 1'],
        deadlines: [
          {
            requirement: 'Requirement 1',
            deadline: '2024-12-31',
            criticality: 'high' as const
          }
        ]
      }
      break
    
    case 'policy_analysis':
      baseResult.policyAnalysis = {
        precedents: ['Precedent 1', 'Precedent 2'],
        implications: ['Implication 1', 'Implication 2'],
        stakeholders: [
          {
            name: 'Stakeholder 1',
            impact: 'positive' as const,
            influence: 'high' as const
          }
        ],
        politicalContext: 'Test political context'
      }
      break
    
    case 'technical_implementation':
      baseResult.technicalImplementation = {
        systems: ['System 1', 'System 2'],
        processes: ['Process 1', 'Process 2'],
        resources: ['Resource 1', 'Resource 2'],
        timeline: '3-6 months',
        complexity: 'medium' as const,
        prerequisites: ['Prerequisite 1']
      }
      break
  }

  return baseResult
}