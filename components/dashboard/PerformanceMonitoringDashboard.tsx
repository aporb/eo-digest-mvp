'use client'

import React, { useState, useEffect } from 'react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import {
  Activity,
  Clock,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Target,
  Server,
  Users,
  Database,
  Wifi,
  WifiOff,
} from 'lucide-react'

// Types for performance monitoring
interface PerformanceMetrics {
  timestamp: Date
  slaCompliance: number
  averageLatency: number
  throughput: number
  errorRate: number
  costPerAnalysis: number
  cacheHitRate: number
  queueDepth: number
  activeConnections: number
}

interface ProviderHealth {
  provider: string
  model: string
  availability: boolean
  successRate: number
  avgResponseTime: number
  avgCost: number
  currentLoad: number
  lastHealthCheck: Date
}

interface SLAMetrics {
  jobsCompleted: number
  jobsOnTime: number
  jobsOverdue: number
  averageCompletionTime: number
  slaBreaches: number
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
}

interface CostMetrics {
  hourlyBurn: number
  dailyBurn: number
  monthlyProjection: number
  costByProvider: Array<{ provider: string, cost: number, percentage: number }>
  costByAnalysisType: Array<{ type: string, cost: number, analyses: number }>
  efficiency: number
}

interface SystemHealth {
  cpuUsage: number
  memoryUsage: number
  diskUsage: number
  networkLatency: number
  activeConnections: number
  queueHealth: number
  cacheHealth: number
  overallScore: number
}

const PerformanceMonitoringDashboard: React.FC = () => {
  // State management
  const [metrics, setMetrics] = useState<PerformanceMetrics[]>([])
  const [providerHealth, setProviderHealth] = useState<ProviderHealth[]>([])
  const [slaMetrics, setSlaMetrics] = useState<SLAMetrics | null>(null)
  const [costMetrics, setCostMetrics] = useState<CostMetrics | null>(null)
  const [systemHealth, setSystemHealth] = useState<SystemHealth | null>(null)
  const [selectedTimeframe, _setSelectedTimeframe] = useState<'1h' | '6h' | '24h' | '7d'>('6h')
  const [autoRefresh, _setAutoRefresh] = useState(true)
  const [lastUpdate, _setLastUpdate] = useState<Date>(new Date())

  // Fetch data on component mount and periodically
  useEffect(() => {
    fetchDashboardData()

    if (autoRefresh) {
      const interval = setInterval(fetchDashboardData, 30000) // 30 seconds
      return () => clearInterval(interval)
    }

    return () => {} // No-op cleanup when autoRefresh is false
  }, [selectedTimeframe, autoRefresh])

  // Mock data fetching (replace with real API calls)
  const fetchDashboardData = async () => {
    try {
      // Simulate API calls
      const [metricsData, providersData, slaData, costData, healthData] = await Promise.all([
        fetchPerformanceMetrics(),
        fetchProviderHealth(),
        fetchSLAMetrics(),
        fetchCostMetrics(),
        fetchSystemHealth()
      ])

      setMetrics(metricsData)
      setProviderHealth(providersData)
      setSlaMetrics(slaData)
      setCostMetrics(costData)
      setSystemHealth(healthData)
      _setLastUpdate(new Date())
    } catch (error) {
      console.error('Error fetching dashboard data:', error)
    }
  }

  // Mock data generators (replace with real API calls)
  const fetchPerformanceMetrics = (): Promise<PerformanceMetrics[]> => {
    return new Promise((resolve) => {
      const data = Array.from({ length: 24 }, (_, i) => ({
        timestamp: new Date(Date.now() - (23 - i) * 60 * 60 * 1000),
        slaCompliance: 85 + Math.random() * 15,
        averageLatency: 15000 + Math.random() * 10000,
        throughput: 8 + Math.random() * 4,
        errorRate: Math.random() * 5,
        costPerAnalysis: 0.35 + Math.random() * 0.3,
        cacheHitRate: 65 + Math.random() * 20,
        queueDepth: Math.floor(Math.random() * 50),
        activeConnections: Math.floor(Math.random() * 100)
      }))
      resolve(data)
    })
  }

  const fetchProviderHealth = (): Promise<ProviderHealth[]> => {
    return new Promise((resolve) => {
      const providers = [
        { provider: 'openai', model: 'gpt-4o', availability: true, successRate: 0.98, avgResponseTime: 18000, avgCost: 0.55, currentLoad: 0.7 },
        { provider: 'openai', model: 'gpt-4o-mini', availability: true, successRate: 0.96, avgResponseTime: 12000, avgCost: 0.28, currentLoad: 0.4 },
        { provider: 'anthropic', model: 'claude-sonnet', availability: true, successRate: 0.99, avgResponseTime: 22000, avgCost: 0.68, currentLoad: 0.8 },
        { provider: 'anthropic', model: 'claude-haiku', availability: false, successRate: 0.94, avgResponseTime: 15000, avgCost: 0.32, currentLoad: 0.0 },
      ].map(p => ({ ...p, lastHealthCheck: new Date() }))
      resolve(providers)
    })
  }

  const fetchSLAMetrics = (): Promise<SLAMetrics> => {
    return new Promise((resolve) => {
      resolve({
        jobsCompleted: 147,
        jobsOnTime: 140,
        jobsOverdue: 7,
        averageCompletionTime: 22.5,
        slaBreaches: 2,
        riskLevel: 'medium'
      })
    })
  }

  const fetchCostMetrics = (): Promise<CostMetrics> => {
    return new Promise((resolve) => {
      resolve({
        hourlyBurn: 12.45,
        dailyBurn: 298.80,
        monthlyProjection: 8964.00,
        costByProvider: [
          { provider: 'OpenAI GPT-4o', cost: 156.20, percentage: 52.3 },
          { provider: 'Anthropic Claude', cost: 89.45, percentage: 29.9 },
          { provider: 'OpenAI GPT-4o-mini', cost: 53.15, percentage: 17.8 }
        ],
        costByAnalysisType: [
          { type: 'Summary', cost: 45.20, analyses: 89 },
          { type: 'Compliance', cost: 78.90, analyses: 34 },
          { type: 'GovCon Impact', cost: 92.15, analyses: 42 },
          { type: 'Policy Analysis', cost: 67.30, analyses: 28 },
          { type: 'Technical Implementation', cost: 55.25, analyses: 31 }
        ],
        efficiency: 0.78
      })
    })
  }

  const fetchSystemHealth = (): Promise<SystemHealth> => {
    return new Promise((resolve) => {
      resolve({
        cpuUsage: 45,
        memoryUsage: 68,
        diskUsage: 34,
        networkLatency: 25,
        activeConnections: 83,
        queueHealth: 92,
        cacheHealth: 88,
        overallScore: 87
      })
    })
  }

  // Helper functions
  const getHealthColor = (score: number): string => {
    if (score >= 90) return 'text-green-600'
    if (score >= 75) return 'text-yellow-600'
    return 'text-red-600'
  }

  const getHealthIcon = (available: boolean) => {
    return available ? <CheckCircle className="h-4 w-4 text-green-600" /> : <XCircle className="h-4 w-4 text-red-600" />
  }

  const formatCurrency = (value: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2
    }).format(value)
  }

  const formatDuration = (ms: number): string => {
    const minutes = Math.floor(ms / 60000)
    const seconds = Math.floor((ms % 60000) / 1000)
    return `${minutes}m ${seconds}s`
  }

  // Color schemes for charts
  const chartColors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4']

  return (
    <div className="w-full space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Performance Monitoring</h1>
          <p className="text-muted-foreground">
            Real-time system performance, SLA compliance, and cost optimization
          </p>
        </div>
        
        <div className="flex items-center space-x-4">
          <div className="text-sm text-muted-foreground">
            Last updated: {lastUpdate.toLocaleTimeString()}
          </div>
          <Badge variant={autoRefresh ? "default" : "secondary"}>
            {autoRefresh ? "Live" : "Paused"}
          </Badge>
        </div>
      </div>

      {/* System Health Overview */}
      {systemHealth && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Overall Health</CardTitle>
              <Activity className={`h-4 w-4 ${getHealthColor(systemHealth.overallScore)}`} />
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${getHealthColor(systemHealth.overallScore)}`}>
                {systemHealth.overallScore}%
              </div>
              <Progress value={systemHealth.overallScore} className="mt-2" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Active Connections</CardTitle>
              <Users className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{systemHealth.activeConnections}</div>
              <p className="text-xs text-muted-foreground">
                +12% from last hour
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Cache Performance</CardTitle>
              <Database className={`h-4 w-4 ${getHealthColor(systemHealth.cacheHealth)}`} />
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${getHealthColor(systemHealth.cacheHealth)}`}>
                {systemHealth.cacheHealth}%
              </div>
              <p className="text-xs text-muted-foreground">
                Hit rate efficiency
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Queue Health</CardTitle>
              <Server className={`h-4 w-4 ${getHealthColor(systemHealth.queueHealth)}`} />
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${getHealthColor(systemHealth.queueHealth)}`}>
                {systemHealth.queueHealth}%
              </div>
              <p className="text-xs text-muted-foreground">
                Processing efficiency
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Main Dashboard Tabs */}
      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sla">SLA Compliance</TabsTrigger>
          <TabsTrigger value="costs">Cost Analysis</TabsTrigger>
          <TabsTrigger value="providers">Provider Health</TabsTrigger>
          <TabsTrigger value="system">System Metrics</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          {/* Key Performance Indicators */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {slaMetrics && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">SLA Compliance</CardTitle>
                  <Target className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {((slaMetrics.jobsOnTime / slaMetrics.jobsCompleted) * 100).toFixed(1)}%
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {slaMetrics.jobsOnTime}/{slaMetrics.jobsCompleted} jobs on time
                  </p>
                </CardContent>
              </Card>
            )}

            {metrics.length > 0 && (
              <>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Avg Response Time</CardTitle>
                    <Clock className="h-4 w-4 text-blue-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {formatDuration(metrics[metrics.length - 1]?.averageLatency ?? 0)}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Target: under 30m
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Throughput</CardTitle>
                    <TrendingUp className="h-4 w-4 text-green-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {(metrics[metrics.length - 1]?.throughput ?? 0).toFixed(1)}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      analyses/hour
                    </p>
                  </CardContent>
                </Card>
              </>
            )}

            {costMetrics && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Cost Efficiency</CardTitle>
                  <DollarSign className="h-4 w-4 text-yellow-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {formatCurrency(costMetrics.hourlyBurn)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    per hour average
                  </p>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Performance Trends Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Performance Trends</CardTitle>
              <CardDescription>Real-time system performance metrics over time</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={metrics}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="timestamp" 
                    tickFormatter={(value) => new Date(value).toLocaleTimeString()}
                  />
                  <YAxis />
                  <Tooltip 
                    labelFormatter={(value) => new Date(value).toLocaleString()}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="slaCompliance" 
                    stroke="#10b981" 
                    name="SLA Compliance (%)"
                  />
                  <Line 
                    type="monotone" 
                    dataKey="cacheHitRate" 
                    stroke="#3b82f6" 
                    name="Cache Hit Rate (%)"
                  />
                  <Line 
                    type="monotone" 
                    dataKey="throughput" 
                    stroke="#f59e0b" 
                    name="Throughput (analyses/hour)"
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* SLA Compliance Tab */}
        <TabsContent value="sla" className="space-y-6">
          {slaMetrics && (
            <>
              {/* SLA Overview Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Jobs Completed</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold">{slaMetrics.jobsCompleted}</div>
                    <div className="flex items-center space-x-2 mt-2">
                      <CheckCircle className="h-4 w-4 text-green-600" />
                      <span className="text-sm text-green-600">{slaMetrics.jobsOnTime} on time</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                      <span className="text-sm text-red-600">{slaMetrics.jobsOverdue} overdue</span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Average Completion</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold">{slaMetrics.averageCompletionTime.toFixed(1)}m</div>
                    <p className="text-sm text-muted-foreground">Target: under 30 minutes</p>
                    <Progress 
                      value={(slaMetrics.averageCompletionTime / 30) * 100} 
                      className="mt-2"
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Risk Level</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Badge 
                      variant={slaMetrics.riskLevel === 'low' ? 'default' : 
                              slaMetrics.riskLevel === 'medium' ? 'secondary' : 'destructive'}
                      className="text-lg px-4 py-2"
                    >
                      {slaMetrics.riskLevel.toUpperCase()}
                    </Badge>
                    <p className="text-sm text-muted-foreground mt-2">
                      {slaMetrics.slaBreaches} SLA breaches today
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* SLA Alerts */}
              {slaMetrics.riskLevel !== 'low' && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>SLA Risk Alert</AlertTitle>
                  <AlertDescription>
                    Current risk level is {slaMetrics.riskLevel}. 
                    {slaMetrics.slaBreaches > 0 && ` ${slaMetrics.slaBreaches} SLA breaches detected today.`}
                    Consider optimizing provider selection or increasing capacity.
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}
        </TabsContent>

        {/* Cost Analysis Tab */}
        <TabsContent value="costs" className="space-y-6">
          {costMetrics && (
            <>
              {/* Cost Overview */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Current Burn Rate</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{formatCurrency(costMetrics.hourlyBurn)}/hour</div>
                    <div className="text-lg text-muted-foreground">{formatCurrency(costMetrics.dailyBurn)}/day</div>
                    <p className="text-sm text-muted-foreground mt-2">
                      Monthly projection: {formatCurrency(costMetrics.monthlyProjection)}
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Cost Efficiency</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-3xl font-bold">{(costMetrics.efficiency * 100).toFixed(1)}%</div>
                    <Progress value={costMetrics.efficiency * 100} className="mt-2" />
                    <p className="text-sm text-muted-foreground mt-2">
                      vs. unoptimized baseline
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Savings Opportunity</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-green-600">
                      {formatCurrency(costMetrics.dailyBurn * (1 - costMetrics.efficiency))}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Daily savings from optimization
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Cost Breakdown Charts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Cost by Provider</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={costMetrics.costByProvider}
                          dataKey="cost"
                          nameKey="provider"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label={({ name, percentage }) => `${name}: ${percentage}%`}
                        >
                          {costMetrics.costByProvider.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={chartColors[index % chartColors.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => formatCurrency(value as number)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Cost by Analysis Type</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={costMetrics.costByAnalysisType}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="type" angle={-45} textAnchor="end" height={80} />
                        <YAxis />
                        <Tooltip formatter={(value) => formatCurrency(value as number)} />
                        <Bar dataKey="cost" fill="#3b82f6" />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        {/* Provider Health Tab */}
        <TabsContent value="providers" className="space-y-6">
          {/* Provider Status Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {providerHealth.map((provider, index) => (
              <Card key={index}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-lg">
                      {provider.provider} - {provider.model}
                    </CardTitle>
                    {getHealthIcon(provider.availability)}
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">Success Rate</p>
                      <p className={`text-lg font-bold ${getHealthColor(provider.successRate * 100)}`}>
                        {(provider.successRate * 100).toFixed(1)}%
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Avg Response</p>
                      <p className="text-lg font-bold">{formatDuration(provider.avgResponseTime)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Avg Cost</p>
                      <p className="text-lg font-bold">{formatCurrency(provider.avgCost)}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">Current Load</p>
                      <div className="flex items-center space-x-2">
                        <Progress value={provider.currentLoad * 100} className="flex-1" />
                        <span className="text-sm font-medium">{(provider.currentLoad * 100).toFixed(0)}%</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>Last check: {provider.lastHealthCheck.toLocaleTimeString()}</span>
                    <div className="flex items-center space-x-1">
                      {provider.availability ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                      <span>{provider.availability ? 'Online' : 'Offline'}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Provider Performance Comparison */}
          <Card>
            <CardHeader>
              <CardTitle>Provider Performance Comparison</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={providerHealth}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="model" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Area 
                    type="monotone" 
                    dataKey="successRate" 
                    stackId="1" 
                    stroke="#10b981" 
                    fill="#10b981" 
                    name="Success Rate"
                  />
                  <Area 
                    type="monotone" 
                    dataKey="currentLoad" 
                    stackId="2" 
                    stroke="#f59e0b" 
                    fill="#f59e0b" 
                    name="Current Load"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* System Metrics Tab */}
        <TabsContent value="system" className="space-y-6">
          {systemHealth && (
            <>
              {/* System Resource Usage */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">CPU Usage</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{systemHealth.cpuUsage}%</div>
                    <Progress value={systemHealth.cpuUsage} className="mt-2" />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Memory Usage</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{systemHealth.memoryUsage}%</div>
                    <Progress value={systemHealth.memoryUsage} className="mt-2" />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Disk Usage</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{systemHealth.diskUsage}%</div>
                    <Progress value={systemHealth.diskUsage} className="mt-2" />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Network Latency</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{systemHealth.networkLatency}ms</div>
                    <p className="text-xs text-muted-foreground">Average response time</p>
                  </CardContent>
                </Card>
              </div>

              {/* Latency and Throughput Over Time */}
              <Card>
                <CardHeader>
                  <CardTitle>System Performance Trends</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={400}>
                    <LineChart data={metrics}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis 
                        dataKey="timestamp" 
                        tickFormatter={(value) => new Date(value).toLocaleTimeString()}
                      />
                      <YAxis yAxisId="left" />
                      <YAxis yAxisId="right" orientation="right" />
                      <Tooltip 
                        labelFormatter={(value) => new Date(value).toLocaleString()}
                      />
                      <Legend />
                      <Line 
                        yAxisId="left"
                        type="monotone" 
                        dataKey="averageLatency" 
                        stroke="#ef4444" 
                        name="Avg Latency (ms)"
                      />
                      <Line 
                        yAxisId="right"
                        type="monotone" 
                        dataKey="throughput" 
                        stroke="#10b981" 
                        name="Throughput (analyses/hour)"
                      />
                      <Line 
                        yAxisId="right"
                        type="monotone" 
                        dataKey="errorRate" 
                        stroke="#f59e0b" 
                        name="Error Rate (%)"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default PerformanceMonitoringDashboard