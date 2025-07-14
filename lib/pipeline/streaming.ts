import { EventEmitter } from 'events'
import WebSocket from 'ws'
import { AnalysisType, AIAnalysisResult, AIProvider, AIModel } from '../ai/types'
import { PipelineJob, PipelineJobStatus } from './types'
import { WorkflowProgress } from './workflow-orchestrator'

// Streaming Types
export interface StreamingProgress {
  jobId: string
  overall: {
    progress: number              // 0-100
    status: PipelineJobStatus
    eta: Date | null
    timeElapsed: number
    timeRemaining: number
  }
  analyses: Map<AnalysisType, {
    status: 'pending' | 'processing' | 'completed' | 'failed'
    progress: number             // 0-100
    result?: AIAnalysisResult
    error?: string
    startTime?: Date
    completionTime?: Date
    provider?: AIProvider
    model?: AIModel
  }>
  performance: {
    latency: number              // Current response latency
    throughput: number           // Analyses per minute
    errorRate: number            // Error percentage
    queueDepth: number           // Current queue size
  }
  costs: {
    totalCost: number            // Total cost so far
    costPerAnalysis: number      // Average cost per analysis
    estimatedFinalCost: number   // Projected final cost
    budgetRemaining?: number     // If budget was set
  }
  sla: {
    deadline: Date
    timeToDeadline: number       // Milliseconds remaining
    riskLevel: 'low' | 'medium' | 'high' | 'critical'
    onTrack: boolean
  }
  metadata: {
    lastUpdate: Date
    updateCount: number
    clientCount: number          // Number of connected clients
    source: 'orchestrator' | 'manual' | 'cache'
  }
}

export interface StreamingClient {
  id: string
  jobId: string
  connection: WebSocket
  lastSeen: Date
  subscriptions: Set<string>
  metadata: {
    userAgent?: string
    ipAddress?: string
    userId?: string
  }
}

export interface StreamingEvent {
  type: 'progress' | 'complete' | 'error' | 'sla_warning' | 'cost_alert' | 'heartbeat'
  jobId: string
  timestamp: Date
  data: any
  metadata?: {
    source: string
    sequence: number
  }
}

export interface StreamingConfig {
  heartbeatInterval: number     // Heartbeat frequency in ms
  maxClients: number           // Maximum concurrent clients
  progressUpdateInterval: number // Progress update frequency
  enableCompression: boolean   // Enable WebSocket compression
  enableReconnection: boolean  // Enable automatic reconnection
  maxReconnectAttempts: number
  connectionTimeout: number    // Connection timeout in ms
}

/**
 * Real-time Streaming Manager
 * 
 * Provides WebSocket-based real-time updates for analysis progress,
 * performance metrics, and system status with intelligent client management.
 */
export class StreamingManager extends EventEmitter {
  private clients = new Map<string, StreamingClient>()
  private jobProgress = new Map<string, StreamingProgress>()
  private server?: WebSocket.Server
  private heartbeatTimer?: NodeJS.Timeout
  private progressTimer?: NodeJS.Timeout
  private config: StreamingConfig
  
  // Performance tracking
  private eventSequence = 0
  private latencyTracker = new LatencyTracker()
  private throughputTracker = new ThroughputTracker()

  constructor(config?: Partial<StreamingConfig>) {
    super()
    
    this.config = {
      heartbeatInterval: 30000,      // 30 seconds
      maxClients: 1000,             // Max concurrent connections
      progressUpdateInterval: 1000, // 1 second updates
      enableCompression: true,
      enableReconnection: true,
      maxReconnectAttempts: 5,
      connectionTimeout: 30000,     // 30 seconds
      ...config
    }

    this.initializeServer()
    this.startHeartbeat()
    this.startProgressTracking()
  }

  /**
   * Initialize WebSocket server
   */
  private initializeServer(): void {
    this.server = new WebSocket.Server({
      port: 8080, // WebSocket port
      perMessageDeflate: this.config.enableCompression
    })

    this.server.on('connection', (ws, request) => {
      this.handleNewConnection(ws, request)
    })

    this.server.on('error', (error) => {
      console.error('WebSocket server error:', error)
      this.emit('server_error', error)
    })

    console.log('Streaming WebSocket server started on port 8080')
  }

  /**
   * Handle new client connection
   */
  private handleNewConnection(ws: WebSocket, request: any): void {
    const clientId = this.generateClientId()
    const url = new URL(request.url || '', 'ws://localhost')
    const jobId = url.searchParams.get('jobId') || ''

    if (this.clients.size >= this.config.maxClients) {
      ws.close(1013, 'Server overloaded')
      return
    }

    const client: StreamingClient = {
      id: clientId,
      jobId,
      connection: ws,
      lastSeen: new Date(),
      subscriptions: new Set([jobId]),
      metadata: {
        userAgent: request.headers['user-agent'],
        ipAddress: request.connection.remoteAddress,
        userId: url.searchParams.get('userId') || undefined
      }
    }

    this.clients.set(clientId, client)
    
    // Set up connection handlers
    this.setupConnectionHandlers(client)
    
    // Send initial progress if available
    if (jobId && this.jobProgress.has(jobId)) {
      this.sendProgressUpdate(client, this.jobProgress.get(jobId)!)
    }

    // Send welcome message
    this.sendToClient(client, {
      type: 'connection',
      data: {
        clientId,
        jobId,
        serverTime: new Date(),
        config: {
          heartbeatInterval: this.config.heartbeatInterval,
          progressUpdateInterval: this.config.progressUpdateInterval
        }
      }
    })

    console.log(`Client ${clientId} connected for job ${jobId}`)
    this.emit('client_connected', { clientId, jobId })
  }

  /**
   * Set up WebSocket connection event handlers
   */
  private setupConnectionHandlers(client: StreamingClient): void {
    client.connection.on('message', (data) => {
      this.handleClientMessage(client, data)
    })

    client.connection.on('close', (code, reason) => {
      this.handleClientDisconnect(client, code, reason.toString())
    })

    client.connection.on('error', (error) => {
      console.error(`Client ${client.id} error:`, error)
      this.handleClientError(client, error)
    })

    client.connection.on('pong', () => {
      client.lastSeen = new Date()
    })
  }

  /**
   * Handle incoming client messages
   */
  private handleClientMessage(client: StreamingClient, data: WebSocket.Data): void {
    try {
      const message = JSON.parse(data.toString())
      client.lastSeen = new Date()

      switch (message.type) {
        case 'subscribe':
          this.handleSubscribe(client, message.jobId)
          break
        case 'unsubscribe':
          this.handleUnsubscribe(client, message.jobId)
          break
        case 'get_status':
          this.handleStatusRequest(client, message.jobId)
          break
        case 'ping':
          this.sendToClient(client, { type: 'pong', data: { timestamp: new Date() } })
          break
        default:
          console.warn(`Unknown message type from client ${client.id}:`, message.type)
      }
    } catch (error) {
      console.error(`Error parsing message from client ${client.id}:`, error)
    }
  }

  /**
   * Handle client subscription to job updates
   */
  private handleSubscribe(client: StreamingClient, jobId: string): void {
    client.subscriptions.add(jobId)
    
    // Send current progress if available
    if (this.jobProgress.has(jobId)) {
      this.sendProgressUpdate(client, this.jobProgress.get(jobId)!)
    }

    this.sendToClient(client, {
      type: 'subscribed',
      data: { jobId, timestamp: new Date() }
    })

    console.log(`Client ${client.id} subscribed to job ${jobId}`)
  }

  /**
   * Handle client unsubscription
   */
  private handleUnsubscribe(client: StreamingClient, jobId: string): void {
    client.subscriptions.delete(jobId)
    
    this.sendToClient(client, {
      type: 'unsubscribed',
      data: { jobId, timestamp: new Date() }
    })

    console.log(`Client ${client.id} unsubscribed from job ${jobId}`)
  }

  /**
   * Handle status request
   */
  private handleStatusRequest(client: StreamingClient, jobId: string): void {
    const progress = this.jobProgress.get(jobId)
    
    this.sendToClient(client, {
      type: 'status_response',
      data: {
        jobId,
        found: !!progress,
        progress: progress || null,
        timestamp: new Date()
      }
    })
  }

  /**
   * Handle client disconnect
   */
  private handleClientDisconnect(client: StreamingClient, code: number, reason: string): void {
    this.clients.delete(client.id)
    console.log(`Client ${client.id} disconnected (code: ${code}, reason: ${reason})`)
    this.emit('client_disconnected', { clientId: client.id, code, reason })
  }

  /**
   * Handle client error
   */
  private handleClientError(client: StreamingClient, error: Error): void {
    console.error(`Client ${client.id} error:`, error)
    this.clients.delete(client.id)
    this.emit('client_error', { clientId: client.id, error })
  }

  /**
   * Update job progress and broadcast to subscribers
   */
  updateJobProgress(jobId: string, progress: Partial<StreamingProgress>): void {
    const currentProgress = this.jobProgress.get(jobId) || this.createInitialProgress(jobId)
    
    // Merge updates
    const updatedProgress: StreamingProgress = {
      ...currentProgress,
      ...progress,
      metadata: {
        ...currentProgress.metadata,
        lastUpdate: new Date(),
        updateCount: currentProgress.metadata.updateCount + 1,
        clientCount: this.getSubscriberCount(jobId)
      }
    }

    this.jobProgress.set(jobId, updatedProgress)
    
    // Broadcast to all subscribers
    this.broadcastToSubscribers(jobId, {
      type: 'progress',
      jobId,
      timestamp: new Date(),
      data: updatedProgress,
      metadata: {
        source: 'orchestrator',
        sequence: ++this.eventSequence
      }
    })

    // Track performance
    this.updatePerformanceMetrics(updatedProgress)
    
    // Check for alerts
    this.checkForAlerts(updatedProgress)
  }

  /**
   * Mark job as completed
   */
  completeJob(jobId: string, results: Record<AnalysisType, AIAnalysisResult>): void {
    const progress = this.jobProgress.get(jobId)
    if (!progress) return

    const completedProgress: StreamingProgress = {
      ...progress,
      overall: {
        ...progress.overall,
        progress: 100,
        status: 'completed',
        eta: null
      },
      metadata: {
        ...progress.metadata,
        lastUpdate: new Date(),
        updateCount: progress.metadata.updateCount + 1
      }
    }

    // Update individual analysis statuses
    for (const [analysisType, result] of Object.entries(results)) {
      const analysisProgress = completedProgress.analyses.get(analysisType as AnalysisType)
      if (analysisProgress) {
        analysisProgress.status = 'completed'
        analysisProgress.progress = 100
        analysisProgress.result = result
        analysisProgress.completionTime = new Date()
      }
    }

    this.jobProgress.set(jobId, completedProgress)

    // Broadcast completion
    this.broadcastToSubscribers(jobId, {
      type: 'complete',
      jobId,
      timestamp: new Date(),
      data: {
        progress: completedProgress,
        results
      },
      metadata: {
        source: 'orchestrator',
        sequence: ++this.eventSequence
      }
    })

    // Clean up after delay
    setTimeout(() => {
      this.cleanupJob(jobId)
    }, 300000) // 5 minutes
  }

  /**
   * Mark job as failed
   */
  failJob(jobId: string, error: string, failedAnalysisType?: AnalysisType): void {
    const progress = this.jobProgress.get(jobId)
    if (!progress) return

    const failedProgress: StreamingProgress = {
      ...progress,
      overall: {
        ...progress.overall,
        status: 'failed',
        eta: null
      },
      metadata: {
        ...progress.metadata,
        lastUpdate: new Date(),
        updateCount: progress.metadata.updateCount + 1
      }
    }

    // Update failed analysis if specified
    if (failedAnalysisType) {
      const analysisProgress = failedProgress.analyses.get(failedAnalysisType)
      if (analysisProgress) {
        analysisProgress.status = 'failed'
        analysisProgress.error = error
      }
    }

    this.jobProgress.set(jobId, failedProgress)

    // Broadcast failure
    this.broadcastToSubscribers(jobId, {
      type: 'error',
      jobId,
      timestamp: new Date(),
      data: {
        progress: failedProgress,
        error,
        failedAnalysisType
      },
      metadata: {
        source: 'orchestrator',
        sequence: ++this.eventSequence
      }
    })
  }

  /**
   * Get current system status
   */
  getSystemStatus(): {
    connections: number
    activeJobs: number
    performance: {
      avgLatency: number
      throughput: number
      errorRate: number
    }
    server: {
      uptime: number
      memoryUsage: number
    }
  } {
    const performance = this.getPerformanceSnapshot()
    
    return {
      connections: this.clients.size,
      activeJobs: this.jobProgress.size,
      performance: {
        avgLatency: performance.avgLatency,
        throughput: performance.throughput,
        errorRate: performance.errorRate
      },
      server: {
        uptime: process.uptime() * 1000,
        memoryUsage: process.memoryUsage().heapUsed / 1024 / 1024 // MB
      }
    }
  }

  /**
   * Get clients for specific job
   */
  getJobClients(jobId: string): StreamingClient[] {
    return Array.from(this.clients.values()).filter(client => 
      client.subscriptions.has(jobId)
    )
  }

  /**
   * Cleanup resources
   */
  shutdown(): void {
    // Close all client connections
    for (const client of this.clients.values()) {
      client.connection.close(1001, 'Server shutting down')
    }
    this.clients.clear()

    // Stop timers
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
    }
    if (this.progressTimer) {
      clearInterval(this.progressTimer)
    }

    // Close server
    if (this.server) {
      this.server.close()
    }

    console.log('Streaming manager shut down')
  }

  // Private helper methods

  private createInitialProgress(jobId: string): StreamingProgress {
    return {
      jobId,
      overall: {
        progress: 0,
        status: 'pending',
        eta: null,
        timeElapsed: 0,
        timeRemaining: 0
      },
      analyses: new Map(),
      performance: {
        latency: 0,
        throughput: 0,
        errorRate: 0,
        queueDepth: 0
      },
      costs: {
        totalCost: 0,
        costPerAnalysis: 0,
        estimatedFinalCost: 0
      },
      sla: {
        deadline: new Date(Date.now() + 1800000), // 30 minutes default
        timeToDeadline: 1800000,
        riskLevel: 'low',
        onTrack: true
      },
      metadata: {
        lastUpdate: new Date(),
        updateCount: 0,
        clientCount: 0,
        source: 'orchestrator'
      }
    }
  }

  private generateClientId(): string {
    return `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  private getSubscriberCount(jobId: string): number {
    return Array.from(this.clients.values()).filter(client => 
      client.subscriptions.has(jobId)
    ).length
  }

  private broadcastToSubscribers(jobId: string, event: StreamingEvent): void {
    const subscribers = this.getJobClients(jobId)
    const message = JSON.stringify(event)

    for (const client of subscribers) {
      this.sendRawMessage(client, message)
    }

    // Track latency
    this.latencyTracker.recordEvent(event.timestamp)
  }

  private sendProgressUpdate(client: StreamingClient, progress: StreamingProgress): void {
    this.sendToClient(client, {
      type: 'progress',
      data: progress
    })
  }

  private sendToClient(client: StreamingClient, data: any): void {
    const message = JSON.stringify(data)
    this.sendRawMessage(client, message)
  }

  private sendRawMessage(client: StreamingClient, message: string): void {
    if (client.connection.readyState === WebSocket.OPEN) {
      try {
        client.connection.send(message)
      } catch (error) {
        console.error(`Error sending message to client ${client.id}:`, error)
        this.handleClientError(client, error as Error)
      }
    }
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      const now = new Date()
      const staleConnections = []

      for (const [clientId, client] of this.clients) {
        const timeSinceLastSeen = now.getTime() - client.lastSeen.getTime()
        
        if (timeSinceLastSeen > this.config.connectionTimeout) {
          staleConnections.push(clientId)
        } else if (client.connection.readyState === WebSocket.OPEN) {
          // Send ping
          client.connection.ping()
        }
      }

      // Remove stale connections
      for (const clientId of staleConnections) {
        const client = this.clients.get(clientId)
        if (client) {
          client.connection.close(1001, 'Connection timeout')
          this.clients.delete(clientId)
        }
      }

    }, this.config.heartbeatInterval)
  }

  private startProgressTracking(): void {
    this.progressTimer = setInterval(() => {
      this.updatePerformanceTracker()
    }, this.config.progressUpdateInterval)
  }

  private updatePerformanceMetrics(progress: StreamingProgress): void {
    this.throughputTracker.recordAnalysis()
    
    // Update progress performance metrics
    const performance = this.getPerformanceSnapshot()
    progress.performance = {
      ...progress.performance,
      latency: performance.avgLatency,
      throughput: performance.throughput
    }
  }

  private updatePerformanceTracker(): void {
    this.latencyTracker.updateMetrics()
    this.throughputTracker.updateMetrics()
  }

  private getPerformanceSnapshot(): {
    avgLatency: number
    throughput: number
    errorRate: number
  } {
    return {
      avgLatency: this.latencyTracker.getAverageLatency(),
      throughput: this.throughputTracker.getThroughput(),
      errorRate: this.throughputTracker.getErrorRate()
    }
  }

  private checkForAlerts(progress: StreamingProgress): void {
    // SLA warning check
    if (progress.sla.timeToDeadline < 300000 && progress.sla.riskLevel !== 'critical') { // 5 minutes
      progress.sla.riskLevel = 'critical'
      this.broadcastToSubscribers(progress.jobId, {
        type: 'sla_warning',
        jobId: progress.jobId,
        timestamp: new Date(),
        data: {
          timeRemaining: progress.sla.timeToDeadline,
          riskLevel: 'critical',
          message: 'Job approaching SLA deadline'
        }
      })
    }

    // Cost alert check
    if (progress.costs.totalCost > 2.0) { // $2 threshold
      this.broadcastToSubscribers(progress.jobId, {
        type: 'cost_alert',
        jobId: progress.jobId,
        timestamp: new Date(),
        data: {
          currentCost: progress.costs.totalCost,
          threshold: 2.0,
          message: 'Job cost exceeds threshold'
        }
      })
    }
  }

  private cleanupJob(jobId: string): void {
    this.jobProgress.delete(jobId)
    console.log(`Cleaned up progress tracking for job ${jobId}`)
  }
}

/**
 * Latency Tracker for Performance Monitoring
 */
class LatencyTracker {
  private samples: number[] = []
  private maxSamples = 1000

  recordEvent(eventTime: Date): void {
    const latency = Date.now() - eventTime.getTime()
    this.samples.push(latency)
    
    if (this.samples.length > this.maxSamples) {
      this.samples.shift()
    }
  }

  getAverageLatency(): number {
    if (this.samples.length === 0) return 0
    return this.samples.reduce((sum, sample) => sum + sample, 0) / this.samples.length
  }

  updateMetrics(): void {
    // Clean old samples (older than 5 minutes)
    const cutoff = Date.now() - 300000
    this.samples = this.samples.filter(sample => sample > cutoff)
  }
}

/**
 * Throughput Tracker for Performance Monitoring
 */
class ThroughputTracker {
  private analysisCount = 0
  private errorCount = 0
  private windowStart = Date.now()
  private windowSize = 60000 // 1 minute

  recordAnalysis(): void {
    this.analysisCount++
  }

  recordError(): void {
    this.errorCount++
  }

  getThroughput(): number {
    const elapsed = Date.now() - this.windowStart
    return elapsed > 0 ? (this.analysisCount / elapsed) * 60000 : 0 // analyses per minute
  }

  getErrorRate(): number {
    const total = this.analysisCount + this.errorCount
    return total > 0 ? this.errorCount / total : 0
  }

  updateMetrics(): void {
    const elapsed = Date.now() - this.windowStart
    
    if (elapsed > this.windowSize) {
      // Reset window
      this.analysisCount = 0
      this.errorCount = 0
      this.windowStart = Date.now()
    }
  }
}

// Server-Sent Events alternative for simpler clients
export class ServerSentEventsManager {
  private clients = new Map<string, Response>()

  addClient(response: Response, jobId: string): string {
    const clientId = `sse_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    
    // Set SSE headers
    response.headers.set('Content-Type', 'text/event-stream')
    response.headers.set('Cache-Control', 'no-cache')
    response.headers.set('Connection', 'keep-alive')
    response.headers.set('Access-Control-Allow-Origin', '*')
    
    this.clients.set(clientId, response)
    
    // Send initial connection event
    this.sendEvent(clientId, 'connected', { clientId, jobId, timestamp: new Date() })
    
    return clientId
  }

  sendProgress(jobId: string, progress: StreamingProgress): void {
    for (const [clientId, response] of this.clients) {
      this.sendEvent(clientId, 'progress', progress)
    }
  }

  private sendEvent(clientId: string, type: string, data: any): void {
    const response = this.clients.get(clientId)
    if (!response) return

    try {
      const eventData = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`
      // Note: In actual implementation, you'd write to the response stream
      console.log(`SSE ${clientId}: ${eventData}`)
    } catch (error) {
      console.error(`Error sending SSE to client ${clientId}:`, error)
      this.clients.delete(clientId)
    }
  }

  removeClient(clientId: string): void {
    this.clients.delete(clientId)
  }
}

// Export singleton instances
export const streamingManager = new StreamingManager()
export const sseManager = new ServerSentEventsManager()