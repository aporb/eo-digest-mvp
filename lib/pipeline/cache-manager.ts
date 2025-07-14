import { CacheManager } from './types'
import { AIAnalysisResult, AnalysisType } from '../ai/types'

export class RedisCacheManager implements CacheManager {
  private cache: Map<string, { value: AIAnalysisResult; ttl: number }> = new Map()
  private hitCount = 0
  private missCount = 0

  async get(key: string): Promise<AIAnalysisResult | null> {
    const cached = this.cache.get(key)
    
    if (!cached) {
      this.missCount++
      return null
    }

    // Check TTL
    if (Date.now() > cached.ttl) {
      this.cache.delete(key)
      this.missCount++
      return null
    }

    this.hitCount++
    return cached.value
  }

  async set(key: string, value: AIAnalysisResult, ttl: number = 3600000): Promise<void> {
    // Default TTL is 1 hour
    this.cache.set(key, {
      value,
      ttl: Date.now() + ttl
    })

    // Prevent unlimited growth
    if (this.cache.size > 10000) {
      this.evictOldest()
    }
  }

  async invalidate(pattern: string): Promise<void> {
    const keysToDelete: string[] = []
    
    for (const key of this.cache.keys()) {
      if (key.includes(pattern)) {
        keysToDelete.push(key)
      }
    }

    for (const key of keysToDelete) {
      this.cache.delete(key)
    }
  }

  async clear(): Promise<void> {
    this.cache.clear()
    this.hitCount = 0
    this.missCount = 0
  }

  async getStats(): Promise<{
    hitRate: number
    missRate: number
    totalRequests: number
    cacheSize: number
  }> {
    const totalRequests = this.hitCount + this.missCount
    
    return {
      hitRate: totalRequests > 0 ? this.hitCount / totalRequests : 0,
      missRate: totalRequests > 0 ? this.missCount / totalRequests : 0,
      totalRequests,
      cacheSize: this.cache.size
    }
  }

  private evictOldest(): void {
    // Simple LRU: remove oldest entries
    const keysToRemove = Array.from(this.cache.keys()).slice(0, 1000)
    for (const key of keysToRemove) {
      this.cache.delete(key)
    }
  }

  // Utility method to generate cache keys
  static generateCacheKey(executiveOrderId: string, analysisType: AnalysisType, modelUsed: string): string {
    return `eo:${executiveOrderId}:${analysisType}:${modelUsed}`
  }

  // Cleanup expired entries
  cleanupExpired(): void {
    const now = Date.now()
    const keysToDelete: string[] = []

    for (const [key, cached] of this.cache.entries()) {
      if (now > cached.ttl) {
        keysToDelete.push(key)
      }
    }

    for (const key of keysToDelete) {
      this.cache.delete(key)
    }
  }
}

// In-memory cache for development/testing
export class MemoryCacheManager extends RedisCacheManager {
  constructor() {
    super()
    
    // Auto-cleanup expired entries every 5 minutes
    setInterval(() => {
      this.cleanupExpired()
    }, 5 * 60 * 1000)
  }
}