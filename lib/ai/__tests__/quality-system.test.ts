import { describe, it, expect, beforeEach, afterEach, jest } from '@jest/globals'
import { qualityAssuranceSystem, continuousLearningSystem } from '../quality'
import { AIAnalysisResult, AnalysisType } from '../types'

// Mock analysis result for testing
const mockAnalysisResult: AIAnalysisResult = {
  content: 'This is a comprehensive analysis of the executive order focusing on government contracting impacts.',
  keyPoints: [
    'New procurement requirements for federal agencies',
    'Enhanced transparency in contract awards',
    'Streamlined processes for small businesses'
  ],
  confidenceScore: 0.85,
  businessImplications: {
    opportunities: [
      'Increased opportunities for small businesses',
      'Enhanced market transparency'
    ],
    risks: [
      'Compliance burden for larger contractors',
      'Potential delays in procurement processes'
    ],
    actionItems: [
      'Review current compliance procedures',
      'Update contract templates'
    ],
    timeline: '6-12 months for full implementation'
  },
  metadata: {
    modelUsed: 'gpt-4o',
    processingTimeMs: 45000,
    tokenUsage: {
      input: 2500,
      output: 1200,
      cost: 0.25
    },
    qualityScore: 0.82,
    reviewRequired: false
  }
}

const mockExecutiveOrderText = `
Executive Order on Enhancing Government Procurement Transparency

Section 1. Purpose
This order aims to increase transparency in federal procurement processes...

Section 2. Requirements  
All federal agencies shall implement enhanced reporting requirements...

Section 3. Timeline
These provisions shall take effect within 180 days...
`

describe('Quality Assurance System Integration', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterEach(() => {
    continuousLearningSystem.cleanup() // Clean up intervals to prevent memory leaks
  })

  describe('Integrated Quality Assessment', () => {
    it('should perform comprehensive quality assessment with all components', async () => {
      const result = await qualityAssuranceSystem.assessQuality(
        mockAnalysisResult,
        'govcon_impact',
        {
          enableMultiModelValidation: true,
          enableHumanReview: true,
          enableLearning: true,
          executiveOrderText: mockExecutiveOrderText,
          executiveOrderId: 'EO-2024-001',
          useSecondaryProvider: 'anthropic'
        }
      )

      // Verify result structure
      expect(result).toMatchObject({
        analysisResult: mockAnalysisResult,
        analysisType: 'govcon_impact',
        qualityAssessment: expect.objectContaining({
          overall: expect.objectContaining({
            overallScore: expect.any(Number),
            dimensionScores: expect.objectContaining({
              content: expect.any(Number),
              structure: expect.any(Number),
              consistency: expect.any(Number),
              temporal: expect.any(Number),
              actionability: expect.any(Number)
            }),
            humanReviewRequired: expect.any(Boolean)
          })
        }),
        humanReview: expect.objectContaining({
          required: expect.any(Boolean),
          priority: expect.stringMatching(/urgent|high|normal|low/),
          triggers: expect.any(Array),
          estimatedTime: expect.any(Number)
        }),
        analytics: expect.objectContaining({
          recorded: expect.any(Boolean),
          feedbackProcessed: expect.any(Boolean)
        }),
        learning: expect.objectContaining({
          feedbackSubmitted: expect.any(Boolean),
          optimizationTriggered: expect.any(Boolean)
        }),
        recommendation: expect.objectContaining({
          action: expect.stringMatching(/approve|review|regenerate|escalate/),
          confidence: expect.any(Number),
          reasoning: expect.any(Array)
        })
      })

      // Verify quality scores are within valid range
      expect(result.qualityAssessment.overall.overallScore).toBeGreaterThanOrEqual(0)
      expect(result.qualityAssessment.overall.overallScore).toBeLessThanOrEqual(1)

      // Verify dimension scores
      Object.values(result.qualityAssessment.overall.dimensionScores).forEach(score => {
        expect(score).toBeGreaterThanOrEqual(0)
        expect(score).toBeLessThanOrEqual(1)
      })
    }, 30000) // 30 second timeout for integration test

    it('should handle quality assessment without multi-model validation', async () => {
      const result = await qualityAssuranceSystem.assessQuality(
        mockAnalysisResult,
        'summary',
        {
          enableMultiModelValidation: false,
          enableHumanReview: true,
          enableLearning: false
        }
      )

      expect(result.validation).toBeNull()
      expect(result.qualityAssessment).toBeDefined()
      expect(result.humanReview).toBeDefined()
      expect(result.analytics.recorded).toBe(true)
      expect(result.learning.feedbackSubmitted).toBe(false)
    })

    it('should generate appropriate recommendations based on quality scores', async () => {
      // Test with high quality analysis
      const highQualityResult = {
        ...mockAnalysisResult,
        confidenceScore: 0.95,
        metadata: {
          ...mockAnalysisResult.metadata,
          qualityScore: 0.93
        }
      }

      const result = await qualityAssuranceSystem.assessQuality(
        highQualityResult,
        'compliance',
        { enableMultiModelValidation: false }
      )

      expect(result.recommendation.action).toBe('approve')
      expect(result.recommendation.confidence).toBeGreaterThan(0.8)
    })

    it('should trigger human review for low quality analyses', async () => {
      // Test with low quality analysis
      const lowQualityResult = {
        ...mockAnalysisResult,
        content: 'Short analysis.',
        keyPoints: ['Single point'],
        confidenceScore: 0.45,
        metadata: {
          ...mockAnalysisResult.metadata,
          qualityScore: 0.42,
          reviewRequired: true
        }
      }

      const result = await qualityAssuranceSystem.assessQuality(
        lowQualityResult,
        'policy_analysis',
        {
          enableHumanReview: true,
          enableMultiModelValidation: false
        }
      )

      expect(result.humanReview.required).toBe(true)
      expect(result.humanReview.priority).toMatch(/high|urgent/)
      expect(result.recommendation.action).toMatch(/review|regenerate|escalate/)
    })
  })

  describe('Quality Dashboard Generation', () => {
    it('should generate comprehensive quality dashboard', async () => {
      const dashboard = await qualityAssuranceSystem.generateQualityDashboard()

      expect(dashboard).toMatchObject({
        overview: expect.objectContaining({
          currentPeriod: expect.objectContaining({
            totalAnalyses: expect.any(Number),
            averageQuality: expect.any(Number),
            humanReviewRate: expect.any(Number),
            slaCompliance: expect.any(Number),
            costPerAnalysis: expect.any(Number)
          }),
          previousPeriod: expect.objectContaining({
            totalAnalyses: expect.any(Number),
            averageQuality: expect.any(Number),
            humanReviewRate: expect.any(Number),
            slaCompliance: expect.any(Number),
            costPerAnalysis: expect.any(Number)
          }),
          changes: expect.objectContaining({
            analysisVolume: expect.any(Number),
            qualityChange: expect.any(Number),
            reviewRateChange: expect.any(Number),
            slaChange: expect.any(Number),
            costChange: expect.any(Number)
          })
        }),
        trends: expect.any(Array),
        modelComparison: expect.any(Array),
        humanReviewInsights: expect.any(Object),
        predictions: expect.any(Array),
        alerts: expect.any(Array),
        recommendations: expect.any(Array)
      })
    })
  })

  describe('System Status and Health', () => {
    it('should provide comprehensive system status', () => {
      const status = qualityAssuranceSystem.getSystemStatus()

      expect(status).toMatchObject({
        multiModelValidator: expect.objectContaining({
          stats: expect.any(Object),
          cacheStats: expect.any(Object)
        }),
        qualityScorer: expect.objectContaining({
          stats: expect.any(Object),
          config: expect.any(Object)
        }),
        humanReviewSystem: expect.objectContaining({
          queueStatus: expect.any(Object),
          reviewerStats: expect.any(Object),
          systemStats: expect.any(Object)
        }),
        qualityAnalytics: expect.objectContaining({
          summary: expect.any(Object),
          config: expect.any(Object)
        }),
        learningSystem: expect.objectContaining({
          stats: expect.any(Object),
          config: expect.any(Object)
        })
      })
    })
  })

  describe('Quality Predictions', () => {
    it('should generate quality predictions for analysis types', async () => {
      const predictions = await qualityAssuranceSystem.getQualityPredictions('govcon_impact')

      expect(Array.isArray(predictions)).toBe(true)
      
      if (predictions.length > 0) {
        predictions.forEach(prediction => {
          expect(prediction).toMatchObject({
            analysisType: 'govcon_impact',
            predictedQuality: expect.objectContaining({
              average: expect.any(Number),
              median: expect.any(Number),
              standardDeviation: expect.any(Number)
            }),
            confidenceLevel: expect.any(Number),
            riskFactors: expect.any(Array),
            recommendations: expect.any(Array),
            optimizedSettings: expect.objectContaining({
              provider: expect.stringMatching(/openai|anthropic/),
              model: expect.any(String),
              temperature: expect.any(Number),
              maxTokens: expect.any(Number)
            })
          })
        })
      }
    })
  })

  describe('Configuration Management', () => {
    it('should allow quality configuration updates', () => {
      const newConfig = {
        scoringWeights: {
          weights: {
            content: 0.35,
            structure: 0.25,
            consistency: 0.2,
            temporal: 0.1,
            actionability: 0.1
          }
        }
      }

      expect(() => {
        qualityAssuranceSystem.updateQualityConfiguration(newConfig)
      }).not.toThrow()
    })
  })

  describe('Data Export', () => {
    it('should export quality data in JSON format', async () => {
      const exportData = await qualityAssuranceSystem.exportQualityData('json')

      expect(typeof exportData).toBe('string')
      
      const parsed = JSON.parse(exportData)
      expect(parsed).toMatchObject({
        timestamp: expect.any(String),
        dashboard: expect.any(Object),
        system: expect.any(Object),
        metadata: expect.objectContaining({
          format: 'json',
          version: expect.any(String),
          exportedBy: 'quality-assurance-system'
        })
      })
    })
  })

  describe('Error Handling', () => {
    it('should handle invalid analysis results gracefully', async () => {
      const invalidResult = {
        ...mockAnalysisResult,
        content: '', // Empty content
        keyPoints: [], // No key points
        confidenceScore: -1 // Invalid confidence score
      }

      const result = await qualityAssuranceSystem.assessQuality(
        invalidResult as AIAnalysisResult,
        'summary'
      )

      // Should still return a valid result structure
      expect(result).toMatchObject({
        analysisResult: invalidResult,
        analysisType: 'summary',
        qualityAssessment: expect.any(Object),
        humanReview: expect.any(Object),
        recommendation: expect.any(Object)
      })

      // Should recommend regeneration for invalid results
      expect(result.recommendation.action).toMatch(/regenerate|review/)
    })

    it('should handle missing optional parameters', async () => {
      const result = await qualityAssuranceSystem.assessQuality(
        mockAnalysisResult,
        'technical_implementation'
        // No options provided
      )

      expect(result).toBeDefined()
      expect(result.validation).toBeNull() // No multi-model validation without secondary provider
      expect(result.qualityAssessment).toBeDefined()
    })
  })

  describe('Performance Considerations', () => {
    it('should complete quality assessment within reasonable time', async () => {
      const startTime = Date.now()
      
      await qualityAssuranceSystem.assessQuality(
        mockAnalysisResult,
        'govcon_impact',
        { enableMultiModelValidation: false } // Disable for speed
      )
      
      const duration = Date.now() - startTime
      expect(duration).toBeLessThan(5000) // Should complete within 5 seconds
    })
  })

  describe('Integration with Analysis Engine', () => {
    it('should integrate seamlessly with analysis results from different providers', async () => {
      // Test with OpenAI result
      const openaiResult = {
        ...mockAnalysisResult,
        metadata: {
          ...mockAnalysisResult.metadata,
          modelUsed: 'gpt-4o'
        }
      }

      const openaiAssessment = await qualityAssuranceSystem.assessQuality(
        openaiResult,
        'compliance',
        { enableMultiModelValidation: false }
      )

      expect(openaiAssessment).toBeDefined()

      // Test with Anthropic result
      const anthropicResult = {
        ...mockAnalysisResult,
        metadata: {
          ...mockAnalysisResult.metadata,
          modelUsed: 'claude-sonnet'
        }
      }

      const anthropicAssessment = await qualityAssuranceSystem.assessQuality(
        anthropicResult,
        'compliance',
        { enableMultiModelValidation: false }
      )

      expect(anthropicAssessment).toBeDefined()

      // Both should have valid quality assessments
      expect(openaiAssessment.qualityAssessment).toBeDefined()
      expect(anthropicAssessment.qualityAssessment).toBeDefined()
    })
  })
})

describe('Component Integration Tests', () => {
  describe('Multi-Model Validator Integration', () => {
    it('should validate cross-model agreement scoring', async () => {
      // This would test the actual cross-model validation
      // For now, we test the interface
      const result = await qualityAssuranceSystem.assessQuality(
        mockAnalysisResult,
        'govcon_impact',
        {
          enableMultiModelValidation: true,
          useSecondaryProvider: 'anthropic',
          executiveOrderText: mockExecutiveOrderText
        }
      )

      if (result.validation) {
        expect(result.validation.agreementScore).toBeGreaterThanOrEqual(0)
        expect(result.validation.agreementScore).toBeLessThanOrEqual(1)
        expect(Array.isArray(result.validation.conflicts)).toBe(true)
      }
    })
  })

  describe('Human Review System Integration', () => {
    it('should properly assess review requirements', async () => {
      const result = await qualityAssuranceSystem.assessQuality(
        mockAnalysisResult,
        'policy_analysis',
        { enableHumanReview: true }
      )

      expect(result.humanReview).toMatchObject({
        required: expect.any(Boolean),
        priority: expect.stringMatching(/urgent|high|normal|low/),
        triggers: expect.any(Array),
        estimatedTime: expect.any(Number)
      })

      if (result.humanReview.required) {
        expect(result.humanReview.reviewRequest).toBeDefined()
      }
    })
  })

  describe('Learning System Integration', () => {
    it('should process feedback and trigger optimizations', async () => {
      const result = await qualityAssuranceSystem.assessQuality(
        mockAnalysisResult,
        'summary',
        { enableLearning: true }
      )

      expect(result.learning).toMatchObject({
        feedbackSubmitted: expect.any(Boolean),
        optimizationTriggered: expect.any(Boolean)
      })
    })
  })
})

describe('End-to-End Quality Workflow', () => {
  it('should complete full quality workflow from analysis to recommendation', async () => {
    // Step 1: Assess quality
    const assessment = await qualityAssuranceSystem.assessQuality(
      mockAnalysisResult,
      'govcon_impact',
      {
        enableMultiModelValidation: true,
        enableHumanReview: true,
        enableLearning: true,
        executiveOrderText: mockExecutiveOrderText,
        executiveOrderId: 'EO-2024-TEST',
        useSecondaryProvider: 'anthropic'
      }
    )

    expect(assessment).toBeDefined()

    // Step 2: If human review is required, simulate review completion
    if (assessment.humanReview.required && assessment.humanReview.reviewRequest) {
      const reviewCompletion = await qualityAssuranceSystem.processReviewCompletion(
        assessment.humanReview.reviewRequest.id,
        {
          approvalStatus: 'approved',
          issues: [],
          feedback: [
            {
              category: 'positive',
              text: 'Good analysis quality',
              impact: 'medium',
              actionable: false
            }
          ],
          recommendations: ['Continue with current approach'],
          reviewerComments: 'Analysis meets quality standards'
        }
      )

      expect(reviewCompletion).toBe(true)
    }

    // Step 3: Generate dashboard to verify data integration
    const dashboard = await qualityAssuranceSystem.generateQualityDashboard()
    expect(dashboard).toBeDefined()

    // Step 4: Check system status
    const status = qualityAssuranceSystem.getSystemStatus()
    expect(status).toBeDefined()

    // Verify the full workflow completed successfully
    expect(assessment.recommendation).toMatchObject({
      action: expect.stringMatching(/approve|review|regenerate|escalate/),
      confidence: expect.any(Number),
      reasoning: expect.any(Array)
    })
  }, 60000) // 60 second timeout for full workflow test
})