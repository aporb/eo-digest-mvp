import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { PrismaClient } from '@prisma/client'
import { z } from 'zod'
import { withSecurityAndValidation } from '@/lib/security/middleware'
import { schemas } from '@/lib/validation/schemas'
import { withRateLimit, RATE_LIMIT_CONFIGS } from '@/lib/security/rate-limit'

const prisma = new PrismaClient()

// Federal Register API types
interface FederalRegisterDocument {
  document_number: string
  title: string
  type: string
  signing_date: string
  publication_date: string
  president: string
  full_text_xml_url?: string
  html_url?: string
  pdf_url?: string
  abstract?: string
  body_html_url?: string
}

interface FederalRegisterResponse {
  count: number
  results: FederalRegisterDocument[]
}

// GET /api/federal-register/sync - Sync Executive Orders from Federal Register
export const GET = withSecurityAndValidation({
  handler: async (request) => {
    return withRateLimit(request, RATE_LIMIT_CONFIGS.api, async () => {
      try {
        // Verify authentication for system operations
        const supabase = createClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        
        if (authError || !user) {
          return NextResponse.json(
            { error: 'Unauthorized' },
            { status: 401 }
          )
        }

        const { searchParams } = new URL(request.url)
        const query = schemas.federalRegisterSync.parse({
          startDate: searchParams.get('startDate'),
          endDate: searchParams.get('endDate'),
          forceSync: searchParams.get('forceSync'),
          limit: searchParams.get('limit'),
        })

        // Default to last 7 days if no date range specified
        const endDate = query.endDate ? new Date(query.endDate) : new Date()
        const startDate = query.startDate ? new Date(query.startDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

        // Build Federal Register API URL
        const federalRegisterUrl = new URL('https://www.federalregister.gov/api/v1/documents.json')
        federalRegisterUrl.searchParams.set('conditions[type]', 'PRESDOCU')
        federalRegisterUrl.searchParams.set('conditions[presidential_document_type]', 'executive_order')
        federalRegisterUrl.searchParams.set('conditions[publication_date][gte]', startDate.toISOString().split('T')[0]!)
        federalRegisterUrl.searchParams.set('conditions[publication_date][lte]', endDate.toISOString().split('T')[0]!)
        federalRegisterUrl.searchParams.set('per_page', query.limit.toString())
        federalRegisterUrl.searchParams.set('order', 'newest')
        federalRegisterUrl.searchParams.set('fields[]', ['document_number', 'title', 'signing_date', 'publication_date', 'president', 'html_url', 'pdf_url', 'abstract', 'body_html_url'].join(','))

        console.log('Fetching from Federal Register API:', federalRegisterUrl.toString())

        // Fetch from Federal Register API
        const federalRegisterResponse = await fetch(federalRegisterUrl.toString(), {
          headers: {
            'User-Agent': 'EO-Digest-MVP/1.0 (https://eo-digest.com)',
            'Accept': 'application/json',
          },
        })

        if (!federalRegisterResponse.ok) {
          console.error('Federal Register API error:', federalRegisterResponse.status, federalRegisterResponse.statusText)
          return NextResponse.json(
            { error: 'Failed to fetch from Federal Register API', status: federalRegisterResponse.status },
            { status: 502 }
          )
        }

        const federalData: FederalRegisterResponse = await federalRegisterResponse.json()
        console.log(`Found ${federalData.count} documents from Federal Register`)

        const syncResults = {
          processed: 0,
          created: 0,
          updated: 0,
          skipped: 0,
          errors: [] as string[]
        }

        // Process each document
        for (const doc of federalData.results) {
          try {
            syncResults.processed++

            // Check if document already exists
            const existingEO = await prisma.executiveOrder.findUnique({
              where: { documentNumber: doc.document_number }
            })

            if (existingEO && !query.forceSync) {
              syncResults.skipped++
              continue
            }

            // Fetch full text content if available
            let fullText = doc.abstract || ''
            if (doc.body_html_url) {
              try {
                const textResponse = await fetch(doc.body_html_url, {
                  headers: {
                    'User-Agent': 'EO-Digest-MVP/1.0 (https://eo-digest.com)',
                    'Accept': 'text/html',
                  },
                })
                if (textResponse.ok) {
                  const htmlContent = await textResponse.text()
                  // Basic HTML to text conversion (could be enhanced)
                  fullText = htmlContent
                    .replace(/<[^>]*>/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim()
                }
              } catch (error) {
                console.warn(`Failed to fetch full text for ${doc.document_number}:`, error)
              }
            }

            // Build executive order data, filtering undefined values for Prisma strictness
            const executiveOrderData: any = {
              documentNumber: doc.document_number,
              title: doc.title,
              signingDate: new Date(doc.signing_date),
              publicationDate: new Date(doc.publication_date),
              president: doc.president || 'Unknown',
              fullText: fullText || doc.title, // Fallback to title if no content
              sourceSystem: 'federal-register',
              qualityScore: fullText ? 0.8 : 0.5, // Lower score if no full text
            }

            // Only add optional fields if they are not undefined
            if (doc.abstract !== undefined) executiveOrderData.summary = doc.abstract
            if (doc.html_url !== undefined) executiveOrderData.htmlUrl = doc.html_url
            if (doc.pdf_url !== undefined) executiveOrderData.pdfUrl = doc.pdf_url

            if (existingEO) {
              // Update existing record
              await prisma.executiveOrder.update({
                where: { id: existingEO.id },
                data: {
                  ...executiveOrderData,
                  processedAt: new Date(),
                }
              })
              syncResults.updated++
            } else {
              // Create new record
              await prisma.executiveOrder.create({
                data: executiveOrderData
              })
              syncResults.created++
            }

          } catch (error) {
            console.error(`Error processing document ${doc.document_number}:`, error)
            syncResults.errors.push(`${doc.document_number}: ${error instanceof Error ? error.message : 'Unknown error'}`)
          }
        }

        // Record performance metrics
        await prisma.performanceMetric.create({
          data: {
            metricName: 'federal_register_sync_duration',
            metricValue: Date.now() - new Date(request.headers.get('x-start-time') || Date.now()).getTime(),
            metricUnit: 'milliseconds',
            component: 'ingestion',
          }
        })

        await prisma.performanceMetric.create({
          data: {
            metricName: 'federal_register_sync_documents_processed',
            metricValue: syncResults.processed,
            metricUnit: 'count',
            component: 'ingestion',
          }
        })

        return NextResponse.json({
          success: true,
          syncResults,
          query: {
            startDate: startDate.toISOString(),
            endDate: endDate.toISOString(),
            limit: query.limit,
          },
          federalRegisterTotal: federalData.count,
        })

      } catch (error) {
        console.error('Error in Federal Register sync:', error)
        if (error instanceof z.ZodError) {
          return NextResponse.json(
            { error: 'Invalid query parameters', details: error.errors },
            { status: 400 }
          )
        }
        return NextResponse.json(
          { error: 'Internal server error' },
          { status: 500 }
        )
      }
    })
  }
})