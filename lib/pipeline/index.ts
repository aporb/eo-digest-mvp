// Pipeline exports for easy imports
export * from './types'
export * from './queue'
export * from './state-manager'
export * from './workflow-orchestrator'
export * from './monitor'
export * from './optimizer'
export * from './streaming'
export * from './enhanced-orchestrator'

// Export main instances for application use
export { WorkflowOrchestrator } from './workflow-orchestrator'
export { EnhancedPipelineOrchestrator, enhancedOrchestrator } from './enhanced-orchestrator'
export { PerformanceOptimizer } from './optimizer'
export { StreamingManager, streamingManager } from './streaming'
export { pipelineMonitor } from './monitor'
export { PipelineIntegrationTest } from './integration-test'

// Export workflow state types for external use
export type { WorkflowState, WorkflowProgress } from './workflow-orchestrator'
export type { StreamingProgress, StreamingClient } from './streaming'
export type { OptimizationResult, ProviderSelectionCriteria } from './optimizer'

// Main pipeline factory
import { WorkflowOrchestrator } from './workflow-orchestrator'
import { EnhancedPipelineOrchestrator } from './enhanced-orchestrator'
import { PipelineConfig } from './types'

export function createPipeline(config?: Partial<PipelineConfig>): WorkflowOrchestrator {
  return new WorkflowOrchestrator(config)
}

export function createEnhancedPipeline(config?: any): EnhancedPipelineOrchestrator {
  return new EnhancedPipelineOrchestrator(config)
}

// Updated default configuration for 30-minute SLA compliance
export const DEFAULT_PIPELINE_CONFIG: PipelineConfig = {
  maxConcurrentJobs: 10, // Increased for parallel processing
  jobTimeoutMs: 1800000, // 30 minutes SLA
  retryDelayMs: 3000, // Faster retry for SLA compliance
  maxRetries: 2, // Fewer retries to stay within SLA
  qualityThreshold: 0.7,
  humanReviewThreshold: 0.85,
  costLimit: 15.0, // Higher limit for urgency
  enableAutoRetry: true,
  enableQualityControl: true,
  enableCaching: true
}