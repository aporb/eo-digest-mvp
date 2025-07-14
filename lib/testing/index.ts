/**
 * EO-Digest Testing Framework
 * Main entry point for comprehensive testing infrastructure
 */

export { IntegrationTestSuite } from './integration-tests'
export { PerformanceTestSuite } from './performance-tests'
export { QualityTestSuite } from './quality-tests'
export { LoadTestSuite } from './load-tests'
export { ChaosTestSuite } from './chaos-tests'
export { FederalRegisterTestSuite } from './federal-register-tests'
export { ContinuousTestSuite } from './continuous-tests'
export { TestAnalytics } from './test-analytics'
export { TestAutomationPipeline, createTestPipeline } from './test-automation-pipeline'

import { TestAutomationPipeline } from './test-automation-pipeline'
import { TestAnalytics } from './test-analytics'

/**
 * Main test runner for the EO-Digest system
 */
export class EODigestTestRunner {
  private pipeline: TestAutomationPipeline
  private analytics: TestAnalytics

  constructor() {
    this.pipeline = new TestAutomationPipeline()
    this.analytics = new TestAnalytics()
  }

  /**
   * Run complete test suite with analytics
   */
  async runCompleteTestSuite(): Promise<{
    pipelineExecution: any
    analytics: any
    summary: {
      overallStatus: 'passed' | 'failed' | 'warning'
      totalTests: number
      passed: number
      failed: number
      duration: number
      qualityGates: {
        quality: boolean
        performance: boolean
        sla: boolean
        cost: boolean
      }
      recommendations: string[]
    }
  }> {
    console.log('🚀 Starting Complete EO-Digest Test Suite...')
    console.log('=====================================')
    
    const overallStart = Date.now()
    
    try {
      // Initialize pipeline
      await this.pipeline.startPipeline()
      
      // Execute complete test pipeline
      const pipelineExecution = await this.pipeline.executePipeline('complete-suite')
      
      // Generate analytics
      const analytics = await this.analytics.runTestAnalytics()
      
      // Create summary
      const summary = this.createTestSummary(pipelineExecution, analytics, overallStart)
      
      // Print final summary
      this.printFinalSummary(summary)
      
      return {
        pipelineExecution,
        analytics,
        summary
      }
      
    } catch (error) {
      console.error('❌ Complete test suite failed:', error)
      throw error
    } finally {
      await this.pipeline.stopPipeline()
    }
  }

  /**
   * Run specific test suite
   */
  async runTestSuite(suiteName: string): Promise<any> {
    console.log(`🧪 Running ${suiteName} Test Suite...`)
    
    switch (suiteName.toLowerCase()) {
      case 'integration':
        const { IntegrationTestSuite } = await import('./integration-tests')
        return new IntegrationTestSuite().runIntegrationTests()
        
      case 'performance':
        const { PerformanceTestSuite } = await import('./performance-tests')
        return new PerformanceTestSuite().runPerformanceTests()
        
      case 'quality':
        const { QualityTestSuite } = await import('./quality-tests')
        return new QualityTestSuite().runQualityTests()
        
      case 'load':
        const { LoadTestSuite } = await import('./load-tests')
        return new LoadTestSuite().runLoadTests()
        
      case 'chaos':
        const { ChaosTestSuite } = await import('./chaos-tests')
        return new ChaosTestSuite().runChaosTests()
        
      case 'federal-register':
        const { FederalRegisterTestSuite } = await import('./federal-register-tests')
        return new FederalRegisterTestSuite().runFederalRegisterTests()
        
      case 'continuous':
        const { ContinuousTestSuite } = await import('./continuous-tests')
        return new ContinuousTestSuite().runContinuousTests()
        
      default:
        throw new Error(`Unknown test suite: ${suiteName}`)
    }
  }

  /**
   * Run analytics only
   */
  async runAnalytics(): Promise<any> {
    console.log('📊 Running Test Analytics...')
    return this.analytics.runTestAnalytics()
  }

  /**
   * Create test summary
   */
  private createTestSummary(pipelineExecution: any, analytics: any, startTime: number): any {
    const duration = Date.now() - startTime
    
    // Calculate totals from pipeline execution
    const totalTests = pipelineExecution.stages
      .filter((stage: any) => stage.status === 'completed')
      .reduce((sum: number, stage: any) => sum + (stage.metrics.passed || 0) + (stage.metrics.failed || 0), 0)
      
    const passed = pipelineExecution.stages
      .filter((stage: any) => stage.status === 'completed')
      .reduce((sum: number, stage: any) => sum + (stage.metrics.passed || 0), 0)
      
    const failed = pipelineExecution.stages
      .filter((stage: any) => stage.status === 'completed')
      .reduce((sum: number, stage: any) => sum + (stage.metrics.failed || 0), 0)

    // Extract recommendations
    const recommendations = analytics.recommendations?.slice(0, 5).map((rec: any) => rec.title) || []

    return {
      overallStatus: pipelineExecution.results.overallStatus,
      totalTests,
      passed,
      failed,
      duration,
      qualityGates: pipelineExecution.results,
      recommendations
    }
  }

  /**
   * Print final summary
   */
  private printFinalSummary(summary: any): void {
    console.log('\\n🎯 EO-DIGEST TEST SUITE SUMMARY')
    console.log('=====================================')
    console.log(`Overall Status: ${summary.overallStatus.toUpperCase()}`)
    console.log(`Total Tests: ${summary.totalTests}`)
    console.log(`Passed: ${summary.passed}`)
    console.log(`Failed: ${summary.failed}`)
    console.log(`Success Rate: ${((summary.passed / summary.totalTests) * 100).toFixed(1)}%`)
    console.log(`Duration: ${(summary.duration / 1000 / 60).toFixed(2)} minutes`)
    console.log()
    
    console.log('🚪 Quality Gates:')
    console.log(`  Quality: ${summary.qualityGates.qualityGate ? '✅ PASSED' : '❌ FAILED'}`)
    console.log(`  Performance: ${summary.qualityGates.performanceGate ? '✅ PASSED' : '❌ FAILED'}`)
    console.log(`  SLA: ${summary.qualityGates.slaGate ? '✅ PASSED' : '❌ FAILED'}`)
    console.log(`  Cost: ${summary.qualityGates.costGate ? '✅ PASSED' : '❌ FAILED'}`)
    console.log()
    
    if (summary.recommendations.length > 0) {
      console.log('💡 Top Recommendations:')
      summary.recommendations.forEach((rec: string, index: number) => {
        console.log(`  ${index + 1}. ${rec}`)
      })
      console.log()
    }
    
    console.log('🔧 Test Infrastructure Components:')
    console.log('  ✅ Integration Tests - End-to-end pipeline validation')
    console.log('  ✅ Performance Tests - Latency, throughput, resource usage')
    console.log('  ✅ Quality Tests - Multi-model validation, human review')
    console.log('  ✅ Load Tests - 30-minute SLA validation under load')
    console.log('  ✅ Chaos Tests - System resilience and recovery')
    console.log('  ✅ Federal Register Tests - External API integration')
    console.log('  ✅ Continuous Tests - Regression and drift detection')
    console.log('  ✅ Test Analytics - Comprehensive reporting and insights')
    console.log('  ✅ Automation Pipeline - CI/CD integration and orchestration')
    console.log()
    
    if (summary.overallStatus === 'passed') {
      console.log('🎉 All tests passed! System is ready for production deployment.')
    } else {
      console.log('⚠️  Some tests failed. Please review the detailed results and address issues.')
    }
    
    console.log('=====================================')
  }
}

/**
 * CLI interface for running tests
 */
export const runTests = async (args: string[]) => {
  const testRunner = new EODigestTestRunner()
  
  if (args.length === 0 || args[0] === 'all') {
    return testRunner.runCompleteTestSuite()
  }
  
  if (args[0] === 'analytics') {
    return testRunner.runAnalytics()
  }
  
  return testRunner.runTestSuite(args[0])
}

// Export main test runner instance
export const testRunner = new EODigestTestRunner()

// Export test configuration
export const testConfig = {
  suites: [
    'integration',
    'performance', 
    'quality',
    'load',
    'chaos',
    'federal-register',
    'continuous'
  ],
  timeout: {
    integration: 5 * 60 * 1000,     // 5 minutes
    performance: 10 * 60 * 1000,    // 10 minutes
    quality: 10 * 60 * 1000,        // 10 minutes
    load: 35 * 60 * 1000,           // 35 minutes
    chaos: 10 * 60 * 1000,          // 10 minutes
    federalRegister: 10 * 60 * 1000, // 10 minutes
    continuous: 15 * 60 * 1000      // 15 minutes
  },
  thresholds: {
    quality: 0.85,
    performance: 10000, // 10 seconds
    sla: 0.95,          // 95%
    cost: 0.05          // $0.05 per analysis
  }
}

// Default export
export default {
  EODigestTestRunner,
  testRunner,
  runTests,
  testConfig
}