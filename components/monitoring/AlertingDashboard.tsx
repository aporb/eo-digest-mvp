'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Progress } from '@/components/ui/progress'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertTriangle,
  Activity,
  DollarSign,
  Clock,
  CheckCircle,
  XCircle,
  Eye,
  EyeOff,
  Bell,
  BellOff
} from 'lucide-react'

// Types
interface SLAStatus {
  complianceRate: number
  averageProcessingTime: number
  currentJobs: Array<{
    jobId: string
    startedAt: Date
    deadline: Date
    timeElapsed: number
    timeRemaining: number
    progress: number
  }>
  predictedBreaches: Array<{
    jobId: string
    riskLevel: 'low' | 'medium' | 'high' | 'critical'
    timeRemaining: number
    estimatedCompletion: Date
  }>
}

interface CostMetrics {
  dailySpend: number
  budgetUtilization: number
  costPerAnalysis: number
  projectedMonthlySpend: number
  budgetLimit: number
}

interface SystemHealth {
  overall: 'healthy' | 'degraded' | 'unhealthy' | 'offline'
  components: {
    aiProviders: Map<string, any>
    database: any
    queue: any
    cache: any
  }
  resources: {
    memoryUsage: number
    cpuUsage: number
    diskUsage: number
  }
}

interface MonitoringAlert {
  id: string
  type: 'sla' | 'performance' | 'quality' | 'cost' | 'system'
  severity: 'info' | 'warning' | 'error' | 'critical'
  title: string
  message: string
  timestamp: Date
  jobId?: string
  acknowledged: boolean
  resolvedAt?: Date
}

interface PerformanceMetrics {
  throughput: number
  latency: { p50: number; p95: number; p99: number }
  errorRate: number
  successRate: number
  cacheHitRate: number
}

/**
 * Real-time Monitoring and Alerting Dashboard
 * 
 * Provides comprehensive visibility into system performance, SLA compliance,
 * cost tracking, and system health with real-time updates and alert management.
 */
export function AlertingDashboard() {
  // State management
  const [slaStatus, setSlaStatus] = useState<SLAStatus | null>(null)
  const [costMetrics, setCostMetrics] = useState<CostMetrics | null>(null)
  const [systemHealth, setSystemHealth] = useState<SystemHealth | null>(null)
  const [performanceMetrics, setPerformanceMetrics] = useState<PerformanceMetrics | null>(null)
  const [alerts, setAlerts] = useState<MonitoringAlert[]>([])
  const [isMonitoring, setIsMonitoring] = useState(false)
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date())
  const [showResolved, setShowResolved] = useState(false)
  const [muteAlerts, setMuteAlerts] = useState(false)

  // Real-time data fetching
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch SLA status
        const slaResponse = await fetch('/api/pipeline/dashboard')
        const slaData = await slaResponse.json()
        setSlaStatus(slaData.sla)

        // Fetch cost metrics
        const costResponse = await fetch('/api/monitoring/costs')
        const costData = await costResponse.json()
        setCostMetrics(costData)

        // Fetch system health
        const healthResponse = await fetch('/api/monitoring/health')
        const healthData = await healthResponse.json()
        setSystemHealth(healthData)

        // Fetch performance metrics
        const perfResponse = await fetch('/api/monitoring/performance')
        const perfData = await perfResponse.json()
        setPerformanceMetrics(perfData)

        // Fetch alerts
        const alertsResponse = await fetch('/api/monitoring/alerts')
        const alertsData = await alertsResponse.json()
        setAlerts(alertsData)

        setLastUpdate(new Date())
      } catch (error) {
        console.error('Failed to fetch monitoring data:', error)
      }
    }

    // Initial fetch
    fetchData()

    // Set up real-time updates
    const interval = setInterval(fetchData, 5000) // Update every 5 seconds
    setIsMonitoring(true)

    return () => {
      clearInterval(interval)
      setIsMonitoring(false)
    }
  }, [])

  // WebSocket connection for real-time alerts
  useEffect(() => {
    const ws = new WebSocket(`${process.env.NODE_ENV === 'development' ? 'ws://localhost:3000' : 'wss://' + window.location.host}/api/monitoring/ws`)
    
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data)
      
      if (data.type === 'alert') {
        setAlerts(prev => [data.alert, ...prev])
        
        // Show notification if not muted
        if (!muteAlerts && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(data.alert.title, {
            body: data.alert.message,
            icon: '/favicon.ico'
          })
        }
      } else if (data.type === 'metrics_update') {
        if (data.metrics.sla) setSlaStatus(data.metrics.sla)
        if (data.metrics.cost) setCostMetrics(data.metrics.cost)
        if (data.metrics.health) setSystemHealth(data.metrics.health)
        if (data.metrics.performance) setPerformanceMetrics(data.metrics.performance)
      }
    }

    return () => ws.close()
  }, [muteAlerts])

  // Request notification permission
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission()
    }
  }, [])

  // Filter alerts
  const filteredAlerts = useMemo(() => {
    return alerts.filter(alert => showResolved || !alert.resolvedAt)
  }, [alerts, showResolved])

  // Handle alert acknowledgment
  const acknowledgeAlert = async (alertId: string) => {
    try {
      await fetch(`/api/monitoring/alerts/${alertId}/acknowledge`, {
        method: 'POST'
      })
      
      setAlerts(prev => prev.map(alert => 
        alert.id === alertId ? { ...alert, acknowledged: true } : alert
      ))
    } catch (error) {
      console.error('Failed to acknowledge alert:', error)
    }
  }

  // Get severity color
  const getSeverityColor = (severity: string): "default" | "destructive" | "outline" | "secondary" => {
    switch (severity) {
      case 'critical': return 'destructive'
      case 'error': return 'destructive'
      case 'warning': return 'secondary'
      case 'info': return 'outline'
      default: return 'default'
    }
  }

  // Get health status color
  const getHealthColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-600'
      case 'degraded': return 'text-yellow-600'
      case 'unhealthy': return 'text-orange-600'
      case 'offline': return 'text-red-600'
      default: return 'text-gray-600'
    }
  }

  // Format time remaining
  const formatTimeRemaining = (ms: number) => {
    const minutes = Math.floor(ms / 60000)
    const seconds = Math.floor((ms % 60000) / 1000)
    return `${minutes}m ${seconds}s`
  }

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">System Monitoring Dashboard</h1>
          <p className="text-muted-foreground">
            Real-time monitoring and alerting • Last updated: {lastUpdate.toLocaleTimeString()}
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMuteAlerts(!muteAlerts)}
          >
            {muteAlerts ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
            {muteAlerts ? 'Unmute' : 'Mute'}
          </Button>
          <Badge variant={isMonitoring ? 'default' : 'secondary'}>
            {isMonitoring ? 'Live' : 'Offline'}
          </Badge>
        </div>
      </div>

      {/* Critical Alerts Banner */}
      {filteredAlerts.filter(a => a.severity === 'critical' && !a.acknowledged).length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Critical Alerts Active</AlertTitle>
          <AlertDescription>
            {filteredAlerts.filter(a => a.severity === 'critical' && !a.acknowledged).length} critical alerts require immediate attention.
          </AlertDescription>
        </Alert>
      )}

      {/* Main Monitoring Tabs */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sla">SLA Compliance</TabsTrigger>
          <TabsTrigger value="performance">Performance</TabsTrigger>
          <TabsTrigger value="costs">Cost Tracking</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* SLA Compliance */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">SLA Compliance</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {slaStatus ? (slaStatus.complianceRate * 100).toFixed(1) : '--'}%
                </div>
                <p className="text-xs text-muted-foreground">
                  {slaStatus?.currentJobs.length || 0} active jobs
                </p>
                <Progress 
                  value={slaStatus ? slaStatus.complianceRate * 100 : 0} 
                  className="mt-2"
                />
              </CardContent>
            </Card>

            {/* Daily Budget */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Daily Budget</CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  ${costMetrics?.dailySpend.toFixed(2) || '0.00'}
                </div>
                <p className="text-xs text-muted-foreground">
                  {costMetrics ? (costMetrics.budgetUtilization * 100).toFixed(1) : '0'}% of limit
                </p>
                <Progress 
                  value={costMetrics ? costMetrics.budgetUtilization * 100 : 0} 
                  className="mt-2"
                />
              </CardContent>
            </Card>

            {/* System Health */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">System Health</CardTitle>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className={`text-2xl font-bold ${getHealthColor(systemHealth?.overall || 'unknown')}`}>
                  {systemHealth?.overall || 'Unknown'}
                </div>
                <p className="text-xs text-muted-foreground">
                  All components operational
                </p>
              </CardContent>
            </Card>

            {/* Active Alerts */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Alerts</CardTitle>
                <AlertTriangle className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {filteredAlerts.filter(a => !a.acknowledged && !a.resolvedAt).length}
                </div>
                <p className="text-xs text-muted-foreground">
                  {filteredAlerts.filter(a => a.severity === 'critical' && !a.acknowledged).length} critical
                </p>
              </CardContent>
            </Card>
          </div>

          {/* System Resource Usage */}
          <Card>
            <CardHeader>
              <CardTitle>System Resources</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <div className="flex justify-between text-sm">
                    <span>Memory Usage</span>
                    <span>{systemHealth ? (systemHealth.resources.memoryUsage * 100).toFixed(1) : '0'}%</span>
                  </div>
                  <Progress value={systemHealth ? systemHealth.resources.memoryUsage * 100 : 0} className="mt-1" />
                </div>
                <div>
                  <div className="flex justify-between text-sm">
                    <span>CPU Usage</span>
                    <span>{systemHealth ? (systemHealth.resources.cpuUsage * 100).toFixed(1) : '0'}%</span>
                  </div>
                  <Progress value={systemHealth ? systemHealth.resources.cpuUsage * 100 : 0} className="mt-1" />
                </div>
                <div>
                  <div className="flex justify-between text-sm">
                    <span>Disk Usage</span>
                    <span>{systemHealth ? (systemHealth.resources.diskUsage * 100).toFixed(1) : '0'}%</span>
                  </div>
                  <Progress value={systemHealth ? systemHealth.resources.diskUsage * 100 : 0} className="mt-1" />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SLA Compliance Tab */}
        <TabsContent value="sla" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Current Jobs */}
            <Card>
              <CardHeader>
                <CardTitle>Active Jobs</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {slaStatus?.currentJobs.map(job => (
                    <div key={job.jobId} className="flex items-center justify-between p-3 border rounded">
                      <div>
                        <div className="font-medium">{job.jobId}</div>
                        <div className="text-sm text-muted-foreground">
                          Progress: {(job.progress * 100).toFixed(1)}%
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium">
                          {formatTimeRemaining(job.timeRemaining)}
                        </div>
                        <div className="text-xs text-muted-foreground">remaining</div>
                      </div>
                    </div>
                  )) || <p className="text-muted-foreground">No active jobs</p>}
                </div>
              </CardContent>
            </Card>

            {/* Predicted Breaches */}
            <Card>
              <CardHeader>
                <CardTitle>SLA Risk Analysis</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {slaStatus?.predictedBreaches.map(breach => (
                    <div key={breach.jobId} className="flex items-center justify-between p-3 border rounded">
                      <div>
                        <div className="font-medium">{breach.jobId}</div>
                        <Badge variant={getSeverityColor(breach.riskLevel)}>
                          {breach.riskLevel} risk
                        </Badge>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium">
                          ETA: {new Date(breach.estimatedCompletion).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>
                  )) || <p className="text-muted-foreground">No risks detected</p>}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Performance Tab */}
        <TabsContent value="performance" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Performance Metrics */}
            <Card>
              <CardHeader>
                <CardTitle>Performance Metrics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex justify-between">
                    <span>Throughput</span>
                    <span className="font-medium">{performanceMetrics?.throughput.toFixed(1) || '0'} jobs/hour</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Average Latency</span>
                    <span className="font-medium">{performanceMetrics?.latency.p50 || '0'}ms</span>
                  </div>
                  <div className="flex justify-between">
                    <span>95th Percentile</span>
                    <span className="font-medium">{performanceMetrics?.latency.p95 || '0'}ms</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Success Rate</span>
                    <span className="font-medium">{performanceMetrics ? (performanceMetrics.successRate * 100).toFixed(1) : '0'}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cache Hit Rate</span>
                    <span className="font-medium">{performanceMetrics ? (performanceMetrics.cacheHitRate * 100).toFixed(1) : '0'}%</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Component Status */}
            <Card>
              <CardHeader>
                <CardTitle>Component Status</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {systemHealth && Object.entries(systemHealth.components).map(([component, status]) => (
                    <div key={component} className="flex items-center justify-between">
                      <span className="capitalize">{component.replace(/([A-Z])/g, ' $1').trim()}</span>
                      <div className="flex items-center space-x-2">
                        <Badge variant={status.status === 'healthy' ? 'default' : 'destructive'}>
                          {status.status || 'unknown'}
                        </Badge>
                        {status.status === 'healthy' ? 
                          <CheckCircle className="h-4 w-4 text-green-600" /> : 
                          <XCircle className="h-4 w-4 text-red-600" />
                        }
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Cost Tracking Tab */}
        <TabsContent value="costs" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Budget Overview */}
            <Card>
              <CardHeader>
                <CardTitle>Budget Overview</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm">
                      <span>Daily Spend</span>
                      <span>${costMetrics?.dailySpend.toFixed(2) || '0.00'} / ${costMetrics?.budgetLimit.toFixed(2) || '100.00'}</span>
                    </div>
                    <Progress value={costMetrics ? costMetrics.budgetUtilization * 100 : 0} className="mt-1" />
                  </div>
                  <div className="flex justify-between">
                    <span>Cost per Analysis</span>
                    <span className="font-medium">${costMetrics?.costPerAnalysis.toFixed(2) || '0.00'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Projected Monthly</span>
                    <span className="font-medium">${costMetrics?.projectedMonthlySpend.toFixed(2) || '0.00'}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Alerts Tab */}
        <TabsContent value="alerts" className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-semibold">
              System Alerts ({filteredAlerts.length})
            </h3>
            <div className="flex space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowResolved(!showResolved)}
              >
                {showResolved ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {showResolved ? 'Hide Resolved' : 'Show Resolved'}
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredAlerts.length === 0 ? (
              <Card>
                <CardContent className="pt-6">
                  <p className="text-center text-muted-foreground">No alerts to display</p>
                </CardContent>
              </Card>
            ) : (
              filteredAlerts.map(alert => (
                <Card key={alert.id} className={`${alert.severity === 'critical' ? 'border-red-500' : ''}`}>
                  <CardContent className="pt-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-2">
                          <Badge variant={getSeverityColor(alert.severity)}>
                            {alert.severity}
                          </Badge>
                          <Badge variant="outline">{alert.type}</Badge>
                          {alert.acknowledged && <Badge variant="secondary">Acknowledged</Badge>}
                          {alert.resolvedAt && <Badge variant="default">Resolved</Badge>}
                        </div>
                        <h4 className="font-medium">{alert.title}</h4>
                        <p className="text-sm text-muted-foreground mt-1">{alert.message}</p>
                        <p className="text-xs text-muted-foreground mt-2">
                          {alert.timestamp.toLocaleString()}
                          {alert.jobId && ` • Job: ${alert.jobId}`}
                        </p>
                      </div>
                      {!alert.acknowledged && !alert.resolvedAt && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => acknowledgeAlert(alert.id)}
                        >
                          Acknowledge
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}