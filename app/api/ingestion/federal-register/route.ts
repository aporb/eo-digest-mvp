import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { federalRegisterAPI } from '@/lib/federal-register'

// POST /api/ingestion/federal-register - Ingest Executive Orders from Federal Register
export async function POST(request: NextRequest) {
  try {
    // TODO: Add authentication check for internal API usage
    // const authHeader = request.headers.get('authorization')
    // if (!authHeader || authHeader !== `Bearer ${process.env.INGESTION_API_KEY}`) {
    //   return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    // }

    const body = await request.json()
    const { 
      since_date, 
      page = 1, 
      per_page = 20,
      force_update = false 
    } = body

    const startTime = Date.now()
    let ingestedCount = 0
    let updatedCount = 0
    let skippedCount = 0
    const errors: string[] = []

    console.log(`Starting Federal Register ingestion since ${since_date || 'all time'}`)

    // Fetch Executive Orders from Federal Register
    // Build params, filtering out undefined values for TypeScript strictness
    const params: any = { page, per_page }
    if (since_date) {
      params.publication_date = { gte: since_date }
    }
    const response = await federalRegisterAPI.getExecutiveOrders(params)

    console.log(`Fetched ${response.results.length} Executive Orders from Federal Register`)

    // Process each Executive Order
    for (const frDocument of response.results) {
      try {
        // Check if we already have this document
        const existingEO = await prisma.executiveOrder.findUnique({
          where: { documentNumber: frDocument.document_number }
        })

        if (existingEO && !force_update) {
          skippedCount++
          continue
        }

        // Get full text content
        const fullText = await federalRegisterAPI.getFullTextContent(frDocument)
        
        if (!fullText || fullText.length < 100) {
          errors.push(`Insufficient content for document ${frDocument.document_number}`)
          continue
        }

        // Parse dates
        const publicationDate = new Date(frDocument.publication_date)
        const signingDate = frDocument.signing_date 
          ? new Date(frDocument.signing_date) 
          : publicationDate

        // Extract president name
        const president = frDocument.president?.name || 'Unknown'

        // Prepare data for database
        const eoData = {
          documentNumber: frDocument.document_number,
          title: frDocument.title,
          signingDate,
          publicationDate,
          president,
          fullText,
          summary: frDocument.abstract || null,
          htmlUrl: frDocument.html_url || null,
          pdfUrl: frDocument.pdf_url || null,
          sourceSystem: 'federal_register',
          ingestedAt: new Date(),
          processedAt: new Date()
        }

        if (existingEO) {
          // Update existing record
          await prisma.executiveOrder.update({
            where: { id: existingEO.id },
            data: {
              ...eoData,
              updatedAt: new Date()
            }
          })
          updatedCount++
          console.log(`Updated Executive Order: ${frDocument.document_number}`)
        } else {
          // Create new record
          const newEO = await prisma.executiveOrder.create({
            data: eoData
          })
          ingestedCount++
          console.log(`Ingested new Executive Order: ${frDocument.document_number}`)

          // Create initial analytics record
          await prisma.contentAnalytics.create({
            data: {
              executiveOrderId: newEO.id,
              views: 0,
              shares: 0,
              dateRecorded: new Date()
            }
          })
        }

      } catch (error) {
        console.error(`Error processing document ${frDocument.document_number}:`, error)
        errors.push(`Failed to process ${frDocument.document_number}: ${error instanceof Error ? error.message : 'Unknown error'}`)
      }
    }

    const processingTime = Date.now() - startTime

    // Log performance metrics
    await prisma.performanceMetric.create({
      data: {
        metricName: 'ingestion_duration',
        metricValue: processingTime,
        metricUnit: 'milliseconds',
        component: 'ingestion',
        environment: process.env.NODE_ENV || 'development'
      }
    })

    await prisma.performanceMetric.create({
      data: {
        metricName: 'documents_processed',
        metricValue: response.results.length,
        metricUnit: 'count',
        component: 'ingestion',
        environment: process.env.NODE_ENV || 'development'
      }
    })

    const result = {
      success: true,
      data: {
        summary: {
          total_fetched: response.results.length,
          ingested: ingestedCount,
          updated: updatedCount,
          skipped: skippedCount,
          errors: errors.length
        },
        processing_time_ms: processingTime,
        pagination: {
          page: response.page,
          per_page: response.per_page,
          total_pages: response.total_pages,
          total_count: response.count
        },
        errors: errors.length > 0 ? errors : undefined
      },
      message: `Ingestion completed: ${ingestedCount} new, ${updatedCount} updated, ${skippedCount} skipped`
    }

    console.log('Ingestion completed:', result.data.summary)

    return NextResponse.json(result)

  } catch (error) {
    console.error('Federal Register ingestion failed:', error)
    
    // Log error metric
    await prisma.performanceMetric.create({
      data: {
        metricName: 'ingestion_errors',
        metricValue: 1,
        metricUnit: 'count',
        component: 'ingestion',
        environment: process.env.NODE_ENV || 'development'
      }
    }).catch(console.error)

    return NextResponse.json({
      error: 'Ingestion Failed',
      message: 'Failed to ingest Executive Orders from Federal Register',
      details: error instanceof Error ? error.message : 'Unknown error'
    }, { status: 500 })
  }
}

// GET /api/ingestion/federal-register - Get ingestion status and recent runs
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const days = parseInt(searchParams.get('days') || '7')

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

    // Get recent ingestion metrics
    const recentMetrics = await prisma.performanceMetric.findMany({
      where: {
        component: 'ingestion',
        recordedAt: { gte: since }
      },
      orderBy: { recordedAt: 'desc' },
      take: 100
    })

    // Get latest Executive Orders
    const latestEOs = await prisma.executiveOrder.findMany({
      where: {
        ingestedAt: { gte: since }
      },
      select: {
        id: true,
        documentNumber: true,
        title: true,
        publicationDate: true,
        ingestedAt: true,
        sourceSystem: true
      },
      orderBy: { ingestedAt: 'desc' },
      take: 50
    })

    // Calculate summary statistics
    const totalIngested = latestEOs.length
    const avgProcessingTime = recentMetrics
      .filter(m => m.metricName === 'ingestion_duration')
      .reduce((sum, m) => sum + m.metricValue, 0) / 
      recentMetrics.filter(m => m.metricName === 'ingestion_duration').length

    const errorCount = recentMetrics
      .filter(m => m.metricName === 'ingestion_errors')
      .reduce((sum, m) => sum + m.metricValue, 0)

    return NextResponse.json({
      success: true,
      data: {
        status: 'operational',
        summary: {
          days_analyzed: days,
          total_ingested: totalIngested,
          avg_processing_time_ms: avgProcessingTime || 0,
          error_count: errorCount
        },
        recent_executive_orders: latestEOs,
        metrics: recentMetrics.slice(0, 20) // Return latest 20 metrics
      }
    })

  } catch (error) {
    console.error('Error fetching ingestion status:', error)
    return NextResponse.json({
      error: 'Internal Server Error',
      message: 'Failed to fetch ingestion status'
    }, { status: 500 })
  }
}