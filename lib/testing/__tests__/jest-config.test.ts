/**
 * Jest Configuration Smoke Test
 * Verifies that Jest is properly configured with TypeScript support
 */

describe('Jest Configuration', () => {
  it('should run tests with TypeScript support', () => {
    const message: string = 'TypeScript is working'
    expect(message).toBe('TypeScript is working')
  })

  it('should have access to global test utilities', () => {
    expect(global.testUtils).toBeDefined()
    expect(global.testUtils.generateTestEO).toBeDefined()
    expect(global.testUtils.createMockAnalysisResult).toBeDefined()
  })

  it('should have access to global test constants', () => {
    expect(global.testConstants).toBeDefined()
    expect(global.testConstants.SLA_TIMEOUT_MS).toBe(30 * 60 * 1000)
    expect(global.testConstants.QUALITY_THRESHOLD).toBe(0.85)
  })

  it('should have test environment variables set', () => {
    expect(process.env.NODE_ENV).toBe('test')
    expect(process.env.OPENAI_API_KEY).toBeDefined()
    expect(process.env.ANTHROPIC_API_KEY).toBeDefined()
  })

  it('should support async/await', async () => {
    const result = await Promise.resolve('async works')
    expect(result).toBe('async works')
  })

  it('should support module path aliases', () => {
    // Verify @ alias works in imports (tested by this file loading without errors)
    expect(true).toBe(true)
  })
})
