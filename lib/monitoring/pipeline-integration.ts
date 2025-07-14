/**
 * Pipeline Monitoring Integration
 * 
 * Integrates the comprehensive monitoring system with the existing pipeline
 * orchestrator and workflow components to provide seamless monitoring.
 */

import { EventEmitter } from 'events'
import { PipelineJob, PipelineJobStatus } from '../pipeline/types'
import { AnalysisType, AIAnalysisResult, AIProvider } from '../ai/types'
import { monitoringManager } from './index'

/**
 * Pipeline monitoring integration wrapper
 * 
 * This class wraps the existing pipeline orchestrator and injects
 * monitoring hooks at key lifecycle points.
 */
export class MonitoredPipelineOrchestrator extends EventEmitter {
  private originalOrchestrator: any
  private isMonitoringEnabled = true

  constructor(orchestrator: any) {
    super()
    this.originalOrchestrator = orchestrator
    this.setupMonitoringHooks()
  }

  /**
   * Setup monitoring hooks for pipeline events
   */
  private setupMonitoringHooks(): void {
    // Hook into job submission
    const originalSubmitJob = this.originalOrchestrator.submitJob?.bind(this.originalOrchestrator)
    if (originalSubmitJob) {
      this.originalOrchestrator.submitJob = async (...args: any[]) => {
        const result = await originalSubmitJob(...args)
        
        // Get the job that was created
        const jobId = result
        const job = await this.originalOrchestrator.getJobStatus?.(jobId)
        
        if (job && this.isMonitoringEnabled) {
          await this.onJobCreated(job)
        }
        
        return result
      }
    }

    // Hook into the original orchestrator's events if it extends EventEmitter
    if (this.originalOrchestrator instanceof EventEmitter) {
      this.originalOrchestrator.on('job:started', this.onJobStarted.bind(this))
      this.originalOrchestrator.on('job:completed', this.onJobCompleted.bind(this))
      this.originalOrchestrator.on('job:failed', this.onJobFailed.bind(this))
      this.originalOrchestrator.on('job:progress', this.onJobProgress.bind(this))
    }
  }

  /**
   * Handle job creation
   */
  private async onJobCreated(job: PipelineJob): Promise<void> {
    try {
      // Initialize monitoring for this job
      await monitoringManager.onJobStarted(job)
      this.emit('monitoring:job_created', job)
    } catch (error) {
      console.error('Failed to initialize monitoring for job:', error)
      this.emit('monitoring:error', { job, error })
    }
  }

  /**
   * Handle job started event
   */
  private async onJobStarted(data: { jobId: string; job?: PipelineJob }): Promise<void> {
    try {
      if (data.job) {
        await monitoringManager.onJobStarted(data.job)
      }
      this.emit('monitoring:job_started', data)
    } catch (error) {
      console.error('Failed to track job start:', error)
      this.emit('monitoring:error', { jobId: data.jobId, error })
    }
  }

  /**
   * Handle job completion event
   */
  private async onJobCompleted(data: { 
    jobId: string
    results: Record<AnalysisType, AIAnalysisResult>
    metadata?: any 
  }): Promise<void> {
    try {
      // Extract monitoring metadata
      const monitoringMetadata = {
        provider: data.metadata?.provider || 'anthropic' as AIProvider,
        cacheHits: data.metadata?.cacheHits || 0,
        optimized: data.metadata?.optimized || false,
        optimizationSavings: data.metadata?.optimizationSavings
      }

      await monitoringManager.onJobCompleted(
        data.jobId,
        data.results,
        monitoringMetadata
      )
      
      this.emit('monitoring:job_completed', data)
    } catch (error) {
      console.error('Failed to track job completion:', error)
      this.emit('monitoring:error', { jobId: data.jobId, error })
    }
  }

  /**
   * Handle job failure event
   */
  private async onJobFailed(data: { 
    jobId: string
    error: string
    retryable?: boolean 
  }): Promise<void> {
    try {
      await monitoringManager.onJobError(
        data.jobId,
        data.error,
        data.retryable !== false
      )
      
      this.emit('monitoring:job_failed', data)
    } catch (error) {
      console.error('Failed to track job failure:', error)
      this.emit('monitoring:error', { jobId: data.jobId, error })
    }
  }

  /**
   * Handle job progress event
   */
  private async onJobProgress(data: { 
    jobId: string
    progress: number
    stage: string 
  }): Promise<void> {
    try {
      // Could be used for more granular monitoring
      this.emit('monitoring:job_progress', data)
    } catch (error) {
      console.error('Failed to track job progress:', error)
      this.emit('monitoring:error', { jobId: data.jobId, error })
    }
  }

  /**
   * Enable monitoring
   */
  enableMonitoring(): void {
    this.isMonitoringEnabled = true
    this.emit('monitoring:enabled')
  }

  /**
   * Disable monitoring
   */
  disableMonitoring(): void {
    this.isMonitoringEnabled = false
    this.emit('monitoring:disabled')
  }

  /**
   * Check if monitoring is enabled
   */
  isMonitoringActive(): boolean {
    return this.isMonitoringEnabled
  }

  /**
   * Proxy all other methods to the original orchestrator
   */
  [key: string]: any

  // Proxy property access
  get(target: any, prop: string) {
    if (prop in this) {
      return this[prop as keyof this]
    }
    return this.originalOrchestrator[prop]
  }

  // Forward method calls
  __call__(method: string, ...args: any[]) {
    if (typeof this.originalOrchestrator[method] === 'function') {
      return this.originalOrchestrator[method](...args)
    }
    throw new Error(`Method ${method} not found on orchestrator`)
  }
}

/**
 * Enhanced Pipeline Factory
 * 
 * Factory function to wrap existing pipeline orchestrators with monitoring.
 */
export function createMonitoredPipeline(orchestrator: any): MonitoredPipelineOrchestrator {
  return new MonitoredPipelineOrchestrator(orchestrator)
}

/**
 * Analysis Engine Monitoring Wrapper
 * 
 * Wraps the analysis engine to monitor individual analysis operations.
 */
export class MonitoredAnalysisEngine extends EventEmitter {
  private originalEngine: any

  constructor(analysisEngine: any) {
    super()
    this.originalEngine = analysisEngine
    this.setupAnalysisMonitoring()
  }

  /**
   * Setup monitoring for analysis operations
   */
  private setupAnalysisMonitoring(): void {
    // Hook into analyze method if it exists
    const originalAnalyze = this.originalEngine.analyze?.bind(this.originalEngine)
    if (originalAnalyze) {
      this.originalEngine.analyze = async (...args: any[]) => {
        const startTime = Date.now()
        
        try {
          const result = await originalAnalyze(...args)
          const endTime = Date.now()
          
          // Extract monitoring data
          const analysisType = args[1] as AnalysisType // Assuming second argument is analysis type
          const processingTime = endTime - startTime
          
          // Emit monitoring event
          this.emit('analysis:completed', {
            analysisType,
            processingTime,
            result,
            success: true
          })
          
          return result
        } catch (error) {
          const endTime = Date.now()
          const processingTime = endTime - startTime
          
          this.emit('analysis:failed', {
            analysisType: args[1],
            processingTime,
            error: error.message,
            success: false
          })
          
          throw error
        }
      }
    }
  }

  /**
   * Proxy all other methods to the original engine
   */
  [key: string]: any
}

/**
 * Cache Monitoring Wrapper
 * 
 * Wraps cache operations to monitor hit rates and performance.
 */
export class MonitoredCacheManager extends EventEmitter {
  private originalCache: any
  private hitCount = 0
  private missCount = 0

  constructor(cache: any) {
    super()
    this.originalCache = cache
    this.setupCacheMonitoring()
  }

  /**
   * Setup cache monitoring
   */
  private setupCacheMonitoring(): void {
    // Hook into get method
    const originalGet = this.originalCache.get?.bind(this.originalCache)
    if (originalGet) {
      this.originalCache.get = async (...args: any[]) => {
        const startTime = Date.now()
        const result = await originalGet(...args)
        const responseTime = Date.now() - startTime
        
        if (result !== null && result !== undefined) {
          this.hitCount++
          this.emit('cache:hit', { key: args[0], responseTime })
        } else {
          this.missCount++
          this.emit('cache:miss', { key: args[0], responseTime })
        }
        
        return result
      }
    }

    // Hook into set method
    const originalSet = this.originalCache.set?.bind(this.originalCache)
    if (originalSet) {
      this.originalCache.set = async (...args: any[]) => {
        const result = await originalSet(...args)
        this.emit('cache:set', { key: args[0], value: args[1] })
        return result
      }
    }
  }

  /**
   * Get cache statistics
   */
  getStats() {
    const total = this.hitCount + this.missCount
    return {
      hitCount: this.hitCount,
      missCount: this.missCount,
      total,
      hitRate: total > 0 ? this.hitCount / total : 0
    }
  }

  /**
   * Reset statistics
   */
  resetStats() {
    this.hitCount = 0
    this.missCount = 0
    this.emit('stats:reset')
  }
}

/**
 * Utility function to wrap all pipeline components with monitoring
 */
export function wrapPipelineWithMonitoring(pipeline: {
  orchestrator?: any
  analysisEngine?: any
  cache?: any
}) {
  const wrapped: any = {}

  if (pipeline.orchestrator) {
    wrapped.orchestrator = createMonitoredPipeline(pipeline.orchestrator)
  }

  if (pipeline.analysisEngine) {
    wrapped.analysisEngine = new MonitoredAnalysisEngine(pipeline.analysisEngine)
  }

  if (pipeline.cache) {
    wrapped.cache = new MonitoredCacheManager(pipeline.cache)
  }

  return wrapped
}