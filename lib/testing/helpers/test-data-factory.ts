/**
 * Test Data Factory
 * Generates realistic test data for testing
 */

export class TestDataFactory {
  /**
   * Generate a random UUID-like ID
   */
  private static generateId(): string {
    return `test-${Math.random().toString(36).substring(2, 11)}`
  }

  /**
   * Generate a random number between min and max
   */
  private static randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min
  }

  /**
   * Generate a random float between min and max
   */
  private static randomFloat(min: number, max: number, decimals: number = 2): number {
    return parseFloat((Math.random() * (max - min) + min).toFixed(decimals))
  }

  /**
   * Pick a random element from an array
   */
  private static randomElement<T>(array: T[]): T {
    return array[Math.floor(Math.random() * array.length)]
  }

  /**
   * Generate a test Executive Order
   */
  static generateExecutiveOrder(overrides: any = {}) {
    const id = overrides.id || this.generateId()
    const publishedDate = overrides.publishedDate || new Date()
    const year = publishedDate.getFullYear()

    return {
      id,
      title: overrides.title || `Executive Order on Test Policy ${this.randomInt(1000, 9999)}`,
      federalRegisterNumber: overrides.federalRegisterNumber || `FR-${year}-${this.randomInt(1000, 9999)}`,
      text: overrides.text || this.generateExecutiveOrderText(),
      publishedDate,
      url: overrides.url || `https://www.federalregister.gov/documents/${id}`,
      ...overrides
    }
  }

  /**
   * Generate realistic Executive Order text
   */
  static generateExecutiveOrderText(): string {
    return `
      EXECUTIVE ORDER
      Test Executive Order for Quality Assurance

      By the authority vested in me as President by the Constitution and the laws of the United States of America, it is hereby ordered as follows:

      Section 1. Purpose. This executive order establishes comprehensive testing procedures for AI-powered analysis systems to ensure quality, reliability, and compliance with government contracting requirements.

      Section 2. Policy. All federal agencies shall implement enhanced testing protocols to validate the accuracy and effectiveness of AI analysis systems.

      Section 3. Definitions. For purposes of this order:
      (a) "AI Analysis System" means automated systems using artificial intelligence for document analysis.
      (b) "Quality Threshold" means the minimum acceptable confidence score of 85% for analysis outputs.
      (c) "Compliance" means adherence to federal testing standards and regulations.

      Section 4. Implementation. Federal agencies shall implement these provisions within 30 days and maintain comprehensive testing documentation.

      Section 5. General Provisions.
      (a) Nothing in this order shall be construed to impair or otherwise affect the authority granted by law to an executive department or agency.
      (b) This order shall be implemented consistent with applicable law and subject to the availability of appropriations.
      (c) This order is not intended to, and does not, create any right or benefit, substantive or procedural, enforceable at law or in equity by any party against the United States.
    `
  }

  /**
   * Generate a test Analysis
   */
  static generateAnalysis(overrides: any = {}) {
    const types = ['summary', 'govcon_impact', 'compliance', 'policy', 'technical']

    return {
      id: overrides.id || this.generateId(),
      executiveOrderId: overrides.executiveOrderId || this.generateId(),
      type: overrides.type || this.randomElement(types),
      content: overrides.content || `This is a test analysis providing comprehensive insights into the executive order's implications for federal contractors. The analysis covers key compliance requirements, implementation timelines, and potential business impacts.`,
      keyPoints: overrides.keyPoints || [
        'Key compliance requirement for federal contractors',
        'Implementation timeline of 30-180 days',
        'Potential business impact assessment'
      ],
      confidenceScore: overrides.confidenceScore || this.randomFloat(0.7, 1.0, 2),
      metadata: overrides.metadata || this.generateAnalysisMetadata(),
      createdAt: overrides.createdAt || new Date(),
      ...overrides
    }
  }

  /**
   * Generate analysis metadata
   */
  static generateAnalysisMetadata() {
    const models = ['gpt-4o', 'claude-3-5-sonnet-20241022']

    return {
      modelUsed: this.randomElement(models),
      processingTimeMs: this.randomInt(1000, 25000),
      tokenUsage: {
        input: this.randomInt(500, 3000),
        output: this.randomInt(200, 1500),
        cost: this.randomFloat(0.01, 0.1, 4)
      },
      qualityScore: this.randomFloat(0.7, 1.0, 2),
      reviewRequired: Math.random() < 0.3
    }
  }

  /**
   * Generate a test User
   */
  static generateUser(overrides: any = {}) {
    const id = this.generateId()
    const roles = ['user', 'admin', 'analyst']

    return {
      id: overrides.id || id,
      email: overrides.email || `test.user.${id}@example.com`,
      name: overrides.name || `Test User ${this.randomInt(1000, 9999)}`,
      role: overrides.role || this.randomElement(roles),
      createdAt: overrides.createdAt || new Date(),
      ...overrides
    }
  }

  /**
   * Generate a test Subscription
   */
  static generateSubscription(overrides: any = {}) {
    const frequencies = ['daily', 'weekly', 'monthly']
    const userId = this.generateId()

    return {
      id: overrides.id || this.generateId(),
      userId: overrides.userId || userId,
      email: overrides.email || `subscriber.${userId}@example.com`,
      frequency: overrides.frequency || this.randomElement(frequencies),
      active: overrides.active !== undefined ? overrides.active : true,
      createdAt: overrides.createdAt || new Date(),
      ...overrides
    }
  }

  /**
   * Generate multiple items
   */
  static generateMultiple<T>(
    generator: (overrides?: any) => T,
    count: number = 5,
    overrides: any = {}
  ): T[] {
    return Array.from({ length: count }, () => generator(overrides))
  }
}

// Export individual generators for convenience
export const {
  generateExecutiveOrder,
  generateAnalysis,
  generateUser,
  generateSubscription,
  generateMultiple
} = TestDataFactory
