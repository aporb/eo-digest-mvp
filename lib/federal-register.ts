import { FederalRegisterResponse, FederalRegisterDocument, FederalRegisterDocumentSchema } from './validations'

export class FederalRegisterAPI {
  private baseUrl = 'https://www.federalregister.gov/api/v1'
  private userAgent = 'EO-Digest/1.0 (https://github.com/aporb/eo-digest)'

  /**
   * Fetch Executive Orders from the Federal Register API
   * @param options Query parameters for filtering results
   */
  async getExecutiveOrders(options: {
    page?: number
    per_page?: number
    publication_date?: {
      gte?: string // YYYY-MM-DD format
      lte?: string
    }
    president?: string
  } = {}): Promise<FederalRegisterResponse> {
    const params = new URLSearchParams({
      'fields[]': [
        'document_number',
        'title',
        'publication_date',
        'signing_date',
        'full_text_xml_url',
        'pdf_url',
        'html_url',
        'body_html_url',
        'abstract',
        'agencies',
        'president'
      ].join(','),
      'conditions[type]': 'PRESDOCU',
      'conditions[presidential_document_type]': 'executive_order',
      'order': 'newest',
      'per_page': String(options.per_page || 20),
      'page': String(options.page || 1)
    })

    // Add date filters if provided
    if (options.publication_date?.gte) {
      params.append('conditions[publication_date][gte]', options.publication_date.gte)
    }
    if (options.publication_date?.lte) {
      params.append('conditions[publication_date][lte]', options.publication_date.lte)
    }

    // Add president filter if provided
    if (options.president) {
      params.append('conditions[president]', options.president)
    }

    const url = `${this.baseUrl}/documents.json?${params}`
    
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'application/json',
        },
      })

      if (!response.ok) {
        throw new Error(`Federal Register API error: ${response.status} ${response.statusText}`)
      }

      const data = await response.json()
      return data as FederalRegisterResponse
    } catch (error) {
      console.error('Error fetching from Federal Register API:', error)
      throw new Error('Failed to fetch Executive Orders from Federal Register')
    }
  }

  /**
   * Get a specific Executive Order by document number
   * @param documentNumber The document number (e.g., "2023-12345")
   */
  async getExecutiveOrder(documentNumber: string): Promise<FederalRegisterDocument | null> {
    const url = `${this.baseUrl}/documents/${documentNumber}.json`
    
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'application/json',
        },
      })

      if (response.status === 404) {
        return null
      }

      if (!response.ok) {
        throw new Error(`Federal Register API error: ${response.status} ${response.statusText}`)
      }

      const data = await response.json()
      return FederalRegisterDocumentSchema.parse(data)
    } catch (error) {
      console.error(`Error fetching document ${documentNumber}:`, error)
      throw new Error(`Failed to fetch Executive Order ${documentNumber}`)
    }
  }

  /**
   * Get the full text content of an Executive Order
   * @param document The Federal Register document
   */
  async getFullTextContent(document: FederalRegisterDocument): Promise<string> {
    // Try different content sources in order of preference
    const contentUrls = [
      document.body_html_url,
      document.html_url,
      document.full_text_xml_url
    ].filter(Boolean)

    for (const url of contentUrls) {
      try {
        const response = await fetch(url!, {
          headers: {
            'User-Agent': this.userAgent,
          },
        })

        if (response.ok) {
          const content = await response.text()
          
          // If it's HTML, extract text content
          if (url!.includes('html')) {
            return this.extractTextFromHtml(content)
          }
          
          // If it's XML, extract text content
          if (url!.includes('xml')) {
            return this.extractTextFromXml(content)
          }
          
          return content
        }
      } catch (error) {
        console.warn(`Failed to fetch content from ${url}:`, error)
        continue
      }
    }

    // Fallback to abstract if available
    return document.abstract || ''
  }

  /**
   * Extract plain text from HTML content
   */
  private extractTextFromHtml(html: string): string {
    // Remove HTML tags and decode entities
    return html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
  }

  /**
   * Extract plain text from XML content
   */
  private extractTextFromXml(xml: string): string {
    // Remove XML tags and extract text content
    return xml
      .replace(/<\?xml[^>]*\?>/g, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  /**
   * Check for new Executive Orders since a given date
   * @param sinceDate Date in YYYY-MM-DD format
   */
  async getNewExecutiveOrders(sinceDate: string): Promise<FederalRegisterDocument[]> {
    const response = await this.getExecutiveOrders({
      publication_date: { gte: sinceDate },
      per_page: 100 // Get all new ones
    })

    return response.results
  }

  /**
   * Health check for the Federal Register API
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/documents.json?per_page=1`, {
        headers: {
          'User-Agent': this.userAgent,
        },
      })
      return response.ok
    } catch (error) {
      console.error('Federal Register API health check failed:', error)
      return false
    }
  }
}

// Export singleton instance
export const federalRegisterAPI = new FederalRegisterAPI()