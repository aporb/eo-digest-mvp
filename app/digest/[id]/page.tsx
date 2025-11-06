import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

// Server Component - fetches EO and analysis
async function getExecutiveOrder(id: string) {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/api/executive-orders/${id}`, {
      cache: 'no-store',
    })

    if (!res.ok) {
      return null
    }

    const data = await res.json()
    return data.executiveOrder
  } catch (error) {
    console.error('Error fetching EO:', error)
    return null
  }
}

async function getAnalyses(eoId: string) {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const res = await fetch(`${baseUrl}/api/executive-orders/${eoId}/analyses`, {
      cache: 'no-store',
    })

    if (!res.ok) {
      return []
    }

    const data = await res.json()
    return data.analyses || []
  } catch (error) {
    console.error('Error fetching analyses:', error)
    return []
  }
}

export default async function ExecutiveOrderPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const eo = await getExecutiveOrder(id)

  if (!eo) {
    notFound()
  }

  const analyses = await getAnalyses(id)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="border-b bg-white/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Link href="/digest">
              <Button variant="ghost">← Back to Digest</Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="outline">Dashboard</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 max-w-6xl">
        {/* EO Header */}
        <div className="mb-8">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h1 className="text-4xl font-bold mb-2">{eo.title}</h1>
              <div className="flex items-center gap-3 text-muted-foreground">
                <span className="font-medium">{eo.documentNumber}</span>
                <span>•</span>
                <span>{eo.president}</span>
                <span>•</span>
                <span>{new Date(eo.publicationDate).toLocaleDateString()}</span>
              </div>
            </div>
          </div>

          {/* EO Metadata */}
          <div className="flex gap-2 flex-wrap">
            {eo.subject && (
              <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">
                {eo.subject}
              </span>
            )}
            <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
              {eo.documentType || 'Executive Order'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Full Text */}
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Full Text</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="prose max-w-none">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed">
                    {eo.fullText || 'Full text not available'}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column - AI Analysis */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>AI Analysis</CardTitle>
                <CardDescription>
                  {analyses.length > 0
                    ? `${analyses.length} analyses available`
                    : 'No analyses yet'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {analyses.length === 0 ? (
                  <div className="text-center py-8">
                    <p className="text-sm text-muted-foreground mb-4">
                      No AI analysis available yet
                    </p>
                    <Button size="sm">Request Analysis</Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {analyses.map((analysis: any) => (
                      <div
                        key={analysis.id}
                        className="border-l-4 border-blue-500 pl-4 py-2"
                      >
                        <h4 className="font-semibold text-sm mb-1 capitalize">
                          {analysis.analysisType.replace('_', ' ')}
                        </h4>
                        <p className="text-sm text-muted-foreground line-clamp-3">
                          {analysis.content}
                        </p>
                        {analysis.confidenceScore && (
                          <div className="mt-2 text-xs text-muted-foreground">
                            Confidence: {(analysis.confidenceScore * 100).toFixed(0)}%
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Key Points */}
            {analyses.length > 0 && analyses[0].keyPoints && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Key Points</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {analyses[0].keyPoints.map((point: string, idx: number) => (
                      <li key={idx} className="text-sm flex gap-2">
                        <span className="text-blue-500">•</span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
