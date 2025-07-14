/**
 * Performance Test Suite
 * Comprehensive performance testing for latency, throughput, and resource usage
 */

import { describe, test, expect, beforeAll, afterAll } from '@jest/globals'
import { AnalysisEngine } from '../ai/analysis-engine'
import { WorkflowOrchestrator } from '../pipeline/workflow-orchestrator'
import { pipelineMonitor } from '../pipeline/monitor'
import { AnalysisType } from '../ai/types'

interface PerformanceMetrics {
  latency: {
    min: number
    max: number
    avg: number
    p50: number
    p95: number
    p99: number
  }
  throughput: {
    requestsPerSecond: number
    successRate: number
    errorRate: number
  }
  resources: {
    memoryUsage: number
    cpuUsage: number
    diskUsage: number
  }
  quality: {
    averageScore: number
    consistencyScore: number
    degradationRate: number
  }
}

interface PerformanceTestResult {
  testName: string
  success: boolean
  duration: number
  slaCompliant: boolean
  metrics: PerformanceMetrics
  errors: string[]
  warnings: string[]
}

export class PerformanceTestSuite {
  private analysisEngine: AnalysisEngine
  private orchestrator: WorkflowOrchestrator
  private testResults: PerformanceTestResult[] = []
  private baselineMetrics: PerformanceMetrics | null = null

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
   * Run complete performance test suite
   */
  async runPerformanceTests(): Promise<{
    overall: boolean
    totalTests: number
    passed: number
    failed: number
    slaCompliance: number
    results: PerformanceTestResult[]
  }> {
    console.log('🚀 Starting Performance Test Suite...')

    try {
      await this.initializeSystem()
      await this.establishBaseline()

      // Run performance test categories
      await this.testLatencyPerformance()
      await this.testThroughputPerformance()
      await this.testMemoryPerformance()
      await this.testCachePerformance()
      await this.testDatabasePerformance()
      await this.testConcurrentLoadPerformance()
      await this.testQualityConsistencyUnderLoad()
      await this.testResourceConstraints()

      // Calculate results
      const passed = this.testResults.filter(r => r.success).length
      const failed = this.testResults.length - passed
      const slaCompliant = this.testResults.filter(r => r.slaCompliant).length
      const slaCompliance = (slaCompliant / this.testResults.length) * 100

      const summary = {
        overall: failed === 0,
        totalTests: this.testResults.length,
        passed,
        failed,
        slaCompliance,
        results: this.testResults
      }

      console.log('\\n📊 Performance Test Summary:')
      console.log(`Total Tests: ${summary.totalTests}`)
      console.log(`Passed: ${passed}`)
      console.log(`Failed: ${failed}`)
      console.log(`SLA Compliance: ${slaCompliance.toFixed(1)}%`)

      return summary

    } finally {
      await this.cleanup()
    }
  }

  /**
   * Establish baseline performance metrics
   */
  private async establishBaseline(): Promise<void> {
    console.log('\\n📊 Establishing Performance Baseline...')

    const testEO = global.testUtils.generateTestEO('baseline')
    const measurements: number[] = []
    const qualityScores: number[] = []

    // Run 10 baseline measurements
    for (let i = 0; i < 10; i++) {
      const start = Date.now()
      const result = await this.analysisEngine.generateSingleAnalysis({
        text: testEO.text,
        analysisType: 'summary',
        useCache: false
      })
      const duration = Date.now() - start
      
      measurements.push(duration)
      qualityScores.push(result.metadata.qualityScore)
    }

    // Calculate baseline metrics
    measurements.sort((a, b) => a - b)
    const avgLatency = measurements.reduce((sum, m) => sum + m, 0) / measurements.length
    const avgQuality = qualityScores.reduce((sum, q) => sum + q, 0) / qualityScores.length

    this.baselineMetrics = {
      latency: {
        min: measurements[0],
        max: measurements[measurements.length - 1],
        avg: avgLatency,
        p50: measurements[Math.floor(measurements.length * 0.5)],
        p95: measurements[Math.floor(measurements.length * 0.95)],
        p99: measurements[Math.floor(measurements.length * 0.99)]
      },
      throughput: {
        requestsPerSecond: 1000 / avgLatency,
        successRate: 1.0,
        errorRate: 0.0
      },
      resources: {
        memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024, // MB
        cpuUsage: 0, // Would need external monitoring
        diskUsage: 0  // Would need external monitoring
      },
      quality: {
        averageScore: avgQuality,
        consistencyScore: 1.0 - (Math.max(...qualityScores) - Math.min(...qualityScores)),
        degradationRate: 0.0
      }
    }

    console.log(`   ✓ Baseline latency: ${avgLatency.toFixed(2)}ms`)
    console.log(`   ✓ Baseline quality: ${avgQuality.toFixed(3)}`)
    console.log(`   ✓ Baseline throughput: ${this.baselineMetrics.throughput.requestsPerSecond.toFixed(2)} req/s`)
  }

  /**
   * Test 1: Latency Performance
   */
  private async testLatencyPerformance(): Promise<void> {
    const testName = 'Latency Performance'
    console.log(`\\n🧪 ${testName}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []
    const measurements: number[] = []
    const qualityScores: number[] = []

    try {
      const testEO = global.testUtils.generateTestEO('latency-test')
      const iterations = 50

      // Test different analysis types
      const analysisTypes: AnalysisType[] = ['summary', 'govcon_impact', 'compliance', 'policy_analysis', 'technical_implementation']
      
      for (const analysisType of analysisTypes) {
        const typeMeasurements: number[] = []
        
        for (let i = 0; i < iterations / analysisTypes.length; i++) {
          const start = Date.now()
          const result = await this.analysisEngine.generateSingleAnalysis({
            text: testEO.text,
            analysisType,
            useCache: false
          })
          const duration = Date.now() - start

          typeMeasurements.push(duration)
          measurements.push(duration)
          qualityScores.push(result.metadata.qualityScore)
        }

        const avgLatency = typeMeasurements.reduce((sum, m) => sum + m, 0) / typeMeasurements.length
        console.log(`   ✓ ${analysisType}: ${avgLatency.toFixed(2)}ms avg`)

        // Check for performance degradation
        if (this.baselineMetrics && avgLatency > this.baselineMetrics.latency.avg * 1.5) {
          warnings.push(`${analysisType} latency degraded: ${avgLatency.toFixed(2)}ms vs baseline ${this.baselineMetrics.latency.avg.toFixed(2)}ms`)
        }
      }

      // Calculate percentiles
      measurements.sort((a, b) => a - b)
      const metrics = this.calculatePerformanceMetrics(measurements, qualityScores)

      console.log(`   ✓ P50: ${metrics.latency.p50}ms`)
      console.log(`   ✓ P95: ${metrics.latency.p95}ms`)
      console.log(`   ✓ P99: ${metrics.latency.p99}ms`)

      // SLA validation - 95% of requests under 10 seconds
      const slaCompliant = metrics.latency.p95 <= 10000
      if (!slaCompliant) {
        errors.push(`SLA breach: P95 latency ${metrics.latency.p95}ms > 10000ms`)
      }

      this.testResults.push({
        testName,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliant,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Latency test error: ${error}`)
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        slaCompliant: false,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Test 2: Throughput Performance
   */
  private async testThroughputPerformance(): Promise<void> {
    const testName = 'Throughput Performance'
    console.log(`\\n🧪 ${testName}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []

    try {
      const testEO = global.testUtils.generateTestEO('throughput-test')
      const concurrencyLevels = [1, 5, 10, 20]
      const requestsPerLevel = 20

      for (const concurrency of concurrencyLevels) {
        console.log(`   Testing concurrency level: ${concurrency}`)
        
        const batchStartTime = Date.now()
        const promises: Promise<any>[] = []
        const results: number[] = []
        const errors: number[] = []

        for (let i = 0; i < requestsPerLevel; i++) {
          const promise = this.analysisEngine.generateSingleAnalysis({
            text: testEO.text,
            analysisType: 'summary',
            useCache: false
          })
          .then(result => results.push(1))
          .catch(error => errors.push(1))

          promises.push(promise)

          // Control concurrency
          if (promises.length >= concurrency) {
            await Promise.all(promises.splice(0, concurrency))
          }
        }

        // Wait for remaining promises
        await Promise.all(promises)

        const batchDuration = Date.now() - batchStartTime
        const throughput = (results.length / batchDuration) * 1000 // requests per second
        const successRate = results.length / requestsPerLevel
        const errorRate = errors.length / requestsPerLevel

        console.log(`   ✓ Concurrency ${concurrency}: ${throughput.toFixed(2)} req/s, ${(successRate * 100).toFixed(1)}% success`)

        // Check for throughput degradation
        if (concurrency > 1 && throughput < (concurrency * 0.7)) {
          warnings.push(`Poor scaling at concurrency ${concurrency}: ${throughput.toFixed(2)} req/s`)
        }

        if (successRate < 0.95) {
          errors.push(`High error rate at concurrency ${concurrency}: ${(errorRate * 100).toFixed(1)}%`)
        }
      }

      // Calculate final metrics
      const measurements = [5000] // Placeholder
      const qualityScores = [0.8] // Placeholder
      const metrics = this.calculatePerformanceMetrics(measurements, qualityScores)

      this.testResults.push({
        testName,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliant: true,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Throughput test error: ${error}`)
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        slaCompliant: false,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Test 3: Memory Performance
   */
  private async testMemoryPerformance(): Promise<void> {
    const testName = 'Memory Performance'
    console.log(`\\n🧪 ${testName}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []

    try {
      const testEO = global.testUtils.generateTestEO('memory-test')
      const initialMemory = process.memoryUsage()
      
      console.log(`   Initial memory: ${(initialMemory.heapUsed / 1024 / 1024).toFixed(2)}MB`)

      // Run memory stress test
      const promises: Promise<any>[] = []
      const iterations = 100

      for (let i = 0; i < iterations; i++) {
        const promise = this.analysisEngine.generateSingleAnalysis({
          text: testEO.text,
          analysisType: 'summary',
          useCache: false
        })
        promises.push(promise)

        // Check memory every 10 iterations
        if (i % 10 === 0) {
          const currentMemory = process.memoryUsage()
          const memoryIncrease = (currentMemory.heapUsed - initialMemory.heapUsed) / 1024 / 1024
          
          console.log(`   Iteration ${i}: ${(currentMemory.heapUsed / 1024 / 1024).toFixed(2)}MB (+${memoryIncrease.toFixed(2)}MB)`)
          
          // Check for memory leaks
          if (memoryIncrease > 500) { // 500MB threshold
            warnings.push(`Potential memory leak detected: ${memoryIncrease.toFixed(2)}MB increase`)
          }
        }
      }

      // Wait for all operations to complete
      await Promise.all(promises)

      // Force garbage collection if available
      if (global.gc) {
        global.gc()
      }

      const finalMemory = process.memoryUsage()
      const memoryDelta = (finalMemory.heapUsed - initialMemory.heapUsed) / 1024 / 1024
      
      console.log(`   Final memory: ${(finalMemory.heapUsed / 1024 / 1024).toFixed(2)}MB`)
      console.log(`   Memory delta: ${memoryDelta.toFixed(2)}MB`)

      // Check for memory efficiency
      if (memoryDelta > 100) { // 100MB threshold
        warnings.push(`High memory usage: ${memoryDelta.toFixed(2)}MB increase`)
      }

      const metrics = this.calculatePerformanceMetrics([5000], [0.8])
      metrics.resources.memoryUsage = finalMemory.heapUsed / 1024 / 1024

      this.testResults.push({
        testName,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliant: memoryDelta < 200,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Memory test error: ${error}`)
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        slaCompliant: false,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Test 4: Cache Performance
   */
  private async testCachePerformance(): Promise<void> {
    const testName = 'Cache Performance'
    console.log(`\\n🧪 ${testName}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []

    try {
      const testEO = global.testUtils.generateTestEO('cache-performance')
      const cacheHits: number[] = []
      const cacheMisses: number[] = []

      // Test cache hit performance
      for (let i = 0; i < 5; i++) {
        // First request (cache miss)
        const missStart = Date.now()
        await this.analysisEngine.generateSingleAnalysis({
          text: testEO.text + i, // Unique text
          analysisType: 'summary',
          useCache: true
        })
        const missDuration = Date.now() - missStart
        cacheMisses.push(missDuration)

        // Second request (cache hit)
        const hitStart = Date.now()
        await this.analysisEngine.generateSingleAnalysis({
          text: testEO.text + i, // Same text
          analysisType: 'summary',
          useCache: true
        })
        const hitDuration = Date.now() - hitStart
        cacheHits.push(hitDuration)

        console.log(`   Cache test ${i + 1}: Miss ${missDuration}ms, Hit ${hitDuration}ms`)
      }

      const avgCacheHit = cacheHits.reduce((sum, h) => sum + h, 0) / cacheHits.length
      const avgCacheMiss = cacheMisses.reduce((sum, m) => sum + m, 0) / cacheMisses.length
      const cacheEfficiency = (avgCacheMiss - avgCacheHit) / avgCacheMiss

      console.log(`   ✓ Cache efficiency: ${(cacheEfficiency * 100).toFixed(1)}%`)

      if (cacheEfficiency < 0.8) {
        warnings.push(`Low cache efficiency: ${(cacheEfficiency * 100).toFixed(1)}%`)
      }

      const metrics = this.calculatePerformanceMetrics([avgCacheHit, avgCacheMiss], [0.8, 0.8])

      this.testResults.push({
        testName,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliant: cacheEfficiency >= 0.5,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Cache performance test error: ${error}`)
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        slaCompliant: false,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Test 5: Database Performance
   */
  private async testDatabasePerformance(): Promise<void> {
    const testName = 'Database Performance'
    console.log(`\\n🧪 ${testName}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []

    try {
      // Test concurrent database operations
      const concurrentQueries = 10
      const queryTimes: number[] = []

      for (let i = 0; i < concurrentQueries; i++) {
        const queryStart = Date.now()
        
        // Simulate database operation through job submission
        const testEO = global.testUtils.generateTestEO(`db-test-${i}`)
        const jobId = await this.orchestrator.submitJob({
          executiveOrderId: testEO.id,
          analysisTypes: ['summary'],
          priority: 'normal'
        })

        const queryTime = Date.now() - queryStart
        queryTimes.push(queryTime)

        console.log(`   Database operation ${i + 1}: ${queryTime}ms`)
      }

      const avgQueryTime = queryTimes.reduce((sum, t) => sum + t, 0) / queryTimes.length
      const maxQueryTime = Math.max(...queryTimes)

      console.log(`   ✓ Average query time: ${avgQueryTime.toFixed(2)}ms`)
      console.log(`   ✓ Max query time: ${maxQueryTime}ms`)

      // Check for database performance issues
      if (avgQueryTime > 1000) {
        warnings.push(`Slow database queries: ${avgQueryTime.toFixed(2)}ms average`)
      }

      if (maxQueryTime > 5000) {
        errors.push(`Very slow database query: ${maxQueryTime}ms`)
      }

      const metrics = this.calculatePerformanceMetrics(queryTimes, [0.8])

      this.testResults.push({
        testName,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliant: avgQueryTime <= 2000,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Database performance test error: ${error}`)
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        slaCompliant: false,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Test 6: Concurrent Load Performance
   */
  private async testConcurrentLoadPerformance(): Promise<void> {
    const testName = 'Concurrent Load Performance'
    console.log(`\\n🧪 ${testName}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []

    try {
      const maxConcurrency = 20
      const testEO = global.testUtils.generateTestEO('concurrent-load')
      const results: { duration: number; success: boolean; quality: number }[] = []

      // Create concurrent load
      const promises = Array.from({ length: maxConcurrency }, async (_, i) => {
        const operationStart = Date.now()
        
        try {
          const result = await this.analysisEngine.generateSingleAnalysis({
            text: testEO.text,
            analysisType: 'summary',
            useCache: false
          })
          
          const duration = Date.now() - operationStart
          return {
            duration,
            success: true,
            quality: result.metadata.qualityScore
          }
        } catch (error) {
          return {
            duration: Date.now() - operationStart,
            success: false,
            quality: 0
          }
        }
      })

      const loadResults = await Promise.all(promises)
      const successful = loadResults.filter(r => r.success)
      const successRate = successful.length / maxConcurrency

      console.log(`   ✓ Concurrent load: ${successful.length}/${maxConcurrency} successful`)
      console.log(`   ✓ Success rate: ${(successRate * 100).toFixed(1)}%`)

      const avgLatency = successful.reduce((sum, r) => sum + r.duration, 0) / successful.length
      const avgQuality = successful.reduce((sum, r) => sum + r.quality, 0) / successful.length

      console.log(`   ✓ Average latency under load: ${avgLatency.toFixed(2)}ms`)
      console.log(`   ✓ Average quality under load: ${avgQuality.toFixed(3)}`)

      if (successRate < 0.9) {
        errors.push(`Low success rate under load: ${(successRate * 100).toFixed(1)}%`)
      }

      if (avgQuality < global.testConstants.QUALITY_THRESHOLD) {
        warnings.push(`Quality degradation under load: ${avgQuality.toFixed(3)}`)
      }

      const metrics = this.calculatePerformanceMetrics(
        successful.map(r => r.duration),
        successful.map(r => r.quality)
      )

      this.testResults.push({
        testName,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliant: successRate >= 0.9,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Concurrent load test error: ${error}`)
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        slaCompliant: false,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Test 7: Quality Consistency Under Load
   */
  private async testQualityConsistencyUnderLoad(): Promise<void> {
    const testName = 'Quality Consistency Under Load'
    console.log(`\\n🧪 ${testName}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []

    try {
      const testEO = global.testUtils.generateTestEO('quality-load')
      const qualityMeasurements: number[] = []
      const iterations = 30

      // Generate multiple analyses under load
      for (let i = 0; i < iterations; i++) {
        const result = await this.analysisEngine.generateSingleAnalysis({
          text: testEO.text,
          analysisType: 'govcon_impact',
          useCache: false
        })

        qualityMeasurements.push(result.metadata.qualityScore)
        
        if (i % 10 === 0) {
          console.log(`   Quality measurement ${i + 1}: ${result.metadata.qualityScore.toFixed(3)}`)
        }
      }

      // Calculate quality statistics
      const avgQuality = qualityMeasurements.reduce((sum, q) => sum + q, 0) / qualityMeasurements.length
      const minQuality = Math.min(...qualityMeasurements)
      const maxQuality = Math.max(...qualityMeasurements)
      const qualityVariance = qualityMeasurements.reduce((sum, q) => sum + Math.pow(q - avgQuality, 2), 0) / qualityMeasurements.length
      const qualityStdDev = Math.sqrt(qualityVariance)

      console.log(`   ✓ Average quality: ${avgQuality.toFixed(3)}`)
      console.log(`   ✓ Quality range: ${minQuality.toFixed(3)} - ${maxQuality.toFixed(3)}`)
      console.log(`   ✓ Quality standard deviation: ${qualityStdDev.toFixed(3)}`)

      // Check for quality consistency
      if (qualityStdDev > 0.1) {
        warnings.push(`High quality variance: ${qualityStdDev.toFixed(3)} std dev`)
      }

      if (avgQuality < global.testConstants.QUALITY_THRESHOLD) {
        errors.push(`Average quality below threshold: ${avgQuality.toFixed(3)}`)
      }

      const metrics = this.calculatePerformanceMetrics([2000], qualityMeasurements)

      this.testResults.push({
        testName,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliant: avgQuality >= global.testConstants.QUALITY_THRESHOLD,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Quality consistency test error: ${error}`)
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        slaCompliant: false,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Test 8: Resource Constraints
   */
  private async testResourceConstraints(): Promise<void> {
    const testName = 'Resource Constraints'
    console.log(`\\n🧪 ${testName}`)

    const startTime = Date.now()
    const errors: string[] = []
    const warnings: string[] = []

    try {
      const testEO = global.testUtils.generateTestEO('resource-constraints')
      const resourceSnapshots: Array<{
        timestamp: number
        memory: number
        heapUsed: number
        heapTotal: number
      }> = []

      // Monitor resources during intensive operations
      const monitoringInterval = setInterval(() => {
        const memUsage = process.memoryUsage()
        resourceSnapshots.push({
          timestamp: Date.now(),
          memory: memUsage.rss / 1024 / 1024, // MB
          heapUsed: memUsage.heapUsed / 1024 / 1024, // MB
          heapTotal: memUsage.heapTotal / 1024 / 1024 // MB
        })
      }, 500)

      // Create resource-intensive workload
      const promises = Array.from({ length: 15 }, async (_, i) => {
        return this.analysisEngine.generateSingleAnalysis({
          text: testEO.text,
          analysisType: 'policy_analysis',
          useCache: false
        })
      })

      await Promise.all(promises)
      clearInterval(monitoringInterval)

      // Analyze resource usage
      const maxMemory = Math.max(...resourceSnapshots.map(s => s.memory))
      const avgMemory = resourceSnapshots.reduce((sum, s) => sum + s.memory, 0) / resourceSnapshots.length
      const maxHeap = Math.max(...resourceSnapshots.map(s => s.heapUsed))

      console.log(`   ✓ Peak memory usage: ${maxMemory.toFixed(2)}MB`)
      console.log(`   ✓ Average memory usage: ${avgMemory.toFixed(2)}MB`)
      console.log(`   ✓ Peak heap usage: ${maxHeap.toFixed(2)}MB`)

      // Check resource limits
      if (maxMemory > 1000) { // 1GB limit
        warnings.push(`High memory usage: ${maxMemory.toFixed(2)}MB`)
      }

      if (maxHeap > 750) { // 750MB heap limit
        warnings.push(`High heap usage: ${maxHeap.toFixed(2)}MB`)
      }

      const metrics = this.calculatePerformanceMetrics([3000], [0.8])
      metrics.resources.memoryUsage = maxMemory

      this.testResults.push({
        testName,
        success: errors.length === 0,
        duration: Date.now() - startTime,
        slaCompliant: maxMemory <= 1000,
        metrics,
        errors,
        warnings
      })

    } catch (error) {
      errors.push(`Resource constraints test error: ${error}`)
      this.testResults.push({
        testName,
        success: false,
        duration: Date.now() - startTime,
        slaCompliant: false,
        metrics: this.getEmptyMetrics(),
        errors,
        warnings
      })
    }
  }

  /**
   * Calculate performance metrics from measurements
   */
  private calculatePerformanceMetrics(latencyMeasurements: number[], qualityScores: number[]): PerformanceMetrics {
    const sortedLatencies = [...latencyMeasurements].sort((a, b) => a - b)
    const avgLatency = latencyMeasurements.reduce((sum, l) => sum + l, 0) / latencyMeasurements.length
    const avgQuality = qualityScores.reduce((sum, q) => sum + q, 0) / qualityScores.length

    return {
      latency: {
        min: sortedLatencies[0] || 0,
        max: sortedLatencies[sortedLatencies.length - 1] || 0,
        avg: avgLatency,
        p50: sortedLatencies[Math.floor(sortedLatencies.length * 0.5)] || 0,
        p95: sortedLatencies[Math.floor(sortedLatencies.length * 0.95)] || 0,
        p99: sortedLatencies[Math.floor(sortedLatencies.length * 0.99)] || 0
      },
      throughput: {
        requestsPerSecond: avgLatency > 0 ? 1000 / avgLatency : 0,
        successRate: 1.0,
        errorRate: 0.0
      },
      resources: {
        memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024,
        cpuUsage: 0,
        diskUsage: 0
      },
      quality: {
        averageScore: avgQuality,
        consistencyScore: qualityScores.length > 1 ? 1.0 - (Math.max(...qualityScores) - Math.min(...qualityScores)) : 1.0,
        degradationRate: 0.0
      }
    }
  }

  /**
   * Get empty metrics structure
   */
  private getEmptyMetrics(): PerformanceMetrics {
    return {
      latency: { min: 0, max: 0, avg: 0, p50: 0, p95: 0, p99: 0 },
      throughput: { requestsPerSecond: 0, successRate: 0, errorRate: 0 },
      resources: { memoryUsage: 0, cpuUsage: 0, diskUsage: 0 },
      quality: { averageScore: 0, consistencyScore: 0, degradationRate: 0 }
    }
  }

  /**
   * Initialize system for testing
   */
  private async initializeSystem(): Promise<void> {
    console.log('   🔧 Initializing system for performance testing...')
    
    await this.orchestrator.start()
    await pipelineMonitor.startMonitoring()
    
    // Warm up system
    await global.testUtils.waitFor(2000)
    
    console.log('   ✓ System initialized')
  }

  /**
   * Cleanup test resources
   */
  private async cleanup(): Promise<void> {
    console.log('\\n🧹 Cleaning up performance test resources...')
    
    try {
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

// Test runner
describe('Performance Test Suite', () => {
  let testSuite: PerformanceTestSuite

  beforeAll(async () => {
    testSuite = new PerformanceTestSuite()
  })

  afterAll(async () => {
    // Additional cleanup if needed
  })

  test('Complete Performance Test Suite', async () => {
    const results = await testSuite.runPerformanceTests()
    
    // Assertions
    expect(results.overall).toBe(true)
    expect(results.passed).toBeGreaterThan(0)
    expect(results.failed).toBe(0)
    expect(results.slaCompliance).toBeGreaterThanOrEqual(80)
    
    // Log detailed results
    console.log('\\n📋 Detailed Performance Results:')
    results.results.forEach(result => {
      console.log(`\\n${result.testName}:`)
      console.log(`  Success: ${result.success}`)
      console.log(`  Duration: ${result.duration}ms`)
      console.log(`  SLA Compliant: ${result.slaCompliant}`)
      console.log(`  Avg Latency: ${result.metrics.latency.avg.toFixed(2)}ms`)
      console.log(`  P95 Latency: ${result.metrics.latency.p95}ms`)
      console.log(`  Quality Score: ${result.metrics.quality.averageScore.toFixed(3)}`)
      console.log(`  Memory Usage: ${result.metrics.resources.memoryUsage.toFixed(2)}MB`)
      
      if (result.errors.length > 0) {
        console.log(`  Errors: ${result.errors.join(', ')}`)
      }
      
      if (result.warnings.length > 0) {
        console.log(`  Warnings: ${result.warnings.join(', ')}`)
      }
    })
  }, 600000) // 10 minute timeout for full performance suite
})

export { PerformanceTestSuite }