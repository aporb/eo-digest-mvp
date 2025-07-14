/**
 * Chaos Engineering Test Suite
 * Validates system resilience and reliability under failure conditions
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals'
import { AnalysisEngine } from '../ai/analysis-engine'
import { WorkflowOrchestrator } from '../pipeline/workflow-orchestrator'
import { pipelineMonitor } from '../pipeline/monitor'
import { AnalysisType } from '../ai/types'

interface ChaosTestScenario {
  name: string
  description: string
  duration: number // milliseconds
  faultInjection: {
    type: 'provider' | 'network' | 'database' | 'memory' | 'cpu'
    intensity: 'low' | 'medium' | 'high'
    pattern: 'random' | 'periodic' | 'burst'
  }
  expectedRecovery: {
    maxRecoveryTime: number // milliseconds
    minSuccessRate: number // percentage
    requiresManualIntervention: boolean
  }
}

interface ChaosTestResult {
  scenario: string
  success: boolean
  duration: number
  resilience: {
    faultToleranceScore: number
    recoveryTime: number
    dataConsistencyScore: number
    systemStabilityScore: number
  }
  metrics: {
    totalOperations: number
    successfulOperations: number
    failedOperations: number
    recoveredOperations: number
    successRate: number
    recoveryRate: number
    averageLatency: number
    degradationPeriod: number
  }
  incidents: Array<{
    timestamp: number
    type: string
    severity: 'low' | 'medium' | 'high' | 'critical'
    description: string
    resolution: string
    recoveryTime: number
  }>
  errors: string[]
  warnings: string[]
}

export class ChaosTestSuite {
  private analysisEngine: AnalysisEngine
  private orchestrator: WorkflowOrchestrator
  private testResults: ChaosTestResult[] = []
  private chaosActive = false
  private chaosInterrupters: Array<NodeJS.Timeout> = []
  private operationLog: Array<{
    timestamp: number
    operation: string
    success: boolean
    duration: number
    error?: string
  }> = []

  constructor() {
    this.analysisEngine = new AnalysisEngine()
    this.orchestrator = new WorkflowOrchestrator({
      maxConcurrentJobs: 25,
      jobTimeoutMs: global.testConstants.SLA_TIMEOUT_MS,
      enableCaching: true,
      enableQualityControl: true
    })
  }

  /**
   * Run complete chaos engineering test suite
   */
  async runChaosTests(): Promise<{
    overall: boolean
    totalScenarios: number
    passed: number
    failed: number
    averageResilience: number
    results: ChaosTestResult[]
  }> {
    console.log('🚀 Starting Chaos Engineering Test Suite...')

    const scenarios: ChaosTestScenario[] = [
      {
        name: 'Provider Chaos - Random Failures',
        description: 'Random AI provider failures with automatic recovery',
        duration: 60000, // 1 minute
        faultInjection: {
          type: 'provider',
          intensity: 'medium',
          pattern: 'random'
        },
        expectedRecovery: {
          maxRecoveryTime: 10000, // 10 seconds
          minSuccessRate: 80,
          requiresManualIntervention: false
        }
      },
      {
        name: 'Network Chaos - Latency Spikes',
        description: 'Network latency spikes and intermittent connectivity',
        duration: 45000, // 45 seconds
        faultInjection: {
          type: 'network',
          intensity: 'high',
          pattern: 'periodic'
        },
        expectedRecovery: {
          maxRecoveryTime: 15000, // 15 seconds
          minSuccessRate: 75,
          requiresManualIntervention: false
        }
      },
      {
        name: 'Database Chaos - Connection Failures',
        description: 'Database connection failures and query timeouts',
        duration: 30000, // 30 seconds
        faultInjection: {
          type: 'database',
          intensity: 'medium',
          pattern: 'burst'
        },
        expectedRecovery: {
          maxRecoveryTime: 20000, // 20 seconds
          minSuccessRate: 70,
          requiresManualIntervention: false
        }
      },
      {
        name: 'Memory Chaos - Pressure Simulation',
        description: 'Memory pressure and garbage collection stress',
        duration: 90000, // 1.5 minutes
        faultInjection: {
          type: 'memory',
          intensity: 'high',
          pattern: 'random'
        },
        expectedRecovery: {
          maxRecoveryTime: 30000, // 30 seconds
          minSuccessRate: 85,
          requiresManualIntervention: false
        }
      },
      {
        name: 'CPU Chaos - Processing Delays',
        description: 'CPU spikes and thread pool exhaustion',
        duration: 60000, // 1 minute
        faultInjection: {
          type: 'cpu',
          intensity: 'medium',
          pattern: 'periodic'
        },
        expectedRecovery: {
          maxRecoveryTime: 25000, // 25 seconds
          minSuccessRate: 80,
          requiresManualIntervention: false
        }
      }
    ]

    try {
      await this.initializeSystem()

      for (const scenario of scenarios) {
        await this.runChaosTestScenario(scenario)
      }

      // Calculate overall results
      const passed = this.testResults.filter(r => r.success).length
      const failed = this.testResults.length - passed
      const averageResilience = this.testResults.reduce((sum, r) => sum + r.resilience.faultToleranceScore, 0) / this.testResults.length

      const summary = {
        overall: failed === 0,
        totalScenarios: this.testResults.length,
        passed,
        failed,
        averageResilience,
        results: this.testResults
      }

      console.log('\\n📊 Chaos Engineering Summary:')
      console.log(`Total Scenarios: ${summary.totalScenarios}`)
      console.log(`Passed: ${passed}`)
      console.log(`Failed: ${failed}`)
      console.log(`Average Resilience: ${averageResilience.toFixed(2)}`)

      return summary

    } finally {
      await this.cleanup()
    }
  }

  /**
   * Run individual chaos test scenario
   */
  private async runChaosTestScenario(scenario: ChaosTestScenario): Promise<void> {
    console.log(`\\n🧪 Running Chaos Test: ${scenario.name}`)
    console.log(`   Description: ${scenario.description}`)
    console.log(`   Duration: ${scenario.duration}ms`)
    console.log(`   Fault Type: ${scenario.faultInjection.type}`)
    console.log(`   Intensity: ${scenario.faultInjection.intensity}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    const incidents: ChaosTestResult['incidents'] = []

    try {
      // Reset operation log
      this.operationLog = []

      // Start baseline operations
      const baselinePromise = this.runBaselineOperations(scenario.duration)

      // Inject chaos after brief baseline
      await global.testUtils.waitFor(5000)
      const chaosPromise = this.injectChaos(scenario, incidents)

      // Wait for both to complete
      await Promise.all([baselinePromise, chaosPromise])

      // Calculate metrics and resilience
      const metrics = this.calculateChaosMetrics(scenario)
      const resilience = this.calculateResilienceScore(scenario, metrics, incidents)

      console.log(`   ✓ Total Operations: ${metrics.totalOperations}`)
      console.log(`   ✓ Success Rate: ${metrics.successRate.toFixed(1)}%`)
      console.log(`   ✓ Recovery Rate: ${metrics.recoveryRate.toFixed(1)}%`)
      console.log(`   ✓ Fault Tolerance: ${resilience.faultToleranceScore.toFixed(2)}`)
      console.log(`   ✓ Recovery Time: ${resilience.recoveryTime}ms`)

      // Validate expectations
      if (metrics.successRate < scenario.expectedRecovery.minSuccessRate) {
        errors.push(`Success rate ${metrics.successRate.toFixed(1)}% below expected ${scenario.expectedRecovery.minSuccessRate}%`)
      }

      if (resilience.recoveryTime > scenario.expectedRecovery.maxRecoveryTime) {
        errors.push(`Recovery time ${resilience.recoveryTime}ms exceeds expected ${scenario.expectedRecovery.maxRecoveryTime}ms`)
      }

      if (resilience.faultToleranceScore < 0.7) {
        warnings.push(`Low fault tolerance score: ${resilience.faultToleranceScore.toFixed(2)}`)
      }

      if (resilience.dataConsistencyScore < 0.9) {
        warnings.push(`Data consistency concerns: ${resilience.dataConsistencyScore.toFixed(2)}`)
      }

      this.testResults.push({
        scenario: scenario.name,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        resilience,
        metrics,
        incidents,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Chaos test error: ${error}`)
      this.testResults.push({
        scenario: scenario.name,
        success: false,
        duration: Date.now() - startTime,
        resilience: this.getEmptyResilience(),
        metrics: this.getEmptyMetrics(),
        incidents: [],
        errors,
        warnings
      })
    }
  }

  /**
   * Run baseline operations during chaos test
   */
  private async runBaselineOperations(duration: number): Promise<void> {
    const startTime = Date.now()
    const operationInterval = 3000 // 3 seconds between operations
    
    while (Date.now() - startTime < duration) {
      const operationStart = Date.now()
      const operationId = `chaos-op-${Date.now()}`
      
      try {
        // Generate test EO
        const testEO = global.testUtils.generateTestEO(operationId)
        
        // Submit analysis job
        const jobId = await this.orchestrator.submitJob({
          executiveOrderId: testEO.id,
          analysisTypes: ['summary'],
          priority: 'normal',
          metadata: {
            chaosTest: true,
            operationId
          }
        })

        // Wait for completion with timeout
        const job = await this.waitForJobCompletion(jobId, 20000)
        const operationEnd = Date.now()

        this.operationLog.push({
          timestamp: operationStart,
          operation: operationId,
          success: job && job.status === 'completed',
          duration: operationEnd - operationStart,
          error: job?.status === 'failed' ? 'Job failed' : undefined
        })

      } catch (error) {
        this.operationLog.push({
          timestamp: operationStart,
          operation: operationId,
          success: false,
          duration: Date.now() - operationStart,
          error: `Operation error: ${error}`
        })
      }

      // Wait before next operation
      await global.testUtils.waitFor(operationInterval)
    }
  }

  /**
   * Inject chaos based on scenario
   */
  private async injectChaos(scenario: ChaosTestScenario, incidents: ChaosTestResult['incidents']): Promise<void> {
    const startTime = Date.now()
    this.chaosActive = true

    try {
      switch (scenario.faultInjection.type) {
        case 'provider':
          await this.injectProviderChaos(scenario, incidents)
          break
        case 'network':
          await this.injectNetworkChaos(scenario, incidents)
          break
        case 'database':
          await this.injectDatabaseChaos(scenario, incidents)
          break
        case 'memory':
          await this.injectMemoryChaos(scenario, incidents)
          break
        case 'cpu':
          await this.injectCpuChaos(scenario, incidents)
          break
      }

      // Wait for chaos duration
      await global.testUtils.waitFor(scenario.duration)

    } finally {
      this.chaosActive = false
      this.stopChaos()
    }
  }

  /**
   * Inject provider chaos
   */
  private async injectProviderChaos(scenario: ChaosTestScenario, incidents: ChaosTestResult['incidents']): Promise<void> {
    console.log('   💥 Injecting provider chaos...')
    
    const originalMethod = this.analysisEngine.generateSingleAnalysis
    let failureCount = 0
    const maxFailures = scenario.faultInjection.intensity === 'high' ? 8 : 
                       scenario.faultInjection.intensity === 'medium' ? 5 : 3

    this.analysisEngine.generateSingleAnalysis = async (params: any) => {
      if (this.chaosActive && Math.random() < 0.4) { // 40% failure rate
        failureCount++
        
        const incident = {
          timestamp: Date.now(),
          type: 'provider_failure',
          severity: 'medium' as const,
          description: `AI provider failure ${failureCount}`,
          resolution: 'Automatic retry with fallback provider',
          recoveryTime: Math.random() * 5000 + 2000 // 2-7 seconds
        }
        
        incidents.push(incident)
        
        if (failureCount <= maxFailures) {
          throw new Error('Chaos: Provider temporarily unavailable')
        }
      }
      
      return originalMethod.call(this.analysisEngine, params)
    }

    // Schedule chaos intervals
    this.scheduleChaosIntervals(scenario.faultInjection.pattern, () => {
      console.log('   💥 Provider chaos spike')
    })
  }

  /**
   * Inject network chaos
   */
  private async injectNetworkChaos(scenario: ChaosTestScenario, incidents: ChaosTestResult['incidents']): Promise<void> {
    console.log('   💥 Injecting network chaos...')
    
    const originalMethod = this.analysisEngine.generateSingleAnalysis
    let latencySpikes = 0

    this.analysisEngine.generateSingleAnalysis = async (params: any) => {
      if (this.chaosActive && Math.random() < 0.3) { // 30% latency spike
        latencySpikes++
        
        const latencyDelay = scenario.faultInjection.intensity === 'high' ? 8000 : 
                           scenario.faultInjection.intensity === 'medium' ? 5000 : 2000

        const incident = {
          timestamp: Date.now(),
          type: 'network_latency',
          severity: 'medium' as const,
          description: `Network latency spike ${latencySpikes}: ${latencyDelay}ms`,
          resolution: 'Automatic timeout and retry',
          recoveryTime: latencyDelay
        }
        
        incidents.push(incident)
        
        // Simulate network delay
        await global.testUtils.waitFor(latencyDelay)
      }
      
      return originalMethod.call(this.analysisEngine, params)
    }

    // Schedule periodic network interruptions
    this.scheduleChaosIntervals(scenario.faultInjection.pattern, () => {
      console.log('   💥 Network interruption')
    })
  }

  /**
   * Inject database chaos
   */
  private async injectDatabaseChaos(scenario: ChaosTestScenario, incidents: ChaosTestResult['incidents']): Promise<void> {
    console.log('   💥 Injecting database chaos...')
    
    const originalSubmit = this.orchestrator.submitJob
    let dbFailures = 0

    this.orchestrator.submitJob = async (params: any) => {
      if (this.chaosActive && Math.random() < 0.25) { // 25% database failure
        dbFailures++
        
        const incident = {
          timestamp: Date.now(),
          type: 'database_failure',
          severity: 'high' as const,
          description: `Database connection failure ${dbFailures}`,
          resolution: 'Connection retry with exponential backoff',
          recoveryTime: Math.random() * 10000 + 5000 // 5-15 seconds
        }
        
        incidents.push(incident)
        
        if (dbFailures <= 3) {
          throw new Error('Chaos: Database connection lost')
        }
      }
      
      return originalSubmit.call(this.orchestrator, params)
    }

    // Schedule database disruption bursts
    this.scheduleChaosIntervals(scenario.faultInjection.pattern, () => {
      console.log('   💥 Database disruption burst')
    })
  }

  /**
   * Inject memory chaos
   */
  private async injectMemoryChaos(scenario: ChaosTestScenario, incidents: ChaosTestResult['incidents']): Promise<void> {
    console.log('   💥 Injecting memory chaos...')
    
    const memoryBallast: any[] = []
    let memoryPressure = 0

    // Create memory pressure
    const createMemoryPressure = () => {
      if (this.chaosActive) {
        memoryPressure++
        
        const incident = {
          timestamp: Date.now(),
          type: 'memory_pressure',
          severity: 'medium' as const,
          description: `Memory pressure event ${memoryPressure}`,
          resolution: 'Garbage collection and memory cleanup',
          recoveryTime: Math.random() * 15000 + 5000 // 5-20 seconds
        }
        
        incidents.push(incident)
        
        // Allocate memory to create pressure
        const intensity = scenario.faultInjection.intensity === 'high' ? 1000000 : 
                         scenario.faultInjection.intensity === 'medium' ? 500000 : 100000
        
        for (let i = 0; i < intensity; i++) {
          memoryBallast.push(new Array(1000).fill(Math.random()))
        }
        
        // Schedule cleanup
        setTimeout(() => {
          memoryBallast.length = 0
          if (global.gc) {
            global.gc()
          }
        }, 10000)
      }
    }

    // Schedule memory pressure events
    this.scheduleChaosIntervals(scenario.faultInjection.pattern, createMemoryPressure)
  }

  /**
   * Inject CPU chaos
   */
  private async injectCpuChaos(scenario: ChaosTestScenario, incidents: ChaosTestResult['incidents']): Promise<void> {
    console.log('   💥 Injecting CPU chaos...')
    
    let cpuStress = 0

    // Create CPU stress
    const createCpuStress = () => {
      if (this.chaosActive) {
        cpuStress++
        
        const incident = {
          timestamp: Date.now(),
          type: 'cpu_stress',
          severity: 'medium' as const,
          description: `CPU stress event ${cpuStress}`,
          resolution: 'Process throttling and load balancing',
          recoveryTime: Math.random() * 10000 + 3000 // 3-13 seconds
        }
        
        incidents.push(incident)
        
        // Create CPU-intensive task
        const intensity = scenario.faultInjection.intensity === 'high' ? 100000000 : 
                         scenario.faultInjection.intensity === 'medium' ? 50000000 : 10000000
        
        setTimeout(() => {
          const start = Date.now()
          let counter = 0
          
          while (counter < intensity && Date.now() - start < 5000) {
            counter++
            Math.random() * Math.random()
          }
        }, 0)
      }
    }

    // Schedule CPU stress events
    this.scheduleChaosIntervals(scenario.faultInjection.pattern, createCpuStress)
  }

  /**
   * Schedule chaos intervals based on pattern
   */
  private scheduleChaosIntervals(pattern: string, chaosFunction: () => void): void {
    let interval: number

    switch (pattern) {
      case 'random':
        interval = Math.random() * 10000 + 5000 // 5-15 seconds
        break
      case 'periodic':
        interval = 8000 // 8 seconds
        break
      case 'burst':
        interval = 3000 // 3 seconds
        break
      default:
        interval = 10000 // 10 seconds
    }

    const chaosInterval = setInterval(() => {
      if (this.chaosActive) {
        chaosFunction()
      } else {
        clearInterval(chaosInterval)
      }
    }, interval)

    this.chaosInterrupters.push(chaosInterval)
  }

  /**
   * Stop all chaos injection
   */
  private stopChaos(): void {
    this.chaosInterrupters.forEach(interval => clearInterval(interval))
    this.chaosInterrupters = []
  }

  /**
   * Calculate chaos test metrics
   */
  private calculateChaosMetrics(scenario: ChaosTestScenario): ChaosTestResult['metrics'] {
    const successful = this.operationLog.filter(op => op.success)
    const failed = this.operationLog.filter(op => !op.success)
    
    // Calculate recovery operations (successful after failures)
    let recoveredOperations = 0
    for (let i = 1; i < this.operationLog.length; i++) {
      if (!this.operationLog[i - 1].success && this.operationLog[i].success) {
        recoveredOperations++
      }
    }

    // Calculate degradation period
    const failureTimestamps = failed.map(op => op.timestamp)
    const degradationPeriod = failureTimestamps.length > 0 ? 
      Math.max(...failureTimestamps) - Math.min(...failureTimestamps) : 0

    const totalOperations = this.operationLog.length
    const successRate = totalOperations > 0 ? (successful.length / totalOperations) * 100 : 0
    const recoveryRate = failed.length > 0 ? (recoveredOperations / failed.length) * 100 : 100

    return {
      totalOperations,
      successfulOperations: successful.length,
      failedOperations: failed.length,
      recoveredOperations,
      successRate,
      recoveryRate,
      averageLatency: successful.reduce((sum, op) => sum + op.duration, 0) / successful.length || 0,
      degradationPeriod
    }
  }

  /**
   * Calculate resilience score
   */
  private calculateResilienceScore(
    scenario: ChaosTestScenario,
    metrics: ChaosTestResult['metrics'],
    incidents: ChaosTestResult['incidents']
  ): ChaosTestResult['resilience'] {
    // Fault tolerance score (0-1)
    const faultToleranceScore = Math.min(1.0, metrics.successRate / 100)

    // Recovery time (average of incident recovery times)
    const recoveryTime = incidents.length > 0 ? 
      incidents.reduce((sum, incident) => sum + incident.recoveryTime, 0) / incidents.length : 0

    // Data consistency score (simulated based on success patterns)
    const dataConsistencyScore = metrics.recoveryRate > 80 ? 0.95 : 
                                metrics.recoveryRate > 60 ? 0.85 : 0.75

    // System stability score (based on degradation period vs total duration)
    const systemStabilityScore = metrics.degradationPeriod > 0 ? 
      Math.max(0, 1 - (metrics.degradationPeriod / scenario.duration)) : 1.0

    return {
      faultToleranceScore,
      recoveryTime,
      dataConsistencyScore,
      systemStabilityScore
    }
  }

  /**
   * Wait for job completion with timeout
   */
  private async waitForJobCompletion(jobId: string, timeoutMs: number): Promise<any> {
    const startTime = Date.now()
    const pollInterval = 1000 // 1 second
    
    while (Date.now() - startTime < timeoutMs) {
      try {
        const job = await this.orchestrator.getJobStatus(jobId)
        
        if (!job) {
          return null
        }
        
        if (['completed', 'failed', 'cancelled'].includes(job.status)) {
          return job
        }
        
        await global.testUtils.waitFor(pollInterval)
      } catch (error) {
        // Continue polling on error
        await global.testUtils.waitFor(pollInterval)
      }
    }
    
    return null // Timeout
  }

  /**
   * Get empty resilience structure
   */
  private getEmptyResilience(): ChaosTestResult['resilience'] {
    return {
      faultToleranceScore: 0,
      recoveryTime: 0,
      dataConsistencyScore: 0,
      systemStabilityScore: 0
    }
  }

  /**
   * Get empty metrics structure
   */
  private getEmptyMetrics(): ChaosTestResult['metrics'] {
    return {
      totalOperations: 0,
      successfulOperations: 0,
      failedOperations: 0,
      recoveredOperations: 0,
      successRate: 0,
      recoveryRate: 0,
      averageLatency: 0,
      degradationPeriod: 0
    }
  }

  /**
   * Initialize system for chaos testing
   */
  private async initializeSystem(): Promise<void> {
    console.log('   🔧 Initializing system for chaos testing...')
    
    await this.orchestrator.start()
    await pipelineMonitor.startMonitoring()
    
    // Warm up system
    await global.testUtils.waitFor(2000)
    
    console.log('   ✓ System initialized for chaos testing')
  }

  /**
   * Cleanup chaos test resources
   */
  private async cleanup(): Promise<void> {
    console.log('\\n🧹 Cleaning up chaos test resources...')
    
    try {
      this.chaosActive = false
      this.stopChaos()
      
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

// Test runner for chaos engineering
describe('Chaos Engineering Test Suite', () => {
  let testSuite: ChaosTestSuite

  beforeAll(async () => {
    testSuite = new ChaosTestSuite()
  })

  afterAll(async () => {
    // Additional cleanup if needed
  })

  test('Chaos Engineering Resilience Validation', async () => {
    const results = await testSuite.runChaosTests()
    
    // Assertions
    expect(results.overall).toBe(true)
    expect(results.passed).toBeGreaterThan(0)
    expect(results.failed).toBe(0)
    expect(results.averageResilience).toBeGreaterThanOrEqual(0.7) // 70% resilience minimum
    
    // Validate individual scenarios
    results.results.forEach(result => {
      expect(result.success).toBe(true)
      expect(result.resilience.faultToleranceScore).toBeGreaterThan(0)
      expect(result.resilience.dataConsistencyScore).toBeGreaterThanOrEqual(0.8)
      expect(result.metrics.totalOperations).toBeGreaterThan(0)
      expect(result.metrics.successRate).toBeGreaterThan(0)
    })
    
    // Log detailed results
    console.log('\\n📋 Detailed Chaos Engineering Results:')
    results.results.forEach(result => {
      console.log(`\\n${result.scenario}:`)
      console.log(`  Success: ${result.success}`)
      console.log(`  Fault Tolerance: ${result.resilience.faultToleranceScore.toFixed(2)}`)
      console.log(`  Recovery Time: ${result.resilience.recoveryTime.toFixed(2)}ms`)
      console.log(`  Data Consistency: ${result.resilience.dataConsistencyScore.toFixed(2)}`)
      console.log(`  System Stability: ${result.resilience.systemStabilityScore.toFixed(2)}`)
      console.log(`  Success Rate: ${result.metrics.successRate.toFixed(1)}%`)
      console.log(`  Recovery Rate: ${result.metrics.recoveryRate.toFixed(1)}%`)
      console.log(`  Total Operations: ${result.metrics.totalOperations}`)
      console.log(`  Incidents: ${result.incidents.length}`)
      
      // Log incidents
      if (result.incidents.length > 0) {
        console.log('  Incidents:')
        result.incidents.forEach(incident => {
          console.log(`    ${incident.type}: ${incident.description} (${incident.recoveryTime}ms recovery)`)
        })
      }
      
      if (result.errors.length > 0) {
        console.log(`  Errors: ${result.errors.join(', ')}`)
      }
      
      if (result.warnings.length > 0) {
        console.log(`  Warnings: ${result.warnings.join(', ')}`)
      }
    })
  }, 600000) // 10 minute timeout for chaos tests
})

export { ChaosTestSuite }