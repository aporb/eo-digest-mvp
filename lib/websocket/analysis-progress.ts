import { WebSocket, WebSocketServer } from 'ws'
import { IncomingMessage } from 'http'
import { parse } from 'url'
import { verify } from 'jsonwebtoken'
import { AnalysisType, AnalysisJob } from '@/lib/ai/types'
import { AnalysisEngine } from '@/lib/ai/analysis-engine'
import { BulkAnalyzer } from '@/lib/ai/bulk-analyzer'
import { EventEmitter } from 'events'

// WebSocket message types
export interface ProgressUpdate {
  type: 'progress'
  jobId: string
  timestamp: Date
  overall: {
    progress: number // 0-100
    eta: Date
    status: 'pending' | 'processing' | 'completed' | 'failed'
    phase: string
  }
  analyses: {
    [type in AnalysisType]: {
      progress: number
      status: string
      quality: number
      provider: string
      model: string
      timeElapsed: number
      estimatedTimeRemaining: number
    }
  }
  performance: {
    processingTime: number
    slaRemaining: number
    costAccumulated: number
    throughput: number
    errorsCount: number
  }
  metadata: {
    executiveOrderId: string
    title: string
    userId: string
    priority: string
  }
}

export interface BulkProgressUpdate {
  type: 'bulk_progress'
  batchId: string
  timestamp: Date
  overall: {
    progress: number
    completed: number
    total: number
    failed: number
    status: string
    estimatedCompletion: Date
  }
  individual: {
    [jobId: string]: {
      progress: number
      status: string
      executiveOrderId: string
      title: string
    }
  }
  performance: {
    averageTimePerEO: number
    totalCost: number
    successRate: number
    concurrentJobs: number
  }
}

export interface ErrorNotification {
  type: 'error'
  jobId: string
  timestamp: Date
  error: {
    code: string
    message: string
    severity: 'low' | 'medium' | 'high' | 'critical'
    recoverable: boolean
    suggestedActions: string[]
  }
  context: {
    analysisType?: AnalysisType
    provider?: string
    model?: string
    retryCount?: number
  }
}

export interface SLAAlert {
  type: 'sla_alert'
  jobId: string
  timestamp: Date
  alert: {
    level: 'warning' | 'critical'
    message: string
    timeRemaining: number
    riskLevel: number
    possibleActions: string[]
  }
}

// WebSocket client interface
interface WSClient {
  ws: WebSocket
  userId: string
  subscriptions: Set<string>
  metadata: {
    connectedAt: Date
    lastActivity: Date
    userAgent?: string
    ipAddress?: string
  }
}

// WebSocket connection manager
export class AnalysisProgressWebSocket extends EventEmitter {
  private wss: WebSocketServer
  private clients: Map<string, WSClient> = new Map()
  private analysisEngine: AnalysisEngine
  private bulkAnalyzer: BulkAnalyzer
  private heartbeatInterval: NodeJS.Timeout

  constructor(server: any) {
    super()
    
    this.wss = new WebSocketServer({ 
      server,
      path: '/api/ws/analysis',
      verifyClient: this.verifyClient.bind(this)
    })

    this.analysisEngine = new AnalysisEngine()
    this.bulkAnalyzer = new BulkAnalyzer()

    this.setupEventHandlers()
    this.startHeartbeat()

    console.log('Analysis Progress WebSocket server initialized')
  }

  /**
   * Verify client connection
   */
  private verifyClient(info: { origin: string; secure: boolean; req: IncomingMessage }): boolean {
    const url = parse(info.req.url || '', true)
    const token = url.query.token as string

    if (!token) {
      return false
    }

    try {
      const decoded = verify(token, process.env.JWT_SECRET || 'fallback-secret') as any
      info.req.userId = decoded.userId
      return true
    } catch (error) {
      console.error('WebSocket auth failed:', error)
      return false
    }
  }

  /**
   * Setup event handlers for analysis engine
   */
  private setupEventHandlers(): void {
    this.wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
      this.handleConnection(ws, req)
    })

    // Listen to analysis engine events
    this.analysisEngine.on('jobStarted', (data) => {
      this.broadcastToSubscribers(data.jobId, {
        type: 'job_started',
        jobId: data.jobId,
        timestamp: new Date(),
        executiveOrderId: data.executiveOrderId,
        analysisTypes: data.analysisTypes
      })
    })

    this.analysisEngine.on('jobProgress', (data) => {
      this.broadcastProgressUpdate(data)
    })

    this.analysisEngine.on('jobCompleted', (data) => {
      this.broadcastToSubscribers(data.jobId, {
        type: 'job_completed',
        jobId: data.jobId,
        timestamp: new Date(),
        results: data.results,
        quality: data.qualityScore,
        performance: data.performance
      })
    })

    this.analysisEngine.on('jobFailed', (data) => {
      this.broadcastErrorNotification(data)
    })

    // Listen to bulk analyzer events
    this.bulkAnalyzer.on('batchStarted', (data) => {
      this.broadcastToSubscribers(data.batchId, {
        type: 'batch_started',
        batchId: data.batchId,
        timestamp: new Date(),
        executiveOrders: data.executiveOrders
      })
    })

    this.bulkAnalyzer.on('batchProgress', (data) => {
      this.broadcastBulkProgressUpdate(data)
    })

    this.bulkAnalyzer.on('batchCompleted', (data) => {
      this.broadcastToSubscribers(data.batchId, {
        type: 'batch_completed',
        batchId: data.batchId,
        timestamp: new Date(),
        results: data.results,
        performance: data.performance
      })
    })
  }

  /**
   * Handle new WebSocket connection
   */
  private handleConnection(ws: WebSocket, req: IncomingMessage): void {
    const clientId = this.generateClientId()
    const userId = (req as any).userId
    
    const client: WSClient = {
      ws,
      userId,
      subscriptions: new Set(),
      metadata: {
        connectedAt: new Date(),
        lastActivity: new Date(),
        userAgent: req.headers['user-agent'],
        ipAddress: req.connection.remoteAddress
      }
    }

    this.clients.set(clientId, client)

    // Send connection acknowledgment
    this.sendToClient(clientId, {
      type: 'connected',
      clientId,
      timestamp: new Date(),
      message: 'WebSocket connection established'
    })

    // Handle messages
    ws.on('message', (data: Buffer) => {
      this.handleMessage(clientId, data)
    })

    // Handle disconnection
    ws.on('close', () => {
      this.handleDisconnection(clientId)
    })

    // Handle errors
    ws.on('error', (error) => {
      console.error(`WebSocket error for client ${clientId}:`, error)
      this.handleDisconnection(clientId)
    })

    console.log(`WebSocket client connected: ${clientId} (user: ${userId})`)
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(clientId: string, data: Buffer): void {
    const client = this.clients.get(clientId)
    if (!client) return

    try {
      const message = JSON.parse(data.toString())
      client.metadata.lastActivity = new Date()

      switch (message.type) {
        case 'subscribe':
          this.handleSubscribe(clientId, message.jobId || message.batchId)
          break

        case 'unsubscribe':
          this.handleUnsubscribe(clientId, message.jobId || message.batchId)
          break

        case 'get_status':
          this.handleGetStatus(clientId, message.jobId || message.batchId)
          break

        case 'ping':
          this.sendToClient(clientId, { type: 'pong', timestamp: new Date() })
          break

        default:
          this.sendToClient(clientId, {
            type: 'error',
            message: `Unknown message type: ${message.type}`
          })
      }

    } catch (error) {
      console.error(`Error handling message from ${clientId}:`, error)
      this.sendToClient(clientId, {
        type: 'error',
        message: 'Invalid message format'
      })
    }
  }

  /**
   * Handle subscription to job/batch updates
   */
  private handleSubscribe(clientId: string, id: string): void {
    const client = this.clients.get(clientId)
    if (!client) return

    client.subscriptions.add(id)
    
    this.sendToClient(clientId, {
      type: 'subscribed',
      id,
      timestamp: new Date()
    })

    // Send current status if available
    this.handleGetStatus(clientId, id)
  }

  /**
   * Handle unsubscription
   */
  private handleUnsubscribe(clientId: string, id: string): void {
    const client = this.clients.get(clientId)
    if (!client) return

    client.subscriptions.delete(id)
    
    this.sendToClient(clientId, {
      type: 'unsubscribed',
      id,
      timestamp: new Date()
    })
  }

  /**
   * Handle status request
   */
  private handleGetStatus(clientId: string, id: string): void {
    const client = this.clients.get(clientId)
    if (!client) return

    // Try to get job status first
    const jobStatus = this.analysisEngine.getJobStatus(id)
    if (jobStatus) {
      const progressUpdate = this.createProgressUpdate(jobStatus)
      this.sendToClient(clientId, progressUpdate)
      return
    }

    // Try to get batch status
    const batchStatus = this.bulkAnalyzer.getBatchStatus(id, client.userId)
    if (batchStatus) {
      const bulkProgressUpdate = this.createBulkProgressUpdate(batchStatus)
      this.sendToClient(clientId, bulkProgressUpdate)
      return
    }

    // Not found
    this.sendToClient(clientId, {
      type: 'error',
      message: `Job or batch not found: ${id}`
    })
  }

  /**
   * Handle client disconnection
   */
  private handleDisconnection(clientId: string): void {
    const client = this.clients.get(clientId)
    if (client) {
      console.log(`WebSocket client disconnected: ${clientId} (user: ${client.userId})`)
      this.clients.delete(clientId)
    }
  }

  /**
   * Send message to specific client
   */
  private sendToClient(clientId: string, message: any): void {
    const client = this.clients.get(clientId)
    if (!client || client.ws.readyState !== WebSocket.OPEN) {
      return
    }

    try {
      client.ws.send(JSON.stringify(message))
    } catch (error) {
      console.error(`Error sending message to ${clientId}:`, error)
      this.handleDisconnection(clientId)
    }
  }

  /**
   * Broadcast to all subscribers of a job/batch
   */
  private broadcastToSubscribers(id: string, message: any): void {
    for (const [clientId, client] of this.clients.entries()) {
      if (client.subscriptions.has(id)) {
        this.sendToClient(clientId, message)
      }
    }
  }

  /**
   * Broadcast progress update
   */
  private broadcastProgressUpdate(data: any): void {
    const progressUpdate = this.createProgressUpdate(data)
    this.broadcastToSubscribers(data.jobId, progressUpdate)
  }

  /**
   * Broadcast bulk progress update
   */
  private broadcastBulkProgressUpdate(data: any): void {
    const bulkProgressUpdate = this.createBulkProgressUpdate(data)
    this.broadcastToSubscribers(data.batchId, bulkProgressUpdate)
  }

  /**
   * Broadcast error notification
   */
  private broadcastErrorNotification(data: any): void {
    const errorNotification: ErrorNotification = {
      type: 'error',
      jobId: data.jobId,
      timestamp: new Date(),
      error: {
        code: data.errorCode || 'UNKNOWN_ERROR',
        message: data.error || 'An unknown error occurred',
        severity: data.severity || 'medium',
        recoverable: data.recoverable !== false,
        suggestedActions: data.suggestedActions || ['Retry the operation', 'Contact support']
      },
      context: {
        analysisType: data.analysisType,
        provider: data.provider,
        model: data.model,
        retryCount: data.retryCount
      }
    }

    this.broadcastToSubscribers(data.jobId, errorNotification)
  }

  /**
   * Create progress update from job status
   */
  private createProgressUpdate(jobStatus: any): ProgressUpdate {
    const executiveOrder = jobStatus.executiveOrder || { id: '', title: '' }
    
    return {
      type: 'progress',
      jobId: jobStatus.jobId,
      timestamp: new Date(),
      overall: {
        progress: jobStatus.progress || 0,
        eta: jobStatus.slaDeadline || new Date(),
        status: jobStatus.processingState || 'pending',
        phase: this.determineProcessingPhase(jobStatus)
      },
      analyses: this.createAnalysisProgress(jobStatus),
      performance: {
        processingTime: jobStatus.completedAt 
          ? jobStatus.completedAt.getTime() - jobStatus.startedAt.getTime()
          : Date.now() - jobStatus.startedAt.getTime(),
        slaRemaining: jobStatus.slaDeadline.getTime() - Date.now(),
        costAccumulated: jobStatus.costAccumulated || 0,
        throughput: jobStatus.throughput || 0,
        errorsCount: jobStatus.errors?.size || 0
      },
      metadata: {
        executiveOrderId: executiveOrder.id,
        title: executiveOrder.title,
        userId: jobStatus.userId || '',
        priority: jobStatus.priority || 'normal'
      }
    }
  }

  /**
   * Create bulk progress update
   */
  private createBulkProgressUpdate(batchStatus: any): BulkProgressUpdate {
    return {
      type: 'bulk_progress',
      batchId: batchStatus.batchId,
      timestamp: new Date(),
      overall: {
        progress: batchStatus.progress || 0,
        completed: batchStatus.completed || 0,
        total: batchStatus.total || 0,
        failed: batchStatus.failed || 0,
        status: batchStatus.status || 'pending',
        estimatedCompletion: batchStatus.estimatedCompletion || new Date()
      },
      individual: batchStatus.individual || {},
      performance: {
        averageTimePerEO: batchStatus.averageTimePerEO || 0,
        totalCost: batchStatus.totalCost || 0,
        successRate: batchStatus.successRate || 0,
        concurrentJobs: batchStatus.concurrentJobs || 0
      }
    }
  }

  /**
   * Create analysis progress for each type
   */
  private createAnalysisProgress(jobStatus: any): ProgressUpdate['analyses'] {
    const analyses: any = {}
    
    for (const analysisType of jobStatus.analysisTypes || []) {
      const result = jobStatus.individualResults?.get(analysisType)
      
      analyses[analysisType] = {
        progress: result ? 100 : 0,
        status: result ? 'completed' : 'pending',
        quality: result?.metadata?.qualityScore || 0,
        provider: result?.metadata?.provider || 'unknown',
        model: result?.metadata?.modelUsed || 'unknown',
        timeElapsed: result?.metadata?.processingTimeMs || 0,
        estimatedTimeRemaining: result ? 0 : 60000 // 1 minute estimate
      }
    }

    return analyses
  }

  /**
   * Determine processing phase
   */
  private determineProcessingPhase(jobStatus: any): string {
    if (jobStatus.processingState === 'completed') return 'completed'
    if (jobStatus.processingState === 'failed') return 'failed'
    if (jobStatus.progress === 0) return 'initializing'
    if (jobStatus.progress < 50) return 'analyzing'
    if (jobStatus.progress < 90) return 'processing'
    return 'finalizing'
  }

  /**
   * Start heartbeat to keep connections alive
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      for (const [clientId, client] of this.clients.entries()) {
        if (client.ws.readyState === WebSocket.OPEN) {
          try {
            client.ws.ping()
          } catch (error) {
            console.error(`Heartbeat failed for ${clientId}:`, error)
            this.handleDisconnection(clientId)
          }
        } else {
          this.handleDisconnection(clientId)
        }
      }
    }, 30000) // 30 seconds
  }

  /**
   * Generate unique client ID
   */
  private generateClientId(): string {
    return `client_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }

  /**
   * Get connection statistics
   */
  public getStats(): {
    totalConnections: number
    activeConnections: number
    subscriptions: number
    clientsByUser: Record<string, number>
  } {
    const clientsByUser: Record<string, number> = {}
    let totalSubscriptions = 0

    for (const client of this.clients.values()) {
      clientsByUser[client.userId] = (clientsByUser[client.userId] || 0) + 1
      totalSubscriptions += client.subscriptions.size
    }

    return {
      totalConnections: this.clients.size,
      activeConnections: Array.from(this.clients.values()).filter(c => c.ws.readyState === WebSocket.OPEN).length,
      subscriptions: totalSubscriptions,
      clientsByUser
    }
  }

  /**
   * Cleanup and close server
   */
  public close(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
    }

    for (const client of this.clients.values()) {
      client.ws.close()
    }

    this.wss.close()
    console.log('Analysis Progress WebSocket server closed')
  }
}