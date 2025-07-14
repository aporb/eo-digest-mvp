import { StateManager, PipelineJob, PipelineJobStatus, PipelineEvent, PipelineStats, AnalysisType, AIAnalysisResult } from './types'
import { PrismaClient } from '@prisma/client'

export class DatabaseStateManager implements StateManager {
  private prisma: PrismaClient
  private memoryCache: Map<string, PipelineJob> = new Map()
  private eventCache: Map<string, PipelineEvent[]> = new Map()

  constructor() {
    this.prisma = new PrismaClient()
  }

  async getJob(jobId: string): Promise<PipelineJob | null> {
    // Check memory cache first
    if (this.memoryCache.has(jobId)) {
      return this.memoryCache.get(jobId)!
    }

    // Load from database
    try {
      const record = await this.prisma.performanceMetric.findFirst({
        where: {
          metricName: 'pipeline_job',
          component: jobId
        }
      })

      if (!record || !record.environment) {
        return null
      }

      const env = JSON.parse(record.environment)
      if (!env.jobData) {
        return null
      }

      const jobData = env.jobData
      const job: PipelineJob = {
        id: jobData.id,
        executiveOrderId: jobData.executiveOrderId,
        analysisTypes: jobData.analysisTypes || [],
        status: jobData.status,
        priority: jobData.priority || 'normal',
        createdAt: new Date(jobData.createdAt),
        startedAt: jobData.startedAt ? new Date(jobData.startedAt) : undefined,
        completedAt: jobData.completedAt ? new Date(jobData.completedAt) : undefined,
        assignedWorker: jobData.assignedWorker,
        retryCount: jobData.retryCount || 0,
        maxRetries: jobData.maxRetries || 3,
        results: jobData.results || {},
        errors: jobData.errors || {},
        metadata: jobData.metadata || {
          source: 'auto',
          estimatedDuration: 30000,
          costEstimate: 0.5,
          actualCost: 0,
          qualityThreshold: 0.8
        }
      }

      // Cache in memory
      this.memoryCache.set(jobId, job)
      return job

    } catch (error) {
      console.error(`Failed to load job ${jobId}:`, error)
      return null
    }
  }

  async saveJob(job: PipelineJob): Promise<void> {
    // Update memory cache
    this.memoryCache.set(job.id, job)

    // Persist to database
    try {
      const jobData = {
        id: job.id,
        executiveOrderId: job.executiveOrderId,
        analysisTypes: job.analysisTypes,
        status: job.status,
        priority: job.priority,
        createdAt: job.createdAt.toISOString(),
        startedAt: job.startedAt?.toISOString(),
        completedAt: job.completedAt?.toISOString(),
        deadline: job.deadline?.toISOString(),
        assignedWorker: job.assignedWorker,
        retryCount: job.retryCount,
        maxRetries: job.maxRetries,
        results: job.results,
        errors: job.errors,
        metadata: job.metadata
      }

      await this.prisma.performanceMetric.upsert({
        where: {
          id: `job_${job.id}` // Create a unique ID for upsert
        },
        create: {
          metricName: 'pipeline_job',
          metricValue: this.getPriorityValue(job.priority),
          metricUnit: 'priority_level',
          component: job.id,
          environment: JSON.stringify({ jobData }),
          recordedAt: job.createdAt
        },
        update: {
          metricValue: this.getPriorityValue(job.priority),
          environment: JSON.stringify({ jobData }),
          recordedAt: new Date()
        }
      })
    } catch (error) {
      console.error(`Failed to save job ${job.id}:`, error)
      throw error
    }
  }

  async updateJobStatus(jobId: string, status: PipelineJobStatus, metadata?: Record<string, any>): Promise<void> {
    const job = await this.getJob(jobId)
    if (!job) {
      throw new Error(`Job ${jobId} not found`)
    }

    job.status = status
    if (metadata) {
      job.metadata = { ...job.metadata, ...metadata }
    }

    // Update timestamps
    if (status === 'processing' && !job.startedAt) {
      job.startedAt = new Date()
    } else if (['completed', 'failed', 'cancelled', 'timeout'].includes(status)) {
      job.completedAt = new Date()
    }

    await this.saveJob(job)

    // Record status change event
    await this.recordEvent({
      id: `${jobId}_${Date.now()}`,
      type: status === 'failed' ? 'job.failed' : 
            status === 'completed' ? 'job.completed' :
            status === 'cancelled' ? 'job.cancelled' :
            status === 'timeout' ? 'job.timeout' :
            status === 'processing' ? 'job.started' : 'job.progress',
      timestamp: new Date(),
      jobId,
      data: { status, metadata },
      severity: status === 'failed' ? 'error' : status === 'timeout' ? 'warning' : 'info'
    })
  }

  async addJobResult(jobId: string, analysisType: AnalysisType, result: AIAnalysisResult): Promise<void> {
    const job = await this.getJob(jobId)
    if (!job) {
      throw new Error(`Job ${jobId} not found`)
    }

    job.results[analysisType] = result
    job.metadata.actualCost += result.metadata.tokenUsage.cost

    // Check if all analyses are complete
    const completedAnalyses = Object.keys(job.results).length
    const totalAnalyses = job.analysisTypes.length

    if (completedAnalyses === totalAnalyses) {
      job.status = 'completed'
      job.completedAt = new Date()
      job.metadata.actualDuration = job.completedAt.getTime() - job.createdAt.getTime()
    }

    await this.saveJob(job)
  }

  async addJobError(jobId: string, analysisType: AnalysisType, error: string): Promise<void> {
    const job = await this.getJob(jobId)
    if (!job) {
      throw new Error(`Job ${jobId} not found`)
    }

    job.errors[analysisType] = error

    // Check if we should retry or fail the job
    const errorCount = Object.keys(job.errors).length
    const totalAnalyses = job.analysisTypes.length

    if (errorCount === totalAnalyses || job.retryCount >= job.maxRetries) {
      job.status = 'failed'
      job.completedAt = new Date()
    } else {
      job.retryCount++
      job.status = 'queued' // Re-queue for retry
    }

    await this.saveJob(job)

    // Record error event
    await this.recordEvent({
      id: `${jobId}_error_${Date.now()}`,
      type: 'job.failed',
      timestamp: new Date(),
      jobId,
      data: { analysisType, error, retryCount: job.retryCount },
      severity: 'error'
    })
  }

  async getJobHistory(jobId: string): Promise<PipelineEvent[]> {
    // Check cache first
    if (this.eventCache.has(jobId)) {
      return this.eventCache.get(jobId)!
    }

    try {
      const records = await this.prisma.performanceMetric.findMany({
        where: {
          metricName: 'pipeline_event',
          component: jobId
        },
        orderBy: {
          recordedAt: 'asc'
        }
      })

      const events: PipelineEvent[] = records.map(record => {
        const env = JSON.parse(record.environment || '{}')
        return {
          id: env.eventData?.id || `${record.id}`,
          type: env.eventData?.type || 'job.progress',
          timestamp: new Date(record.recordedAt),
          jobId,
          data: env.eventData?.data || {},
          severity: env.eventData?.severity || 'info'
        }
      })

      // Cache events
      this.eventCache.set(jobId, events)
      return events

    } catch (error) {
      console.error(`Failed to load job history for ${jobId}:`, error)
      return []
    }
  }

  async recordEvent(event: PipelineEvent): Promise<void> {
    try {
      await this.prisma.performanceMetric.create({
        data: {
          metricName: 'pipeline_event',
          metricValue: event.severity === 'critical' ? 4 : 
                      event.severity === 'error' ? 3 :
                      event.severity === 'warning' ? 2 : 1,
          metricUnit: 'severity_level',
          component: event.jobId || 'system',
          environment: JSON.stringify({
            eventData: {
              id: event.id,
              type: event.type,
              timestamp: event.timestamp.toISOString(),
              jobId: event.jobId,
              workerId: event.workerId,
              data: event.data,
              severity: event.severity
            }
          }),
          recordedAt: event.timestamp
        }
      })

      // Update event cache if exists
      if (event.jobId && this.eventCache.has(event.jobId)) {
        this.eventCache.get(event.jobId)!.push(event)
      }

    } catch (error) {
      console.error('Failed to record event:', error)
      // Don't throw to avoid breaking pipeline operations
    }
  }

  async getStats(timeWindow?: { start: Date; end: Date }): Promise<PipelineStats> {
    try {
      const whereClause: any = {
        metricName: 'pipeline_job'
      }

      if (timeWindow) {
        whereClause.recordedAt = {
          gte: timeWindow.start,
          lte: timeWindow.end
        }
      }

      const jobRecords = await this.prisma.performanceMetric.findMany({
        where: whereClause
      })

      let totalJobs = 0
      let completedJobs = 0
      let failedJobs = 0
      let totalProcessingTime = 0
      let totalCost = 0
      let totalQualityScore = 0
      let qualityScoreCount = 0
      let activeJobs = 0

      for (const record of jobRecords) {
        try {
          const env = JSON.parse(record.environment || '{}')
          const jobData = env.jobData
          
          if (!jobData) continue

          totalJobs++

          if (jobData.status === 'completed') {
            completedJobs++
            
            if (jobData.startedAt && jobData.completedAt) {
              const duration = new Date(jobData.completedAt).getTime() - new Date(jobData.startedAt).getTime()
              totalProcessingTime += duration
            }

            if (jobData.metadata?.actualCost) {
              totalCost += jobData.metadata.actualCost
            }

            // Calculate average quality score from results
            if (jobData.results) {
              const results = Object.values(jobData.results) as any[]
              for (const result of results) {
                if (result?.metadata?.qualityScore) {
                  totalQualityScore += result.metadata.qualityScore
                  qualityScoreCount++
                }
              }
            }
          } else if (jobData.status === 'failed') {
            failedJobs++
          } else if (['processing', 'queued', 'reviewing'].includes(jobData.status)) {
            activeJobs++
          }
        } catch (parseError) {
          console.warn(`Failed to parse job data for stats:`, parseError)
        }
      }

      const queueDepth = await this.getQueueDepth()

      return {
        totalJobs,
        completedJobs,
        failedJobs,
        averageProcessingTime: completedJobs > 0 ? totalProcessingTime / completedJobs : 0,
        averageCost: completedJobs > 0 ? totalCost / completedJobs : 0,
        averageQualityScore: qualityScoreCount > 0 ? totalQualityScore / qualityScoreCount : 0,
        successRate: totalJobs > 0 ? completedJobs / totalJobs : 0,
        currentLoad: activeJobs,
        queueDepth,
        activeWorkers: await this.getActiveWorkerCount()
      }

    } catch (error) {
      console.error('Failed to calculate pipeline stats:', error)
      return {
        totalJobs: 0,
        completedJobs: 0,
        failedJobs: 0,
        averageProcessingTime: 0,
        averageCost: 0,
        averageQualityScore: 0,
        successRate: 0,
        currentLoad: 0,
        queueDepth: 0,
        activeWorkers: 0
      }
    }
  }

  async cleanup(olderThan: Date): Promise<void> {
    try {
      // Clean up completed/failed jobs
      await this.prisma.performanceMetric.deleteMany({
        where: {
          metricName: 'pipeline_job',
          recordedAt: {
            lt: olderThan
          }
        }
      })

      // Clean up old events
      await this.prisma.performanceMetric.deleteMany({
        where: {
          metricName: 'pipeline_event',
          recordedAt: {
            lt: olderThan
          }
        }
      })

      // Clear memory caches
      this.memoryCache.clear()
      this.eventCache.clear()

      console.log(`Cleaned up pipeline data older than ${olderThan.toISOString()}`)

    } catch (error) {
      console.error('Failed to cleanup pipeline data:', error)
    }
  }

  private getPriorityValue(priority: string): number {
    const values: Record<string, number> = {
      urgent: 4,
      high: 3,
      normal: 2,
      low: 1
    }
    return values[priority] || 2
  }

  private async getQueueDepth(): Promise<number> {
    try {
      const count = await this.prisma.performanceMetric.count({
        where: {
          metricName: 'pipeline_job',
          environment: {
            contains: '"status":"queued"'
          }
        }
      })
      return count
    } catch (error) {
      return 0
    }
  }

  private async getActiveWorkerCount(): Promise<number> {
    try {
      const count = await this.prisma.performanceMetric.count({
        where: {
          metricName: 'pipeline_job',
          environment: {
            contains: '"status":"processing"'
          }
        }
      })
      return count
    } catch (error) {
      return 0
    }
  }
}