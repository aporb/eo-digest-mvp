import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { AnalysisEngine } from '@/lib/ai/analysis-engine'
import { OpenAIProvider } from '@/lib/ai/providers/openai'
import { AnthropicProvider } from '@/lib/ai/providers/anthropic'
import { z } from 'zod'
import { withSecurity } from '@/lib/security/middleware'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

const analysisEngine = new AnalysisEngine()

// Provider health check interface
interface ProviderHealthCheck {
  provider: 'openai' | 'anthropic'
  status: 'healthy' | 'degraded' | 'unhealthy' | 'unavailable'
  latency: number
  errorRate: number
  lastChecked: Date
  models: {
    model: string
    available: boolean
    latency: number
    errorRate: number
  }[]
  rateLimit: {
    remaining: number
    resetTime: Date
    dailyUsage: number
    dailyLimit: number
  }
  cost: {
    currentMonth: number
    previousMonth: number
    estimatedTotal: number
  }
}

// GET /api/ai/providers/status - Get AI provider health and performance
export const GET = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      const supabase = createClient()
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      
      if (authError || !user) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        )
      }

      const { searchParams } = new URL(request.url)
      const provider = searchParams.get('provider') as 'openai' | 'anthropic'
      const detailed = searchParams.get('detailed') === 'true'


      // Perform health checks
      const healthChecks = await Promise.all([
        checkOpenAIHealth(),
        checkAnthropicHealth()
      ])

      // Get performance metrics
      const performanceMetrics = await getProviderPerformanceMetrics()

      // Filter by specific provider if requested
      const filteredResults = provider 
        ? healthChecks.filter(check => check.provider === provider)
        : healthChecks

      const response = {
        timestamp: new Date(),
        providers: filteredResults,
        overall: {
          healthy: filteredResults.filter(p => p.status === 'healthy').length,
          degraded: filteredResults.filter(p => p.status === 'degraded').length,
          unhealthy: filteredResults.filter(p => p.status === 'unhealthy').length,
          unavailable: filteredResults.filter(p => p.status === 'unavailable').length
        },
        performance: detailed ? performanceMetrics : undefined,
        recommendations: generateProviderRecommendations(filteredResults, performanceMetrics)
      }

      return NextResponse.json(response)

    } catch (error) {
      console.error('Error checking provider status:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  })
})

// POST /api/ai/providers/status - Trigger provider health check
export const POST = withSecurity(async (request: NextRequest) => {
  return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
    try {
      const supabase = createClient()
      const { data: { user }, error: authError } = await supabase.auth.getUser()
      
      if (authError || !user) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        )
      }

      const body = await request.json()
      const schema = z.object({
        provider: z.enum(['openai', 'anthropic']).optional(),
        fullCheck: z.boolean().default(false)
      })

      const { provider, fullCheck } = schema.parse(body)

      // Trigger health checks
      const results = await triggerHealthChecks(provider, fullCheck)

      return NextResponse.json({
        success: true,
        checks: results,
        timestamp: new Date()
      })

    } catch (error) {
      console.error('Error triggering health checks:', error)

      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { error: 'Invalid request data', details: error.errors },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  })
})

/**
 * Check OpenAI provider health
 */
async function checkOpenAIHealth(): Promise<ProviderHealthCheck> {
  const startTime = Date.now()
  
  try {
    const provider = new OpenAIProvider()
    
    // Test basic connectivity
    await provider.generateAnalysis({
      text: 'Test health check',
      analysisType: 'summary',
      model: 'gpt-4o-mini',
      maxTokens: 50
    })

    const latency = Date.now() - startTime

    // Check model availability
    const models = await Promise.all([
      checkModelHealth(provider, 'gpt-4o'),
      checkModelHealth(provider, 'gpt-4o-mini')
    ])

    return {
      provider: 'openai',
      status: determineHealthStatus(latency, 0, models),
      latency,
      errorRate: 0, // Calculate from recent metrics
      lastChecked: new Date(),
      models,
      rateLimit: {
        remaining: 1000, // Get from actual headers
        resetTime: new Date(Date.now() + 3600000),
        dailyUsage: 0,
        dailyLimit: 10000
      },
      cost: {
        currentMonth: 0,
        previousMonth: 0,
        estimatedTotal: 0
      }
    }

  } catch (error) {
    return {
      provider: 'openai',
      status: 'unavailable',
      latency: Date.now() - startTime,
      errorRate: 1.0,
      lastChecked: new Date(),
      models: [],
      rateLimit: {
        remaining: 0,
        resetTime: new Date(),
        dailyUsage: 0,
        dailyLimit: 0
      },
      cost: {
        currentMonth: 0,
        previousMonth: 0,
        estimatedTotal: 0
      }
    }
  }
}

/**
 * Check Anthropic provider health
 */
async function checkAnthropicHealth(): Promise<ProviderHealthCheck> {
  const startTime = Date.now()
  
  try {
    const provider = new AnthropicProvider()
    
    // Test basic connectivity
    await provider.generateAnalysis({
      text: 'Test health check',
      analysisType: 'summary',
      model: 'claude-haiku',
      maxTokens: 50
    })

    const latency = Date.now() - startTime

    // Check model availability
    const models = await Promise.all([
      checkModelHealth(provider, 'claude-sonnet'),
      checkModelHealth(provider, 'claude-haiku')
    ])

    return {
      provider: 'anthropic',
      status: determineHealthStatus(latency, 0, models),
      latency,
      errorRate: 0,
      lastChecked: new Date(),
      models,
      rateLimit: {
        remaining: 1000,
        resetTime: new Date(Date.now() + 3600000),
        dailyUsage: 0,
        dailyLimit: 10000
      },
      cost: {
        currentMonth: 0,
        previousMonth: 0,
        estimatedTotal: 0
      }
    }

  } catch (error) {
    return {
      provider: 'anthropic',
      status: 'unavailable',
      latency: Date.now() - startTime,
      errorRate: 1.0,
      lastChecked: new Date(),
      models: [],
      rateLimit: {
        remaining: 0,
        resetTime: new Date(),
        dailyUsage: 0,
        dailyLimit: 0
      },
      cost: {
        currentMonth: 0,
        previousMonth: 0,
        estimatedTotal: 0
      }
    }
  }
}

/**
 * Check individual model health
 */
async function checkModelHealth(provider: any, model: string): Promise<{
  model: string
  available: boolean
  latency: number
  errorRate: number
}> {
  const startTime = Date.now()
  
  try {
    await provider.generateAnalysis({
      text: 'Model health check',
      analysisType: 'summary',
      model,
      maxTokens: 20
    })

    return {
      model,
      available: true,
      latency: Date.now() - startTime,
      errorRate: 0
    }

  } catch (error) {
    return {
      model,
      available: false,
      latency: Date.now() - startTime,
      errorRate: 1.0
    }
  }
}

/**
 * Determine overall health status
 */
function determineHealthStatus(
  latency: number,
  errorRate: number,
  models: any[]
): 'healthy' | 'degraded' | 'unhealthy' | 'unavailable' {
  if (models.length === 0 || models.every(m => !m.available)) {
    return 'unavailable'
  }

  if (errorRate > 0.1 || latency > 5000) {
    return 'unhealthy'
  }

  if (errorRate > 0.05 || latency > 2000 || models.some(m => !m.available)) {
    return 'degraded'
  }

  return 'healthy'
}

/**
 * Get provider performance metrics
 */
async function getProviderPerformanceMetrics() {
  const stats = analysisEngine.getProcessingStats()
  
  return {
    overall: {
      totalRequests: stats.totalProcessed,
      successRate: stats.successRate,
      averageLatency: stats.averageTime,
      qualityScore: Object.values(stats.qualityDistribution).reduce((sum, count) => sum + count, 0)
    },
    byProvider: stats.providerPerformance,
    trends: {
      hourly: [], // Implement hourly trend data
      daily: [], // Implement daily trend data
      weekly: [] // Implement weekly trend data
    }
  }
}

/**
 * Generate provider recommendations
 */
function generateProviderRecommendations(
  providers: ProviderHealthCheck[],
  metrics: any
): string[] {
  const recommendations: string[] = []

  // Check for unhealthy providers
  const unhealthyProviders = providers.filter(p => p.status === 'unhealthy' || p.status === 'unavailable')
  if (unhealthyProviders.length > 0) {
    recommendations.push(`Consider switching from ${unhealthyProviders.map(p => p.provider).join(', ')} due to health issues`)
  }

  // Check for high latency
  const highLatencyProviders = providers.filter(p => p.latency > 3000)
  if (highLatencyProviders.length > 0) {
    recommendations.push(`High latency detected on ${highLatencyProviders.map(p => p.provider).join(', ')}`)
  }

  // Check for rate limiting
  const rateLimitedProviders = providers.filter(p => p.rateLimit.remaining < 100)
  if (rateLimitedProviders.length > 0) {
    recommendations.push(`Rate limits approaching on ${rateLimitedProviders.map(p => p.provider).join(', ')}`)
  }

  // Performance recommendations
  if (metrics?.overall?.successRate < 0.95) {
    recommendations.push('Overall success rate is below 95%. Consider reviewing error handling.')
  }

  return recommendations
}

/**
 * Trigger health checks
 */
async function triggerHealthChecks(provider?: 'openai' | 'anthropic', _fullCheck = false) {
  const checks = []

  if (!provider || provider === 'openai') {
    checks.push(checkOpenAIHealth())
  }

  if (!provider || provider === 'anthropic') {
    checks.push(checkAnthropicHealth())
  }

  return Promise.all(checks)
}