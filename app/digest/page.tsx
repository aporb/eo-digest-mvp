import Link from 'next/link'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

// Server Component - fetches data on the server
async function getExecutiveOrders() {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/api/executive-orders`, {
      cache: 'no-store', // Always fetch fresh data
    })

    if (!res.ok) {
      throw new Error('Failed to fetch executive orders')
    }

    const data = await res.json()
    return data.executiveOrders || []
  } catch (error) {
    console.error('Error fetching EOs:', error)
    return []
  }
}

export default async function DigestPage() {
  const executiveOrders = await getExecutiveOrders()

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="border-b bg-white/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">Executive Order Digest</h1>
              <p className="text-muted-foreground">
                AI-powered analysis of federal Executive Orders
              </p>
            </div>
            <Link href="/dashboard">
              <Button variant="outline">Dashboard</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {executiveOrders.length === 0 ? (
          <Card className="text-center py-12">
            <CardHeader>
              <CardTitle>No Executive Orders Found</CardTitle>
              <CardDescription>
                No Executive Orders are currently available. Check back soon or trigger a sync.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link href="/api/federal-register/sync" className="inline-block">
                  Sync from Federal Register
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="mb-6">
              <h2 className="text-2xl font-semibold mb-2">
                {executiveOrders.length} Executive Orders
              </h2>
              <p className="text-muted-foreground">
                Click on any order to view AI-powered analysis
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {executiveOrders.map((eo: any) => (
                <Link key={eo.id} href={`/digest/${eo.id}`}>
                  <Card className="h-full hover:shadow-lg transition-shadow cursor-pointer">
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <CardTitle className="text-lg line-clamp-2">
                          {eo.title}
                        </CardTitle>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                          {eo.documentNumber}
                        </span>
                      </div>
                      <CardDescription>
                        <div className="flex items-center gap-2 text-sm">
                          <span>{eo.president}</span>
                          <span>•</span>
                          <span>
                            {new Date(eo.publicationDate).toLocaleDateString()}
                          </span>
                        </div>
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground line-clamp-3">
                        {eo.summary || 'Click to view full analysis'}
                      </p>
                      <div className="mt-4 flex gap-2 flex-wrap">
                        {eo.subject && (
                          <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">
                            {eo.subject}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
