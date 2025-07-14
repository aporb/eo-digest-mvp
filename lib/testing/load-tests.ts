/**
 * Load Testing Suite for 30-Minute SLA Validation
 * Comprehensive load testing to validate system performance under realistic conditions
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals'
import { AnalysisEngine } from '../ai/analysis-engine'
import { WorkflowOrchestrator } from '../pipeline/workflow-orchestrator'
import { pipelineMonitor } from '../pipeline/monitor'
import { AnalysisType } from '../ai/types'

interface LoadTestScenario {
  name: string
  concurrentJobs: number
  durationMinutes: number
  expectedSLACompliance: number // %
  providerFailureRate: number // %
  resourceLimits: {
    memory: string
    cpu: string
  }
}

interface LoadTestResult {
  scenario: string
  success: boolean
  duration: number
  slaCompliance: number
  metrics: {
    totalJobs: number
    completedJobs: number
    failedJobs: number
    averageLatency: number
    p95Latency: number
    p99Latency: number
    throughput: number
    resourceUsage: {
      peakMemory: number
      avgMemory: number
      peakCpu: number
      avgCpu: number
    }
    qualityMetrics: {
      averageScore: number
      degradationRate: number
      consistencyScore: number
    }
    costMetrics: {
      totalCost: number
      costPerAnalysis: number
      costEfficiency: number
    }
  }
  errors: string[]
  warnings: string[]
}

export class LoadTestSuite {
  private analysisEngine: AnalysisEngine
  private orchestrator: WorkflowOrchestrator
  private testResults: LoadTestResult[] = []
  private resourceMonitor: NodeJS.Timeout | null = null
  private resourceSnapshots: Array<{ timestamp: number; memory: number; cpu: number }> = []

  constructor() {
    this.analysisEngine = new AnalysisEngine()
    this.orchestrator = new WorkflowOrchestrator({
      maxConcurrentJobs: 100,
      jobTimeoutMs: global.testConstants.SLA_TIMEOUT_MS,
      enableCaching: true,
      enableQualityControl: true
    })
  }

  /**
   * Run complete load test suite for SLA validation
   */
  async runLoadTests(): Promise<{
    overall: boolean
    totalScenarios: number
    passed: number
    failed: number
    averageSLACompliance: number
    results: LoadTestResult[]
  }> {
    console.log('🚀 Starting Load Test Suite for 30-Minute SLA Validation...')

    const scenarios: LoadTestScenario[] = [
      {
        name: 'Normal Load',
        concurrentJobs: 10,
        durationMinutes: 5,
        expectedSLACompliance: 98,
        providerFailureRate: 0,
        resourceLimits: { memory: '2GB', cpu: '4 cores' }
      },
      {
        name: 'Peak Load',
        concurrentJobs: 25,
        durationMinutes: 10,
        expectedSLACompliance: 95,
        providerFailureRate: 0,
        resourceLimits: { memory: '4GB', cpu: '8 cores' }
      },
      {
        name: 'Stress Load',
        concurrentJobs: 50,
        durationMinutes: 15,
        expectedSLACompliance: 90,
        providerFailureRate: 0,
        resourceLimits: { memory: '8GB', cpu: '16 cores' }
      },
      {
        name: 'Provider Failure Scenario',
        concurrentJobs: 20,
        durationMinutes: 10,
        expectedSLACompliance: 85,
        providerFailureRate: 20,
        resourceLimits: { memory: '4GB', cpu: '8 cores' }
      },
      {
        name: 'Extended Duration Test',
        concurrentJobs: 15,
        durationMinutes: 30,
        expectedSLACompliance: 92,
        providerFailureRate: 5,
        resourceLimits: { memory: '6GB', cpu: '12 cores' }
      }
    ]

    try {
      await this.initializeSystem()

      for (const scenario of scenarios) {
        await this.runLoadTestScenario(scenario)
      }

      // Calculate overall results
      const passed = this.testResults.filter(r => r.success).length
      const failed = this.testResults.length - passed
      const averageSLACompliance = this.testResults.reduce((sum, r) => sum + r.slaCompliance, 0) / this.testResults.length

      const summary = {
        overall: failed === 0,
        totalScenarios: this.testResults.length,
        passed,
        failed,
        averageSLACompliance,
        results: this.testResults
      }

      console.log('\\n📊 Load Test Summary:')
      console.log(`Total Scenarios: ${summary.totalScenarios}`)
      console.log(`Passed: ${passed}`)
      console.log(`Failed: ${failed}`)
      console.log(`Average SLA Compliance: ${averageSLACompliance.toFixed(1)}%`)

      return summary

    } finally {
      await this.cleanup()
    }
  }

  /**
   * Run individual load test scenario
   */
  private async runLoadTestScenario(scenario: LoadTestScenario): Promise<void> {
    console.log(`\\n🧪 Running Load Test Scenario: ${scenario.name}`)
    console.log(`   Concurrent Jobs: ${scenario.concurrentJobs}`)
    console.log(`   Duration: ${scenario.durationMinutes} minutes`)
    console.log(`   Expected SLA Compliance: ${scenario.expectedSLACompliance}%`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    const jobResults: Array<{
      jobId: string
      startTime: number
      endTime: number
      success: boolean
      duration: number
      quality: number
      cost: number
    }> = []

    try {
      // Start resource monitoring
      this.startResourceMonitoring()

      // Generate test jobs
      const testJobs = this.generateTestJobs(scenario.concurrentJobs, scenario.durationMinutes)
      console.log(`   Generated ${testJobs.length} test jobs`)

      // Execute load test
      const executionPromise = this.executeLoadTest(testJobs, scenario.providerFailureRate)
      
      // Wait for completion or timeout
      const testDuration = scenario.durationMinutes * 60 * 1000
      const results = await Promise.race([
        executionPromise,
        this.createTimeoutPromise(testDuration + 60000) // Add 1 minute buffer
      ])

      if (!results) {
        errors.push('Load test timed out')
        return
      }

      jobResults.push(...results)

      // Stop resource monitoring
      this.stopResourceMonitoring()

      // Calculate metrics
      const metrics = this.calculateLoadTestMetrics(jobResults, scenario)
      console.log(`   ✓ Completed Jobs: ${metrics.completedJobs}/${metrics.totalJobs}`)
      console.log(`   ✓ Success Rate: ${((metrics.completedJobs / metrics.totalJobs) * 100).toFixed(1)}%`)
      console.log(`   ✓ Average Latency: ${metrics.averageLatency.toFixed(2)}ms`)
      console.log(`   ✓ P95 Latency: ${metrics.p95Latency}ms`)
      console.log(`   ✓ Throughput: ${metrics.throughput.toFixed(2)} jobs/sec`)
      console.log(`   ✓ Average Quality: ${metrics.qualityMetrics.averageScore.toFixed(3)}`)

      // Validate SLA compliance
      const slaCompliance = this.calculateSLACompliance(jobResults)
      console.log(`   ✓ SLA Compliance: ${slaCompliance.toFixed(1)}%`)

      if (slaCompliance < scenario.expectedSLACompliance) {
        errors.push(`SLA compliance ${slaCompliance.toFixed(1)}% below expected ${scenario.expectedSLACompliance}%`)
      }

      // Validate performance thresholds
      if (metrics.p95Latency > global.testConstants.SLA_TIMEOUT_MS) {
        errors.push(`P95 latency ${metrics.p95Latency}ms exceeds SLA timeout`)
      }

      if (metrics.qualityMetrics.averageScore < global.testConstants.QUALITY_THRESHOLD) {
        warnings.push(`Average quality ${metrics.qualityMetrics.averageScore.toFixed(3)} below threshold`)
      }

      // Check resource usage
      if (metrics.resourceUsage.peakMemory > 8192) { // 8GB
        warnings.push(`High memory usage: ${metrics.resourceUsage.peakMemory.toFixed(2)}MB`)
      }

      this.testResults.push({
        scenario: scenario.name,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliance,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Load test scenario error: ${error}`)
      this.testResults.push({
        scenario: scenario.name,
        success: false,
        duration: Date.now() - startTime,
        slaCompliance: 0,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Generate test jobs for load testing
   */
  private generateTestJobs(concurrentJobs: number, durationMinutes: number): Array<{
    id: string
    executiveOrderId: string
    analysisTypes: AnalysisType[]
    priority: 'low' | 'normal' | 'high' | 'urgent'
    submissionTime: number
    text: string
  }> {
    const jobs: Array<{
      id: string
      executiveOrderId: string
      analysisTypes: AnalysisType[]
      priority: 'low' | 'normal' | 'high' | 'urgent'
      submissionTime: number
      text: string
    }> = []

    const analysisTypes: AnalysisType[] = ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
    const priorities: Array<'low' | 'normal' | 'high' | 'urgent'> = ['low', 'normal', 'high', 'urgent']

    const totalJobs = Math.floor(concurrentJobs * durationMinutes / 5) // Job every 5 minutes on average
    const interval = (durationMinutes * 60 * 1000) / totalJobs

    for (let i = 0; i < totalJobs; i++) {
      const testEO = global.testUtils.generateTestEO(`load-test-${i}`)
      
      jobs.push({
        id: `load-job-${i}`,
        executiveOrderId: testEO.id,
        analysisTypes: this.selectRandomAnalysisTypes(analysisTypes),
        priority: priorities[Math.floor(Math.random() * priorities.length)],
        submissionTime: Date.now() + (i * interval),
        text: testEO.text
      })
    }

    return jobs
  }

  /**
   * Execute load test with controlled concurrency
   */
  private async executeLoadTest(
    testJobs: Array<{
      id: string
      executiveOrderId: string
      analysisTypes: AnalysisType[]
      priority: 'low' | 'normal' | 'high' | 'urgent'
      submissionTime: number
      text: string
    }>,
    failureRate: number
  ): Promise<Array<{
    jobId: string
    startTime: number
    endTime: number
    success: boolean
    duration: number
    quality: number
    cost: number
  }>> {
    const results: Array<{
      jobId: string
      startTime: number
      endTime: number
      success: boolean
      duration: number
      quality: number
      cost: number
    }> = []

    const activeJobs = new Map<string, Promise<any>>()
    let jobIndex = 0
    let completedJobs = 0

    // Job submission and monitoring loop
    const processJobs = async () => {
      while (jobIndex < testJobs.length || activeJobs.size > 0) {
        const now = Date.now()

        // Submit new jobs that are ready
        while (jobIndex < testJobs.length && testJobs[jobIndex].submissionTime <= now) {
          const job = testJobs[jobIndex]
          
          // Simulate provider failures
          if (Math.random() < failureRate / 100) {
            results.push({
              jobId: job.id,
              startTime: now,
              endTime: now + 1000,
              success: false,
              duration: 1000,
              quality: 0,
              cost: 0
            })
            jobIndex++
            continue
          }

          const jobPromise = this.executeTestJob(job)
          activeJobs.set(job.id, jobPromise)
          jobIndex++

          // Log progress
          if (jobIndex % 10 === 0) {
            console.log(`   Submitted ${jobIndex}/${testJobs.length} jobs, ${activeJobs.size} active`)
          }
        }

        // Check for completed jobs
        const completedJobIds: string[] = []
        for (const [jobId, promise] of activeJobs) {
          try {
            const result = await Promise.race([promise, this.createTimeoutPromise(1000)])
            if (result) {
              results.push(result)
              completedJobIds.push(jobId)
              completedJobs++
            }
          } catch (error) {
            // Job still running or failed
            const isTimeout = await this.checkJobTimeout(jobId)
            if (isTimeout) {
              results.push({
                jobId,
                startTime: now - 30000,
                endTime: now,
                success: false,
                duration: 30000,
                quality: 0,
                cost: 0
              })
              completedJobIds.push(jobId)
            }
          }
        }

        // Remove completed jobs
        completedJobIds.forEach(jobId => activeJobs.delete(jobId))

        // Wait before next iteration
        await global.testUtils.waitFor(1000)
      }
    }

    await processJobs()

    console.log(`   ✓ Load test completed: ${results.length} jobs processed`)
    return results
  }

  /**
   * Execute individual test job
   */
  private async executeTestJob(job: {
    id: string
    executiveOrderId: string
    analysisTypes: AnalysisType[]
    priority: 'low' | 'normal' | 'high' | 'urgent'
    text: string
  }): Promise<{
    jobId: string
    startTime: number
    endTime: number
    success: boolean
    duration: number
    quality: number
    cost: number
  }> {
    const startTime = Date.now()

    try {
      const orchestratorJobId = await this.orchestrator.submitJob({
        executiveOrderId: job.executiveOrderId,
        analysisTypes: job.analysisTypes,
        priority: job.priority,
        metadata: {
          loadTestId: job.id,
          executiveOrderText: job.text
        }
      })

      // Wait for job completion
      const completedJob = await this.waitForJobCompletion(orchestratorJobId, global.testConstants.SLA_TIMEOUT_MS)
      const endTime = Date.now()

      if (!completedJob || completedJob.status !== 'completed') {
        return {
          jobId: job.id,
          startTime,
          endTime,
          success: false,
          duration: endTime - startTime,
          quality: 0,
          cost: 0
        }
      }

      // Calculate quality and cost
      const analysisResults = Object.values(completedJob.results)
      const averageQuality = analysisResults.reduce((sum, result) => sum + result.metadata.qualityScore, 0) / analysisResults.length
      const totalCost = analysisResults.reduce((sum, result) => sum + result.metadata.tokenUsage.cost, 0)

      return {
        jobId: job.id,
        startTime,
        endTime,
        success: true,
        duration: endTime - startTime,
        quality: averageQuality,
        cost: totalCost
      }

    } catch (error) {
      return {
        jobId: job.id,
        startTime,
        endTime: Date.now(),
        success: false,
        duration: Date.now() - startTime,
        quality: 0,
        cost: 0
      }
    }
  }

  /**
   * Calculate load test metrics
   */
  private calculateLoadTestMetrics(jobResults: Array<{
    jobId: string
    startTime: number
    endTime: number
    success: boolean
    duration: number
    quality: number
    cost: number
  }>, scenario: LoadTestScenario): LoadTestResult['metrics'] {
    const successful = jobResults.filter(r => r.success)
    const failed = jobResults.filter(r => !r.success)
    const durations = successful.map(r => r.duration).sort((a, b) => a - b)
    const qualities = successful.map(r => r.quality).filter(q => q > 0)
    const costs = successful.map(r => r.cost).filter(c => c > 0)

    // Calculate percentiles
    const p95Index = Math.floor(durations.length * 0.95)
    const p99Index = Math.floor(durations.length * 0.99)

    // Calculate throughput
    const testDuration = Math.max(...jobResults.map(r => r.endTime)) - Math.min(...jobResults.map(r => r.startTime))
    const throughput = (successful.length / testDuration) * 1000 // jobs per second

    // Calculate resource usage
    const resourceUsage = this.calculateResourceUsage()

    return {
      totalJobs: jobResults.length,
      completedJobs: successful.length,
      failedJobs: failed.length,
      averageLatency: durations.reduce((sum, d) => sum + d, 0) / durations.length || 0,
      p95Latency: durations[p95Index] || 0,
      p99Latency: durations[p99Index] || 0,
      throughput,
      resourceUsage,
      qualityMetrics: {
        averageScore: qualities.reduce((sum, q) => sum + q, 0) / qualities.length || 0,
        degradationRate: 0, // Would need baseline comparison
        consistencyScore: qualities.length > 1 ? 1.0 - (Math.max(...qualities) - Math.min(...qualities)) : 1.0
      },
      costMetrics: {
        totalCost: costs.reduce((sum, c) => sum + c, 0),
        costPerAnalysis: costs.reduce((sum, c) => sum + c, 0) / costs.length || 0,
        costEfficiency: successful.length > 0 ? costs.reduce((sum, c) => sum + c, 0) / successful.length : 0
      }
    }
  }

  /**
   * Calculate SLA compliance
   */
  private calculateSLACompliance(jobResults: Array<{
    duration: number
    success: boolean
  }>): number {
    const slaCompliantJobs = jobResults.filter(r => 
      r.success && r.duration <= global.testConstants.SLA_TIMEOUT_MS
    )
    
    return jobResults.length > 0 ? (slaCompliantJobs.length / jobResults.length) * 100 : 0
  }

  /**
   * Start resource monitoring
   */
  private startResourceMonitoring(): void {
    this.resourceSnapshots = []
    this.resourceMonitor = setInterval(() => {
      const memUsage = process.memoryUsage()
      this.resourceSnapshots.push({
        timestamp: Date.now(),
        memory: memUsage.heapUsed / 1024 / 1024, // MB
        cpu: 0 // Would need external monitoring for actual CPU
      })
    }, 5000) // Every 5 seconds
  }

  /**
   * Stop resource monitoring
   */
  private stopResourceMonitoring(): void {
    if (this.resourceMonitor) {
      clearInterval(this.resourceMonitor)
      this.resourceMonitor = null
    }
  }

  /**
   * Calculate resource usage metrics
   */
  private calculateResourceUsage(): {
    peakMemory: number
    avgMemory: number
    peakCpu: number
    avgCpu: number
  } {
    if (this.resourceSnapshots.length === 0) {
      return { peakMemory: 0, avgMemory: 0, peakCpu: 0, avgCpu: 0 }
    }

    const memories = this.resourceSnapshots.map(s => s.memory)
    const cpus = this.resourceSnapshots.map(s => s.cpu)

    return {
      peakMemory: Math.max(...memories),
      avgMemory: memories.reduce((sum, m) => sum + m, 0) / memories.length,
      peakCpu: Math.max(...cpus),
      avgCpu: cpus.reduce((sum, c) => sum + c, 0) / cpus.length
    }
  }

  /**
   * Select random analysis types for job
   */
  private selectRandomAnalysisTypes(availableTypes: AnalysisType[]): AnalysisType[] {
    const count = Math.floor(Math.random() * 3) + 1 // 1-3 types
    const selected: AnalysisType[] = []
    
    for (let i = 0; i < count; i++) {
      const type = availableTypes[Math.floor(Math.random() * availableTypes.length)]
      if (!selected.includes(type)) {
        selected.push(type)
      }
    }
    
    return selected.length > 0 ? selected : ['summary']
  }

  /**
   * Wait for job completion with timeout
   */
  private async waitForJobCompletion(jobId: string, timeoutMs: number): Promise<any> {
    const startTime = Date.now()
    const pollInterval = 2000 // 2 seconds
    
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
   * Create timeout promise
   */
  private createTimeoutPromise(timeoutMs: number): Promise<null> {
    return new Promise(resolve => {
      setTimeout(() => resolve(null), timeoutMs)
    })
  }

  /**
   * Check if job has timed out
   */
  private async checkJobTimeout(jobId: string): Promise<boolean> {
    try {
      const job = await this.orchestrator.getJobStatus(jobId)
      return !job || job.status === 'failed' || job.status === 'cancelled'
    } catch (error) {
      return true
    }
  }

  /**
   * Get empty metrics structure
   */
  private getEmptyMetrics(): LoadTestResult['metrics'] {
    return {
      totalJobs: 0,
      completedJobs: 0,
      failedJobs: 0,
      averageLatency: 0,
      p95Latency: 0,
      p99Latency: 0,
      throughput: 0,
      resourceUsage: { peakMemory: 0, avgMemory: 0, peakCpu: 0, avgCpu: 0 },
      qualityMetrics: { averageScore: 0, degradationRate: 0, consistencyScore: 0 },
      costMetrics: { totalCost: 0, costPerAnalysis: 0, costEfficiency: 0 }
    }
  }

  /**
   * Initialize system for load testing
   */
  private async initializeSystem(): Promise<void> {
    console.log('   🔧 Initializing system for load testing...')
    
    await this.orchestrator.start()
    await pipelineMonitor.startMonitoring()
    
    // Warm up system
    await global.testUtils.waitFor(3000)
    
    console.log('   ✓ System initialized for load testing')
  }

  /**
   * Cleanup load test resources
   */
  private async cleanup(): Promise<void> {
    console.log('\\n🧹 Cleaning up load test resources...')
    
    try {
      this.stopResourceMonitoring()
      await this.orchestrator.stop()
      pipelineMonitor.stopMonitoring()
      
      // Force garbage collection
      if (global.gc) {
        global.gc()
      }
      
      console.log('   ✓ Cleanup completed')
    } catch (error) {
      console.error('   ❌ Cleanup error:', error)
    }
  }
}

// Test runner for load tests
describe('Load Test Suite - 30 Minute SLA Validation', () => {
  let testSuite: LoadTestSuite

  beforeAll(async () => {
    testSuite = new LoadTestSuite()
  })

  afterAll(async () => {
    // Additional cleanup if needed
  })

  test('30-Minute SLA Load Test Suite', async () => {
    const results = await testSuite.runLoadTests()
    
    // Assertions
    expect(results.overall).toBe(true)
    expect(results.passed).toBeGreaterThan(0)
    expect(results.failed).toBe(0)
    expect(results.averageSLACompliance).toBeGreaterThanOrEqual(85) // 85% minimum compliance
    
    // Validate individual scenarios
    results.results.forEach(result => {
      expect(result.success).toBe(true)
      expect(result.slaCompliance).toBeGreaterThan(0)
      expect(result.metrics.completedJobs).toBeGreaterThan(0)
      expect(result.metrics.averageLatency).toBeLessThan(global.testConstants.SLA_TIMEOUT_MS)
    })
    
    // Log detailed results
    console.log('\\n📋 Detailed Load Test Results:')
    results.results.forEach(result => {
      console.log(`\\n${result.scenario}:`)
      console.log(`  Success: ${result.success}`)
      console.log(`  SLA Compliance: ${result.slaCompliance.toFixed(1)}%`)
      console.log(`  Completed Jobs: ${result.metrics.completedJobs}/${result.metrics.totalJobs}`)
      console.log(`  Average Latency: ${result.metrics.averageLatency.toFixed(2)}ms`)
      console.log(`  P95 Latency: ${result.metrics.p95Latency}ms`)
      console.log(`  P99 Latency: ${result.metrics.p99Latency}ms`)
      console.log(`  Throughput: ${result.metrics.throughput.toFixed(2)} jobs/sec`)
      console.log(`  Peak Memory: ${result.metrics.resourceUsage.peakMemory.toFixed(2)}MB`)
      console.log(`  Average Quality: ${result.metrics.qualityMetrics.averageScore.toFixed(3)}`)
      console.log(`  Total Cost: $${result.metrics.costMetrics.totalCost.toFixed(4)}`)
      console.log(`  Cost per Analysis: $${result.metrics.costMetrics.costPerAnalysis.toFixed(4)}`)
      
      if (result.errors.length > 0) {
        console.log(`  Errors: ${result.errors.join(', ')}`)
      }
      
      if (result.warnings.length > 0) {
        console.log(`  Warnings: ${result.warnings.join(', ')}`)
      }
    })
  }, 2100000) // 35 minute timeout for extended load tests
})

export { LoadTestSuite }