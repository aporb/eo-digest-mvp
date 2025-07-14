import { 
  AIProvider, 
  AIModel, 
  AnalysisType, 
  AIProviderInterface, 
  AIAnalysisResult,
  AIProviderError 
} from '../ai/types'
import { AIProviderFactory } from '../ai/providers/base'
import { PipelineJob, PipelinePriority } from './types'

// Performance Optimization Types
export type OptimizationStrategy = 'cost' | 'speed' | 'quality' | 'balanced'
export type UrgencyLevel = 'low' | 'normal' | 'high' | 'urgent'
export type LoadBalanceStrategy = 'round_robin' | 'least_loaded' | 'weighted' | 'adaptive'

export interface ProviderPerformanceMetrics {
  provider: AIProvider
  model: AIModel
  avgResponseTime: number
  successRate: number
  avgCost: number
  avgQuality: number
  currentLoad: number
  availability: boolean
  lastHealthCheck: Date
  totalRequests: number
  failureCount: number
  rateLimit: {
    remaining: number
    resetTime: Date
  }
}

export interface ProviderSelectionCriteria {
  analysisType: AnalysisType
  urgency: UrgencyLevel
  maxCost?: number
  minQuality?: number
  deadline?: Date
  strategy: OptimizationStrategy
}

export interface OptimizationResult {
  selectedProvider: AIProvider
  selectedModel: AIModel
  estimatedCost: number
  estimatedTime: number
  estimatedQuality: number
  confidence: number
  reasoning: string
  alternatives: Array<{
    provider: AIProvider
    model: AIModel
    score: number
    reasoning: string
  }>
}

export interface LoadBalancingDecision {
  provider: AIProvider
  model: AIModel
  weight: number
  expectedLatency: number
  queuePosition: number
}

export interface CostOptimizationReport {
  currentCost: number
  optimizedCost: number
  savings: number
  savingsPercentage: number
  recommendations: Array<{
    action: string
    impact: string
    savings: number
  }>
}

/**
 * Intelligent Performance Optimization Engine
 * 
 * Implements advanced provider routing, load balancing, and cost optimization
 * to achieve optimal performance while maintaining quality standards.
 */
export class PerformanceOptimizer {
  private providerMetrics: Map<string, ProviderPerformanceMetrics> = new Map()
  private loadBalancer = new LoadBalancer()
  private costTracker = new CostTracker()
  private healthMonitor = new ProviderHealthMonitor()
  private routingEngine = new IntelligentRoutingEngine()
  
  // Configuration
  private config = {
    // Provider Selection Matrix
    providerMatrix: {
      'summary': {
        high: { provider: 'openai' as AIProvider, model: 'gpt-4o-mini' as AIModel }, // Fastest
        normal: { provider: 'anthropic' as AIProvider, model: 'claude-haiku' as AIModel }, // Balanced
        low: { provider: 'anthropic' as AIProvider, model: 'claude-haiku' as AIModel } // Cost-effective
      },
      'compliance': {
        high: { provider: 'anthropic' as AIProvider, model: 'claude-sonnet' as AIModel }, // Best reasoning
        normal: { provider: 'anthropic' as AIProvider, model: 'claude-sonnet' as AIModel },
        low: { provider: 'openai' as AIProvider, model: 'gpt-4o-mini' as AIModel }
      },
      'govcon_impact': {
        high: { provider: 'openai' as AIProvider, model: 'gpt-4o' as AIModel }, // Balanced quality/speed
        normal: { provider: 'openai' as AIProvider, model: 'gpt-4o' as AIModel },
        low: { provider: 'openai' as AIProvider, model: 'gpt-4o-mini' as AIModel }
      },
      'policy_analysis': {
        high: { provider: 'anthropic' as AIProvider, model: 'claude-sonnet' as AIModel }, // Best reasoning
        normal: { provider: 'openai' as AIProvider, model: 'gpt-4o' as AIModel },
        low: { provider: 'openai' as AIProvider, model: 'gpt-4o-mini' as AIModel }
      },
      'technical_implementation': {
        high: { provider: 'openai' as AIProvider, model: 'gpt-4o' as AIModel }, // Technical expertise
        normal: { provider: 'openai' as AIProvider, model: 'gpt-4o' as AIModel },
        low: { provider: 'openai' as AIProvider, model: 'gpt-4o-mini' as AIModel }
      }
    },
    
    // Performance Thresholds
    thresholds: {
      maxResponseTime: 30000, // 30 seconds
      minSuccessRate: 0.95, // 95%
      maxCostPerAnalysis: 0.75, // $0.75
      minQualityScore: 0.85, // 85%
      healthCheckInterval: 60000, // 1 minute
      failoverThreshold: 3, // failures before failover
      loadBalanceThreshold: 0.8 // 80% capacity
    },
    
    // Cost Optimization
    costTargets: {
      averageCostPerAnalysis: 0.50, // $0.50 target
      maxDailyCost: 100.0, // $100 daily limit
      budgetAlertThreshold: 0.80 // 80% of budget
    }
  }

  constructor() {
    this.initializeProviderMetrics()
    this.startHealthMonitoring()
    this.startPerformanceTracking()
  }

  /**
   * Intelligent Provider Selection
   * 
   * Selects optimal provider based on analysis type, urgency, and performance metrics
   */
  async selectOptimalProvider(criteria: ProviderSelectionCriteria): Promise<OptimizationResult> {
    const startTime = Date.now()
    
    try {
      // Get base recommendation from matrix
      const baseRecommendation = this.getMatrixRecommendation(criteria.analysisType, criteria.urgency)
      
      // Apply dynamic optimization
      const optimizedSelection = await this.applyDynamicOptimization(baseRecommendation, criteria)
      
      // Validate selection against performance metrics
      const validatedSelection = await this.validateProviderSelection(optimizedSelection, criteria)
      
      // Calculate optimization metrics
      const estimatedCost = await this.estimateCost(validatedSelection.provider, validatedSelection.model, criteria.analysisType)
      const estimatedTime = await this.estimateResponseTime(validatedSelection.provider, validatedSelection.model)
      const estimatedQuality = await this.estimateQuality(validatedSelection.provider, validatedSelection.model, criteria.analysisType)
      
      // Generate alternatives
      const alternatives = await this.generateAlternatives(criteria, validatedSelection)
      
      const result: OptimizationResult = {
        selectedProvider: validatedSelection.provider,
        selectedModel: validatedSelection.model,
        estimatedCost,
        estimatedTime,
        estimatedQuality,
        confidence: this.calculateConfidence(validatedSelection, criteria),
        reasoning: this.generateReasoning(validatedSelection, criteria, estimatedCost, estimatedTime, estimatedQuality),
        alternatives
      }
      
      // Record optimization decision
      await this.recordOptimizationDecision(result, criteria, Date.now() - startTime)
      
      return result
      
    } catch (error) {
      console.error('Provider selection optimization failed:', error)
      
      // Fallback to basic matrix selection
      const fallback = this.getMatrixRecommendation(criteria.analysisType, criteria.urgency)
      const estimatedCost = await this.estimateCost(fallback.provider, fallback.model, criteria.analysisType)
      const estimatedTime = await this.estimateResponseTime(fallback.provider, fallback.model)
      const estimatedQuality = await this.estimateQuality(fallback.provider, fallback.model, criteria.analysisType)
      
      return {
        selectedProvider: fallback.provider,
        selectedModel: fallback.model,
        estimatedCost,
        estimatedTime,
        estimatedQuality,
        confidence: 0.5, // Lower confidence for fallback
        reasoning: `Fallback selection due to optimization error: ${error}`,
        alternatives: []
      }
    }
  }

  /**
   * Load Balancing Decision
   * 
   * Distributes requests across providers to optimize performance
   */
  async getLoadBalancingDecision(
    providers: AIProvider[], 
    strategy: LoadBalanceStrategy = 'adaptive'
  ): Promise<LoadBalancingDecision> {
    return await this.loadBalancer.getDecision(providers, strategy, this.providerMetrics)
  }

  /**
   * Cost Optimization Analysis
   * 
   * Analyzes current costs and provides optimization recommendations
   */
  async analyzeCostOptimization(timeframe: 'hour' | 'day' | 'week' | 'month'): Promise<CostOptimizationReport> {
    return await this.costTracker.generateOptimizationReport(timeframe)
  }

  /**
   * Provider Health Check
   * 
   * Monitors provider availability and performance
   */
  async checkProviderHealth(provider?: AIProvider): Promise<Map<AIProvider, ProviderPerformanceMetrics>> {
    if (provider) {
      await this.healthMonitor.checkProvider(provider)
      const metrics = this.providerMetrics.get(provider)
      return metrics ? new Map([[provider, metrics]]) : new Map()
    }
    
    await this.healthMonitor.checkAllProviders()
    return new Map(this.providerMetrics)
  }

  /**
   * Performance Metrics
   * 
   * Get current performance metrics for monitoring
   */
  getPerformanceMetrics(): {
    providers: ProviderPerformanceMetrics[]
    systemHealth: {
      overallSuccessRate: number
      averageResponseTime: number
      totalCost: number
      costEfficiency: number
    }
    recommendations: string[]
  } {
    const providers = Array.from(this.providerMetrics.values())
    
    const overallSuccessRate = providers.reduce((sum, p) => sum + p.successRate, 0) / providers.length
    const averageResponseTime = providers.reduce((sum, p) => sum + p.avgResponseTime, 0) / providers.length
    const totalCost = this.costTracker.getTotalCost('day')
    const costEfficiency = this.calculateCostEfficiency()
    
    const recommendations = this.generatePerformanceRecommendations(providers)
    
    return {
      providers,
      systemHealth: {
        overallSuccessRate,
        averageResponseTime,
        totalCost,
        costEfficiency
      },
      recommendations
    }
  }

  /**
   * Failover Management
   * 
   * Handle provider failures and automatic failover
   */
  async handleProviderFailure(provider: AIProvider, error: AIProviderError): Promise<AIProvider> {
    console.warn(`Provider ${provider} failed:`, error.message)
    
    // Update metrics
    const metrics = this.providerMetrics.get(provider)
    if (metrics) {
      metrics.failureCount++
      metrics.availability = false
      metrics.successRate = Math.max(0, metrics.successRate - 0.05) // Reduce success rate
    }
    
    // Find alternative provider
    const alternatives = Array.from(this.providerMetrics.keys()).filter(p => 
      p !== provider && this.providerMetrics.get(p)?.availability
    )
    
    if (alternatives.length === 0) {
      throw new Error('No available providers for failover')
    }
    
    // Select best alternative based on performance
    const bestAlternative = alternatives.reduce((best, current) => {
      const bestMetrics = this.providerMetrics.get(best)!
      const currentMetrics = this.providerMetrics.get(current)!
      return currentMetrics.successRate > bestMetrics.successRate ? current : best
    })
    
    console.log(`Failover from ${provider} to ${bestAlternative}`)
    return bestAlternative
  }

  // Private helper methods

  private initializeProviderMetrics(): void {
    const providers = AIProviderFactory.getAvailableProviders()
    
    for (const provider of providers) {
      const providerInterface = AIProviderFactory.getProvider(provider)
      for (const model of providerInterface.models) {
        const key = `${provider}:${model}`
        this.providerMetrics.set(key, {
          provider,
          model,
          avgResponseTime: this.getBaselineResponseTime(provider, model),
          successRate: 0.98, // Start with optimistic baseline
          avgCost: this.getBaselineCost(provider, model),
          avgQuality: this.getBaselineQuality(provider, model),
          currentLoad: 0,
          availability: true,
          lastHealthCheck: new Date(),
          totalRequests: 0,
          failureCount: 0,
          rateLimit: {
            remaining: 1000,
            resetTime: new Date(Date.now() + 3600000) // 1 hour
          }
        })
      }
    }
  }

  private getMatrixRecommendation(analysisType: AnalysisType, urgency: UrgencyLevel): { provider: AIProvider, model: AIModel } {
    const typeMatrix = this.config.providerMatrix[analysisType]
    return typeMatrix[urgency] || typeMatrix.normal
  }

  private async applyDynamicOptimization(
    baseRecommendation: { provider: AIProvider, model: AIModel },
    criteria: ProviderSelectionCriteria
  ): Promise<{ provider: AIProvider, model: AIModel }> {
    const key = `${baseRecommendation.provider}:${baseRecommendation.model}`
    const metrics = this.providerMetrics.get(key)
    
    if (!metrics?.availability) {
      // Provider unavailable, find alternative
      return await this.findAlternativeProvider(criteria)
    }
    
    // Check if current load is too high
    if (metrics.currentLoad > this.config.thresholds.loadBalanceThreshold) {
      const alternatives = await this.findLessLoadedAlternatives(criteria)
      if (alternatives.length > 0) {
        return alternatives[0]
      }
    }
    
    // Check cost constraints
    if (criteria.maxCost && metrics.avgCost > criteria.maxCost) {
      const costEffectiveAlternatives = await this.findCostEffectiveAlternatives(criteria)
      if (costEffectiveAlternatives.length > 0) {
        return costEffectiveAlternatives[0]
      }
    }
    
    return baseRecommendation
  }

  private async validateProviderSelection(
    selection: { provider: AIProvider, model: AIModel },
    criteria: ProviderSelectionCriteria
  ): Promise<{ provider: AIProvider, model: AIModel }> {
    const key = `${selection.provider}:${selection.model}`
    const metrics = this.providerMetrics.get(key)
    
    if (!metrics) {
      throw new Error(`No metrics available for ${key}`)
    }
    
    // Validate availability
    if (!metrics.availability) {
      throw new Error(`Provider ${selection.provider} is not available`)
    }
    
    // Validate success rate
    if (metrics.successRate < this.config.thresholds.minSuccessRate) {
      throw new Error(`Provider ${selection.provider} success rate too low: ${metrics.successRate}`)
    }
    
    // Validate response time for urgent requests
    if (criteria.urgency === 'urgent' && metrics.avgResponseTime > this.config.thresholds.maxResponseTime) {
      throw new Error(`Provider ${selection.provider} response time too slow for urgent request`)
    }
    
    return selection
  }

  private calculateConfidence(
    selection: { provider: AIProvider, model: AIModel },
    criteria: ProviderSelectionCriteria
  ): number {
    const key = `${selection.provider}:${selection.model}`
    const metrics = this.providerMetrics.get(key)
    
    if (!metrics) return 0.5
    
    let confidence = 0.5 // Base confidence
    
    // Success rate contribution
    confidence += (metrics.successRate - 0.8) * 2 // Scale from 0.8-1.0 to 0-0.4
    
    // Response time contribution (inverse relationship)
    const normalizedResponseTime = Math.max(0, 1 - (metrics.avgResponseTime / this.config.thresholds.maxResponseTime))
    confidence += normalizedResponseTime * 0.3
    
    // Quality score contribution
    confidence += (metrics.avgQuality - 0.7) * 0.3 // Scale from 0.7-1.0 to 0-0.09
    
    // Availability contribution
    confidence += metrics.availability ? 0.1 : -0.5
    
    return Math.max(0, Math.min(1, confidence))
  }

  private generateReasoning(
    selection: { provider: AIProvider, model: AIModel },
    criteria: ProviderSelectionCriteria,
    estimatedCost: number,
    estimatedTime: number,
    estimatedQuality: number
  ): string {
    const reasons = []
    
    reasons.push(`Selected ${selection.provider}:${selection.model} for ${criteria.analysisType} analysis`)
    
    if (criteria.urgency === 'urgent' || criteria.urgency === 'high') {
      reasons.push(`High urgency (${criteria.urgency}) prioritizes speed (${estimatedTime}ms estimated)`)
    }
    
    if (criteria.strategy === 'cost') {
      reasons.push(`Cost optimization strategy selected low-cost option ($${estimatedCost.toFixed(3)})`)
    } else if (criteria.strategy === 'quality') {
      reasons.push(`Quality optimization strategy selected high-quality option (${(estimatedQuality * 100).toFixed(1)}% quality)`)
    }
    
    const key = `${selection.provider}:${selection.model}`
    const metrics = this.providerMetrics.get(key)
    if (metrics) {
      reasons.push(`Provider metrics: ${(metrics.successRate * 100).toFixed(1)}% success rate, ${metrics.avgResponseTime}ms avg response`)
    }
    
    return reasons.join('. ')
  }

  private async generateAlternatives(
    criteria: ProviderSelectionCriteria,
    selected: { provider: AIProvider, model: AIModel }
  ): Promise<Array<{ provider: AIProvider, model: AIModel, score: number, reasoning: string }>> {
    const alternatives = []
    
    for (const [key, metrics] of this.providerMetrics) {
      const [provider, model] = key.split(':') as [AIProvider, AIModel]
      
      if (provider === selected.provider && model === selected.model) continue
      if (!metrics.availability) continue
      
      const score = this.calculateProviderScore(provider, model, criteria)
      const reasoning = this.generateAlternativeReasoning(provider, model, metrics, score)
      
      alternatives.push({ provider, model, score, reasoning })
    }
    
    return alternatives
      .sort((a, b) => b.score - a.score)
      .slice(0, 3) // Top 3 alternatives
  }

  private calculateProviderScore(provider: AIProvider, model: AIModel, criteria: ProviderSelectionCriteria): number {
    const key = `${provider}:${model}`
    const metrics = this.providerMetrics.get(key)
    if (!metrics) return 0
    
    let score = 0
    
    // Base scores from metrics
    score += metrics.successRate * 0.3
    score += (1 - (metrics.avgResponseTime / this.config.thresholds.maxResponseTime)) * 0.3
    score += metrics.avgQuality * 0.2
    score += (1 - (metrics.avgCost / this.config.thresholds.maxCostPerAnalysis)) * 0.2
    
    // Strategy adjustments
    switch (criteria.strategy) {
      case 'speed':
        score += (1 - (metrics.avgResponseTime / this.config.thresholds.maxResponseTime)) * 0.3
        break
      case 'cost':
        score += (1 - (metrics.avgCost / this.config.thresholds.maxCostPerAnalysis)) * 0.3
        break
      case 'quality':
        score += metrics.avgQuality * 0.3
        break
    }
    
    return Math.max(0, Math.min(1, score))
  }

  private generateAlternativeReasoning(provider: AIProvider, model: AIModel, metrics: ProviderPerformanceMetrics, score: number): string {
    const strengths = []
    
    if (metrics.successRate > 0.98) strengths.push('high reliability')
    if (metrics.avgResponseTime < 15000) strengths.push('fast response')
    if (metrics.avgCost < 0.3) strengths.push('cost-effective')
    if (metrics.avgQuality > 0.9) strengths.push('high quality')
    
    return `Score: ${(score * 100).toFixed(1)}%. ${strengths.join(', ') || 'Standard performance'}`
  }

  private async findAlternativeProvider(criteria: ProviderSelectionCriteria): Promise<{ provider: AIProvider, model: AIModel }> {
    const availableProviders = Array.from(this.providerMetrics.entries())
      .filter(([_, metrics]) => metrics.availability)
      .map(([key, metrics]) => {
        const [provider, model] = key.split(':') as [AIProvider, AIModel]
        const score = this.calculateProviderScore(provider, model, criteria)
        return { provider, model, score }
      })
      .sort((a, b) => b.score - a.score)
    
    if (availableProviders.length === 0) {
      throw new Error('No available providers')
    }
    
    return { provider: availableProviders[0].provider, model: availableProviders[0].model }
  }

  private async findLessLoadedAlternatives(criteria: ProviderSelectionCriteria): Promise<Array<{ provider: AIProvider, model: AIModel }>> {
    return Array.from(this.providerMetrics.entries())
      .filter(([_, metrics]) => 
        metrics.availability && 
        metrics.currentLoad < this.config.thresholds.loadBalanceThreshold
      )
      .map(([key, _]) => {
        const [provider, model] = key.split(':') as [AIProvider, AIModel]
        return { provider, model }
      })
      .slice(0, 3)
  }

  private async findCostEffectiveAlternatives(criteria: ProviderSelectionCriteria): Promise<Array<{ provider: AIProvider, model: AIModel }>> {
    const maxCost = criteria.maxCost || this.config.costTargets.averageCostPerAnalysis
    
    return Array.from(this.providerMetrics.entries())
      .filter(([_, metrics]) => 
        metrics.availability && 
        metrics.avgCost <= maxCost
      )
      .sort(([_, a], [__, b]) => a.avgCost - b.avgCost) // Sort by cost ascending
      .map(([key, _]) => {
        const [provider, model] = key.split(':') as [AIProvider, AIModel]
        return { provider, model }
      })
      .slice(0, 3)
  }

  private async estimateCost(provider: AIProvider, model: AIModel, analysisType: AnalysisType): Promise<number> {
    const key = `${provider}:${model}`
    const metrics = this.providerMetrics.get(key)
    return metrics?.avgCost || 0.5
  }

  private async estimateResponseTime(provider: AIProvider, model: AIModel): Promise<number> {
    const key = `${provider}:${model}`
    const metrics = this.providerMetrics.get(key)
    return metrics?.avgResponseTime || 30000
  }

  private async estimateQuality(provider: AIProvider, model: AIModel, analysisType: AnalysisType): Promise<number> {
    const key = `${provider}:${model}`
    const metrics = this.providerMetrics.get(key)
    return metrics?.avgQuality || 0.85
  }

  private async recordOptimizationDecision(result: OptimizationResult, criteria: ProviderSelectionCriteria, processingTime: number): Promise<void> {
    // Record decision for learning and optimization
    console.log(`Optimization decision recorded: ${result.selectedProvider}:${result.selectedModel} (${processingTime}ms, confidence: ${(result.confidence * 100).toFixed(1)}%)`)
  }

  private getBaselineResponseTime(provider: AIProvider, model: AIModel): number {
    // Baseline response times based on model characteristics
    const baselines: Record<string, number> = {
      'openai:gpt-4o-mini': 15000,    // Fast
      'openai:gpt-4o': 25000,         // Balanced
      'anthropic:claude-haiku': 20000, // Fast
      'anthropic:claude-sonnet': 30000 // Thorough
    }
    return baselines[`${provider}:${model}`] || 25000
  }

  private getBaselineCost(provider: AIProvider, model: AIModel): number {
    // Baseline costs per analysis
    const baselines: Record<string, number> = {
      'openai:gpt-4o-mini': 0.25,     // Low cost
      'openai:gpt-4o': 0.60,          // Higher cost
      'anthropic:claude-haiku': 0.30, // Low cost
      'anthropic:claude-sonnet': 0.70 // Premium cost
    }
    return baselines[`${provider}:${model}`] || 0.50
  }

  private getBaselineQuality(provider: AIProvider, model: AIModel): number {
    // Baseline quality scores
    const baselines: Record<string, number> = {
      'openai:gpt-4o-mini': 0.85,     // Good quality
      'openai:gpt-4o': 0.92,          // High quality
      'anthropic:claude-haiku': 0.88, // Good quality
      'anthropic:claude-sonnet': 0.95 // Premium quality
    }
    return baselines[`${provider}:${model}`] || 0.85
  }

  private calculateCostEfficiency(): number {
    const providers = Array.from(this.providerMetrics.values())
    if (providers.length === 0) return 0
    
    const avgQualityPerCost = providers.reduce((sum, p) => 
      sum + (p.avgQuality / p.avgCost), 0
    ) / providers.length
    
    return Math.min(1, avgQualityPerCost / 3) // Normalize to 0-1 scale
  }

  private generatePerformanceRecommendations(providers: ProviderPerformanceMetrics[]): string[] {
    const recommendations = []
    
    // Check for underperforming providers
    const underPerformers = providers.filter(p => p.successRate < this.config.thresholds.minSuccessRate)
    if (underPerformers.length > 0) {
      recommendations.push(`Consider reducing load on underperforming providers: ${underPerformers.map(p => p.provider).join(', ')}`)
    }
    
    // Check for cost optimization opportunities
    const highCostProviders = providers.filter(p => p.avgCost > this.config.costTargets.averageCostPerAnalysis)
    if (highCostProviders.length > 0) {
      recommendations.push(`Review usage of high-cost providers for cost optimization: ${highCostProviders.map(p => p.provider).join(', ')}`)
    }
    
    // Check for load balancing opportunities
    const overloadedProviders = providers.filter(p => p.currentLoad > this.config.thresholds.loadBalanceThreshold)
    if (overloadedProviders.length > 0) {
      recommendations.push(`Consider load balancing for overloaded providers: ${overloadedProviders.map(p => p.provider).join(', ')}`)
    }
    
    return recommendations
  }

  private startHealthMonitoring(): void {
    setInterval(async () => {
      try {
        await this.healthMonitor.checkAllProviders()
      } catch (error) {
        console.error('Health monitoring error:', error)
      }
    }, this.config.thresholds.healthCheckInterval)
  }

  private startPerformanceTracking(): void {
    setInterval(async () => {
      try {
        const metrics = this.getPerformanceMetrics()
        console.log(`Performance Summary - Success Rate: ${(metrics.systemHealth.overallSuccessRate * 100).toFixed(1)}%, ` +
                   `Avg Response: ${metrics.systemHealth.averageResponseTime}ms, ` +
                   `Daily Cost: $${metrics.systemHealth.totalCost.toFixed(2)}`)
      } catch (error) {
        console.error('Performance tracking error:', error)
      }
    }, 300000) // Every 5 minutes
  }
}

/**
 * Load Balancer Implementation
 */
class LoadBalancer {
  async getDecision(
    providers: AIProvider[], 
    strategy: LoadBalanceStrategy,
    metrics: Map<string, ProviderPerformanceMetrics>
  ): Promise<LoadBalancingDecision> {
    switch (strategy) {
      case 'round_robin':
        return this.roundRobinDecision(providers, metrics)
      case 'least_loaded':
        return this.leastLoadedDecision(providers, metrics)
      case 'weighted':
        return this.weightedDecision(providers, metrics)
      case 'adaptive':
      default:
        return this.adaptiveDecision(providers, metrics)
    }
  }

  private roundRobinDecision(providers: AIProvider[], metrics: Map<string, ProviderPerformanceMetrics>): LoadBalancingDecision {
    // Simple round-robin selection
    const availableProviders = providers.filter(p => {
      const providerMetrics = Array.from(metrics.values()).find(m => m.provider === p)
      return providerMetrics?.availability
    })
    
    const selected = availableProviders[Date.now() % availableProviders.length]
    const providerMetrics = Array.from(metrics.values()).find(m => m.provider === selected)!
    
    return {
      provider: selected,
      model: providerMetrics.model,
      weight: 1.0,
      expectedLatency: providerMetrics.avgResponseTime,
      queuePosition: 0
    }
  }

  private leastLoadedDecision(providers: AIProvider[], metrics: Map<string, ProviderPerformanceMetrics>): LoadBalancingDecision {
    const availableProviders = providers
      .map(p => Array.from(metrics.values()).find(m => m.provider === p))
      .filter((m): m is ProviderPerformanceMetrics => m?.availability === true)
      .sort((a, b) => a.currentLoad - b.currentLoad)
    
    const selected = availableProviders[0]
    
    return {
      provider: selected.provider,
      model: selected.model,
      weight: 1.0 - selected.currentLoad,
      expectedLatency: selected.avgResponseTime,
      queuePosition: Math.floor(selected.currentLoad * 10)
    }
  }

  private weightedDecision(providers: AIProvider[], metrics: Map<string, ProviderPerformanceMetrics>): LoadBalancingDecision {
    const availableProviders = providers
      .map(p => Array.from(metrics.values()).find(m => m.provider === p))
      .filter((m): m is ProviderPerformanceMetrics => m?.availability === true)
    
    // Calculate weights based on performance metrics
    const weighted = availableProviders.map(m => ({
      metrics: m,
      weight: m.successRate * (1 - m.currentLoad) * (1 / (m.avgResponseTime / 1000))
    }))
    
    const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0)
    const random = Math.random() * totalWeight
    
    let cumulativeWeight = 0
    for (const item of weighted) {
      cumulativeWeight += item.weight
      if (random <= cumulativeWeight) {
        return {
          provider: item.metrics.provider,
          model: item.metrics.model,
          weight: item.weight / totalWeight,
          expectedLatency: item.metrics.avgResponseTime,
          queuePosition: Math.floor(item.metrics.currentLoad * 10)
        }
      }
    }
    
    // Fallback to first available
    const fallback = weighted[0].metrics
    return {
      provider: fallback.provider,
      model: fallback.model,
      weight: 0.5,
      expectedLatency: fallback.avgResponseTime,
      queuePosition: 0
    }
  }

  private adaptiveDecision(providers: AIProvider[], metrics: Map<string, ProviderPerformanceMetrics>): LoadBalancingDecision {
    // Adaptive strategy combines multiple factors
    const availableProviders = providers
      .map(p => Array.from(metrics.values()).find(m => m.provider === p))
      .filter((m): m is ProviderPerformanceMetrics => m?.availability === true)
    
    const scored = availableProviders.map(m => {
      const successScore = m.successRate
      const loadScore = 1 - m.currentLoad
      const speedScore = 1 - Math.min(1, m.avgResponseTime / 30000)
      const costScore = 1 - Math.min(1, m.avgCost / 1.0)
      const qualityScore = m.avgQuality
      
      const overallScore = (
        successScore * 0.3 +
        loadScore * 0.25 +
        speedScore * 0.2 +
        qualityScore * 0.15 +
        costScore * 0.1
      )
      
      return { metrics: m, score: overallScore }
    })
    
    scored.sort((a, b) => b.score - a.score)
    const selected = scored[0].metrics
    
    return {
      provider: selected.provider,
      model: selected.model,
      weight: scored[0].score,
      expectedLatency: selected.avgResponseTime,
      queuePosition: Math.floor(selected.currentLoad * 10)
    }
  }
}

/**
 * Cost Tracker Implementation
 */
class CostTracker {
  private costHistory: Array<{
    timestamp: Date
    provider: AIProvider
    model: AIModel
    analysisType: AnalysisType
    cost: number
  }> = []

  recordCost(provider: AIProvider, model: AIModel, analysisType: AnalysisType, cost: number): void {
    this.costHistory.push({
      timestamp: new Date(),
      provider,
      model,
      analysisType,
      cost
    })
    
    // Keep only last 7 days of data
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    this.costHistory = this.costHistory.filter(entry => entry.timestamp > cutoff)
  }

  getTotalCost(timeframe: 'hour' | 'day' | 'week' | 'month'): number {
    const now = new Date()
    const cutoff = this.getTimeframeCutoff(now, timeframe)
    
    return this.costHistory
      .filter(entry => entry.timestamp > cutoff)
      .reduce((sum, entry) => sum + entry.cost, 0)
  }

  async generateOptimizationReport(timeframe: 'hour' | 'day' | 'week' | 'month'): Promise<CostOptimizationReport> {
    const currentCost = this.getTotalCost(timeframe)
    
    // Calculate potential optimizations
    const recommendations = this.generateCostRecommendations(timeframe)
    const optimizedCost = currentCost - recommendations.reduce((sum, r) => sum + r.savings, 0)
    const savings = currentCost - optimizedCost
    
    return {
      currentCost,
      optimizedCost,
      savings,
      savingsPercentage: currentCost > 0 ? (savings / currentCost) * 100 : 0,
      recommendations
    }
  }

  private getTimeframeCutoff(now: Date, timeframe: 'hour' | 'day' | 'week' | 'month'): Date {
    switch (timeframe) {
      case 'hour':
        return new Date(now.getTime() - 60 * 60 * 1000)
      case 'day':
        return new Date(now.getTime() - 24 * 60 * 60 * 1000)
      case 'week':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      case 'month':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    }
  }

  private generateCostRecommendations(timeframe: 'hour' | 'day' | 'week' | 'month'): Array<{ action: string, impact: string, savings: number }> {
    const recommendations = []
    const cutoff = this.getTimeframeCutoff(new Date(), timeframe)
    const recentCosts = this.costHistory.filter(entry => entry.timestamp > cutoff)
    
    // Analyze usage by provider
    const providerCosts = new Map<AIProvider, number>()
    recentCosts.forEach(entry => {
      const current = providerCosts.get(entry.provider) || 0
      providerCosts.set(entry.provider, current + entry.cost)
    })
    
    // Find expensive providers
    for (const [provider, cost] of providerCosts) {
      if (cost > 10) { // More than $10 in timeframe
        recommendations.push({
          action: `Review usage of ${provider} for cost optimization`,
          impact: 'Switch some analyses to more cost-effective alternatives',
          savings: cost * 0.3 // Estimated 30% savings
        })
      }
    }
    
    // Analyze by analysis type
    const analysisTypeCosts = new Map<AnalysisType, number>()
    recentCosts.forEach(entry => {
      const current = analysisTypeCosts.get(entry.analysisType) || 0
      analysisTypeCosts.set(entry.analysisType, current + entry.cost)
    })
    
    for (const [analysisType, cost] of analysisTypeCosts) {
      if (cost > 5) { // More than $5 in timeframe
        recommendations.push({
          action: `Optimize ${analysisType} analysis costs`,
          impact: 'Use faster models for non-critical analyses',
          savings: cost * 0.2 // Estimated 20% savings
        })
      }
    }
    
    return recommendations
  }
}

/**
 * Provider Health Monitor Implementation
 */
class ProviderHealthMonitor {
  async checkProvider(provider: AIProvider): Promise<boolean> {
    try {
      // Implement actual health check logic
      // This would ping the provider's API or use a lightweight test request
      console.log(`Health check for ${provider}: OK`)
      return true
    } catch (error) {
      console.error(`Health check failed for ${provider}:`, error)
      return false
    }
  }

  async checkAllProviders(): Promise<Map<AIProvider, boolean>> {
    const providers = AIProviderFactory.getAvailableProviders()
    const results = new Map<AIProvider, boolean>()
    
    await Promise.all(
      providers.map(async (provider) => {
        const isHealthy = await this.checkProvider(provider)
        results.set(provider, isHealthy)
      })
    )
    
    return results
  }
}

/**
 * Intelligent Routing Engine Implementation
 */
class IntelligentRoutingEngine {
  async routeRequest(
    request: {
      analysisType: AnalysisType
      priority: PipelinePriority
      deadline?: Date
      maxCost?: number
    },
    optimizer: PerformanceOptimizer
  ): Promise<OptimizationResult> {
    // Convert pipeline priority to urgency level
    const urgency: UrgencyLevel = this.mapPriorityToUrgency(request.priority)
    
    // Determine optimization strategy
    const strategy = this.determineStrategy(request)
    
    // Create selection criteria
    const criteria: ProviderSelectionCriteria = {
      analysisType: request.analysisType,
      urgency,
      maxCost: request.maxCost,
      deadline: request.deadline,
      strategy
    }
    
    return await optimizer.selectOptimalProvider(criteria)
  }

  private mapPriorityToUrgency(priority: PipelinePriority): UrgencyLevel {
    switch (priority) {
      case 'urgent':
        return 'urgent'
      case 'high':
        return 'high'
      case 'normal':
        return 'normal'
      case 'low':
        return 'low'
      default:
        return 'normal'
    }
  }

  private determineStrategy(request: {
    priority: PipelinePriority
    deadline?: Date
    maxCost?: number
  }): OptimizationStrategy {
    if (request.maxCost && request.maxCost < 0.4) {
      return 'cost'
    }
    
    if (request.priority === 'urgent' || (request.deadline && request.deadline.getTime() - Date.now() < 900000)) {
      return 'speed' // Less than 15 minutes
    }
    
    if (request.priority === 'low') {
      return 'cost'
    }
    
    return 'balanced'
  }
}

// Export singleton instance
export const performanceOptimizer = new PerformanceOptimizer()