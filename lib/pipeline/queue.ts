import { PipelineJob, PipelineJobStatus, PipelinePriority, QueueManager, QueueFullError } from './types'
import { PrismaClient } from '@prisma/client'

// In-memory queue implementation with database persistence
export class MemoryQueueManager implements QueueManager {
  private queue: PipelineJob[] = []
  private maxSize: number
  private prisma: PrismaClient

  constructor(maxSize: number = 1000) {
    this.maxSize = maxSize
    this.prisma = new PrismaClient()
  }

  async enqueue(job: PipelineJob): Promise<void> {
    if (this.queue.length >= this.maxSize) {
      throw new QueueFullError(this.queue.length)
    }

    // Insert job in priority order
    const insertIndex = this.findInsertionIndex(job)
    this.queue.splice(insertIndex, 0, job)

    // Persist to database
    await this.persistJob(job)
  }

  async dequeue(workerId: string): Promise<PipelineJob | null> {
    // Find highest priority job that's ready to process
    const jobIndex = this.queue.findIndex(job => 
      job.status === 'queued' && (!job.assignedWorker || job.assignedWorker === workerId)
    )

    if (jobIndex === -1) return null

    const job = this.queue[jobIndex]
    
    // Assign to worker and update status
    job.assignedWorker = workerId
    job.status = 'processing'
    job.startedAt = new Date()

    // Update in database
    await this.updateJobInDb(job)

    return job
  }

  async peek(): Promise<PipelineJob | null> {
    const readyJob = this.queue.find(job => job.status === 'queued')
    return readyJob || null
  }

  async size(): Promise<number> {
    return this.queue.length
  }

  async getJob(jobId: string): Promise<PipelineJob | null> {
    return this.queue.find(job => job.id === jobId) || null
  }

  async updateJob(jobId: string, updates: Partial<PipelineJob>): Promise<void> {
    const jobIndex = this.queue.findIndex(job => job.id === jobId)
    if (jobIndex === -1) return

    // Update job in memory
    this.queue[jobIndex] = { ...this.queue[jobIndex], ...updates }

    // Update in database
    await this.updateJobInDb(this.queue[jobIndex])
  }

  async removeJob(jobId: string): Promise<void> {
    const jobIndex = this.queue.findIndex(job => job.id === jobId)
    if (jobIndex !== -1) {
      this.queue.splice(jobIndex, 1)
    }

    // Remove from database
    try {
      await this.prisma.performanceMetric.deleteMany({
        where: { 
          metricName: 'pipeline_job',
          component: jobId 
        }
      })
    } catch (error) {
      console.warn(`Failed to remove job ${jobId} from database:`, error)
    }
  }

  async getJobsByStatus(status: PipelineJobStatus): Promise<PipelineJob[]> {
    return this.queue.filter(job => job.status === status)
  }

  async getPriorityJobs(priority: PipelinePriority): Promise<PipelineJob[]> {
    return this.queue.filter(job => job.priority === priority)
  }

  async cleanup(): Promise<void> {
    const now = new Date()
    const cutoffTime = new Date(now.getTime() - 24 * 60 * 60 * 1000) // 24 hours ago

    // Remove completed/failed jobs older than 24 hours
    this.queue = this.queue.filter(job => {
      const shouldRemove = (
        (job.status === 'completed' || job.status === 'failed') &&
        job.completedAt &&
        job.completedAt < cutoffTime
      )
      return !shouldRemove
    })

    // Clean up database
    try {
      await this.prisma.performanceMetric.deleteMany({
        where: {
          metricName: 'pipeline_job',
          recordedAt: {
            lt: cutoffTime
          }
        }
      })
    } catch (error) {
      console.warn('Failed to cleanup old jobs from database:', error)
    }
  }

  private findInsertionIndex(job: PipelineJob): number {
    // Priority order: urgent > high > normal > low
    const priorityOrder: Record<PipelinePriority, number> = {
      urgent: 0,
      high: 1,
      normal: 2,
      low: 3
    }

    const jobPriorityValue = priorityOrder[job.priority]

    for (let i = 0; i < this.queue.length; i++) {
      const currentPriorityValue = priorityOrder[this.queue[i].priority]
      
      if (jobPriorityValue < currentPriorityValue) {
        return i
      }
      
      // Same priority, check deadline
      if (jobPriorityValue === currentPriorityValue && job.deadline && this.queue[i].deadline) {
        if (job.deadline < this.queue[i].deadline!) {
          return i
        }
      }
    }

    return this.queue.length
  }

  private async persistJob(job: PipelineJob): Promise<void> {
    try {
      // Store job data as performance metric for now
      // In production, you'd want a dedicated jobs table
      await this.prisma.performanceMetric.create({
        data: {
          metricName: 'pipeline_job',
          metricValue: job.priority === 'urgent' ? 4 : job.priority === 'high' ? 3 : job.priority === 'normal' ? 2 : 1,
          metricUnit: 'priority_level',
          component: job.id,
          environment: JSON.stringify({
            jobData: {
              id: job.id,
              executiveOrderId: job.executiveOrderId,
              analysisTypes: job.analysisTypes,
              status: job.status,
              priority: job.priority,
              createdAt: job.createdAt.toISOString(),
              metadata: job.metadata
            }
          })
        }
      })
    } catch (error) {
      console.warn(`Failed to persist job ${job.id}:`, error)
      // Don't throw error to avoid blocking queue operations
    }
  }

  private async updateJobInDb(job: PipelineJob): Promise<void> {
    try {
      // Update the stored job data
      await this.prisma.performanceMetric.updateMany({
        where: {
          metricName: 'pipeline_job',
          component: job.id
        },
        data: {
          metricValue: job.priority === 'urgent' ? 4 : job.priority === 'high' ? 3 : job.priority === 'normal' ? 2 : 1,
          environment: JSON.stringify({
            jobData: {
              id: job.id,
              executiveOrderId: job.executiveOrderId,
              analysisTypes: job.analysisTypes,
              status: job.status,
              priority: job.priority,
              createdAt: job.createdAt.toISOString(),
              startedAt: job.startedAt?.toISOString(),
              completedAt: job.completedAt?.toISOString(),
              assignedWorker: job.assignedWorker,
              retryCount: job.retryCount,
              results: Object.keys(job.results).length,
              errors: Object.keys(job.errors).length,
              metadata: job.metadata
            }
          })
        }
      })
    } catch (error) {
      console.warn(`Failed to update job ${job.id} in database:`, error)
    }
  }

  // Load jobs from database on startup
  async initialize(): Promise<void> {
    try {
      const jobRecords = await this.prisma.performanceMetric.findMany({
        where: {
          metricName: 'pipeline_job'
        },
        orderBy: {
          recordedAt: 'desc'
        }
      })

      for (const record of jobRecords) {
        try {
          const env = JSON.parse(record.environment || '{}')
          if (env.jobData) {
            const jobData = env.jobData
            
            // Only load active jobs (not completed/failed)
            if (['pending', 'queued', 'processing', 'reviewing'].includes(jobData.status)) {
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
                maxRetries: 3,
                results: {},
                errors: {},
                metadata: jobData.metadata || {
                  source: 'auto',
                  estimatedDuration: 30000,
                  costEstimate: 0.5,
                  actualCost: 0,
                  qualityThreshold: 0.8
                }
              }

              this.queue.push(job)
            }
          }
        } catch (parseError) {
          console.warn(`Failed to parse job record ${record.id}:`, parseError)
        }
      }

      // Sort queue by priority
      this.queue.sort((a, b) => {
        const priorityOrder: Record<PipelinePriority, number> = {
          urgent: 0, high: 1, normal: 2, low: 3
        }
        return priorityOrder[a.priority] - priorityOrder[b.priority]
      })

      console.log(`Loaded ${this.queue.length} jobs from database`)
    } catch (error) {
      console.warn('Failed to load jobs from database:', error)
    }
  }
}