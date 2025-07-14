/**
 * Comprehensive Integration Test Suite
 * End-to-end testing of the complete EO-Digest AI system
 */

import { describe, test, expect, beforeAll, afterAll, jest } from '@jest/globals'
import { AnalysisEngine } from '../ai/analysis-engine'
import { WorkflowOrchestrator } from '../pipeline/workflow-orchestrator'
import { pipelineMonitor } from '../pipeline/monitor'
import { qualityAssuranceSystem } from '../ai/quality'
import { AnalysisType } from '../ai/types'

interface IntegrationTestResult {
  testName: string
  success: boolean
  duration: number
  slaCompliant: boolean
  errors: string[]
  warnings: string[]
  metrics: {
    totalAnalyses: number
    successRate: number
    averageQuality: number
    averageLatency: number
    totalCost: number
  }
}

export class IntegrationTestSuite {
  private analysisEngine: AnalysisEngine
  private orchestrator: WorkflowOrchestrator
  private testResults: IntegrationTestResult[] = []
  private testStartTime: number = 0

  constructor() {
    this.analysisEngine = new AnalysisEngine()
    this.orchestrator = new WorkflowOrchestrator({
      maxConcurrentJobs: 10,
      jobTimeoutMs: global.testConstants.SLA_TIMEOUT_MS,
      enableCaching: true,
      enableQualityControl: true
    })
  }

  /**
   * Run complete integration test suite
   */
  async runIntegrationTests(): Promise<{
    overall: boolean
    totalTests: number
    passed: number
    failed: number
    slaCompliance: number
    averageQuality: number
    results: IntegrationTestResult[]
  }> {
    console.log('🚀 Starting Comprehensive Integration Tests...')
    this.testStartTime = Date.now()

    try {
      // Initialize system
      await this.initializeSystem()

      // Run test categories
      await this.testEndToEndPipeline()
      await this.testMultiProviderIntegration()
      await this.testQualityValidation()
      await this.testErrorRecovery()
      await this.testCrossComponentIntegration()
      await this.testConcurrentProcessing()
      await this.testCachePerformance()
      await this.testMonitoringIntegration()

      // Calculate results
      const passed = this.testResults.filter(r => r.success).length
      const failed = this.testResults.length - passed
      const slaCompliant = this.testResults.filter(r => r.slaCompliant).length
      const slaCompliance = (slaCompliant / this.testResults.length) * 100

      const avgQuality = this.testResults.reduce((sum, r) => sum + r.metrics.averageQuality, 0) / this.testResults.length

      const summary = {
        overall: failed === 0,
        totalTests: this.testResults.length,
        passed,
        failed,
        slaCompliance,
        averageQuality: avgQuality,
        results: this.testResults
      }

      console.log('\\n📊 Integration Test Summary:')
      console.log(`Total Tests: ${summary.totalTests}`)
      console.log(`Passed: ${passed}`)
      console.log(`Failed: ${failed}`)
      console.log(`SLA Compliance: ${slaCompliance.toFixed(1)}%`)
      console.log(`Average Quality: ${avgQuality.toFixed(3)}`)
      console.log(`Total Duration: ${((Date.now() - this.testStartTime) / 1000).toFixed(2)}s`)

      return summary

    } finally {
      await this.cleanup()
    }
  }

  /**
   * Test 1: End-to-End Pipeline Processing
   */
  private async testEndToEndPipeline(): Promise<void> {
    const testName = 'End-to-End Pipeline Processing'
    console.log(`\\n🧪 ${testName}`)
    
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    let metrics = this.getEmptyMetrics()

    try {
      const testEO = global.testUtils.generateTestEO('e2e-test')
      
      // Submit full analysis job
      const analysisTypes: AnalysisType[] = [
        'summary',
        'govcon_impact', 
        'compliance',
        'policy_analysis',
        'technical_implementation'
      ]

      const jobId = await this.orchestrator.submitJob({
        executiveOrderId: testEO.id,
        analysisTypes,
        priority: 'high',
        metadata: {
          testName,
          executiveOrderText: testEO.text
        }
      })

      console.log(`   ✓ Job submitted: ${jobId}`)

      // Monitor job completion
      const job = await this.waitForJobCompletion(jobId, 30000) // 30 second timeout
      
      if (!job) {
        errors.push('Job not found after submission')
      } else if (job.status === 'failed') {
        errors.push(`Job failed: ${Object.values(job.errors || {}).join(', ')}`)
      } else if (job.status !== 'completed') {
        errors.push(`Job incomplete: ${job.status}`)
      } else {
        const completedCount = Object.keys(job.results).length
        console.log(`   ✓ Completed ${completedCount}/${analysisTypes.length} analyses`)
        
        // Validate results structure
        for (const [type, result] of Object.entries(job.results)) {
          if (!result.content || !result.keyPoints || result.confidenceScore < 0) {
            errors.push(`Invalid result structure for ${type}`)
          }
        }

        // Check quality scores
        const qualityScores = Object.values(job.results).map(r => r.metadata.qualityScore)
        const avgQuality = qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length
        
        if (avgQuality < global.testConstants.QUALITY_THRESHOLD) {
          warnings.push(`Average quality below threshold: ${avgQuality.toFixed(3)}`)
        }

        metrics = {
          totalAnalyses: completedCount,
          successRate: completedCount / analysisTypes.length,
          averageQuality: avgQuality,
          averageLatency: job.processingTime || 0,
          totalCost: job.totalCost || 0
        }
      }

    } catch (error) {
      errors.push(`Test execution error: ${error}`)
    }

    const duration = Date.now() - startTime
    const slaCompliant = duration <= global.testConstants.SLA_TIMEOUT_MS

    this.testResults.push({
      testName,
      success: errors.length === 0,
      duration,
      slaCompliant,
      errors,
      warnings,
      metrics
    })
  }

  /**
   * Test 2: Multi-Provider Integration
   */
  private async testMultiProviderIntegration(): Promise<void> {
    const testName = 'Multi-Provider Integration'
    console.log(`\\n🧪 ${testName}`)
    
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    let metrics = this.getEmptyMetrics()

    try {
      const testEO = global.testUtils.generateTestEO('multi-provider')
      
      // Test both OpenAI and Anthropic
      const openaiResult = await this.analysisEngine.generateSingleAnalysis({
        text: testEO.text,
        analysisType: 'summary',
        preferredProvider: 'openai'
      })

      const anthropicResult = await this.analysisEngine.generateSingleAnalysis({
        text: testEO.text,
        analysisType: 'summary',
        preferredProvider: 'anthropic'
      })

      console.log(`   ✓ OpenAI analysis completed`)
      console.log(`   ✓ Anthropic analysis completed`)

      // Validate both results
      if (!openaiResult.content || !anthropicResult.content) {
        errors.push('Provider results missing content')
      }

      // Compare quality
      const openaiQuality = openaiResult.metadata.qualityScore
      const anthropicQuality = anthropicResult.metadata.qualityScore
      
      if (Math.abs(openaiQuality - anthropicQuality) > 0.3) {
        warnings.push(`Large quality difference between providers: ${Math.abs(openaiQuality - anthropicQuality).toFixed(3)}`)
      }

      // Test cross-validation
      const validationResult = await qualityAssuranceSystem.assessQuality(
        openaiResult,
        'summary',
        {
          enableMultiModelValidation: true,
          useSecondaryProvider: 'anthropic',
          executiveOrderText: testEO.text
        }
      )

      if (validationResult.validation) {
        console.log(`   ✓ Cross-validation score: ${validationResult.validation.agreementScore.toFixed(3)}`)
        
        if (validationResult.validation.agreementScore < 0.7) {
          warnings.push(`Low cross-validation agreement: ${validationResult.validation.agreementScore.toFixed(3)}`)
        }
      }

      metrics = {
        totalAnalyses: 2,
        successRate: 1.0,
        averageQuality: (openaiQuality + anthropicQuality) / 2,
        averageLatency: (openaiResult.metadata.processingTimeMs + anthropicResult.metadata.processingTimeMs) / 2,
        totalCost: (openaiResult.metadata.tokenUsage.cost + anthropicResult.metadata.tokenUsage.cost)
      }

    } catch (error) {
      errors.push(`Multi-provider test error: ${error}`)
    }

    const duration = Date.now() - startTime
    const slaCompliant = duration <= global.testConstants.PERFORMANCE_THRESHOLD_MS

    this.testResults.push({
      testName,
      success: errors.length === 0,
      duration,
      slaCompliant,
      errors,
      warnings,
      metrics
    })
  }

  /**
   * Test 3: Quality Validation Workflow
   */
  private async testQualityValidation(): Promise<void> {
    const testName = 'Quality Validation Workflow'
    console.log(`\\n🧪 ${testName}`)
    
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    let metrics = this.getEmptyMetrics()

    try {
      const testEO = global.testUtils.generateTestEO('quality-test')
      
      // Generate analysis
      const analysisResult = await this.analysisEngine.generateSingleAnalysis({
        text: testEO.text,
        analysisType: 'govcon_impact'
      })

      // Run comprehensive quality assessment
      const qualityResult = await qualityAssuranceSystem.assessQuality(
        analysisResult,
        'govcon_impact',
        {
          enableMultiModelValidation: true,
          enableHumanReview: true,
          enableLearning: true,
          executiveOrderText: testEO.text,
          useSecondaryProvider: 'anthropic'
        }
      )

      console.log(`   ✓ Quality assessment completed`)
      console.log(`   ✓ Overall quality score: ${qualityResult.qualityAssessment.overall.overallScore.toFixed(3)}`)

      // Validate quality components
      const qa = qualityResult.qualityAssessment.overall
      if (qa.overallScore < 0 || qa.overallScore > 1) {
        errors.push(`Invalid quality score: ${qa.overallScore}`)
      }

      // Check dimension scores
      const dimensions = qa.dimensionScores
      for (const [dimension, score] of Object.entries(dimensions)) {
        if (score < 0 || score > 1) {
          errors.push(`Invalid dimension score for ${dimension}: ${score}`)
        }
      }

      // Test human review workflow
      if (qualityResult.humanReview.required) {
        console.log(`   ✓ Human review triggered: ${qualityResult.humanReview.priority}`)
        
        if (!qualityResult.humanReview.triggers || qualityResult.humanReview.triggers.length === 0) {
          warnings.push('Human review required but no triggers specified')
        }
      }

      // Test recommendation system
      if (!['approve', 'review', 'regenerate', 'escalate'].includes(qualityResult.recommendation.action)) {
        errors.push(`Invalid recommendation action: ${qualityResult.recommendation.action}`)
      }

      metrics = {
        totalAnalyses: 1,
        successRate: 1.0,
        averageQuality: qa.overallScore,
        averageLatency: analysisResult.metadata.processingTimeMs,
        totalCost: analysisResult.metadata.tokenUsage.cost
      }

    } catch (error) {
      errors.push(`Quality validation error: ${error}`)
    }

    const duration = Date.now() - startTime
    const slaCompliant = duration <= global.testConstants.PERFORMANCE_THRESHOLD_MS

    this.testResults.push({
      testName,
      success: errors.length === 0,
      duration,
      slaCompliant,
      errors,
      warnings,
      metrics
    })
  }

  /**
   * Test 4: Error Recovery and Retry Logic
   */
  private async testErrorRecovery(): Promise<void> {
    const testName = 'Error Recovery and Retry Logic'
    console.log(`\\n🧪 ${testName}`)
    
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    let metrics = this.getEmptyMetrics()

    try {
      const testEO = global.testUtils.generateTestEO('error-recovery')
      
      // Mock provider to fail initially
      const originalGenerate = this.analysisEngine.generateSingleAnalysis
      let attemptCount = 0
      
      this.analysisEngine.generateSingleAnalysis = async (params: any) => {
        attemptCount++
        if (attemptCount <= 2) {
          throw new Error(`Mock provider failure attempt ${attemptCount}`)
        }
        return originalGenerate.call(this.analysisEngine, params)
      }

      // Test retry mechanism
      const result = await this.analysisEngine.generateSingleAnalysis({
        text: testEO.text,
        analysisType: 'summary'
      })

      console.log(`   ✓ Recovery successful after ${attemptCount} attempts`)
      
      if (attemptCount < 3) {
        warnings.push(`Expected 3 attempts, got ${attemptCount}`)
      }

      // Restore original method
      this.analysisEngine.generateSingleAnalysis = originalGenerate

      metrics = {
        totalAnalyses: 1,
        successRate: 1.0,
        averageQuality: result.metadata.qualityScore,
        averageLatency: result.metadata.processingTimeMs,
        totalCost: result.metadata.tokenUsage.cost
      }

    } catch (error) {
      errors.push(`Error recovery test failed: ${error}`)
    }

    const duration = Date.now() - startTime
    const slaCompliant = duration <= global.testConstants.PERFORMANCE_THRESHOLD_MS

    this.testResults.push({
      testName,
      success: errors.length === 0,
      duration,
      slaCompliant,
      errors,
      warnings,
      metrics
    })
  }

  /**
   * Test 5: Cross-Component Integration
   */
  private async testCrossComponentIntegration(): Promise<void> {
    const testName = 'Cross-Component Integration'
    console.log(`\\n🧪 ${testName}`)
    
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    let metrics = this.getEmptyMetrics()

    try {
      const testEO = global.testUtils.generateTestEO('cross-component')
      
      // Test pipeline → analysis → quality → monitoring flow
      const jobId = await this.orchestrator.submitJob({
        executiveOrderId: testEO.id,
        analysisTypes: ['summary', 'govcon_impact'],
        priority: 'normal'
      })

      console.log(`   ✓ Job submitted through orchestrator`)

      // Monitor through pipeline monitor
      const initialMetrics = await pipelineMonitor.getMetrics()
      console.log(`   ✓ Pipeline metrics retrieved`)

      // Wait for completion
      const job = await this.waitForJobCompletion(jobId, 20000)
      
      if (!job || job.status !== 'completed') {
        errors.push('Cross-component job failed to complete')
      } else {
        console.log(`   ✓ Job completed through full pipeline`)
        
        // Verify monitoring captured the job
        const updatedMetrics = await pipelineMonitor.getMetrics()
        if (updatedMetrics.totalJobs <= initialMetrics.totalJobs) {
          warnings.push('Monitoring did not capture job execution')
        }

        // Test quality system integration
        const results = Object.values(job.results)
        if (results.length > 0) {
          const qualityResult = await qualityAssuranceSystem.assessQuality(
            results[0],
            'summary'
          )
          
          if (!qualityResult.qualityAssessment) {
            errors.push('Quality assessment failed for orchestrated job')
          } else {
            console.log(`   ✓ Quality assessment integrated successfully`)
          }
        }

        metrics = {
          totalAnalyses: Object.keys(job.results).length,
          successRate: Object.keys(job.results).length / 2,
          averageQuality: job.qualityScore?.overall || 0,
          averageLatency: job.processingTime || 0,
          totalCost: job.totalCost || 0
        }
      }

    } catch (error) {
      errors.push(`Cross-component test error: ${error}`)
    }

    const duration = Date.now() - startTime
    const slaCompliant = duration <= global.testConstants.PERFORMANCE_THRESHOLD_MS

    this.testResults.push({
      testName,
      success: errors.length === 0,
      duration,
      slaCompliant,
      errors,
      warnings,
      metrics
    })
  }

  /**
   * Test 6: Concurrent Processing
   */
  private async testConcurrentProcessing(): Promise<void> {
    const testName = 'Concurrent Processing'
    console.log(`\\n🧪 ${testName}`)
    
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    let metrics = this.getEmptyMetrics()

    try {
      const concurrentCount = 5
      const jobs: Promise<any>[] = []

      // Submit multiple jobs concurrently
      for (let i = 0; i < concurrentCount; i++) {
        const testEO = global.testUtils.generateTestEO(`concurrent-${i}`)
        
        const jobPromise = this.orchestrator.submitJob({
          executiveOrderId: testEO.id,
          analysisTypes: ['summary'],
          priority: 'normal'
        })
        
        jobs.push(jobPromise)
      }

      console.log(`   ✓ Submitted ${concurrentCount} concurrent jobs`)

      // Wait for all jobs to be submitted
      const jobIds = await Promise.all(jobs)
      console.log(`   ✓ All jobs submitted successfully`)

      // Wait for completion
      const completionPromises = jobIds.map(id => this.waitForJobCompletion(id, 25000))
      const completedJobs = await Promise.all(completionPromises)

      const successful = completedJobs.filter(job => job && job.status === 'completed').length
      const successRate = successful / concurrentCount

      console.log(`   ✓ Concurrent processing: ${successful}/${concurrentCount} successful`)

      if (successRate < 0.8) {
        errors.push(`Low concurrent success rate: ${successRate.toFixed(2)}`)
      }

      // Check for race conditions or data corruption
      const allResults = completedJobs.filter(job => job).map(job => job.results)
      const validResults = allResults.filter(result => result && Object.keys(result).length > 0)
      
      if (validResults.length !== successful) {
        errors.push('Data corruption detected in concurrent processing')
      }

      metrics = {
        totalAnalyses: successful,
        successRate,
        averageQuality: 0.8, // Placeholder
        averageLatency: 0,
        totalCost: 0
      }

    } catch (error) {
      errors.push(`Concurrent processing error: ${error}`)
    }

    const duration = Date.now() - startTime
    const slaCompliant = duration <= global.testConstants.PERFORMANCE_THRESHOLD_MS * 2 // Allow more time for concurrent

    this.testResults.push({
      testName,
      success: errors.length === 0,
      duration,
      slaCompliant,
      errors,
      warnings,
      metrics
    })
  }

  /**
   * Test 7: Cache Performance
   */
  private async testCachePerformance(): Promise<void> {
    const testName = 'Cache Performance'
    console.log(`\\n🧪 ${testName}`)
    
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    let metrics = this.getEmptyMetrics()

    try {
      const testEO = global.testUtils.generateTestEO('cache-test')
      
      // First request (cache miss)
      const firstStart = Date.now()
      const firstResult = await this.analysisEngine.generateSingleAnalysis({
        text: testEO.text,
        analysisType: 'summary',
        useCache: true
      })
      const firstDuration = Date.now() - firstStart

      console.log(`   ✓ First request (cache miss): ${firstDuration}ms`)

      // Second request (cache hit)
      const secondStart = Date.now()
      const secondResult = await this.analysisEngine.generateSingleAnalysis({
        text: testEO.text,
        analysisType: 'summary',
        useCache: true
      })
      const secondDuration = Date.now() - secondStart

      console.log(`   ✓ Second request (cache hit): ${secondDuration}ms`)

      // Verify cache effectiveness
      const speedImprovement = (firstDuration - secondDuration) / firstDuration
      if (speedImprovement < 0.5) {
        warnings.push(`Cache not effective: ${(speedImprovement * 100).toFixed(1)}% improvement`)
      } else {
        console.log(`   ✓ Cache performance: ${(speedImprovement * 100).toFixed(1)}% faster`)
      }

      // Verify content consistency
      if (firstResult.content !== secondResult.content) {
        errors.push('Cache returned different content')
      }

      metrics = {
        totalAnalyses: 2,
        successRate: 1.0,
        averageQuality: firstResult.metadata.qualityScore,
        averageLatency: (firstDuration + secondDuration) / 2,
        totalCost: firstResult.metadata.tokenUsage.cost // Only first request should have cost
      }

    } catch (error) {
      errors.push(`Cache performance test error: ${error}`)
    }

    const duration = Date.now() - startTime
    const slaCompliant = duration <= global.testConstants.PERFORMANCE_THRESHOLD_MS

    this.testResults.push({
      testName,
      success: errors.length === 0,
      duration,
      slaCompliant,
      errors,
      warnings,
      metrics
    })
  }

  /**
   * Test 8: Monitoring Integration
   */
  private async testMonitoringIntegration(): Promise<void> {
    const testName = 'Monitoring Integration'
    console.log(`\\n🧪 ${testName}`)
    
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    let metrics = this.getEmptyMetrics()

    try {
      // Start monitoring
      await pipelineMonitor.startMonitoring()
      
      // Get initial state
      const initialMetrics = await pipelineMonitor.getMetrics()
      const initialHealth = await pipelineMonitor.isHealthy()
      
      console.log(`   ✓ System health: ${initialHealth ? 'Healthy' : 'Unhealthy'}`)
      console.log(`   ✓ Initial metrics retrieved`)

      // Submit test job to generate metrics
      const testEO = global.testUtils.generateTestEO('monitoring-test')
      const jobId = await this.orchestrator.submitJob({
        executiveOrderId: testEO.id,
        analysisTypes: ['summary'],
        priority: 'normal'
      })

      // Wait for completion
      await this.waitForJobCompletion(jobId, 15000)

      // Check updated metrics
      const updatedMetrics = await pipelineMonitor.getMetrics()
      const updatedHealth = await pipelineMonitor.isHealthy()

      console.log(`   ✓ Updated metrics retrieved`)
      console.log(`   ✓ Final health: ${updatedHealth ? 'Healthy' : 'Unhealthy'}`)

      // Verify monitoring captured changes
      if (updatedMetrics.totalJobs <= initialMetrics.totalJobs) {
        warnings.push('Monitoring did not capture job execution')
      }

      // Test SLA metrics
      const slaMetrics = await pipelineMonitor.getSLAMetrics()
      if (!slaMetrics || typeof slaMetrics.slaComplianceRate !== 'number') {
        errors.push('SLA metrics not properly tracked')
      } else {
        console.log(`   ✓ SLA compliance rate: ${slaMetrics.slaComplianceRate.toFixed(1)}%`)
      }

      // Test alert system
      const alerts = await pipelineMonitor.getAlerts()
      console.log(`   ✓ Active alerts: ${alerts.length}`)

      metrics = {
        totalAnalyses: 1,
        successRate: 1.0,
        averageQuality: 0.8,
        averageLatency: 0,
        totalCost: 0
      }

    } catch (error) {
      errors.push(`Monitoring integration error: ${error}`)
    }

    const duration = Date.now() - startTime
    const slaCompliant = duration <= global.testConstants.PERFORMANCE_THRESHOLD_MS

    this.testResults.push({
      testName,
      success: errors.length === 0,
      duration,
      slaCompliant,
      errors,
      warnings,
      metrics
    })
  }

  /**
   * Utility: Wait for job completion
   */
  private async waitForJobCompletion(jobId: string, timeoutMs: number): Promise<any> {
    const startTime = Date.now()
    const pollInterval = 1000 // 1 second
    
    while (Date.now() - startTime < timeoutMs) {
      const job = await this.orchestrator.getJobStatus(jobId)
      
      if (!job) {
        return null
      }
      
      if (['completed', 'failed', 'cancelled'].includes(job.status)) {
        return job
      }
      
      await global.testUtils.waitFor(pollInterval)
    }
    
    return null // Timeout
  }

  /**
   * Utility: Get empty metrics structure
   */
  private getEmptyMetrics() {
    return {
      totalAnalyses: 0,
      successRate: 0,
      averageQuality: 0,
      averageLatency: 0,
      totalCost: 0
    }
  }

  /**
   * Initialize system for testing
   */
  private async initializeSystem(): Promise<void> {
    console.log('   🔧 Initializing system components...')
    
    try {
      await this.orchestrator.start()
      await pipelineMonitor.startMonitoring()
      
      // Warm up caches
      await global.testUtils.waitFor(1000)
      
      console.log('   ✓ System initialized successfully')
    } catch (error) {
      console.error('   ❌ System initialization failed:', error)
      throw error
    }
  }

  /**
   * Cleanup test resources
   */
  private async cleanup(): Promise<void> {
    console.log('\\n🧹 Cleaning up test resources...')
    
    try {
      await this.orchestrator.stop()
      pipelineMonitor.stopMonitoring()
      
      console.log('   ✓ Cleanup completed')
    } catch (error) {
      console.error('   ❌ Cleanup error:', error)
    }
  }
}

// Test runner
describe('Integration Test Suite', () => {
  let testSuite: IntegrationTestSuite

  beforeAll(async () => {
    testSuite = new IntegrationTestSuite()
  })

  afterAll(async () => {
    // Additional cleanup if needed
  })

  test('Complete Integration Test Suite', async () => {
    const results = await testSuite.runIntegrationTests()
    
    // Assertions
    expect(results.overall).toBe(true)
    expect(results.passed).toBeGreaterThan(0)
    expect(results.failed).toBe(0)
    expect(results.slaCompliance).toBeGreaterThanOrEqual(80)
    expect(results.averageQuality).toBeGreaterThanOrEqual(global.testConstants.QUALITY_THRESHOLD)
    
    // Log detailed results
    console.log('\\n📋 Detailed Test Results:')
    results.results.forEach(result => {
      console.log(`\\n${result.testName}:`)
      console.log(`  Success: ${result.success}`)
      console.log(`  Duration: ${result.duration}ms`)
      console.log(`  SLA Compliant: ${result.slaCompliant}`)
      console.log(`  Quality: ${result.metrics.averageQuality.toFixed(3)}`)
      
      if (result.errors.length > 0) {
        console.log(`  Errors: ${result.errors.join(', ')}`)
      }
      
      if (result.warnings.length > 0) {
        console.log(`  Warnings: ${result.warnings.join(', ')}`)
      }
    })
  }, 300000) // 5 minute timeout for full integration suite
})

export { IntegrationTestSuite }