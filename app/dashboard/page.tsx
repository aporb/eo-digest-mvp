import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

// Server Component
async function getDashboardData() {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

    // Fetch recent EOs
    const eosRes = await fetch(`${baseUrl}/api/executive-orders`, {
      cache: 'no-store',
    })

    const eosData = await eosRes.json()
    const recentEOs = (eosData.executiveOrders || []).slice(0, 5)

    return {
      recentEOs,
      totalEOs: eosData.executiveOrders?.length || 0,
    }
  } catch (error) {
    console.error('Error fetching dashboard data:', error)
    return {
      recentEOs: [],
      totalEOs: 0,
    }
  }
}

export default async function DashboardPage() {
  const { recentEOs, totalEOs } = await getDashboardData()

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="border-b bg-white/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">Dashboard</h1>
              <p className="text-muted-foreground">
                Your Executive Order analysis hub
              </p>
            </div>
            <Link href="/digest">
              <Button>View All Executive Orders</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {/* Stats Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 mb-8">
          <Card>
            <CardHeader className="pb-3">
              <CardDescription>Total Executive Orders</CardDescription>
              <CardTitle className="text-4xl">{totalEOs}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                Available in database
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardDescription>AI Analyses</CardDescription>
              <CardTitle className="text-4xl">-</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                Total analyses generated
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardDescription>Your Tier</CardDescription>
              <CardTitle className="text-4xl">Free</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                <Link href="/pricing" className="text-primary hover:underline">
                  Upgrade to Pro
                </Link>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardDescription>Last Sync</CardDescription>
              <CardTitle className="text-2xl">-</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                Federal Register sync
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Recent Executive Orders */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Recent Executive Orders</CardTitle>
                <CardDescription>
                  Latest orders from the Federal Register
                </CardDescription>
              </div>
              <Link href="/digest">
                <Button variant="outline" size="sm">
                  View All
                </Button>
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentEOs.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground mb-4">
                  No Executive Orders found
                </p>
                <Button asChild variant="outline">
                  <Link href="/api/federal-register/sync">
                    Sync from Federal Register
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {recentEOs.map((eo: any) => (
                  <Link
                    key={eo.id}
                    href={`/digest/${eo.id}`}
                    className="block p-4 rounded-lg border hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <h3 className="font-semibold mb-1 line-clamp-1">
                          {eo.title}
                        </h3>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <span>{eo.documentNumber}</span>
                          <span>•</span>
                          <span>{eo.president}</span>
                          <span>•</span>
                          <span>
                            {new Date(eo.publicationDate).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <Button variant="ghost" size="sm">
                        View →
                      </Button>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Request Analysis</CardTitle>
              <CardDescription>
                Get AI-powered insights on any Executive Order
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/digest">
                <Button className="w-full">Browse Orders</Button>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Federal Register Sync</CardTitle>
              <CardDescription>
                Pull the latest Executive Orders
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="w-full" asChild>
                <Link href="/api/federal-register/sync">
                  Sync Now
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">API Documentation</CardTitle>
              <CardDescription>
                Integrate EO Digest into your apps
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" className="w-full" asChild>
                <Link href="/docs">
                  View Docs
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
