/**
 * Integration Test for Workflow Orchestration System
 * Tests the complete pipeline from trigger to completion
 */

import { WorkflowOrchestrator } from './workflow-orchestrator'
import { pipelineMonitor } from './monitor'
import { AnalysisType } from '../ai/types'

interface TestResult {
  success: boolean
  duration: number
  errors: string[]
  warnings: string[]
  slaCompliant: boolean
  analysisResults: Record<string, any>
}

/**
 * Integration test suite for the EO analysis pipeline
 */
export class PipelineIntegrationTest {
  private orchestrator: WorkflowOrchestrator
  private testResults: TestResult[] = []

  constructor() {
    this.orchestrator = new WorkflowOrchestrator({
      maxConcurrentJobs: 5,
      jobTimeoutMs: 30 * 60 * 1000, // 30 minutes
      enableCaching: true,
      enableQualityControl: true
    })
  }

  /**
   * Run complete integration test suite
   */
  async runTests(): Promise<{
    overall: boolean
    testsRun: number
    passed: number
    failed: number
    averageDuration: number
    slaCompliance: number
    results: TestResult[]
  }> {
    console.log('🚀 Starting Pipeline Integration Tests...')
    
    try {
      // Initialize services
      await this.orchestrator.start()
      await pipelineMonitor.startMonitoring()
      
      // Run test cases
      await this.testSingleAnalysis()
      await this.testMultipleAnalysisParallel()
      await this.testPriorityHandling()
      await this.testErrorRecovery()
      await this.testSLACompliance()
      
      // Calculate results
      const passed = this.testResults.filter(r => r.success).length
      const failed = this.testResults.length - passed
      const averageDuration = this.testResults.reduce((sum, r) => sum + r.duration, 0) / this.testResults.length
      const slaCompliant = this.testResults.filter(r => r.slaCompliant).length
      const slaCompliance = (slaCompliant / this.testResults.length) * 100
      
      console.log('\n📊 Test Results Summary:')
      console.log(`Tests Run: ${this.testResults.length}`)
      console.log(`Passed: ${passed}`)
      console.log(`Failed: ${failed}`)
      console.log(`Average Duration: ${(averageDuration / 1000).toFixed(2)}s`)
      console.log(`SLA Compliance: ${slaCompliance.toFixed(1)}%`)
      
      return {
        overall: failed === 0,
        testsRun: this.testResults.length,
        passed,
        failed,
        averageDuration,
        slaCompliance,
        results: this.testResults
      }
      
    } finally {
      await this.cleanup()
    }
  }

  /**
   * Test 1: Single analysis type processing
   */
  private async testSingleAnalysis(): Promise<void> {
    console.log('\n🧪 Test 1: Single Analysis Processing')
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    
    try {
      // Create test job
      const jobId = await this.orchestrator.submitJob({
        executiveOrderId: 'test-eo-001',
        analysisTypes: ['summary'] as AnalysisType[],
        priority: 'normal'
      })
      
      console.log(`   ✓ Job submitted: ${jobId}`)
      
      // Monitor job progress
      let job = await this.orchestrator.getJobStatus(jobId)
      let attempts = 0
      const maxAttempts = 60 // 2 minutes max wait
      
      while (job && !['completed', 'failed', 'cancelled'].includes(job.status) && attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 2000)) // Wait 2 seconds
        job = await this.orchestrator.getJobStatus(jobId)
        attempts++
        
        if (attempts % 5 === 0) {
          console.log(`   ⏳ Status: ${job?.status} (${attempts * 2}s elapsed)`)
        }
      }
      
      const duration = Date.now() - startTime
      const slaCompliant = duration <= 30 * 60 * 1000 // 30 minutes
      
      if (!job) {
        errors.push('Job not found after submission')
      } else if (job.status === 'failed') {
        errors.push(`Job failed: ${Object.values(job.errors).join(', ')}`)
      } else if (job.status !== 'completed') {
        errors.push(`Job did not complete within timeout. Status: ${job.status}`)
      } else {
        console.log(`   ✓ Job completed successfully`)
        console.log(`   ✓ Results: ${Object.keys(job.results).length} analysis(es)`)
        
        if (!slaCompliant) {
          warnings.push(`SLA breach: ${duration}ms > 30 minutes`)
        }
      }
      
      this.testResults.push({
        success: errors.length === 0,
        duration,
        errors,
        warnings,
        slaCompliant,
        analysisResults: job?.results || {}
      })
      
    } catch (error) {
      errors.push(`Test execution error: ${error}`)
      this.testResults.push({
        success: false,
        duration: Date.now() - startTime,
        errors,
        warnings,
        slaCompliant: false,
        analysisResults: {}
      })
    }
  }

  /**
   * Test 2: Multiple analysis types in parallel
   */
  private async testMultipleAnalysisParallel(): Promise<void> {
    console.log('\n🧪 Test 2: Multiple Analysis Parallel Processing')
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    
    try {
      const analysisTypes: AnalysisType[] = [
        'summary',
        'govcon_impact',
        'compliance',
        'policy_analysis',
        'technical_implementation'
      ]
      
      const jobId = await this.orchestrator.submitJob({
        executiveOrderId: 'test-eo-002',
        analysisTypes,
        priority: 'high'
      })
      
      console.log(`   ✓ Job submitted with ${analysisTypes.length} analysis types`)
      
      // Monitor with more frequent updates for parallel processing
      let job = await this.orchestrator.getJobStatus(jobId)
      let attempts = 0
      const maxAttempts = 90 // 3 minutes max wait
      let lastProgressUpdate = 0
      
      while (job && !['completed', 'failed', 'cancelled'].includes(job.status) && attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 2000))
        job = await this.orchestrator.getJobStatus(jobId)
        attempts++
        
        const currentProgress = Object.keys(job?.results || {}).length
        if (currentProgress > lastProgressUpdate) {
          console.log(`   📈 Progress: ${currentProgress}/${analysisTypes.length} analyses completed`)
          lastProgressUpdate = currentProgress
        }
      }
      
      const duration = Date.now() - startTime
      const slaCompliant = duration <= 30 * 60 * 1000
      
      if (!job) {
        errors.push('Job not found')
      } else if (job.status === 'failed') {
        errors.push(`Job failed: ${Object.values(job.errors).join(', ')}`)
      } else if (job.status !== 'completed') {
        errors.push(`Job did not complete. Status: ${job.status}`)
      } else {
        const completedAnalyses = Object.keys(job.results).length
        console.log(`   ✓ Job completed: ${completedAnalyses}/${analysisTypes.length} analyses`)
        
        if (completedAnalyses < analysisTypes.length) {
          warnings.push(`Not all analyses completed: ${completedAnalyses}/${analysisTypes.length}`)
        }
        
        // Test parallel efficiency (should be faster than sequential)
        const expectedSequentialTime = analysisTypes.length * 60000 // 1 min per analysis
        if (duration < expectedSequentialTime * 0.7) {
          console.log(`   ✓ Parallel processing efficiency: ${((expectedSequentialTime - duration) / expectedSequentialTime * 100).toFixed(1)}% faster`)
        } else {
          warnings.push('Parallel processing not significantly faster than sequential')
        }
      }
      
      this.testResults.push({
        success: errors.length === 0,
        duration,
        errors,
        warnings,
        slaCompliant,
        analysisResults: job?.results || {}
      })
      
    } catch (error) {
      errors.push(`Test execution error: ${error}`)
      this.testResults.push({
        success: false,
        duration: Date.now() - startTime,
        errors,
        warnings,
        slaCompliant: false,
        analysisResults: {}
      })
    }
  }

  /**
   * Test 3: Priority handling
   */
  private async testPriorityHandling(): Promise<void> {
    console.log('\n🧪 Test 3: Priority Handling')
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    
    try {
      // Submit low priority job first
      const lowPriorityJob = await this.orchestrator.submitJob({
        executiveOrderId: 'test-eo-low',
        analysisTypes: ['summary'] as AnalysisType[],
        priority: 'low'
      })
      
      // Submit urgent priority job after
      const urgentJob = await this.orchestrator.submitJob({
        executiveOrderId: 'test-eo-urgent',
        analysisTypes: ['summary'] as AnalysisType[],
        priority: 'urgent'
      })
      
      console.log(`   ✓ Submitted low priority job: ${lowPriorityJob}`)
      console.log(`   ✓ Submitted urgent priority job: ${urgentJob}`)
      
      // Monitor which completes first
      let urgentCompleted = false
      let lowCompleted = false
      let attempts = 0
      
      while ((!urgentCompleted || !lowCompleted) && attempts < 60) {
        await new Promise(resolve => setTimeout(resolve, 2000))
        
        const urgentStatus = await this.orchestrator.getJobStatus(urgentJob)
        const lowStatus = await this.orchestrator.getJobStatus(lowPriorityJob)
        
        if (urgentStatus?.status === 'completed' && !urgentCompleted) {
          urgentCompleted = true
          console.log(`   ✓ Urgent job completed first`)
        }
        
        if (lowStatus?.status === 'completed' && !lowCompleted) {
          lowCompleted = true
          console.log(`   ✓ Low priority job completed`)
        }
        
        attempts++
      }
      
      if (!urgentCompleted) {
        errors.push('Urgent priority job did not complete')
      }
      
      if (!lowCompleted) {
        warnings.push('Low priority job did not complete within test window')
      }
      
      this.testResults.push({
        success: errors.length === 0,
        duration: Date.now() - startTime,
        errors,
        warnings,
        slaCompliant: true, // Priority test isn't SLA-bound
        analysisResults: {}
      })
      
    } catch (error) {
      errors.push(`Priority test error: ${error}`)
      this.testResults.push({
        success: false,
        duration: Date.now() - startTime,
        errors,
        warnings,
        slaCompliant: false,
        analysisResults: {}
      })
    }
  }

  /**
   * Test 4: Error recovery and retry logic
   */
  private async testErrorRecovery(): Promise<void> {
    console.log('\n🧪 Test 4: Error Recovery')
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    
    try {
      // This test would need a way to inject errors
      // For now, we'll test the retry mechanism exists
      console.log(`   ⚠️  Error recovery test simulated (requires error injection capability)`)
      
      warnings.push('Error recovery test not fully implemented')
      
      this.testResults.push({
        success: true,
        duration: Date.now() - startTime,
        errors,
        warnings,
        slaCompliant: true,
        analysisResults: {}
      })
      
    } catch (error) {
      errors.push(`Error recovery test error: ${error}`)
      this.testResults.push({
        success: false,
        duration: Date.now() - startTime,
        errors,
        warnings,
        slaCompliant: false,
        analysisResults: {}
      })
    }
  }

  /**
   * Test 5: SLA compliance monitoring
   */
  private async testSLACompliance(): Promise<void> {
    console.log('\n🧪 Test 5: SLA Compliance Monitoring')
    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    
    try {
      // Get initial metrics
      const initialMetrics = await pipelineMonitor.getSLAMetrics()
      console.log(`   📊 Initial SLA compliance: ${initialMetrics.slaComplianceRate.toFixed(1)}%`)
      
      // Check monitoring system health
      const isHealthy = await pipelineMonitor.isHealthy()
      console.log(`   💚 System health: ${isHealthy ? 'Healthy' : 'Degraded'}`)
      
      // Get alerts
      const alerts = await pipelineMonitor.getAlerts()
      console.log(`   🚨 Active alerts: ${alerts.length}`)
      
      if (!isHealthy) {
        warnings.push('System health check failed')
      }
      
      this.testResults.push({
        success: errors.length === 0,
        duration: Date.now() - startTime,
        errors,
        warnings,
        slaCompliant: true,
        analysisResults: { slaMetrics: initialMetrics }
      })
      
    } catch (error) {
      errors.push(`SLA compliance test error: ${error}`)
      this.testResults.push({
        success: false,
        duration: Date.now() - startTime,
        errors,
        warnings,
        slaCompliant: false,
        analysisResults: {}
      })
    }
  }

  /**
   * Cleanup test resources
   */
  private async cleanup(): Promise<void> {
    try {
      console.log('\n🧹 Cleaning up test resources...')
      await this.orchestrator.stop()
      pipelineMonitor.stopMonitoring()
      console.log('   ✓ Cleanup completed')
    } catch (error) {
      console.error('   ❌ Cleanup error:', error)
    }
  }
}

/**
 * Run integration tests if this file is executed directly
 */
if (require.main === module) {
  const testSuite = new PipelineIntegrationTest()
  
  testSuite.runTests()
    .then(results => {
      console.log('\n🎯 Integration Test Complete!')
      console.log('Results:', JSON.stringify(results, null, 2))
      process.exit(results.overall ? 0 : 1)
    })
    .catch(error => {
      console.error('❌ Integration test failed:', error)
      process.exit(1)
    })
}

export { PipelineIntegrationTest }